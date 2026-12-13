type Queryable = {
  query: (
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: any[]; rowCount: number | null }>;
};

/**
 * Save a customer's "Not relevant" flag for a job. roleId is the role the
 * customer was browsing (defaults to their first preferred role). Returns
 * false when the job does not exist.
 */
export async function saveRelevanceFlag(
  db: Queryable,
  userId: string,
  jobId: string,
  roleId: string | null,
) {
  const result = await db.query(
    `insert into public.job_relevance_flags(user_id, job_id, role_id, job_role_id, title_snapshot)
     select $1::uuid, j.id,
            coalesce(
              (select r.id from public.job_roles r where r.id = $3::text),
              (select pr.normalized_role_id from public.customer_preferred_roles pr
                where pr.user_id = $1::uuid and pr.normalized_role_id is not null
                order by pr.preference_priority, pr.id limit 1)
            ),
            (select rt.role_id from public.job_role_tags rt where rt.job_id = j.id),
            left(j.title_original, 2000)
       from public.jobs j where j.id = $2::uuid
     on conflict (user_id, job_id) do update
       set role_id = excluded.role_id, job_role_id = excluded.job_role_id,
           created_at = clock_timestamp()
     returning id`,
    [userId, jobId, roleId],
  );
  return Boolean(result.rowCount);
}

export async function removeRelevanceFlag(
  db: Queryable,
  userId: string,
  jobId: string,
) {
  await db.query(
    "delete from public.job_relevance_flags where user_id = $1::uuid and job_id = $2::uuid",
    [userId, jobId],
  );
}

/** Job ids this user flagged, so the cards can show the flag state. */
export async function flaggedJobIds(db: Queryable, userId: string) {
  return (
    await db.query(
      "select job_id from public.job_relevance_flags where user_id = $1::uuid",
      [userId],
    )
  ).rows.map((row) => String(row.job_id));
}
