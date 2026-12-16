import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Live search rules shared by every search box (customer and admin).
 * Results update as people type, but the server only sees a request once
 * typing pauses for LIVE_SEARCH_DELAY_MS and the text has at least
 * LIVE_SEARCH_MIN_CHARS characters (an empty box clears the search at once
 * after the pause). Pressing Enter still searches straight away. Callers
 * cancel stale requests with AbortController and keep the last results on
 * screen while the next ones load.
 */
export const LIVE_SEARCH_DELAY_MS = 300;
export const LIVE_SEARCH_MIN_CHARS = 2;

export function normalizeSearchText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/** An empty box (clear) or enough characters to be worth a request. */
export function isSearchReady(
  normalized: string,
  minChars = LIVE_SEARCH_MIN_CHARS,
) {
  return normalized.length === 0 || normalized.length >= minChars;
}

/**
 * Keeps the text in a search box separate from the committed search (often a
 * URL parameter) and commits it after a short pause. A commit never resets
 * the box while someone is still typing (for example a trailing space), but a
 * change from outside (back button, removed chip, link) is shown in the box.
 */
export function useLiveSearch(
  committed: string,
  onCommit: (normalizedQuery: string) => void,
  options: { delayMs?: number; minChars?: number } = {},
) {
  const { delayMs = LIVE_SEARCH_DELAY_MS, minChars = LIVE_SEARCH_MIN_CHARS } =
    options;
  const [draft, setDraft] = useState(committed);
  const expectedRef = useRef(committed);
  const commitRef = useRef(onCommit);

  useEffect(() => {
    commitRef.current = onCommit;
  }, [onCommit]);

  useEffect(() => {
    if (expectedRef.current !== committed) {
      expectedRef.current = committed;
      setDraft(committed);
    }
  }, [committed]);

  useEffect(() => {
    const normalized = normalizeSearchText(draft);
    if (normalized === expectedRef.current) return;
    if (!isSearchReady(normalized, minChars)) return;
    const timer = window.setTimeout(() => {
      expectedRef.current = normalized;
      commitRef.current(normalized);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [draft, delayMs, minChars]);

  /** Enter or the Search button: search now, even for one character. */
  const commitNow = useCallback((value?: string) => {
    const normalized = normalizeSearchText(value ?? "");
    expectedRef.current = normalized;
    commitRef.current(normalized);
  }, []);

  /** Tell the hook about a commit made elsewhere (filters, clear all). */
  const markCommitted = useCallback((nextQuery: string) => {
    expectedRef.current = nextQuery;
  }, []);

  return { draft, setDraft, commitNow, markCommitted };
}

/**
 * Debounced copy of a search term for server lookups that are not tied to a
 * URL: returns the normalized term once typing pauses. An empty box clears at
 * once; a single character keeps the previous term.
 */
export function useDebouncedSearchTerm(
  value: string,
  options: { delayMs?: number; minChars?: number } = {},
) {
  const { delayMs = LIVE_SEARCH_DELAY_MS, minChars = LIVE_SEARCH_MIN_CHARS } =
    options;
  const normalized = normalizeSearchText(value);
  const [debounced, setDebounced] = useState(
    isSearchReady(normalized, minChars) ? normalized : "",
  );
  useEffect(() => {
    // One character: keep the last results rather than search or reset.
    if (!isSearchReady(normalized, minChars)) return;
    const timer = window.setTimeout(
      () => setDebounced(normalized),
      normalized ? delayMs : 0,
    );
    return () => window.clearTimeout(timer);
  }, [normalized, delayMs, minChars]);
  return debounced;
}
