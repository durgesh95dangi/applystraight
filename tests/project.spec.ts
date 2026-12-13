import { test, expect } from "@playwright/test";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

test("project configuration and environment files preserve server-only secrets", async () => {
  const packageJson = JSON.parse(await readFile("package.json", "utf8"));
  const tsconfig = JSON.parse(await readFile("tsconfig.json", "utf8"));
  expect(packageJson.dependencies["better-auth"]).toBeTruthy();
  expect(packageJson.dependencies.pg).toBeTruthy();
  expect(packageJson.dependencies.kysely).toBeTruthy();
  expect(tsconfig.compilerOptions.strict).toBe(true);
  expect(tsconfig.compilerOptions.noEmit).toBe(true);
  const example = await readFile(".env.example", "utf8");
  for (const name of [
    "DATABASE_URL",
    "BETTER_AUTH_URL",
    "BETTER_AUTH_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
  ])
    expect(example).toMatch(new RegExp(`^${name}=YOUR_`, "m"));
  const ignored = await execute("git", [
    "check-ignore",
    ".env",
    ".env.local",
    ".env.production.local",
    ".dev.vars",
    "node_modules",
    "dist",
    "test-results",
    ".local-checks",
  ]);
  expect(ignored.stdout.trim().split(/\r?\n/)).toHaveLength(8);
  const files = (await readdir(".")).filter(
    (name) => name.startsWith(".env.") && name !== ".env.example",
  );
  for (const file of files) {
    const content = await readFile(file, "utf8");
    const keys = [...content.matchAll(/^\s*([A-Z0-9_]+)\s*=/gm)].map(
      (match) => match[1],
    );
    // Assertions report key names/booleans, never credential values.
    expect(
      keys.some(
        (key) =>
          key.startsWith("VITE_") &&
          /SECRET|PASSWORD|SERVICE_ROLE|DATABASE_URL/.test(key),
      ),
    ).toBe(false);
  }
});

test("production browser bundles exclude private configuration and defer admin modules", async () => {
  // An isolated build keeps this test independent of an existing dist/ folder
  // and proves that private environment VALUES do not enter browser assets.
  const target = await mkdtemp(join(tmpdir(), "directapply-build-canary-"));
  const canaries = {
    BETTER_AUTH_SECRET: `qa-only-${randomUUID()}`,
    DATABASE_URL: `postgresql://qa:${randomUUID()}@127.0.0.1/unused`,
    RESEND_API_KEY: `re_qa_${randomUUID().replaceAll("-", "")}`,
  };
  await execute(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "build", "--outDir", target],
    { env: { ...process.env, ...canaries } },
  );
  const assets = join(target, "assets");
  const files = await readdir(assets);
  const main = files.find((name) => /^index-.*\.js$/.test(name))!;
  const admin = files.find((name) => /^AdminApp-.*\.js$/.test(name))!;
  expect(main).toBeTruthy();
  expect(admin).toBeTruthy();
  const entry = await readFile(join(assets, main), "utf8");
  const adminCode = await readFile(join(assets, admin), "utf8");
  expect(entry).not.toContain("Administrator session verification");
  expect(adminCode).toContain("Administrator session verification");
  const browserCode = (
    await Promise.all(
      files
        .filter((name) => name.endsWith(".js"))
        .map((name) => readFile(join(assets, name), "utf8")),
    )
  ).join("\n");
  // The upstream browser SDK includes a getter named BETTER_AUTH_SECRET. A
  // public symbol is not a secret value; actual canaries are checked below.
  for (const marker of [
    "DATABASE_URL",
    "RESEND_API_KEY",
    "directapply_role_manager",
    "-----BEGIN PRIVATE KEY-----",
  ])
    expect(browserCode.includes(marker), `private marker ${marker}`).toBe(
      false,
    );
  expect(/["']re_[A-Za-z0-9_]{24,}["']/.test(browserCode)).toBe(false);
  for (const [name, value] of Object.entries(canaries))
    expect(
      browserCode.includes(value),
      `${name} value must remain server-only`,
    ).toBe(false);
});
