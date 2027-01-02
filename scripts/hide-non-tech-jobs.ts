// Hide stored jobs that are surely not tech (Durga, 30 Dec 2026: only tech
// jobs on ApplyStraight, never miss a tech job, delete nothing).
//
//   node --experimental-strip-types scripts/hide-non-tech-jobs.ts [--local]
//     Dry run (default). Writes nothing. Counts the open jobs that would be
//     hidden, with examples.
//   ... --apply --actor admin@example.com [--local]
//     Hides them as that administrator. Each job's old state is saved first in
//     public.jobs_visibility_backup (batch "hide_non_tech_<date>").
//   ... --undo <batch> --actor admin@example.com [--local]
//     Puts every job of that batch back the way it was.
//
// A job is hidden only when all of these hold: it is open and not hidden, an
// administrator has never edited it, neither its role tag nor its Job
// Intelligence role is an import role, and its title has no tech word at all
// (server/roles/tech-title.ts). Titles with a maybe-tech word ("engineer",
// "data", "systems") are never hidden by this script.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
import { techSignal } from "../server/roles/tech-title.ts";

const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const apply = args.includes("--apply");
const undo = option("--undo");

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

const pool = new pg.Pool(await connection());
try {
  let actor: string | undefined;
  if (apply || undo) {
    const email = option("--actor");
    if (!email) throw new Error("Pass --actor <administrator email>.");
    actor = (
      await pool.query(
        `select id from directapply_auth."user" where lower(email)=lower($1) and role='admin' and "emailVerified"`,
        [email],
      )
    ).rows[0]?.id;
    if (!actor) throw new Error("No verified administrator with that email.");
  }
  if (apply || undo)
    await pool.query(
      `create table if not exists public.jobs_visibility_backup(
       batch text not null, job_id uuid not null, visibility_status text not null,
       published_at timestamptz, hidden_at timestamptz,
       backed_up_at timestamptz not null default now(), primary key (batch, job_id))`,
    );
  const client = await pool.connect();
  try {
    if (undo) {
      await client.query("begin");
      await client.query(
        "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
        [actor],
      );
      const result = await client.query(
        `update public.jobs j set visibility_status=b.visibility_status, published_at=b.published_at,
                hidden_at=b.hidden_at, last_admin_modified_at=null
           from public.jobs_visibility_backup b
          where b.batch=$1 and b.job_id=j.id and j.visibility_status='hidden'`,
        [undo],
      );
      await client.query("commit");
      console.log(`Restored ${result.rowCount} jobs from ${undo}.`);
    } else {
      const rows = (
        await client.query(
          `with en as (select r.id from public.job_roles r join public.job_categories c on c.id=r.category_id
                        where r.is_enabled and r.import_enabled and c.is_enabled)
           select j.id, j.title_original title, j.visibility_status
             from public.jobs j
             left join public.job_role_tags t on t.job_id=j.id
             join public.job_effective_values e on e.job_id=j.id
            where j.source_status='active' and j.visibility_status<>'hidden'
              and j.last_admin_modified_at is null and j.source_provider<>'manual'
              and (t.role_id is null or t.role_id not in (select id from en))
              and (e.normalized_role_id is null or e.normalized_role_id not in (select id from en))`,
        )
      ).rows as { id: string; title: string; visibility_status: string }[];
      const hide = rows.filter((row) => techSignal(row.title) === "none");
      const published = hide.filter(
        (row) => row.visibility_status === "published",
      ).length;
      console.log(
        `${rows.length} open jobs have no import role; ${hide.length} have no tech word and would be hidden (${published} of them are published now).`,
      );
      console.log(
        "Examples:",
        hide.slice(0, 20).map((row) => row.title),
      );
      if (apply) {
        const batch = `hide_non_tech_${new Date().toISOString().slice(0, 10)}`;
        let done = 0;
        for (let i = 0; i < hide.length; i += 500) {
          const ids = hide.slice(i, i + 500).map((row) => row.id);
          await client.query("begin");
          await client.query(
            "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
            [actor],
          );
          await client.query(
            `insert into public.jobs_visibility_backup(batch, job_id, visibility_status, published_at, hidden_at)
             select $1, id, visibility_status, published_at, hidden_at from public.jobs where id=any($2::uuid[])
             on conflict do nothing`,
            [batch, ids],
          );
          const result = await client.query(
            `update public.jobs set visibility_status='hidden', hidden_at=clock_timestamp()
              where id=any($1::uuid[]) and visibility_status<>'hidden' and last_admin_modified_at is null`,
            [ids],
          );
          await client.query("commit");
          done += result.rowCount ?? 0;
        }
        console.log(
          `Hid ${done} jobs. Batch ${batch}. Undo: --undo ${batch} --actor <email>`,
        );
      }
    }
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
