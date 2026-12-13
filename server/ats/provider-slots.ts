import type { Pool } from "pg";
import { connectGuarded } from "../pg-client.ts";
// Shared database slots cover automated sync and bulk verification, across processes.
export async function withProviderSlot<T>(
  pool: Pool,
  provider: string,
  limit: number,
  operation: () => Promise<T>,
) {
  const { client, guard } = await connectGuarded(pool);
  let open = false;
  try {
    await client.query("begin");
    open = true;
    let locked = false;
    for (let slot = 0; slot < limit; slot++) {
      if (
        (
          await client.query(
            "select pg_try_advisory_xact_lock(681430160,((hashtext($1)&134217727)*16)+$2) locked",
            [provider, slot],
          )
        ).rows[0].locked
      ) {
        locked = true;
        break;
      }
    }
    if (!locked) throw new Error("PROVIDER_BUSY");
    const value = await operation();
    guard.assertHealthy();
    await client.query("commit");
    open = false;
    return value;
  } finally {
    await guard.release(open);
  }
}
