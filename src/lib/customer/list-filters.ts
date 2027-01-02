import {
  buildSearchQueryString,
  type CustomerSearchFilters,
} from "../../shared/jobs-discovery";
import {
  filtersFromAnswers,
  type JobAnswers,
} from "../../shared/job-preferences";
import { readOnboardingDraft } from "./onboarding-draft";

/**
 * Which filters the jobs page opens with (Durga, 2 Jan 2027): the ones this
 * person set last time in this browser, else their answers from sign-up or
 * Profile. They always end up in the address, so the switch, the chips and
 * the list read the same thing, and a reload shows the same. The ".2": what
 * was kept before the chips changed could hold filters nobody sees any more.
 */
const KEY = "applystraight.job-filters.2";

/** In the address when someone took every filter off on purpose. */
export const ALL_JOBS = "all";

type Remembered = {
  /** Account id, or "guest". */
  who: string;
  /** The answers at that time: changed answers in Profile win. */
  answers: string;
  query: string;
};

/** The filters as an address, without the order and the page. */
export function filterQuery(filters: Partial<CustomerSearchFilters>): string {
  return buildSearchQueryString({
    ...filters,
    sort: undefined,
    limit: undefined,
    cursor: undefined,
  });
}

/** The answers as an address; "" when nothing was answered. */
export function answersQuery(answers: JobAnswers | null | undefined): string {
  return answers ? filterQuery(filtersFromAnswers(answers)) : "";
}

/** A visitor's answers from the sign-up questions, kept in this browser. */
export function draftAnswers(): JobAnswers | null {
  const draft = readOnboardingDraft();
  if (!draft?.roles?.length) return null;
  const given =
    draft.preferences && !draft.preferences.skip ? draft.preferences : null;
  return {
    roles: draft.roles,
    workplace_types: given?.workplace_types ?? [],
    locations: given?.locations ?? [],
    experience_level: given?.experience_level ?? null,
  };
}

export function rememberFilters(
  who: string,
  answers: string,
  filters: CustomerSearchFilters,
): void {
  // A search or one company is for now, not for every next visit.
  if (filters.q || filters.companies.length) return;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        who,
        answers,
        query: filterQuery(filters),
      } satisfies Remembered),
    );
  } catch {
    // No storage: the filters stay in the address only.
  }
}

/** The address to open the list with; "" shows every job. */
export function startQuery(who: string, answers: string): string {
  try {
    const saved = JSON.parse(
      localStorage.getItem(KEY) ?? "null",
    ) as Remembered | null;
    if (saved?.who === who && saved.answers === answers)
      return saved.query || `${ALL_JOBS}=1`;
  } catch {
    // Nothing remembered.
  }
  return answers;
}
