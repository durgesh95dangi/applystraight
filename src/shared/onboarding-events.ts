/**
 * Sign-up and onboarding funnel events. Each event has a fixed set of
 * properties; anything else is dropped, so no email, name or free text other
 * than an unmatched role can be stored.
 */
export const ONBOARDING_EVENTS = [
  "signup_viewed",
  "signup_method_chosen",
  "code_sent",
  "code_verified",
  "code_failed",
  "google_completed",
  "name_completed",
  "role_viewed",
  "role_selected",
  "preferences_viewed",
  "preferences_completed",
  "preferences_skipped",
  "first_results_viewed",
  "job_apply_clicked",
] as const;

export type OnboardingEventName = (typeof ONBOARDING_EVENTS)[number];

/** Recorded by the server itself; the browser may not send these. */
export const SERVER_ONLY_EVENTS: ReadonlySet<OnboardingEventName> = new Set([
  "code_sent",
]);

type Rule =
  | { kind: "enum"; values: readonly string[] }
  | { kind: "enumList"; values: readonly string[] }
  | { kind: "int"; min: number; max: number }
  | { kind: "bool" }
  | { kind: "text"; max: number };

const WORK_MODES = ["remote", "hybrid", "onsite"] as const;

const RULES: Record<OnboardingEventName, Record<string, Rule>> = {
  signup_viewed: {
    source: { kind: "enum", values: ["direct", "job_link"] },
    page: { kind: "enum", values: ["signup", "login"] },
  },
  signup_method_chosen: {
    method: { kind: "enum", values: ["google", "email"] },
  },
  code_sent: { is_resend: { kind: "bool" } },
  code_verified: {
    attempts: { kind: "int", min: 1, max: 10 },
    seconds_since_sent: { kind: "int", min: 0, max: 86_400 },
  },
  code_failed: {
    reason: {
      kind: "enum",
      values: ["invalid_code", "expired", "too_many_attempts", "rate_limited"],
    },
  },
  google_completed: { is_new_user: { kind: "bool" } },
  name_completed: {},
  role_viewed: {},
  role_selected: {
    via: { kind: "enum", values: ["chip", "search", "free_text"] },
    role: { kind: "text", max: 60 },
  },
  preferences_viewed: {},
  preferences_completed: {
    locations_count: { kind: "int", min: 0, max: 10 },
    work_modes: { kind: "enumList", values: WORK_MODES },
    level: {
      kind: "enum",
      values: ["internship", "junior", "mid", "senior", "lead", "open"],
    },
    // The quiz's experience answer (21 Dec 2026).
    experience: { kind: "enum", values: ["fresher", "1-3", "3-5", "5+"] },
  },
  preferences_skipped: {},
  first_results_viewed: {
    result_count: { kind: "int", min: 0, max: 100_000 },
    used_fallback: { kind: "bool" },
  },
  job_apply_clicked: {
    job_id: { kind: "text", max: 120 },
    position_in_list: { kind: "int", min: 0, max: 10_000 },
  },
};

export type OnboardingEventInput = {
  name: OnboardingEventName;
  anonymous_id: string | null;
  properties: Record<string, string | number | boolean | string[]>;
};

export const ANONYMOUS_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

function cleanValue(rule: Rule, value: unknown) {
  switch (rule.kind) {
    case "enum":
      return typeof value === "string" && rule.values.includes(value)
        ? value
        : undefined;
    case "enumList":
      return Array.isArray(value)
        ? [...new Set(value)].filter(
            (v): v is string =>
              typeof v === "string" && rule.values.includes(v),
          )
        : undefined;
    case "int":
      return typeof value === "number" &&
        Number.isFinite(value) &&
        value >= rule.min
        ? Math.min(rule.max, Math.floor(value))
        : undefined;
    case "bool":
      return typeof value === "boolean" ? value : undefined;
    case "text": {
      if (typeof value !== "string") return undefined;
      const text = value.replace(/\s+/g, " ").trim().slice(0, rule.max);
      return text || undefined;
    }
  }
}

/** Returns null for anything that is not a known event. */
export function cleanOnboardingEvent(
  raw: unknown,
  options: { fromServer?: boolean } = {},
): OnboardingEventInput | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const name = body.name;
  if (
    typeof name !== "string" ||
    !(ONBOARDING_EVENTS as readonly string[]).includes(name)
  )
    return null;
  const eventName = name as OnboardingEventName;
  if (!options.fromServer && SERVER_ONLY_EVENTS.has(eventName)) return null;
  const anonymous =
    typeof body.anonymous_id === "string" &&
    ANONYMOUS_ID_PATTERN.test(body.anonymous_id)
      ? body.anonymous_id
      : null;
  const given =
    body.properties && typeof body.properties === "object"
      ? (body.properties as Record<string, unknown>)
      : {};
  const properties: OnboardingEventInput["properties"] = {};
  for (const [key, rule] of Object.entries(RULES[eventName])) {
    const value = cleanValue(rule, given[key]);
    if (value !== undefined) properties[key] = value;
  }
  return { name: eventName, anonymous_id: anonymous, properties };
}
