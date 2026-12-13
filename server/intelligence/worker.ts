// Node worker only; reuses the existing pg-boss instance and PostgreSQL roles.
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { PgBoss } from "pg-boss";
import { loadConfiguration, processJob } from "./repository.ts";
export const classificationQueue = "job-classification";
export function createClassificationWorker(pool: Pool, boss: PgBoss) {
  let staleSweepVersion: number | null = null;
  let staleSweepFinished = false;
  async function dispatch() {
    const db = await pool.connect();
    try {
      await db.query("begin");
      // Native queue state is authoritative after process loss and retry exhaustion.
      await db.query(
        `update public.classification_tasks t set status='failed',error_code='RETRY_EXHAUSTED',completed_at=clock_timestamp() from directapply_queue.job q where q.id=t.queue_id and q.name=$1 and q.state='failed' and t.generation=t.enqueued_generation and t.status in ('pending','running')`,
        [classificationQueue],
      );
      let rows = (
        await db.query(
          "select * from public.classification_tasks where status='pending' and (queue_id is null or generation<>enqueued_generation) order by requested_at limit 100 for update skip locked",
        )
      ).rows;
      const staleCapacity = Math.max(0, 100 - rows.length);
      const version = Number(
        (
          await db.query(
            "select version from public.classification_settings where id",
          )
        ).rows[0].version,
      );
      if (staleSweepVersion !== version) {
        staleSweepVersion = version;
        staleSweepFinished = false;
      }
      // Taxonomy edits increment the classification version. Discover existing
      // active jobs in small slices so saved aliases/rules become visible to
      // customer matching without requiring a separate manual backfill. The
      // worker sweeps each version once; process restarts resume from remaining
      // stale rows instead of scanning the whole table on every polling tick.
      if (staleCapacity > 0 && !staleSweepFinished) {
        const stale = await db.query(
          `with stale_candidates as (
             select j.id
             from public.jobs j
             cross join public.classification_settings s
             left join public.job_classifications c on c.job_id=j.id
             left join public.classification_tasks t on t.job_id=j.id
             where j.source_status='active'
               and s.id
               and (c.job_id is null or c.taxonomy_version < s.version)
               and (t.job_id is null or t.status='completed')
             order by j.first_seen_at desc,j.id desc
             limit $1
             for update of j skip locked
           )
           insert into public.classification_tasks(job_id)
           select id from stale_candidates
           on conflict(job_id) do update
             set generation=classification_tasks.generation+1,
                 status='pending',attempts=0,error_code=null,
                 requested_at=clock_timestamp()
           returning *`,
          [staleCapacity],
        );
        rows = [...rows, ...stale.rows];
        if (stale.rows.length < staleCapacity) staleSweepFinished = true;
      }
      const configuration = (
        await db.query(
          "select configuration from public.classification_settings where id",
        )
      ).rows[0].configuration;
      for (const row of rows) {
        const queueId = randomUUID();
        await boss.send(
          classificationQueue,
          { job_id: row.job_id, generation: row.generation },
          {
            id: queueId,
            retryLimit: configuration.max_attempts - 1,
            retryDelay: 10,
            retryBackoff: true,
            expireInSeconds: 180,
            deleteAfterSeconds: 604800,
            db: { executeSql: (sql, values) => db.query(sql, values) },
          },
        );
        await db.query(
          "update public.classification_tasks set queue_id=$2,enqueued_generation=generation where job_id=$1",
          [row.job_id, queueId],
        );
      }
      await db.query(
        "update public.classification_batch_jobs m set status='failed' from public.classification_tasks t where t.job_id=m.job_id and m.status='pending' and t.status='failed'",
      );
      await db.query(
        "update public.classification_batches b set status='completed',completed_at=clock_timestamp() where status='pending' and not exists(select 1 from public.classification_batch_jobs m where m.batch_id=b.id and m.status='pending')",
      );
      await db.query("commit");
    } catch (e) {
      await db.query("rollback");
      throw e;
    } finally {
      db.release();
    }
  }
  async function tick() {
    await dispatch();
    const config = await loadConfiguration(pool);
    const tasks = await boss.fetch<{ job_id: string; generation: number }>(
      classificationQueue,
      { batchSize: config.settings.batch_size, includeMetadata: true },
    );
    for (const task of tasks) {
      const db = await pool.connect();
      try {
        await db.query("begin");
        await db.query("set local statement_timeout='25s'");
        const native = (
          await db.query(
            "select id from directapply_queue.job where id=$1 and name=$2 and state='active' and retry_count=$3 and started_on+make_interval(secs=>expire_seconds)>clock_timestamp() for share",
            [task.id, classificationQueue, task.retryCount],
          )
        ).rowCount;
        if (!native) {
          await db.query("rollback");
          continue;
        }
        // Lock in ingestion order (job before outbox) and serialize taxonomy edits.
        await db.query("select pg_advisory_xact_lock_shared(681430118)");
        await db.query(
          "select pg_advisory_xact_lock(hashtextextended($1,13))",
          [task.data.job_id],
        );
        await db.query("select id from public.jobs where id=$1 for share", [
          task.data.job_id,
        ]);
        const intent = (
          await db.query(
            "select * from public.classification_tasks where job_id=$1 for update",
            [task.data.job_id],
          )
        ).rows[0];
        if (
          intent?.queue_id !== task.id ||
          intent.generation !== task.data.generation ||
          ["completed", "failed"].includes(intent.status)
        ) {
          await db.query("commit");
          await boss.complete(classificationQueue, task);
          continue;
        }
        const currentVersion = (
          await db.query(
            "select version from public.classification_settings where id",
          )
        ).rows[0].version;
        const status = await processJob(
          db,
          task.data.job_id,
          currentVersion === config.version
            ? config
            : await loadConfiguration(db),
        );
        if (
          !(
            await db.query(
              "select id from directapply_queue.job where id=$1 and state='active' and retry_count=$2 and started_on+make_interval(secs=>expire_seconds)>clock_timestamp()",
              [task.id, task.retryCount],
            )
          ).rowCount
        )
          throw new Error("CLASSIFICATION_LEASE_LOST");
        await db.query(
          "update public.classification_tasks set status='completed',error_code=null,completed_at=clock_timestamp() where job_id=$1",
          [task.data.job_id],
        );
        await db.query(
          "update public.classification_batch_jobs set status=$2 where job_id=$1 and status='pending'",
          [task.data.job_id, status],
        );
        await db.query("commit");
        await boss.complete(classificationQueue, task);
      } catch (error) {
        await db.query("rollback");
        await pool.query(
          "update public.classification_tasks t set attempts=attempts+1,error_code='CLASSIFICATION_FAILED',status=case when attempts+1 >= $3 then 'failed' else 'pending' end from directapply_queue.job q where job_id=$1 and queue_id=$2 and t.status not in ('completed','failed') and q.id=t.queue_id and q.state='active' and q.retry_count=$4",
          [
            task.data.job_id,
            task.id,
            config.settings.max_attempts,
            task.retryCount,
          ],
        );
        await boss.fail(classificationQueue, task, {
          code: "CLASSIFICATION_FAILED",
        });
        console.error(
          JSON.stringify({
            event: "classification.failed",
            job_id: task.data.job_id,
            code: (error as { code?: string }).code ?? "CLASSIFICATION_FAILED",
          }),
        );
      } finally {
        db.release();
      }
    }
    return tasks.length;
  }
  return { dispatch, tick };
}
