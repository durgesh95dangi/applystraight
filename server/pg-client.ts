import type { Pool, PoolClient } from "pg";

/** Guards a checked-out PoolClient while outside pool idle error listeners. */
export function guardCheckedOutClient(client: PoolClient) {
  let connectionError: Error | null = null;
  const onError = (error: Error) => {
    connectionError ??= error;
  };
  client.on("error", onError);
  return {
    get error() {
      return connectionError;
    },
    assertHealthy() {
      if (connectionError) throw connectionError;
    },
    async release(rollbackOpenTransaction = false) {
      if (rollbackOpenTransaction && !connectionError) {
        await client.query("rollback").catch(() => {});
      }
      client.removeListener("error", onError);
      client.release(Boolean(connectionError));
    },
  };
}

export async function connectGuarded(pool: Pool) {
  const client = await pool.connect();
  return { client, guard: guardCheckedOutClient(client) };
}
