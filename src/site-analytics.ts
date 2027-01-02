// Page views on the homepage and the public pages, which don't load the app
// (marketing-site/index.html, server/customer/seo-html.ts). Served as /site.js
// (vite.config.ts); ad blockers stop files with "analytics" in the name.
import { startAnalytics } from "./lib/analytics";

startAnalytics();
