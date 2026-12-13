import {
  apiEndpoint,
  leverPageSize,
  providers,
  type BoardConfig,
  type ConnectionResult,
} from "../../src/shared/ats.ts";
import { requestAtsJson, ProviderError, type AtsFetch } from "./http.ts";
export type { AtsFetch } from "./http.ts";

export async function testConnection(
  config: BoardConfig,
  fetcher: AtsFetch = fetch,
  options: { timeoutMs?: number; maxBytes?: number } = {},
): Promise<ConnectionResult> {
  const endpoint = new URL(apiEndpoint(config)),
    start = performance.now();
  let http: number | null = null,
    count: number | null = null,
    failure: ProviderError | null = null;
  try {
    if (config.provider === "lever") {
      endpoint.searchParams.set("skip", "0");
      endpoint.searchParams.set("limit", String(leverPageSize));
    }
    const response = await requestAtsJson(endpoint.href, fetcher, options);
    http = response.http;
    count = providers[config.provider].validateResponse(response.data);
    if (
      count === null ||
      (config.provider === "lever" && count > leverPageSize)
    ) {
      count = null;
      throw new ProviderError("INVALID_RESPONSE", http);
    }
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    failure = error;
    http = error.http;
  }
  return {
    provider: config.provider,
    board_identifier: config.board_identifier,
    status: failure ? "failed" : "connected",
    http_status: http,
    job_count: count,
    response_time_ms: Math.round(performance.now() - start),
    tested_at: new Date().toISOString(),
    error_code: failure?.code ?? null,
    error_message: failure?.message ?? null,
  };
}
