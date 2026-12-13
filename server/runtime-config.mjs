import { readFileSync } from "node:fs";

export function environmentValue(env, name) {
  if (env[name] && env[name + "_FILE"])
    throw new Error(`Set either ${name} or ${name}_FILE, not both.`);
  return env[name + "_FILE"]
    ? readFileSync(env[name + "_FILE"], "utf8").trim()
    : env[name];
}

export function boundedInteger(env, name, fallback, min, max) {
  const value = Number(env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error(`${name} must be an integer from ${min} to ${max}.`);
  return value;
}

export function postgresUrlConfiguration(
  env,
  name = "DATABASE_URL",
  guidance = "a private environment or secret file",
) {
  const url = environmentValue(env, name);
  if (!url || /^(?:YOUR_|CHANGE_ME|REPLACE_)/i.test(url)) {
    throw new Error(`Configure ${name} using ${guidance}.`);
  }
  let database;
  try {
    database = new URL(url);
  } catch {
    throw new Error(`${name} must be a PostgreSQL connection URL.`);
  }
  if (!["postgres:", "postgresql:"].includes(database.protocol)) {
    throw new Error(`${name} must use PostgreSQL.`);
  }
  return url;
}

export function webConfiguration(env) {
  const values = {};
  values.DATABASE_URL = postgresUrlConfiguration(
    env,
    "DATABASE_URL",
    "a private environment or secret file",
  );
  for (const name of [
    "BETTER_AUTH_URL",
    "BETTER_AUTH_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
  ]) {
    values[name] = environmentValue(env, name);
    if (!values[name] || /^(?:YOUR_|CHANGE_ME|REPLACE_)/i.test(values[name]))
      throw new Error(
        `Configure ${name} using a private environment or secret file.`,
      );
  }
  let origin;
  try {
    origin = new URL(values.BETTER_AUTH_URL);
  } catch {
    throw new Error("BETTER_AUTH_URL must be an absolute application URL.");
  }
  if (
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/"
  )
    throw new Error(
      "BETTER_AUTH_URL must contain only the application origin.",
    );
  const testHttp =
    env.NODE_ENV === "test" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (
    origin.protocol !== "https:" &&
    !(origin.protocol === "http:" && testHttp)
  )
    throw new Error(
      "BETTER_AUTH_URL requires HTTPS outside loopback test mode.",
    );
  if (values.BETTER_AUTH_SECRET.length < 32)
    throw new Error(
      "BETTER_AUTH_SECRET must contain at least 32 random characters.",
    );
  if (env.TRUST_PROXY_HOST && !/^[a-z\d.-]+$/i.test(env.TRUST_PROXY_HOST))
    throw new Error(
      "TRUST_PROXY_HOST must be a private reverse-proxy hostname.",
    );
  if (
    !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(values.EMAIL_FROM) &&
    !/^[^<>\r\n]+ <[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>$/.test(values.EMAIL_FROM)
  )
    throw new Error("EMAIL_FROM must contain a verified sender address.");
  return {
    ...values,
    origin: origin.origin,
    host: env.HOST ?? "127.0.0.1",
    proxyHost: env.TRUST_PROXY_HOST,
    port: boundedInteger(env, "PORT", 3000, 1024, 65535),
    poolMax: boundedInteger(env, "WEB_DB_POOL_MAX", 10, 1, 50),
    maxBody: boundedInteger(
      env,
      "WEB_MAX_BODY_BYTES",
      8388608,
      131072,
      16777216,
    ),
    shutdownSeconds: boundedInteger(env, "WEB_SHUTDOWN_SECONDS", 30, 1, 120),
  };
}

export function operationalLog(service, event, fields = {}, level = "info") {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service,
      event,
      ...fields,
    }),
  );
}
