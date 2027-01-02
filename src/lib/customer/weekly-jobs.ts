import type { CustomerPreferences } from "../../shared/customer";
import {
  filtersFromAnswers,
  type JobAnswers,
} from "../../shared/job-preferences";
import type { CustomerJobCardItem } from "../../shared/jobs-discovery";
import { fetchPublicJobs } from "./discovery";

/**
 * The sign-up answers turned into a number for the questions, the matches
 * screen and /welcome: the open jobs that fit all the answers, counted by the
 * jobs list itself with the filters the jobs page opens with. So the number
 * during sign-up is the number after it (Durga, 2 Jan 2027).
 */

export type WeeklyJobsAnswers = Omit<JobAnswers, "roles"> & {
  roles: {
    normalized_role_id: string | null;
    custom_role_text: string | null;
    label: string;
  }[];
};

export function answersFromPreferences(
  prefs: CustomerPreferences,
): WeeklyJobsAnswers {
  return {
    roles: prefs.roles.map((r) => ({
      normalized_role_id: r.normalized_role_id ?? null,
      custom_role_text: r.custom_role_text ?? null,
      label: r.role_name ?? r.custom_role_text ?? "",
    })),
    workplace_types: prefs.workplace_types,
    locations: prefs.locations,
    experience_level: prefs.experience_level,
    employment_types: prefs.employment_types,
  };
}

export type MatchCounts = {
  /** Open jobs that fit all the answers. */
  total: number;
  /** The first few of them, in the order of the jobs page. */
  latest: CustomerJobCardItem[];
};

export async function fetchMatchCounts(
  answers: JobAnswers,
  latest: number,
  signal?: AbortSignal,
): Promise<MatchCounts> {
  const open = await fetchPublicJobs(
    { ...filtersFromAnswers(answers), limit: latest },
    signal,
  );
  return { total: open.total, latest: open.items.slice(0, latest) };
}

/** "Product Designer", "Product Designer and UX Designer", "3 roles". */
export function rolesPhrase(answers: WeeklyJobsAnswers): string {
  const labels = answers.roles.map((r) => r.label).filter(Boolean);
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.length} roles`;
}

/** The words after the number: "open Product Designer jobs fit you". */
export function roleJobsPhrase(
  answers: WeeklyJobsAnswers,
  total: number,
): string {
  const roles = rolesPhrase(answers);
  const noun = total === 1 ? "job" : "jobs";
  const fit = total === 1 ? "fits you" : "fit you";
  if (!roles) return `open ${noun} ${fit}`;
  return answers.roles.length > 2
    ? `open ${noun} for your ${roles} ${fit}`
    : `open ${roles} ${noun} ${fit}`;
}
