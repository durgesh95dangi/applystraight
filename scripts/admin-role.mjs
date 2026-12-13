import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";

const args = process.argv.slice(2);
const value = (name) => args[args.indexOf(name) + 1] ?? "";
const userId = args.includes("--user-id") ? value("--user-id") : "";
const email = args.includes("--email")
  ? value("--email").trim().toLowerCase()
  : "";
const role = args.includes("--role") ? value("--role") : "admin";
const confirmEmail = args.includes("--confirm-email")
  ? value("--confirm-email")
  : undefined;
const local = args.includes("--local");
const allowed = new Set([
  "--user-id",
  "--email",
  "--role",
  "--confirm-email",
  "--local",
]);
for (let i = 0; i < args.length; i++) {
  if (!allowed.has(args[i]))
    throw new Error(
      "Unknown argument. Use --user-id UUID --role admin|user [--local] [--confirm-email EMAIL].",
    );
  if (args[i] !== "--local") {
    if (!args[i + 1] || args[i + 1].startsWith("--"))
      throw new Error("Missing argument value.");
    i++;
  }
}
if (
  (userId
    ? !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        userId,
      )
    : !email || email.length > 254) ||
  (confirmEmail !== undefined && !userId) ||
  !["admin", "user"].includes(role)
)
  throw new Error(
    "Inspect with --email EMAIL or --user-id UUID. Assignment requires --user-id UUID --role admin|user --confirm-email EMAIL.",
  );

let config;
if (local) {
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
  config = {
    host: "127.0.0.1",
    port: 55433,
    database: "postgres",
    user: "postgres",
    password: keys.password,
  };
} else {
  config = {
    connectionString: postgresUrlConfiguration(
      process.env,
      "DATABASE_URL",
      "a private operator connection, or pass --local while npm run dev is running",
    ),
  };
}

const pool = new Pool({ ...config, connectionTimeoutMillis: 8000 });
let client;
let completion;
try {
  client = await pool.connect();
  await client.query("begin");
  const { rows } = await client.query(
    `select id, name, email, role, "emailVerified", banned, "banExpires" from directapply_auth."user" where ${userId ? "id" : "email"} = $1 for update`,
    [userId || email],
  );
  const user = rows[0];
  if (!user)
    throw new Error(
      "No existing account matches this user ID in the selected database.",
    );
  // Identity is displayed only in the operator's terminal, never in audit logs.
  console.log(
    JSON.stringify(
      {
        database: local ? "local development" : "DATABASE_URL target",
        account: user,
        requestedRole: role,
      },
      null,
      2,
    ),
  );
  if (confirmEmail === undefined) {
    console.log(
      "Inspection only. Confirm this is your account, then repeat with --confirm-email and the exact displayed email. No changes made.",
    );
  } else {
    if (confirmEmail !== user.email)
      throw new Error(
        "Confirmation email does not match this account. No changes made.",
      );
    if (
      role === "admin" &&
      (!user.emailVerified ||
        (user.banned &&
          (!user.banExpires || new Date(user.banExpires) > new Date())))
    )
      throw new Error(
        "Verify the account and resolve any active ban before assigning administrator access.",
      );
    await client.query(
      'update directapply_auth."user" set role = $1, "updatedAt" = now() where id = $2',
      [role, userId],
    );
    completion =
      user.role === role
        ? "Account already has this role. No role change made."
        : "Role changed. Existing sessions revoked and security audit event recorded. Sign in again.";
  }
  await client.query("commit");
  if (completion) console.log(completion);
} catch {
  if (client) await client.query("rollback").catch(() => {});
  console.error(
    "Account role operation failed. Check the user ID, confirmation email, verification status and operator database permissions. Inspect the account before retrying.",
  );
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
