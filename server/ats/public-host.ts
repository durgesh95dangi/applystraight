// Fetching from admin-entered hosts (JSON API boards, career page discovery):
// the name must resolve only to public addresses, and the request connects to
// the address that was checked, so a second DNS answer cannot change the target.
import { resolve4 } from "node:dns/promises";
import { request } from "node:https";
import { Readable } from "node:stream";
import ipaddr from "ipaddr.js";

export class PublicHostError extends Error {}

type Resolver = (hostname: string) => Promise<string[]>;
let resolver: Resolver = (hostname) => resolve4(hostname);

/** Tests only: replace DNS resolution. Returns a function that restores it. */
export function setPublicHostResolver(next: Resolver) {
  const previous = resolver;
  resolver = next;
  return () => {
    resolver = previous;
  };
}

/** True when the hostname is a name, not an IP literal or a local name. */
export function isPublicHostname(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return (
    !!host &&
    !ipaddr.isValid(host) &&
    host !== "localhost" &&
    !host.endsWith(".localhost") &&
    !host.endsWith(".local") &&
    !host.endsWith(".internal") &&
    host.includes(".")
  );
}

/**
 * Resolves the hostname and rejects it unless every address is public unicast:
 * no private, loopback, link-local, carrier-grade NAT, multicast, reserved,
 * broadcast or unspecified addresses.
 */
export async function resolvePublicAddresses(hostname: string) {
  if (!isPublicHostname(hostname))
    throw new PublicHostError("The host must be a public domain name.");
  let addresses: string[];
  try {
    addresses = await resolver(hostname);
  } catch {
    throw new PublicHostError("The host name could not be resolved.");
  }
  if (
    !addresses.length ||
    addresses.some((ip) => {
      if (!ipaddr.isValid(ip)) return true;
      const parsed = ipaddr.process(ip);
      return parsed.range() !== "unicast";
    })
  )
    throw new PublicHostError("The host must use a public address.");
  return addresses;
}

/**
 * A fetch that connects to `address` with TLS for the original host name
 * (certificate checked against the name). Redirects are never followed.
 */
export function pinnedFetch(address: string) {
  return (target: string, init: RequestInit = {}) =>
    new Promise<Response>((resolve, reject) => {
      const url = new URL(target);
      const headers: Record<string, string> = { Host: url.hostname };
      new Headers(init.headers).forEach((value, key) => {
        headers[key] = value;
      });
      const req = request(
        {
          protocol: "https:",
          hostname: address,
          servername: url.hostname,
          port: 443,
          method: init.method ?? "GET",
          path: url.pathname + url.search,
          headers,
          agent: false,
          signal: init.signal ?? undefined,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers))
            if (value !== undefined)
              responseHeaders.set(
                key,
                Array.isArray(value) ? value.join(", ") : value,
              );
          const empty = [101, 204, 205, 304].includes(status);
          if (empty) res.resume();
          try {
            resolve(
              new Response(
                empty
                  ? null
                  : (Readable.toWeb(res) as unknown as ReadableStream),
                { status, headers: responseHeaders },
              ),
            );
          } catch (error) {
            res.destroy();
            reject(error);
          }
        },
      );
      req.on("error", reject);
      if (typeof init.body === "string") req.write(init.body);
      req.end();
    });
}
