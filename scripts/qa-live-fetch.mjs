// Test evidence only: real HTTP requests, with response bodies kept outside the repo.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
export function liveQaFetch(root, processKind) {
  return async (input, init) => {
    const endpoint = String(input),
      started = new Date().toISOString(),
      clock = performance.now();
    const response = await fetch(input, init);
    const copy = response.clone();
    const bytes = new Uint8Array(await copy.arrayBuffer());
    const directory = join(root, "source-captures");
    await mkdir(directory, { recursive: true });
    const id = randomUUID();
    await writeFile(join(directory, id + ".body"), bytes, { mode: 0o600 });
    await writeFile(
      join(directory, id + ".json"),
      JSON.stringify({
        id,
        process: processKind,
        endpoint,
        started_at: started,
        completed_at: new Date().toISOString(),
        status: response.status,
        duration_ms: Math.round(performance.now() - clock),
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      }),
      { mode: 0o600 },
    );
    return response;
  };
}
