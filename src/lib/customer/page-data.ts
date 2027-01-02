/**
 * The API answer a job or company page was made of, sent inside its HTML by
 * the server (injectDocumentSeoHtml in server/customer/seo.ts). The screen
 * starts with it and then asks the API for a fresh one, which also knows who
 * is signed in. Search engines may not open /api/, so for them this is the
 * only answer.
 */
export function readPageData<T>(path: string): T | null {
  const text = document.getElementById("page-data")?.textContent;
  if (!text) return null;
  try {
    const data = JSON.parse(text) as { path: string; value: T };
    return data.path === path ? data.value : null;
  } catch {
    return null;
  }
}
