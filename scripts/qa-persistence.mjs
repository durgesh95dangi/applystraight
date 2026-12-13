import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { createApi } from "../server/auth.ts";
import { migrate } from "./migrate.mjs";

// Entire cluster is disposable; no environment/hosted connection strings are read.
const root = await mkdtemp(join(tmpdir(), "directapply-qa-restart-"));
const password = randomBytes(32).toString("hex"),
  secret = randomBytes(32).toString("hex");
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: 55436,
  user: "postgres",
  password,
  persistent: true,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
const config = {
  host: "127.0.0.1",
  port: 55436,
  user: "postgres",
  password,
  database: "postgres",
};
let owner, runtime;
const origin = "http://127.0.0.1:5199";
function request(path, data, cookie) {
  return new Request(origin + path, {
    method: data ? "POST" : "GET",
    headers: {
      origin,
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
}
try {
  await db.initialise();
  await db.start();
  owner = new Pool(config);
  await migrate(owner);
  runtime = new Pool({ ...config, options: "-c role=directapply_server" });
  let api = createApi(runtime, origin, secret, async () => {});
  const credentials = {
    name: "Restart QA",
    email: randomUUID() + "@example.test",
    password: randomUUID() + "Aa1!",
  };
  const signup = await api(request("/api/auth/sign-up/email", credentials));
  assert.equal(signup.status, 200);
  const { user } = await signup.json();
  await owner.query(
    'update directapply_auth."user" set role=\'admin\',"emailVerified"=true where id=$1',
    [user.id],
  );
  const login = await api(request("/api/auth/sign-in/email", credentials));
  assert.equal(login.status, 200);
  const cookie = login.headers
    .getSetCookie()
    .map((part) => part.split(";")[0])
    .join("; ");
  const created = await api(
    request(
      "/api/admin/companies",
      { name: "Persistent QA", website_url: "https://restart-qa.example.com" },
      cookie,
    ),
  );
  assert.equal(created.status, 201);
  const company = await created.json();
  const boardResponse = await api(
    request(
      "/api/admin/boards",
      {
        company_id: company.id,
        board_name: "Persistent board",
        provider: "greenhouse",
        board_identifier: "restart-qa",
        api_region: "global",
        board_url: "",
        is_enabled: true,
      },
      cookie,
    ),
  );
  assert.equal(boardResponse.status, 201);
  const board = await boardResponse.json();
  const before = await owner.query(
    'select (select count(*)::int from directapply_auth."user") users,(select count(*)::int from public.profiles) profiles,(select count(*)::int from directapply_auth.session) sessions',
  );
  await runtime.end();
  runtime = undefined;
  await owner.end();
  owner = undefined;
  await db.stop();
  await db.start();
  owner = new Pool(config);
  await migrate(owner);
  await migrate(owner);
  runtime = new Pool({ ...config, options: "-c role=directapply_server" });
  api = createApi(runtime, origin, secret, async () => {});
  const retained = await api(
    request("/api/admin/companies/" + company.id, undefined, cookie),
  );
  assert.equal(retained.status, 200);
  assert.deepEqual(await retained.json(), company);
  const retainedBoard = await api(
    request("/api/admin/boards/" + board.id, undefined, cookie),
  );
  assert.equal(retainedBoard.status, 200);
  assert.deepEqual(await retainedBoard.json(), board);
  const after = await owner.query(
    'select (select count(*)::int from directapply_auth."user") users,(select count(*)::int from public.profiles) profiles,(select count(*)::int from directapply_auth.session) sessions',
  );
  assert.deepEqual(before.rows, after.rows);
  const result = {
    timestamp: new Date().toISOString(),
    status: "passed",
    database_restarted: true,
    application_api_recreated: true,
    company_preserved: true,
    board_relationship_preserved: true,
    existing_session_accepted: true,
    migration_replay_preserved_auth_counts: after.rows[0],
  };
  await mkdir(".local-checks/phase-4-6", { recursive: true });
  await writeFile(
    ".local-checks/phase-4-6/persistence.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await runtime?.end();
  await owner?.end();
  await db.stop();
  const target = resolve(root),
    parent = resolve(tmpdir()) + sep;
  if (
    !target.startsWith(parent) ||
    !target.slice(parent.length).startsWith("directapply-qa-restart-")
  )
    throw new Error("Unexpected cleanup directory");
  await rm(target, { recursive: true, force: true });
}
