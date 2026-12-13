import { pathToFileURL } from "node:url";
import pg from "pg";
import {
  environmentValue,
  postgresUrlConfiguration,
} from "../server/runtime-config.mjs";

// Run with the migration owner after db:migrate. These are login roles;
// migrations own the separate NOLOGIN privilege groups.
export async function provisionRuntimeLogins(pool, passwords) {
  const logins = [
    ["directapply_web", "directapply_server", passwords.web],
    ["directapply_sync", "directapply_worker", passwords.worker],
  ];
  for (const [, , password] of logins)
    if (typeof password !== "string" || password.length < 32)
      throw new Error(
        "Each runtime password must contain at least 32 characters.",
      );
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(726431902)");
    for (const [login, group, password] of logins) {
      const { rows } = await client.query(
        `select r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolreplication,
                r.rolbypassrls,
                exists(select 1 from pg_auth_members m
                       join pg_roles g on g.oid=m.roleid
                       where m.member=r.oid and (g.rolname<>$2 or m.admin_option)) as unexpected_grants
         from pg_roles r where r.rolname=$1`,
        [login, group],
      );
      const role = rows[0];
      if (role && Object.values(role).some(Boolean))
        throw new Error(`Refusing to reuse privileged runtime login ${login}.`);
      // Identifiers are fixed above; escapeLiteral handles operator passwords.
      // Replays verify existing logins without silently rotating credentials.
      if (!role)
        await client.query(
          `create role ${login} login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password ${pg.escapeLiteral(password)}`,
        );
      await client.query(`grant ${group} to ${login}`);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  let pool;
  try {
    const url = postgresUrlConfiguration(
      process.env,
      "DATABASE_URL",
      "the owner connection",
    );
    pool = new pg.Pool({ connectionString: url });
    await provisionRuntimeLogins(pool, {
      web: environmentValue(process.env, "DIRECTAPPLY_WEB_PASSWORD"),
      worker: environmentValue(process.env, "DIRECTAPPLY_WORKER_PASSWORD"),
    });
    console.log(
      "Runtime logins verified: directapply_web and directapply_sync. Existing passwords preserved.",
    );
  } catch {
    // Driver errors may contain private connection details or SQL literals.
    console.error(
      "Runtime login provisioning failed. Verify the owner connection, migrated database and private passwords; existing elevated logins must be reviewed separately.",
    );
    process.exitCode = 1;
  } finally {
    await pool?.end();
  }
}
