import { useEffect } from "react";

type DocumentMetaInput = {
  enabled?: boolean;
  title: string;
  description: string;
  canonicalPath?: string;
  noindex?: boolean;
  /** null leaves the page's robots tag as it is: nothing is known yet. */
  robots?: string | null;
  ogType?: "website" | "article";
  jsonLd?: Record<string, unknown> | null;
};

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`,
  );
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export function useCustomerDocumentMeta({
  enabled = true,
  title,
  description,
  canonicalPath,
  noindex = false,
  robots,
  ogType = "website",
  jsonLd,
}: DocumentMetaInput) {
  const jsonLdString = jsonLd ? JSON.stringify(jsonLd) : "";

  useEffect(() => {
    if (!enabled) return;
    const previousTitle = document.title;
    document.title = `${title} | ApplyStraight`;
    upsertMeta("name", "description", description);
    upsertMeta("property", "og:title", `${title} | ApplyStraight`);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:type", ogType);
    if (robots !== null)
      upsertMeta(
        "name",
        "robots",
        robots ?? (noindex ? "noindex, nofollow" : "index, follow"),
      );

    if (canonicalPath) {
      let canonical = document.head.querySelector<HTMLLinkElement>(
        'link[rel="canonical"]',
      );
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.setAttribute("rel", "canonical");
        document.head.appendChild(canonical);
      }
      canonical.setAttribute(
        "href",
        `${window.location.origin}${canonicalPath}`,
      );
      upsertMeta(
        "property",
        "og:url",
        `${window.location.origin}${canonicalPath}`,
      );
    }

    const existingScript = document.head.querySelector<HTMLScriptElement>(
      'script[data-directapply-jsonld="true"]',
    );
    if (jsonLdString) {
      const script = existingScript ?? document.createElement("script");
      script.type = "application/ld+json";
      script.setAttribute("data-directapply-jsonld", "true");
      script.textContent = jsonLdString;
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }

    return () => {
      document.title = previousTitle;
    };
  }, [
    enabled,
    title,
    description,
    canonicalPath,
    noindex,
    robots,
    ogType,
    jsonLdString,
  ]);
}
