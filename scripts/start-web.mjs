import { startWebRuntime } from "../server/web-runtime.mjs";
import { operationalLog } from "../server/runtime-config.mjs";

try {
  const runtime = await startWebRuntime();
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(
      signal,
      () =>
        void runtime.close().catch(() => {
          process.exitCode = 1;
        }),
    );
} catch (error) {
  // Startup validation messages identify names/configuration, never credential values.
  operationalLog(
    "web",
    "startup.failed",
    {
      code: "STARTUP_FAILED",
      message:
        error instanceof Error &&
        /^(Configure |Set either |BETTER_AUTH_|EMAIL_FROM |DATABASE_URL must |PORT must |WEB_)/.test(
          error.message,
        )
          ? error.message
          : "Verify private runtime configuration, database connectivity and built assets.",
    },
    "error",
  );
  process.exitCode = 1;
}
