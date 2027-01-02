import {
  onboardingPaths,
  sanitizeCustomerRedirect,
  type CustomerExperienceLevel,
  type CustomerOnboardingData,
  type CustomerWorkplaceType,
  type OnboardingNext,
  type OnboardingStepInput,
  type PreferredLocationInput,
} from "../../shared/customer";
import { customerRequest } from "./api";

/**
 * New visitors answer the onboarding questions (name, role, preferences)
 * before they give an email. Until they sign in, the answers live in this
 * browser. Right after the email code (or Google) signs them in,
 * applyOnboardingDraft saves the answers to the account, in step order,
 * through the same /api/customer/onboarding/step calls, then forgets them.
 */

const DRAFT_KEY = "applystraight.onboarding-draft";
/** Answers older than this are dropped rather than saved to an account. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type DraftRole = {
  normalized_role_id: string | null;
  custom_role_text: string | null;
  label: string;
};

export type DraftPreferences =
  | { skip: true }
  | {
      skip: false;
      locations: PreferredLocationInput[];
      workplace_types: CustomerWorkplaceType[];
      experience_level: CustomerExperienceLevel;
    };

export type OnboardingDraft = {
  name?: string;
  /** The roles picked, in the order picked (one or more). */
  roles?: DraftRole[];
  /** Older drafts kept a single role here; read as a list of one. */
  role?: DraftRole;
  /** Work types and place picked but not finished, so a refresh keeps them. */
  workModes?: CustomerWorkplaceType[];
  place?: { country: string; city: string };
  preferences?: DraftPreferences;
  savedAt: number;
};

export function readOnboardingDraft(): OnboardingDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    const value = raw ? (JSON.parse(raw) as OnboardingDraft) : null;
    if (!value || typeof value.savedAt !== "number") return null;
    if (Date.now() - value.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    // Drafts saved before roles became a list.
    if (!value.roles?.length && value.role) value.roles = [value.role];
    delete value.role;
    return value;
  } catch {
    return null;
  }
}

export function saveOnboardingDraft(
  patch: Partial<Omit<OnboardingDraft, "savedAt">>,
): void {
  try {
    const next = { ...readOnboardingDraft(), ...patch, savedAt: Date.now() };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
  } catch {
    // No storage (private mode): the answers are asked again after sign-in.
  }
}

export function clearOnboardingDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing stored.
  }
}

/** Link state for Back and Edit: the answers so far stay picked. */
export const KEEP_ANSWERS = { keepAnswers: true };

let started = false;

/**
 * Called when the first question opens, with its link state. The first time
 * in a page load it is a new start, e.g. from the homepage: nothing is picked
 * on the later steps (Durga, 26 Dec 2026), even if this browser kept older
 * answers. Back and Edit keep them, and so does a refresh further on.
 */
export function startQuestions(linkState: unknown): void {
  const keep = (linkState as Partial<typeof KEEP_ANSWERS> | null)?.keepAnswers;
  if (!started && !keep)
    saveOnboardingDraft({
      workModes: undefined,
      place: undefined,
      preferences: undefined,
    });
  started = true;
}

/** Later screens: from here on, going back is not a new start. */
export function questionsStarted(): void {
  started = true;
}

/** The next question a signed-out visitor has not answered yet. */
export function draftNextStep(draft: OnboardingDraft | null): OnboardingNext {
  // The role is the first question; the name is no longer asked.
  if (!draft?.roles?.length) return "role";
  if (!draft.preferences) return "preferences";
  return "done";
}

/** True once a visitor has answered every question and only sign-in is left. */
export function draftComplete(): boolean {
  return draftNextStep(readOnboardingDraft()) === "done";
}

function stepInputs(draft: OnboardingDraft): OnboardingStepInput[] {
  const steps: OnboardingStepInput[] = [];
  if (draft.name) steps.push({ step: "name", name: draft.name });
  if (draft.roles?.length)
    steps.push({
      step: "role",
      roles: draft.roles.map((role) =>
        role.normalized_role_id
          ? { normalized_role_id: role.normalized_role_id }
          : { custom_role_text: role.custom_role_text },
      ),
    });
  if (draft.roles?.length && draft.preferences) {
    const p = draft.preferences;
    steps.push(
      p.skip
        ? { step: "preferences", skip: true }
        : {
            step: "preferences",
            skip: false,
            locations: p.locations,
            workplace_types: p.workplace_types,
            experience_level: p.experience_level,
          },
    );
  }
  return steps;
}

/**
 * Saves answers given before sign-in to the signed-in account. Accounts that
 * already finished onboarding keep their saved preferences; the draft is
 * dropped. Returns the account's state after saving, or null when there was
 * nothing to save. If a save fails, the draft is kept and the person sees the
 * onboarding screen for the step that is still missing.
 */
export async function applyOnboardingDraft(): Promise<CustomerOnboardingData | null> {
  const draft = readOnboardingDraft();
  if (!draft) return null;
  const session = await customerRequest<
    | { authenticated: false }
    | ({ authenticated: true } & CustomerOnboardingData)
  >("/api/customer/session");
  if (!session.authenticated) return null;
  let state: CustomerOnboardingData = {
    profile: session.profile,
    preferences: session.preferences,
  };
  if (
    state.profile.role === "admin" ||
    state.profile.onboarding_next === "done"
  ) {
    clearOnboardingDraft();
    return null;
  }
  for (const input of stepInputs(draft)) {
    // An email-code account sets its password before the last step; the
    // draft is kept and the password screen finishes it.
    if (
      input.step === "preferences" &&
      state.profile.onboarding_next === "password"
    )
      return state;
    state = await customerRequest<CustomerOnboardingData>(
      "/api/customer/onboarding/step",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
  }
  clearOnboardingDraft();
  return state;
}

/**
 * After sign-up: the newest jobs and the Premium plans (see
 * WelcomePage), unless they were on their way somewhere.
 */
export const WELCOME_PATH = "/welcome";

/**
 * The aha screen, right after the last question (MatchesPage): how many open
 * jobs match the answers. Visitors sign up
 * from there; signed-in people go on to /welcome.
 */
export const MATCHES_PATH = "/onboarding/matches";

/** Where to go once the draft is saved: results, or the step still missing. */
export function pathAfterDraft(
  state: CustomerOnboardingData,
  next: string | null,
): string {
  const step = state.profile.onboarding_next;
  if (step === "done") return sanitizeCustomerRedirect(next, WELCOME_PATH);
  const path = onboardingPaths[step];
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}
