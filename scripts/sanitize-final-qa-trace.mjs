import { readFile, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { join } from "node:path";
import { yauzl, yazl } from "playwright-core/lib/utilsBundle";
const { root } = JSON.parse(
  await readFile(".local-checks/final-admin/environment.json", "utf8"),
);
const input = join(root, "journey-private-trace.zip"),
  output = "qa/evidence/final-admin/journey-sanitized-trace.zip";
function redact(value, key = "") {
  if (
    /password|secret|token|verification_receipt|normalization_preview_id|cookies|authorization|cookie/i.test(
      key,
    )
  )
    return "[REDACTED]";
  if (Array.isArray(value))
    return value.map((v) =>
      v &&
      typeof v === "object" &&
      typeof v.name === "string" &&
      /cookie|authorization|token|secret/i.test(v.name)
        ? { ...v, value: "[REDACTED]" }
        : redact(v),
    );
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, redact(v, k)]),
    );
  if (typeof value === "string") {
    if (value.startsWith("{") || value.startsWith("[")) {
      try {
        return JSON.stringify(redact(JSON.parse(value)));
      } catch {}
    }
    return value.replace(
      /([?&](?:token|secret|code)=)[^&#\s]+/gi,
      "$1[REDACTED]",
    );
  }
  return value;
}
const source = await new Promise((resolve, reject) =>
  yauzl.open(input, { lazyEntries: true }, (e, v) =>
    e ? reject(e) : resolve(v),
  ),
);
const zip = new yazl.ZipFile();
const stream = createWriteStream(output);
zip.outputStream.pipe(stream);
let entries = 0;
await new Promise((resolve, reject) => {
  source.on("error", reject);
  source.on("entry", (entry) => {
    if (entry.fileName.endsWith("/")) return source.readEntry();
    source.openReadStream(entry, (error, s) => {
      if (error) return reject(error);
      const chunks = [];
      s.on("data", (x) => chunks.push(x));
      s.on("end", () => {
        let body = Buffer.concat(chunks);
        const text = body.toString("utf8");
        try {
          if (
            entry.fileName.endsWith(".trace") ||
            entry.fileName.endsWith(".network")
          )
            body = Buffer.from(
              text
                .split("\n")
                .map((line) =>
                  line ? JSON.stringify(redact(JSON.parse(line))) : "",
                )
                .join("\n"),
            );
          else if (/^[\s]*[\[{]/.test(text))
            body = Buffer.from(JSON.stringify(redact(JSON.parse(text))));
        } catch {}
        zip.addBuffer(body, entry.fileName);
        entries++;
        source.readEntry();
      });
      s.on("error", reject);
    });
  });
  source.on("end", resolve);
  source.readEntry();
});
zip.end();
await new Promise((resolve, reject) => {
  stream.on("close", resolve);
  stream.on("error", reject);
});
await writeFile(
  "qa/evidence/final-admin/trace-sanitization.json",
  JSON.stringify(
    {
      input: "private environment only",
      output,
      entries,
      redacted:
        "Authentication headers, cookies, secret/token fields and token query parameters",
      raw_trace_shared: false,
    },
    null,
    2,
  ),
);
console.log(JSON.stringify({ output, entries }));
