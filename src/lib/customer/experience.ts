import type { CustomerExperienceLevel } from "../../shared/customer";
import type { CustomerExperienceBand } from "../../shared/jobs-discovery";

/**
 * The onboarding experience question (Durga, 21 Dec 2026): four answers.
 * Each is saved as one of the existing stored levels (no schema change), and
 * read back from it to pre-select the answer.
 */
export const EXPERIENCE_OPTIONS: {
  value: CustomerExperienceBand;
  label: string;
  description: string;
  stored: CustomerExperienceLevel;
}[] = [
  {
    value: "fresher",
    label: "Fresher",
    description: "Student, recent graduate or first job.",
    stored: "entry",
  },
  {
    value: "1-3",
    label: "1 to 3 years",
    description: "A few years in, ready for the next step.",
    stored: "junior",
  },
  {
    value: "3-5",
    label: "3 to 5 years",
    description: "Solid experience, working on your own.",
    stored: "mid",
  },
  {
    value: "5+",
    label: "5+ years",
    description: "Senior, lead or manager roles.",
    stored: "senior",
  },
];

/** The saved level back to an answer; null for "open" or nothing saved. */
export function experienceBandFromLevel(
  level: CustomerExperienceLevel | null | undefined,
): CustomerExperienceBand | null {
  switch (level) {
    case "internship":
    case "entry":
      return "fresher";
    case "junior":
      return "1-3";
    case "mid":
      return "3-5";
    case "senior":
    case "lead":
    case "staff":
    case "principal":
    case "manager":
    case "director":
    case "executive":
      return "5+";
    default:
      return null;
  }
}

export function experienceLevelFromBand(
  band: CustomerExperienceBand,
): CustomerExperienceLevel {
  return EXPERIENCE_OPTIONS.find((o) => o.value === band)?.stored ?? "open";
}
