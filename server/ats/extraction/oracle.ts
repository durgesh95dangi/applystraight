import {
  oracleHost,
  oracleBoardPath,
  oraclePage,
  oracleSearchPath,
} from "../../../src/shared/oracle-careers.ts";
import { publicationTimestamp } from "../../normalization/values.ts";
import { ProviderError } from "../http.ts";
import { baseJob, object, string, token } from "./mapping.ts";
import type { ExtractionAdapter } from "./types.ts";
export const oracle: ExtractionAdapter = {
  identity: (r) => (object(r) ? token(r.Id) : null),
  readEnvelope(value, http) {
    const page = oraclePage(value);
    if (!page) throw new ProviderError("INVALID_RESPONSE", http);
    return { records: page.rows, warnings: [] };
  },
  nextPage(value, current) {
    const page = oraclePage(value)!;
    const offset = Number(
      /,offset=(\d+),/.exec(current.searchParams.get("finder") ?? "")?.[1],
    );
    if (
      !Number.isSafeInteger(offset) ||
      page.rows.length !== Math.min(200, Math.max(0, page.total - offset))
    )
      throw new ProviderError("INVALID_RESPONSE", 200);
    return offset + 200 < page.total
      ? new URL(oracleSearchPath(offset + 200, 200), current).href
      : null;
  },
  map(r, b, at) {
    if (!object(r)) return null;
    const id = token(r.Id),
      title = string(r.Title);
    if (!id || !title) return null;
    const j = baseJob(b, id, title, at, r);
    j.source_job_url = "https://" + oracleHost + oracleBoardPath + "/job/" + id;
    j.source_published_at = publicationTimestamp(r.PostedDate);
    if (j.source_published_at)
      j.source_field_presence!.source_published_at = "present";
    j.location_raw = string(r.PrimaryLocation);
    j.description_text = string(r.ShortDescriptionStr);
    return j;
  },
};
