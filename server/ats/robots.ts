// robots.txt for the HTML page (custom) method: read once per host per run and
// obeyed for list and job pages. Rules from the "*" group (or one naming
// DirectApply); the longest matching Allow/Disallow wins, "*" and "$" supported.
import { ProviderError, requestPublicPage, type AtsFetch } from "./http.ts";

export const robotsAgent = "DirectApply";

type Rule = { allow: boolean; pattern: string };
export type RobotsRules = Rule[];

export function parseRobots(text: string): RobotsRules {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null,
    readingAgents = false;
  for (const raw of text.split(/\r?\n/).slice(0, 5000)) {
    const line = raw.replace(/#.*$/, "").trim();
    const match = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1].toLowerCase(),
      value = match[2].trim();
    if (key === "user-agent") {
      if (!current || !readingAgents) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      readingAgents = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      readingAgents = false;
      // An empty Disallow allows everything.
      if (value) current.rules.push({ allow: key === "allow", pattern: value });
    } else readingAgents = false;
  }
  const own = groups.filter((group) =>
    group.agents.some((agent) => agent === robotsAgent.toLowerCase()),
  );
  const chosen = own.length
    ? own
    : groups.filter((group) => group.agents.includes("*"));
  return chosen.flatMap((group) => group.rules);
}

function patternMatches(pattern: string, path: string) {
  const anchored = pattern.endsWith("$");
  const source = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp("^" + source + (anchored ? "$" : "")).test(path);
}

/**
 * Reads https://{host}/robots.txt. Missing (4xx) or not plain text: no rules.
 * Server errors: treated as "disallow everything", as major crawlers do.
 * Timeouts and network errors are thrown, so the run fails and retries.
 */
export async function fetchRobots(
  origin: string,
  fetcher: AtsFetch,
  options: { timeoutMs?: number } = {},
): Promise<RobotsRules> {
  try {
    const response = await requestPublicPage(origin + "/robots.txt", fetcher, {
      accept: "text",
      maxBytes: 512 * 1024,
      timeoutMs: options.timeoutMs ?? 8000,
    });
    return parseRobots(response.data);
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    if (
      [
        "NOT_FOUND",
        "ACCESS_DENIED",
        "HTTP_ERROR",
        "INVALID_CONTENT_TYPE",
        "REDIRECT_BLOCKED",
        "INVALID_JSON",
        "RESPONSE_TOO_LARGE",
      ].includes(error.code)
    )
      return [];
    if (error.code === "PROVIDER_ERROR")
      return [{ allow: false, pattern: "/" }];
    throw error;
  }
}

/** Whether `url` may be fetched under `rules`. */
export function robotsAllows(rules: RobotsRules, url: URL) {
  const path = url.pathname + url.search;
  let best: Rule | null = null;
  for (const rule of rules)
    if (
      patternMatches(rule.pattern, path) &&
      (!best ||
        rule.pattern.length > best.pattern.length ||
        (rule.pattern.length === best.pattern.length && rule.allow))
    )
      best = rule;
  return !best || best.allow;
}
