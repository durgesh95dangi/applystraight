// The "only one administrator" rule, on a throwaway local database.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";

const root = await mkdtemp(join(tmpdir(), "directapply-only-admin-"));
const password = randomBytes(24).toString("hex");
const config = {
  host: "127.0.0.1",
  port: 55464,
  database: "postgres",
  user: "postgres",
  password,
};
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: config.port,
  user: config.user,
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
const refused = { code: "42501" };
let owner, runtime;
let passes = 0;
const passed = (name) => console.log(`ok ${++passes} ${name}`);

try {
  await db.initialise();
  await db.start();
  owner = new Pool(config);
  owner.on("error", () => {});
  await migrate(owner);
  runtime = new Pool({ ...config, options: "-c role=directapply_server" });
  runtime.on("error", () => {});
  const add = async (email, role = "user") =>
    (
      await owner.query(
        `insert into directapply_auth."user"(name, email, "emailVerified", role)
         values ('Test', $1, true, $2) returning id`,
        [email, role],
      )
    ).rows[0].id;
  const setRole = (id, role) =>
    owner.query('update directapply_auth."user" set role=$2 where id=$1', [
      id,
      role,
    ]);
  const admins = async () =>
    (
      await owner.query(
        `select email from directapply_auth."user" where role='admin' order by email`,
      )
    ).rows.map((row) => row.email);

  const old = await add("old@example.test", "admin");
  const boss = await add("boss@example.test");
  const other = await add("other@example.test");
  await setRole(other, "admin");
  await setRole(other, "user");
  passed("without a configured email nothing changes");

  await owner.query(
    "insert into directapply_auth.only_admin(email) values ('boss@example.test')",
  );
  await setRole(boss, "admin");
  await setRole(old, "user");
  assert.deepEqual(await admins(), ["boss@example.test"]);
  passed("the configured email becomes the admin and the old one is removed");

  await assert.rejects(setRole(other, "admin"), refused);
  await assert.rejects(setRole(old, "admin"), refused);
  await assert.rejects(add("new@example.test", "admin"), refused);
  assert.deepEqual(await admins(), ["boss@example.test"]);
  passed("nobody else can become an admin, not even through the owner login");

  await assert.rejects(
    owner.query(
      `update directapply_auth."user" set email='moved@example.test' where id=$1`,
      [boss],
    ),
    refused,
  );
  passed("the admin account can't be moved to another email");

  await assert.rejects(setRole(boss, "user"), { code: "23514" });
  passed("the only admin can't be removed by mistake");

  for (const sql of [
    "select * from directapply_auth.only_admin",
    "update directapply_auth.only_admin set email='other@example.test'",
    "delete from directapply_auth.only_admin",
  ])
    await assert.rejects(runtime.query(sql), refused);
  await assert.rejects(
    owner.query(
      "insert into directapply_auth.only_admin(only_row, email) values (true, 'other@example.test')",
    ),
    { code: "23505" },
  );
  passed("the website can't read or change the rule, and it holds one email");

  await runtime.query(
    `update directapply_auth."user" set name='Renamed' where id = any($1)`,
    [[boss, other]],
  );
  await runtime.query(
    `insert into directapply_auth."user"(name, email) values ('Customer', 'customer@example.test')`,
  );
  passed("customers and the admin's other details work as before");
  console.log(`${passes} of ${passes} checks passed.`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await runtime?.end();
  await owner?.end();
  await db.stop().catch(() => {});
  await rm(root, { recursive: true, force: true });
}
