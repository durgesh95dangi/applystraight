// Last step of `npm run build`: writes the pricing and policy pages as HTML to
// dist/prerender.json. The web server puts them inside the app's root element
// (server/customer/seo.ts). The file itself is never served.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { createServer } from "vite";

const vite = await createServer({
  appType: "custom",
  logLevel: "error",
  // Its own cache: with the default one, a build breaks a running dev server.
  cacheDir: "node_modules/.vite-prerender",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});
try {
  const { PRERENDERED_PATHS, renderAppPage } =
    await vite.ssrLoadModule("/src/prerender.tsx");
  const pages = {};
  for (const path of PRERENDERED_PATHS) {
    pages[path] = renderAppPage(path);
    assert.match(pages[path], /<h1[\s>]/, `${path} rendered without an H1`);
  }
  await writeFile("dist/prerender.json", JSON.stringify(pages));
  console.log(`Prerendered ${Object.keys(pages).join(", ")}`);
} finally {
  await vite.close();
}
