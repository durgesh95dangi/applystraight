import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { Pool } from "pg";
import { chromium } from "@playwright/test";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
if (!process.argv.includes("--approved-admin"))
  throw Error(
    "Requires user approval to provision the isolated QA administrator.",
  );
const clean = process.argv.includes("--clean");
const environmentFile = clean
  ? ".local-checks/final-admin/clean-environment.json"
  : ".local-checks/final-admin/environment.json";
const env = JSON.parse(await readFile(environmentFile, "utf8"));
if (env.database_port !== 55447) throw Error("QA database guard");
const root = env.root,
  origin = env.base_url,
  keys = JSON.parse(await readFile(join(root, "local-keys.json"), "utf8"));
const db = new Pool({
  host: "127.0.0.1",
  port: 55447,
  user: "postgres",
  database: clean ? "final_admin_clean" : "postgres",
  password: keys.password,
});
let credentials;
try {
  credentials = JSON.parse(
    await readFile(join(root, "qa-credentials.json"), "utf8"),
  );
} catch {
  credentials = {
    email: "final.qa@directapply.test",
    password: "QA!" + randomBytes(24).toString("base64url"),
  };
  await writeFile(
    join(root, "qa-credentials.json"),
    JSON.stringify(credentials),
    { mode: 0o600 },
  );
}
const browser = await chromium.launch(),
  context = await browser.newContext({ baseURL: origin }),
  page = await context.newPage();
try {
  let user = (
    await db.query(
      'select id,email,role,"emailVerified" from directapply_auth."user" where email=$1',
      [credentials.email],
    )
  ).rows[0];
  if (!user) {
    const response = await context.request.post(
      origin + "/api/auth/sign-up/email",
      {
        headers: { origin },
        data: { name: "Final QA Administrator", ...credentials },
      },
    );
    if (!response.ok()) throw Error("QA signup failed " + response.status());
    user = (await response.json()).user;
  }
  if (!user.emailVerified) {
    await context.request.post(origin + "/api/auth/send-verification-email", {
      headers: { origin },
      data: { email: credentials.email, callbackURL: origin + "/account" },
    });
    await page.goto(
      clean ? "http://127.0.0.1:8028/" : "http://127.0.0.1:8027/",
    );
    const link = page
      .locator("article")
      .filter({ hasText: credentials.email })
      .getByRole("link", { name: "Open email link" })
      .first();
    const href = await link.getAttribute("href");
    if (!href) throw Error("QA verification link missing");
    await page.goto(href);
    await page
      .getByRole("button", { name: "Verify email and continue", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Email verified" })
      .waitFor();
    const verified = (
      await db.query(
        'select "emailVerified" verified from directapply_auth."user" where id=$1',
        [user.id],
      )
    ).rows[0].verified;
    if (!verified) throw Error("QA email verification did not complete");
  }
  const url = new URL("postgresql://127.0.0.1:55447/postgres");
  url.username = "postgres";
  url.password = keys.password;
  if (clean) url.pathname = "/final_admin_clean";
  await promisify(execFile)(
    process.execPath,
    [
      "scripts/admin-role.mjs",
      "--user-id",
      user.id,
      "--role",
      "admin",
      "--confirm-email",
      credentials.email,
    ],
    { env: { ...process.env, DATABASE_URL: url.href } },
  );
  let workerKeys;
  try {
    workerKeys = JSON.parse(
      await readFile(join(root, "worker-keys.json"), "utf8"),
    );
  } catch {
    workerKeys = { password: randomBytes(32).toString("hex") };
    await writeFile(
      join(root, "worker-keys.json"),
      JSON.stringify(workerKeys),
      { mode: 0o600 },
    );
  }
  if (
    !(
      await db.query(
        "select 1 from pg_roles where rolname='final_admin_qa_worker'",
      )
    ).rowCount
  )
    await db.query(
      "create role final_admin_qa_worker login nosuperuser nocreatedb nocreaterole password '" +
        workerKeys.password +
        "'",
    );
  await db.query("grant directapply_worker to final_admin_qa_worker");
  const child = spawn(
    process.execPath,
    ["--experimental-strip-types", "scripts/qa-live-worker.mjs"],
    {
      env: {
        ...process.env,
        DIRECTAPPLY_FINAL_QA_ROOT: root,
        DIRECTAPPLY_FINAL_QA_CLEAN: clean ? "1" : "0",
      },
      windowsHide: true,
      detached: true,
      stdio: "ignore",
    },
  );
  child.unref();
  env.worker_pid = child.pid;
  await writeFile(environmentFile, JSON.stringify(env, null, 2));
  console.log(
    JSON.stringify({
      admin_email: credentials.email,
      admin_login: origin + "/admin/login",
      isolated: true,
      worker_pid: child.pid,
      password: "kept only in private local environment",
    }),
  );
} finally {
  await browser.close();
  await db.end();
}
