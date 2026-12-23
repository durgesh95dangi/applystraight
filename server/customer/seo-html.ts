/**
 * Shared HTML for the public pages rendered on the server (seo-pages.ts):
 * escaping, structured data, and the page frame with the homepage's header,
 * footer and styles (marketing-site/styles.css + pages.css).
 */
import { GUIDE_LINKS, POPULAR_SEARCHES } from "../../src/shared/seo-text.ts";

export function escapeXml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function escapeHtmlAttr(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeJsonLd(payload: unknown): string {
  return JSON.stringify(payload).replaceAll("<", "\\u003c");
}

export const esc = escapeHtmlAttr;

export type Crumb = { name: string; path: string };
export type Faq = { q: string; a: string };

export const CONTACT_EMAIL = "hello@applystraight.com";
export const SITE_DESCRIPTION =
  "ApplyStraight is a job site for tech and design jobs. It reads jobs straight from company careers pages, shows the newest first, and sends you to the company’s own site to apply.";

export function organizationJsonLd(origin: string) {
  return {
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: "ApplyStraight",
    url: `${origin}/`,
    logo: `${origin}/logo.png`,
    description: SITE_DESCRIPTION,
    email: CONTACT_EMAIL,
  };
}

export function faqJsonLd(faqs: Faq[]) {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export function breadcrumbJsonLd(crumbs: Crumb[], origin: string) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: `${origin}${crumb.path}`,
    })),
  };
}

const CHEVRON =
  '<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4"/></svg>';

const LOGO = (size: number) =>
  `<span class="logo" aria-hidden="true"><svg viewBox="0 0 32 32" width="${size}" height="${size}"><rect width="32" height="32" rx="8" fill="#2347E8"/><path d="M11 21L21 11M13 11h8v8" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

export const button = (href: string, label: string, kind = "btn-blue") =>
  `<a class="btn btn-lg ${kind}" href="${esc(href)}">${esc(label)} ${CHEVRON}</a>`;

export function faqSection(faqs: Faq[], heading = "Common questions") {
  if (!faqs.length) return "";
  return `<section class="pg-sec" aria-labelledby="faq-h">
  <h2 id="faq-h">${esc(heading)}</h2>
  <div class="pg-faq">${faqs
    .map((item) => `<div><h3>${esc(item.q)}</h3><p>${esc(item.a)}</p></div>`)
    .join("")}</div>
</section>`;
}

export function linkList(
  heading: string,
  links: Array<{ href: string; label: string; count?: number }>,
) {
  if (!links.length) return "";
  return `<section class="pg-sec">
  <h2>${esc(heading)}</h2>
  <ul class="pg-links">${links
    .map(
      (link) =>
        `<li><a href="${esc(link.href)}">${esc(link.label)}${
          link.count === undefined
            ? ""
            : ` <span>${link.count.toLocaleString("en-US")}</span>`
        }</a></li>`,
    )
    .join("")}</ul>
