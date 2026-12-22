import { request } from "node:https";
import { Parser } from "htmlparser2";
import ipaddr from "ipaddr.js";
import { resolvePublicAddresses } from "./public-host.ts";
import {
  AtsError,
  detectBoard,
  type Detection,
  type Provider,
} from "../../src/shared/ats.ts";

type Found = Extract<Detection, { status: "supported" }>;
type Inspection = {
  boards: Found[];
  format: "HTML" | "JSON";
  jobPosting: boolean;
};

export function inspectCareerContent(
  body: string,
  type: string,
  page: URL,
  provider: Provider,
): Inspection {
  const boards = new Map<string, Found>();
  let jobPosting = false;
  function link(value: string) {
    let url: URL;
    try {
      url = new URL(value, page);
    } catch {
      return;
    }
    if (
      (url.hostname === "boards.greenhouse.io" ||
        url.hostname === "job-boards.greenhouse.io") &&
      /^\/embed\/job_board(?:\/js)?\/?$/.test(url.pathname) &&
      url.searchParams.has("for")
    )
      url = new URL(
        "/" + encodeURIComponent(url.searchParams.get("for")!),
        "https://job-boards.greenhouse.io",
      );
    const hit = detectBoard(url.href);
    if (hit.status === "supported" && hit.config.provider === provider)
      boards.set(hit.api_url, hit);
  }
  function json(value: string) {
    let root: unknown;
    try {
      root = JSON.parse(value);
    } catch {
      return;
    }
    const queue = [root];
    for (let n = 0; queue.length && n < 30000; n++) {
      const item = queue.pop();
      if (!item || typeof item !== "object") continue;
      for (const [key, v] of Object.entries(item)) {
        if (
          key === "@type" &&
          (v === "JobPosting" || (Array.isArray(v) && v.includes("JobPosting")))
        )
          jobPosting = true;
        if (
          typeof v === "string" &&
          /^(?:url|jobUrl|hostedUrl|absolute_url|applyUrl)$/i.test(key)
        )
          link(v);
        if (v && typeof v === "object") queue.push(v);
      }
    }
  }
  const format = /json/i.test(type) ? "JSON" : "HTML";
  if (format === "JSON") json(body);
  else {
    let ld: string | null = null;
    const parser = new Parser({
      onopentag(tag, attrs) {
        if (tag === "a" && attrs.href) link(attrs.href);
        if ((tag === "iframe" || tag === "script") && attrs.src)
          link(attrs.src);
        if (
          tag === "script" &&
          attrs.type?.toLowerCase() === "application/ld+json"
        )
          ld = "";
      },
      ontext(text) {
        if (ld !== null) ld += text;
      },
      onclosetag(tag) {
        if (tag === "script" && ld !== null) {
          json(ld);
          ld = null;
        }
      },
    });
    parser.end(body);
  }
  return { boards: [...boards.values()], format, jobPosting };
}

async function publicPage(url: URL, signal: AbortSignal) {
  // Shared with JSON API boards: public unicast addresses only, then pinned.
  const addresses = await resolvePublicAddresses(url.hostname).catch(() => {
    throw new Error("The career page must use a public address.");
  });
  signal.throwIfAborted();
  return new Promise<{ body: string; type: string; location?: string }>(
    (resolve, reject) => {
      const req = request(
        {
          protocol: "https:",
          hostname: addresses[0],
          servername: url.hostname,
          port: 443,
          path: url.pathname + url.search,
          headers: {
            Host: url.hostname,
            Accept: "text/html, application/json",
          },
          agent: false,
          signal,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (
            [301, 302, 303, 307, 308].includes(status) &&
            res.headers.location
          ) {
            resolve({ body: "", type: "", location: res.headers.location });
            res.destroy();
            return;
          }
          const type = res.headers["content-type"] ?? "";
          if (
            status !== 200 ||
            !/text\/html|application\/(?:[\w.+-]*json|xhtml\+xml)/i.test(type)
          ) {
            reject(new Error("Expected a public HTML or JSON response."));
            res.destroy();
            return;
          }
          const chunks: Buffer[] = [];
          let bytes = 0;
          res.on("error", reject);
          res.on("data", (chunk: Buffer) => {
            bytes += chunk.length;
            if (bytes > 3 * 1024 * 1024) {
              req.destroy(
                new Error("Career page exceeds the 3 MB inspection limit."),
              );
              return;
            }
            chunks.push(chunk);
          });
          res.on("end", () =>
            resolve({ type, body: Buffer.concat(chunks).toString("utf8") }),
          );
        },
      );
      req.on("error", reject);
      req.end();
    },
  );
}

export async function inspectEmployerPage(
  raw: string,
  hosts: string[],
  provider: Provider,
) {
  const signal = AbortSignal.timeout(8000);
  try {
    let url = new URL(raw);
    for (let hop = 0; hop < 4; hop++) {
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.port ||
        ipaddr.isValid(url.hostname) ||
        !hosts.some(
          (host) => url.hostname === host || url.hostname.endsWith("." + host),
        )
      )
        throw new Error(
          "Use the selected company’s registered website or careers domain.",
        );
      const page = await publicPage(url, signal);
      if (!page.location)
        return inspectCareerContent(page.body, page.type, url, provider);
      url = new URL(page.location, url);
      const found = detectBoard(url.href);
      if (found.status === "supported" && found.config.provider === provider)
        return { boards: [found], format: "HTML", jobPosting: false };
    }
    throw new Error("Too many career page redirects.");
  } catch (error) {
    throw new AtsError(
      422,
      "DISCOVERY_FAILED",
      error instanceof Error
        ? error.message
        : "Could not inspect this career page.",
    );
  }
}
