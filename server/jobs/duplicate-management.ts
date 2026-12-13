import type { Pool } from "pg";
import { createJobManagement, jobActivity } from "./management.ts";
import { refreshEffectiveJobs } from "./effective.ts";
import { object, allow, reason, fail } from "./management-validation.ts";
import { uuid } from "./queries.ts";
export function createDuplicateManagement(pool: Pool) {
  const management = createJobManagement(pool);
  return async (actor: string, id: string, raw: unknown) => {
    if (!uuid(id)) fail("Invalid candidate ID.");
    const body = object(raw);
    allow(body, ["expected_version", "action", "canonical_job_id", "reason"]);
    if (!["confirm", "dismiss", "reopen"].includes(String(body.action)))
      fail("Choose confirm, dismiss or reopen.");
    const why = reason(body.reason);
    return management.transaction(actor, async (client) => {
      await client.query("select pg_advisory_xact_lock(681430122)");
      const pair = (
        await client.query(
          "select * from public.job_duplicate_candidates where id=$1 for update",
          [id],
        )
      ).rows[0];
      if (!pair) fail("Candidate not found.", "NOT_FOUND", 404);
      if (pair.version !== body.expected_version)
        fail("This duplicate review changed. Reload it.", "STALE_VERSION", 409);
      const memberIds = (
        await client.query(
          `with recursive component(id) as(select unnest($1::uuid[]) union select case when d.job_id=x.id then d.candidate_job_id else d.job_id end from component x join public.job_duplicate_candidates d on (d.job_id=x.id or d.candidate_job_id=x.id) and d.review_status='confirmed') select id from component limit 101`,
          [[pair.job_id, pair.candidate_job_id]],
        )
      ).rows.map((row) => row.id);
      if (memberIds.length > 100)
        fail(
          "This group exceeds the 100-job review limit.",
          "GROUP_LIMIT",
          422,
        );
      const members = (
        await client.query(
          "select id,company_id,canonical_job_id,duplicate_suppressed from public.jobs where id=any($1::uuid[]) order by id for update",
          [memberIds],
        )
      ).rows;
      if (new Set(members.map((row) => row.company_id)).size !== 1)
        fail(
          "Duplicate records must belong to the same company.",
          "COMPANY_MISMATCH",
          409,
        );
      let preferred: string | null = null;
      if (body.action === "confirm") {
        if (
          ![pair.job_id, pair.candidate_job_id].includes(body.canonical_job_id)
        )
          fail("Select one compared job as the canonical record.");
        const selected = members.find(
          (row) => row.id === body.canonical_job_id,
        )!;
        preferred = selected.canonical_job_id ?? selected.id;
      }
      await client.query(
        "update public.job_duplicate_candidates set review_status=$2,canonical_job_id=$3,review_reason=$4,reviewed_by=$5,reviewed_at=clock_timestamp(),version=version+1 where id=$1",
        [
          id,
          body.action === "confirm"
            ? "confirmed"
            : body.action === "dismiss"
              ? "dismissed"
              : "pending",
          preferred,
          why,
          actor,
        ],
      );
      const edges = (
        await client.query(
          "select job_id,candidate_job_id,canonical_job_id from public.job_duplicate_candidates where review_status='confirmed' and job_id=any($1::uuid[]) and candidate_job_id=any($1::uuid[])",
          [memberIds],
        )
      ).rows;
      const graph = new Map<string, Set<string>>(
        memberIds.map((id) => [id, new Set<string>()]),
      );
      for (const edge of edges) {
        graph.get(edge.job_id)!.add(edge.candidate_job_id);
        graph.get(edge.candidate_job_id)!.add(edge.job_id);
      }
      await client.query(
        "update public.jobs set duplicate_suppressed=false,canonical_job_id=null,last_admin_modified_at=clock_timestamp() where id=any($1::uuid[])",
        [memberIds],
      );
      const visited = new Set<string>();
      for (const member of memberIds) {
        if (visited.has(member)) continue;
        const component: string[] = [],
          pending = [member];
        while (pending.length) {
          const next = pending.pop()!;
          if (visited.has(next)) continue;
          visited.add(next);
          component.push(next);
          for (const neighbor of graph.get(next) ?? []) pending.push(neighbor);
        }
        if (component.length < 2) continue;
        const previousRoots = members
          .filter((row) => component.includes(row.id) && !row.canonical_job_id)
          .map((row) => row.id)
          .sort();
        const canonical =
          preferred && component.includes(preferred)
            ? preferred
            : (previousRoots[0] ?? component.slice().sort()[0]);
        await client.query(
          "update public.jobs set duplicate_suppressed=true,canonical_job_id=$2 where id=any($1::uuid[]) and id<>$2",
          [component, canonical],
        );
        await client.query(
          "update public.job_duplicate_candidates set canonical_job_id=$2 where review_status='confirmed' and job_id=any($1::uuid[]) and candidate_job_id=any($1::uuid[])",
          [component, canonical],
        );
      }
      for (const member of members)
        await jobActivity(
          client,
          member.id,
          actor,
          "duplicate." + body.action,
          {
            canonical_job_id: member.canonical_job_id,
            duplicate_suppressed: member.duplicate_suppressed,
          },
          {
            candidate_id: id,
            action: body.action,
            canonical_job_id: preferred,
          },
          why,
        );
      await refreshEffectiveJobs(client, memberIds);
      return { id };
    });
  };
}