</section>`;
}

/** Role links on every public page ("Popular searches"). */
export function popularSearches() {
  return `<nav class="wrap foot-popular" aria-label="Popular searches"><h4>Popular searches</h4><ul>${POPULAR_SEARCHES.map(
    ([href, label]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`,
  ).join("")}</ul></nav>`;
}

const FOOTER = `<footer class="footer">
  ${popularSearches()}
  <div class="wrap foot-grid">
    <div class="foot-brand">
      <a class="brand" href="/" aria-label="ApplyStraight home">${LOGO(28)}<span>ApplyStraight</span></a>
      <p>Tech and design jobs, read straight from company careers pages. You apply on the company’s own site.</p>
    </div>
    <nav class="foot-col" aria-label="Jobs"><h4>Jobs</h4><a href="/jobs">All roles</a><a href="/explore?pick=role">Find jobs</a><a href="/pricing">Pricing</a><a href="/login?next=%2Fexplore">Sign in</a><a href="/signup?next=%2Fexplore">Create account</a></nav>
    <nav class="foot-col" aria-label="Company"><h4>Company</h4><a href="/about">About</a><a href="/how-it-works">How it works</a><a href="/blog">Blog</a><a href="mailto:${CONTACT_EMAIL}">hello@<wbr>applystraight.com</a></nav>
    <nav class="foot-col foot-guides" aria-label="Guides"><h4>Guides</h4>${GUIDE_LINKS.map(([href, label]) => `<a href="${esc(href)}">${esc(label)}</a>`).join("")}</nav>
    <nav class="foot-col" aria-label="Legal"><h4>Legal</h4><a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a><a href="/refund-policy">Refund and Cancellation Policy</a></nav>
  </div>
  <div class="wrap foot-bottom"><span>© <span id="year">2026</span> ApplyStraight. All rights reserved.</span></div>
</footer>`;

/** Adds the brand when the whole title still fits in 60 characters. */
export const pageTitle = (title: string) =>
  title.includes("ApplyStraight") || `${title} | ApplyStraight`.length > 60
    ? title
    : `${title} | ApplyStraight`;

export type PublicPage = {
  path: string;
  /** Without the brand; pageTitle adds it when it fits. */
  title: string;
  description: string;
  crumbs: Crumb[];
  h1: string;
  lead: string;
  /** Trusted HTML; every value inside must already be escaped. */
  body: string;
  faqs?: Faq[];
  jsonLd?: Array<Record<string, unknown>>;
  ogType?: "website" | "article";
  index?: boolean;
  cta?: { href: string; label: string };
  /** Job lists: the app's header with the search box, as on /explore. */
  searchHeader?: boolean;
};

const SITE_HEADER = `<header class="nav" id="nav">
  <div class="wrap nav-in">
    <a class="brand" href="/" aria-label="ApplyStraight home">${LOGO(30)}<span>ApplyStraight</span></a>
    <nav class="nav-links" id="navLinks" aria-label="Primary">
      <a href="/jobs">Jobs</a>
      <a href="/how-it-works">How it works</a>
      <a href="/blog">Guides</a>
      <a href="/pricing">Pricing</a>
      <a class="nav-signin-m" href="/login?next=%2Fexplore">Sign in</a>
    </nav>
    <div class="nav-cta">
      <a class="link" href="/login?next=%2Fexplore">Sign in</a>
      <a class="btn btn-blue" href="/explore?pick=role">Find jobs ${CHEVRON}</a>
      <button class="nav-toggle" id="navToggle" aria-label="Menu" aria-expanded="false" aria-controls="navLinks"><span></span><span></span><span></span></button>
    </div>
  </div>
</header>`;

/** Looks and works like CustomerHeader in the app (CustomerNavigation.tsx). */
const SEARCH_HEADER = `<header class="pg-top">
  <div class="wrap pg-top-in">
    <a class="brand" href="/" aria-label="ApplyStraight home">${LOGO(32)}<span>Apply<span class="pg-top-light">Straight</span><span class="pg-top-dot">.</span></span></a>
    <form class="pg-search" role="search" action="/explore" method="get">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>
      <input type="search" name="q" maxlength="120" autocomplete="off" required aria-label="Search jobs" placeholder="Search jobs, companies, or skills…" />
    </form>
    <div class="pg-top-cta">
      <a class="pg-top-signin" href="/login?next=%2Fexplore">Sign in</a>
      <a class="btn btn-blue" href="/signup?next=%2Fexplore">Create account</a>
    </div>
  </div>
</header>`;

export function renderPage(page: PublicPage, origin: string): string {
  const title = pageTitle(page.title);
  const url = `${origin}${page.path}`;
  const crumbs = [{ name: "Home", path: "/" }, ...page.crumbs];
  const cta = page.cta ?? { href: "/explore?pick=role", label: "Find jobs" };
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      organizationJsonLd(origin),
      breadcrumbJsonLd(crumbs, origin),
      ...(page.jsonLd ?? []),
      ...(page.faqs?.length ? [faqJsonLd(page.faqs)] : []),
    ],
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<script async src="/consent.js"></script>
<script async src="/google-tag.js"></script>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(page.description)}" />
<meta name="robots" content="${page.index === false ? "noindex, follow" : "index, follow, max-image-preview:large"}" />
<meta name="theme-color" content="#F5F6F8" />
<link rel="canonical" href="${esc(url)}" />
<meta property="og:site_name" content="ApplyStraight" />
<meta property="og:type" content="${page.ogType ?? "website"}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(page.description)}" />
<meta property="og:url" content="${esc(url)}" />
<meta property="og:image" content="${esc(origin)}/og.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(page.description)}" />
<meta name="twitter:image" content="${esc(origin)}/og.png" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Instrument+Serif:ital@0;1&amp;display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/home/styles.css?v=15" />
<link rel="stylesheet" href="/home/pages.css?v=2" />
<script type="application/ld+json">${safeJsonLd(graph)}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${page.searchHeader ? SEARCH_HEADER : SITE_HEADER}
<main id="main" class="wrap pg">
<nav class="pg-crumbs" aria-label="Breadcrumb"><ol>${crumbs
    .map((crumb, index) =>
      index === crumbs.length - 1
        ? `<li aria-current="page">${esc(crumb.name)}</li>`
        : `<li><a href="${esc(crumb.path)}">${esc(crumb.name)}</a></li>`,
    )
    .join("")}</ol></nav>
<header class="pg-head">
<h1>${esc(page.h1)}</h1>
<p>${esc(page.lead)}</p>
${button(cta.href, cta.label)}
</header>
${page.body}
${faqSection(page.faqs ?? [])}
</main>
${FOOTER}
<script src="/home/app.js?v=12" defer></script>
</body>
</html>
`;
}

export function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
