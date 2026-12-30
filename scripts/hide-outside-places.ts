// Hide stored jobs outside the US and India that are not remote (Durga,
// 30 Dec 2026: "remove older jobs also which dont fit in this rule"). Same
// rule as new jobs (server/jobs/place-filter.ts). Nothing is deleted.
//
//   node --experimental-strip-types scripts/hide-outside-places.ts [--local]
//     Dry run: counts what would be hidden.
//   ... --apply --actor admin@example.com [--local]
//     Hides them; old state saved in public.jobs_visibility_backup
//     (batch "hide_outside_places_<date>").
//   Undo: scripts/hide-non-tech-jobs.ts --undo <batch> --actor <email>
//
// A job is hidden only when it is open and not hidden, never edited by an
// administrator, not manual, not remote (workplace, a remote place, or
// remote-eligible in the US or India), has at least one place with a known
// country, and none of its places is in the US or India.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";

const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const apply = args.includes("--apply");

async function connection() {
  if (args.includes("--local")) {
    const workspace = createHash("sha256")
      .update(process.cwd())
      .digest("hex")
      .slice(0, 12);
    const root = join(
      process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
      "DirectApply",
      workspace,
    );
    const keys = JSON.parse(
      await readFile(join(root, "local-keys.json"), "utf8"),
    );
    return {
      host: "127.0.0.1",
      port: 55433,
      database: "postgres",
      user: "postgres",
      password: keys.password,
    };
  }
  return {
    connectionString: postgresUrlConfiguration(
      process.env,
      "DATABASE_URL",
      "a private .env file, or pass --local",
    ),
  };
}

const outside = `
  j.source_status='active' and j.visibility_status<>'hidden'
  and j.last_admin_modified_at is null and j.source_provider<>'manual'
  and e.workplace_type<>'remote'
  and not (coalesce(j.remote_eligible_countries,'{}') && array['US','IN'])
  and exists(select 1 from public.job_effective_locations l where l.job_id=j.id and l.country_code is not null)
  and not exists(select 1 from public.job_effective_locations l where l.job_id=j.id
                  and (l.location_type='remote' or upper(l.country_code) in ('US','IN')))`;

const pool = new pg.Pool(await connection());
try {
  const counts = (
    await pool.query(
      `select j.visibility_status, count(*)::int n from public.jobs j join public.job_effective_values e on e.job_id=j.id where ${outside} group by 1`,
    )
  ).rows;
  console.log("Would hide:", counts);
  if (apply) {
    const email = option("--actor");
    if (!email) throw new Error("Pass --actor <administrator email>.");
    const actor = (
      await pool.query(
        `select id from directapply_auth."user" where lower(email)=lower($1) and role='admin' and "emailVerified"`,
        [email],
      )
    ).rows[0]?.id;
    if (!actor) throw new Error("No verified administrator with that email.");
    await pool.query(
      `create table if not exists public.jobs_visibility_backup(
         batch text not null, job_id uuid not null, visibility_status text not null,
         published_at timestamptz, hidden_at timestamptz,
         backed_up_at timestamptz not null default now(), primary key (batch, job_id))`,
    );
    const ids = (
      await pool.query(
        `select j.id from public.jobs j join public.job_effective_values e on e.job_id=j.id where ${outside}`,
      )
    ).rows.map((row) => row.id as string);
    const batch = `hide_outside_places_${new Date().toISOString().slice(0, 10)}`;
    const client = await pool.connect();
    let done = 0;
    try {
      for (let i = 0; i < ids.length; i += 500) {
        const part = ids.slice(i, i + 500);
        await client.query("begin");
        await client.query(
          "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
          [actor],
        );
        await client.query(
          `insert into public.jobs_visibility_backup(batch, job_id, visibility_status, published_at, hidden_at)
           select $1, id, visibility_status, published_at, hidden_at from public.jobs where id=any($2::uuid[])
           on conflict do nothing`,
          [batch, part],
        );
        const result = await client.query(
          `update public.jobs set visibility_status='hidden', hidden_at=clock_timestamp()
            where id=any($1::uuid[]) and visibility_status<>'hidden' and last_admin_modified_at is null`,
          [part],
        );
        await client.query("commit");
        done += result.rowCount ?? 0;
      }
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    console.log(
      `Hid ${done} jobs. Batch ${batch}. Undo: scripts/hide-non-tech-jobs.ts --undo ${batch} --actor <email>`,
    );
  }
} finally {
  await pool.end();
}
