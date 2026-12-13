import { createServer } from "node:http";

const escape = (s) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export async function openMailbox(port) {
  const messages = [];
  const server = createServer((req, res) => {
    // Keep recovery links on loopback, including protection against DNS rebinding.
    if (
      req.method !== "GET" ||
      req.headers.host !== `127.0.0.1:${port}` ||
      req.url !== "/"
    ) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    });
    res.end(
      "<!doctype html><meta charset=utf-8><title>DirectApply local inbox</title><h1>Local test emails</h1>" +
        (messages.length
          ? messages
              .map(
                (m) =>
                  `<article><h2>${escape(m.subject)}</h2><p>${escape(m.to)}</p>${
                    m.code
                      ? `<p>Code: <strong data-code>${escape(m.code)}</strong></p>`
                      : `<a href="${escape(m.url ?? "")}">Open email link</a>`
                  }</article>`,
              )
              .join("")
          : "<p>No messages yet. Submit the signup or password reset form, then refresh this page.</p>"),
    );
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(port, "127.0.0.1", resolve),
  );
  return {
    server,
    send: async (m) => {
      messages.unshift(m);
      if (messages.length > 100) messages.pop();
    },
  };
}
