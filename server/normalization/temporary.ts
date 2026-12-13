import { createHash, randomUUID } from "node:crypto";
import type { ExtractedJob } from "../ats/extraction/types.ts";
import type { ExtractionSummary } from "../../src/shared/extraction.ts";
import { NormalizationError } from "../../src/shared/normalization.ts";
type Entry = {
  scope: string;
  actor: string;
  board: string;
  version: number;
  expires: number;
  jobs: ExtractedJob[];
  summary: ExtractionSummary;
  bytes: number;
  normalizedVersion?: string;
};
const entries = new Map<string, Entry>();
const MAX_ENTRY = 1024 * 1024,
  MAX_TOTAL = 8 * 1024 * 1024;
function prune(now: number) {
  for (const [key, entry] of entries)
    if (entry.expires <= now) entries.delete(key);
}
export function temporaryExtractions(secret: string) {
  const scope = createHash("sha256")
    .update("directapply:normalization-preview:" + secret)
    .digest("hex");
  return {
    save(
      actor: string,
      board: string,
      version: number,
      result: ExtractionSummary & { jobs: ExtractedJob[] },
      maxRows: number,
    ) {
      const now = Date.now();
      prune(now);
      const jobs: ExtractedJob[] = [];
      let bytes = 0;
      for (const job of result.jobs.slice(0, Math.min(maxRows, 100))) {
        const size = Buffer.byteLength(JSON.stringify(job));
        if (bytes + size > MAX_ENTRY) break;
        jobs.push(job);
        bytes += size;
      }
      let total = [...entries.values()].reduce(
        (sum, entry) => sum + entry.bytes,
        0,
      );
      while (entries.size >= 8 || total + bytes > MAX_TOTAL) {
        const first = entries.keys().next().value;
        if (!first) break;
        total -= entries.get(first)!.bytes;
        entries.delete(first);
      }
      const { jobs: ignored, ...summary } = result;
      void ignored;
      const id = randomUUID();
      entries.set(id, {
        scope,
        actor,
        board,
        version,
        jobs,
        summary,
        expires: now + 300000,
        bytes,
      });
      return {
        normalization_preview_id: id,
        normalization_available: jobs.length,
        normalization_expires_at: new Date(now + 300000).toISOString(),
      };
    },
    read(id: string, actor: string) {
      prune(Date.now());
      const entry = entries.get(id);
      if (!entry || entry.scope !== scope || entry.actor !== actor)
        throw new NormalizationError(
          410,
          "PREVIEW_EXPIRED",
          "This temporary source preview expired or is unavailable on this server. Fetch the board again.",
        );
      return entry;
    },
  };
}
