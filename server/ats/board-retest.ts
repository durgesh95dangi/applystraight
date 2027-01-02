// A board needs no clicks to get connected (29 Dec 2026). After a passed
// connection test its first fetch is queued; after a failed test the sync
// worker tests it again on a backoff. See database/migrations/20261229020000.
import type { Pool, PoolClient } from "pg";
import type { BoardConfig } from "../../src/shared/ats.ts";
import { boardConfig } from "../../src/shared/ats.ts";
import { testConnection } from "./tester.ts";
import type { AtsFetch } from "./http.ts";

type Db = Pick<Pool | PoolClient, "query">;

/** Minutes to wait before retest 1, 2, 3, …; the last value repeats. */
export const RETEST_DELAYS_MINUTES = [15, 60, 360, 1440];
/** Retests after the save-time test, then the retries stop. */
export const RETEST_MAX_ATTEMPTS = 8;

export function retestDelayMinutes(attempts: number) {
  return RETEST_DELAYS_MINUTES[
    Math.min(attempts, RETEST_DELAYS_MINUTES.length - 1)
  ];
}

/** Queue a board's first fetch on the priority lane (the normal sync path). */
export async function queueFirstFetch(
  enqueue: (
    board: string,
    actor: string | null,
    trigger: string,
    client: undefined,
    lane: "priority",
  ) => Promise<unknown>,
  boardId: string,
  actor: string | null,
) {
  try {
    await enqueue(boardId, actor, "initial_sync", undefined, "priority");
    return true;
  } catch {
    // Not eligible (company inactive, board disabled): the daily scan decides.
    return false;
  }
}

/** After a failed test: retest from the first step of the backoff. */
export async function scheduleRetest(
  db: Db,
  boardId: string,
  error: { code: string | null; message: string | null },
) {
  await db.query(
    "insert into public.board_retests(board_id,attempts,next_at,last_error_code,last_error_message) values($1,0,clock_timestamp()+make_interval(mins=>$2),$3,$4) on conflict(board_id) do update set attempts=0,next_at=excluded.next_at,last_error_code=excluded.last_error_code,last_error_message=excluded.last_error_message,updated_at=clock_timestamp()",
    [
      boardId,
      retestDelayMinutes(0),
      error.code?.slice(0, 80) ?? null,
      error.message?.slice(0, 500) ?? null,
    ],
  );
}

/** A passed test (any path) needs no retest any more. */
export async function clearRetest(db: Db, boardId: string) {
  await db.query("delete from public.board_retests where board_id=$1", [
    boardId,
  ]);
}

/**
 * Boards that would wait for a click: Verified boards that never fetched
 * (they need a first fetch) and Not verified boards with no retest planned.
 */
export async function waitingBoards(db: Db) {
  return (
    await db.query<{
      board_id: string;
      company: string;
      provider: string;
      board_identifier: string;
      status: "verified" | "not_verified";
      error_code: string | null;
      error_message: string | null;
      action: "first_fetch" | "retest";
    }>(
      `select b.id board_id,c.name company,b.provider,b.board_identifier,st.status,b.last_error_code error_code,b.last_error_message error_message,
        case when st.status='verified' then 'first_fetch' else 'retest' end action
       from public.company_boards b
       join public.companies c on c.id=b.company_id
       join public.sync_board_settings s on s.board_id=b.id
       cross join lateral (select public.board_status(b.connection_status,b.last_tested_at,b.last_successful_test_at,s.last_fetch_ok_at,s.last_failed_at) status) st
       where b.is_enabled and c.status='active'
         and (st.status='verified'
           or (st.status='not_verified' and not exists(select 1 from public.board_retests r where r.board_id=b.id and r.next_at is not null)))
         and not exists(select 1 from public.sync_runs r where r.board_id=b.id and r.status in ('pending','running','retry'))
       order by st.status desc,c.name,b.id`,
    )
  ).rows;
}

/** Backfill: queue first fetches, and plan a retest due now for the rest. */
export async function backfillWaitingBoards(
  db: Db,
  enqueue: Parameters<typeof queueFirstFetch>[0],
  actor: string | null,
  only?: readonly string[],
) {
  const rows = (await waitingBoards(db)).filter(
    (row) => !only || only.includes(row.board_id),
  );
  const done: { board_id: string; action: string; ok: boolean }[] = [];
  for (const row of rows) {
    if (row.action === "first_fetch")
      done.push({
        board_id: row.board_id,
        action: row.action,
        ok: await queueFirstFetch(enqueue, row.board_id, actor),
      });
    else {
      await db.query(
        "insert into public.board_retests(board_id,attempts,next_at,last_error_code,last_error_message) values($1,0,clock_timestamp(),$2,$3) on conflict(board_id) do update set attempts=0,next_at=clock_timestamp(),updated_at=clock_timestamp()",
        [
          row.board_id,
          row.error_code?.slice(0, 80) ?? null,
          row.error_message?.slice(0, 500) ?? null,
        ],
      );
      done.push({ board_id: row.board_id, action: row.action, ok: true });
    }
  }
  return done;
}

/**
 * Sync worker: retest boards whose retest is due. A pass records the result,
 * clears the retest and queues the first fetch; a fail moves to the next step
 * of the backoff, or stops after RETEST_MAX_ATTEMPTS keeping the last reason.
 */
export async function retestDueBoards(
  db: Db,
  fetcher: AtsFetch,
  enqueue: Parameters<typeof queueFirstFetch>[0],
  options: {
    limit?: number;
    timeoutMs?: number;
    boardIds?: readonly string[];
  } = {},
) {
  const due = (
    await db.query<BoardConfig & { id: string; attempts: number }>(
      // Claim due rows (push them 10 minutes out) so two workers never test
      // the same board; the result below sets the real next time.
      "with claimed as (update public.board_retests r set next_at=clock_timestamp()+interval '10 minutes' where r.board_id in (select r2.board_id from public.board_retests r2 join public.company_boards b on b.id=r2.board_id join public.companies c on c.id=b.company_id where r2.next_at<=clock_timestamp() and b.is_enabled and c.status='active' and ($2::uuid[] is null or r2.board_id=any($2)) order by r2.next_at limit $1 for update of r2 skip locked) returning r.board_id,r.attempts) select b.id,b.company_id,b.provider,b.board_identifier,b.api_region,b.source_config,claimed.attempts from claimed join public.company_boards b on b.id=claimed.board_id",
      [options.limit ?? 5, options.boardIds ?? null],
    )
  ).rows;
  const outcomes: { board_id: string; status: "connected" | "failed" }[] = [];
  for (const row of due) {
    const result = await testConnection(boardConfig(row), fetcher, {
      timeoutMs: options.timeoutMs ?? 10000,
    });
    await db.query("select directapply_auth.record_board_retest($1,$2)", [
      row.id,
      JSON.stringify(result),
    ]);
    if (result.status === "connected") {
      await clearRetest(db, row.id);
      await queueFirstFetch(enqueue, row.id, null);
    } else {
      const attempts = row.attempts + 1;
      await db.query(
        "update public.board_retests set attempts=$2::int,next_at=case when $2::int>=$3::int then null else clock_timestamp()+make_interval(mins=>$4) end,last_error_code=$5,last_error_message=$6,updated_at=clock_timestamp() where board_id=$1",
        [
          row.id,
          attempts,
          RETEST_MAX_ATTEMPTS,
          retestDelayMinutes(attempts),
          result.error_code?.slice(0, 80) ?? null,
          result.error_message?.slice(0, 500) ?? null,
        ],
      );
    }
    outcomes.push({ board_id: row.id, status: result.status });
  }
  return outcomes;
}
