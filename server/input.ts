import { CompanyError } from "../src/shared/companies.ts";
export async function readJson(request: Request) {
  if (Number(request.headers.get("content-length")) > 131072)
    throw new CompanyError(
      413,
      "INPUT_TOO_LARGE",
      "Company data is too large.",
    );
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new CompanyError(415, "INVALID_CONTENT_TYPE", "Submit JSON data.");
  const reader = request.body?.getReader();
  if (!reader)
    throw new CompanyError(400, "INVALID_INPUT", "Submit company data.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 131072) {
        throw new CompanyError(
          413,
          "INPUT_TOO_LARGE",
          "Company data is too large.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new CompanyError(400, "INVALID_JSON", "Submit valid JSON data.");
  }
}
