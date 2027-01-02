import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import CustomerApp from "./customer/CustomerApp";
import { PAGE_UPDATED } from "./shared/page-dates";

/**
 * The pricing and policy pages as HTML, for readers that don't run scripts
 * (most AI crawlers). It is the same React page visitors get, as a guest sees
 * it before the first request answers, so the words can't differ. Runs in
 * Node only: scripts/prerender.mjs after a build, scripts/dev.mjs in dev.
 */
export const PRERENDERED_PATHS = Object.keys(PAGE_UPDATED);

export function renderAppPage(path: string): string {
  const html = renderToString(
    <StaticRouter location={path}>
      <CustomerApp />
    </StaticRouter>,
  );
  // Links work straight away. The search box and the plan choice need the app:
  // until it is ready they take no clicks, so none is lost halfway.
  return html
    .replace(/<button(?=[^>]* role="radio")/g, "<button inert")
    .replace(/<input/g, "<input inert");
}
