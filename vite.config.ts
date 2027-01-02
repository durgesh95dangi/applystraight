import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { homeGate } from "./server/home-gate.ts";

/**
 * The ApplyStraight homepage lives in marketing-site/ (plain HTML/CSS/JS).
 * Dev: served under /home/, and "/" is gated (signed in -> /explore,
 * guest -> homepage). Build: copied to dist/home/ for the Node and
 * Cloudflare runtimes, which apply the same gate (server/home-gate.ts).
 */
const homeDir = fileURLToPath(new URL("./marketing-site", import.meta.url));
const homeFiles = ["index.html", "styles.css", "pages.css", "app.js"];
/** Page views for the pages without the app; a fixed name, as they are not built. */
const SITE_SCRIPT = "/site.js";
const homeTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

function marketingHome(): Plugin {
  return {
    name: "applystraight-home",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname === SITE_SCRIPT) {
          req.url = "/src/site-analytics.ts";
          return next();
        }
        const decision = homeGate(
          new Request(url, {
            method: req.method,
            headers: { cookie: String(req.headers.cookie ?? "") },
          }),
        );
        if (decision === "explore") {
          res.writeHead(302, {
            Location: "/explore",
            "Cache-Control": "no-store",
          });
          return res.end();
        }
        let file: string | null = null;
        // scripts/dev.mjs serves "/" itself, with the live job counts.
        if (
          decision === "home" &&
          server.config.plugins.some((item) => item.name === "directapply-api")
        )
          return next();
        if (decision === "home") file = "index.html";
        else if (url.pathname.startsWith("/home/"))
          file = url.pathname.slice("/home/".length) || "index.html";
        if (!file || !homeFiles.includes(normalize(file))) return next();
        try {
          const body = await readFile(join(homeDir, file));
          res.writeHead(200, {
            "Content-Type": homeTypes[extname(file)],
            "Cache-Control": "no-store",
          });
          res.end(body);
        } catch {
          next();
        }
      });
    },
    async generateBundle() {
      for (const file of homeFiles)
        this.emitFile({
          type: "asset",
          fileName: `home/${file}`,
          source: await readFile(join(homeDir, file)),
        });
    },
  };
}

export default defineConfig({
  plugins: [marketingHome(), react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./index.html", import.meta.url)),
        site: fileURLToPath(
          new URL("./src/site-analytics.ts", import.meta.url),
        ),
      },
      output: {
        // Ad blockers stop files with "analytics" in the name.
        chunkFileNames: (chunk) =>
          chunk.name === "analytics"
            ? "assets/shared-[hash].js"
            : "assets/[name]-[hash].js",
        entryFileNames: (chunk) =>
          chunk.name === "site"
            ? SITE_SCRIPT.slice(1)
            : "assets/[name]-[hash].js",
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
