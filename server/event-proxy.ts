/*
 * Passes PostHog events from our own address on to PostHog, so ad blockers
 * don't stop them. Docs: PROJECT_KNOWLEDGE/ANALYTICS-POSTHOG.md
 *
 * PostHog counts people with a daily code made from the IP address and browser
 * name, so both are passed on. Cookies and every other header stay here: the
 * sign-in cookie must never reach PostHog.
 */
export const EVENT_PROXY_PATH = "/api/s";
/** The project lives in PostHog US Cloud. */
export const POSTHOG_HOST = "https://us.i.posthog.com";

// Only the addresses events are sent to: this is not an open proxy.
const ENDPOINTS = new Set(["/e", "/i/v0/e"]);
const MAX_BODY = 1024 * 1024;
const PER_MINUTE = 600;

/** `host` is null where nothing may be sent (tests): events are dropped. */
export function createEventProxy(
  host: string | null,
  send: typeof fetch = fetch,
) {
  let minute = 0;
  const perAddress = new Map<string, number>();

  return async (request: Request, path: string): Promise<Response> => {
    const endpoint = path.slice(EVENT_PROXY_PATH.length);
    if (!ENDPOINTS.has(endpoint)) return new Response(null, { status: 404 });
    if (request.method !== "POST")
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    if (!host) return new Response(null, { status: 204 });

    const ip = request.headers.get("cf-connecting-ip")?.trim() ?? "";
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) {
      minute = now;
      perAddress.clear();
    }
    const count = (perAddress.get(ip) ?? 0) + 1;
    perAddress.set(ip, count);
    if (count > PER_MINUTE) return new Response(null, { status: 429 });

    if (Number(request.headers.get("content-length")) > MAX_BODY)
      return new Response(null, { status: 413 });
    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY) return new Response(null, { status: 413 });

    const headers = new Headers();
    for (const name of ["content-type", "user-agent"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (ip) {
      headers.set("x-forwarded-for", ip);
      headers.set("x-real-ip", ip);
    }
    try {
      const answer = await send(
        `${host}${endpoint}/${new URL(request.url).search}`,
        { method: "POST", headers, body, signal: AbortSignal.timeout(10_000) },
      );
      return new Response(await answer.text(), {
        status: answer.status,
        headers: {
          "Content-Type":
            answer.headers.get("content-type") ?? "application/json",
        },
      });
    } catch {
      // PostHog can't be reached: the browser tries again later.
      return new Response(null, { status: 502 });
    }
  };
}
