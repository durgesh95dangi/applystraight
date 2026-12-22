import { employmentTypes, seniorities } from "./normalization.ts";

export const customerExperienceLevels = [
  ...seniorities.filter((s) => s !== "unknown"),
  "open",
] as const;
export type CustomerExperienceLevel = (typeof customerExperienceLevels)[number];

export const customerExperienceLabels: Record<CustomerExperienceLevel, string> =
  {
    internship: "Student or intern",
    entry: "Entry-level",
    junior: "Junior",
    mid: "Mid-level",
    senior: "Senior",
    lead: "Lead",
    staff: "Staff",
    principal: "Principal",
    manager: "Manager",
    director: "Director",
    executive: "Executive",
    open: "Open to all levels",
  };

export const customerWorkplaceTypes = [
  "remote",
  "hybrid",
  "onsite",
  "flexible",
] as const;
export type CustomerWorkplaceType = (typeof customerWorkplaceTypes)[number];

export const customerWorkplaceDetails: Record<
  CustomerWorkplaceType,
  { label: string; description: string }
> = {
  remote: {
    label: "Remote",
    description:
      "Work outside a physical office. Individual employers may still apply country or regional eligibility rules.",
  },
  hybrid: {
    label: "Hybrid",
    description: "Split time between an employer office and working remotely.",
  },
  onsite: {
    label: "Onsite",
    description: "Work primarily in person at a company office location.",
  },
  flexible: {
    label: "Flexible / No preference",
    description:
      "Show opportunities across remote, hybrid, and onsite workplaces without restriction.",
  },
};

export const customerEmploymentTypes = [
  ...employmentTypes.filter(
    (t) => t !== "unknown" && t !== "apprenticeship" && t !== "volunteer",
  ),
  "no_preference",
] as const;
export type CustomerEmploymentType = (typeof customerEmploymentTypes)[number];

export const customerEmploymentLabels: Record<CustomerEmploymentType, string> =
  {
    full_time: "Full-time",
    part_time: "Part-time",
    contract: "Contract",
    temporary: "Temporary",
    internship: "Internship",
    freelance: "Freelance",
    no_preference: "No preference",
  };

export type OnboardingStatus = "not_started" | "in_progress" | "completed";

/**
 * The one onboarding screen a signed-in person belongs on. Worked out on the
 * server from customer_profiles.onboarding_current_step (1 name, 2 role,
 * 3 preferences, 6 done) and the account name, so the browser never guesses.
 * "password": an email-code account must set a password before it can
 * finish (Google accounts and accounts with a password skip it).
 */
export type OnboardingNext =
  "name" | "role" | "password" | "preferences" | "done";

export const onboardingPaths: Record<OnboardingNext, string> = {
  name: "/onboarding/name",
  role: "/onboarding/role",
  password: "/onboarding/password",
  preferences: "/onboarding/preferences",
  done: "/explore",
};

/** The step a saved profile is on. Steps only move forward. */
export function onboardingNextStep(profile: {
  onboarding_status: OnboardingStatus;
  onboarding_current_step: number;
  name: string | null;
  display_name: string | null;
  /** No password and no Google sign-in yet. */
  needs_password?: boolean;
}): OnboardingNext {
  if (profile.onboarding_status === "completed") return "done";
  // 21 Dec 2026: email-code sign-ups no longer set a password during
  // onboarding (they sign in with a code; a password is offered later).
  if (profile.onboarding_current_step >= 3) return "preferences";
  // Onboarding starts with the role (19 Dec 2026). The name screen is no
  // longer part of it; /onboarding/name stays for old links only.
  return "role";
}

export type OnboardingStepInput =
  | { step: "name"; name: string }
  | { step: "role"; roles: PreferredRoleInput[] }
  | {
      step: "preferences";
      skip: boolean;
      locations?: PreferredLocationInput[];
      workplace_types?: CustomerWorkplaceType[];
      experience_level?: CustomerExperienceLevel;
    };

/** Checks one onboarding screen's answer. */
export function validateOnboardingStep(raw: unknown): OnboardingStepInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new CustomerError(400, "INVALID_INPUT", "Submit an onboarding step.");
  const source = raw as Record<string, unknown>;
  if (source.step === "name") {
    const name =
      typeof source.name === "string"
        ? source.name
            .replace(/\u0000/g, "")
            .replace(/\s+/g, " ")
            .trim()
        : "";
    if (name.length < 1 || name.length > 60)
      throw new CustomerError(
        400,
        "VALIDATION_FAILED",
        "Enter a name between 1 and 60 characters.",
        { name: "Enter a name between 1 and 60 characters." },
      );
    return { step: "name", name };
  }
  if (source.step === "role") {
    // One or more roles (up to 10). An older client may still send one
    // `role` object; it is read as a list of one.
    const list = Array.isArray(source.roles)
      ? source.roles
      : source.role !== undefined
        ? [source.role]
        : [];
    const fail = (message: string) =>
      new CustomerError(400, "VALIDATION_FAILED", message, { role: message });
    if (list.length === 0)
      throw fail("Pick a role, or type one between 2 and 60 characters.");
    if (list.length > 10) throw fail("Pick up to 10 roles.");
    let parsed: PreferredRoleInput[] | undefined;
    try {
      parsed = validatePreferencesUpdate({
        roles: list.map((item) => (item ?? {}) as Record<string, unknown>),
      }).roles;
    } catch {
      parsed = undefined;
    }
    // validatePreferencesUpdate also drops repeats of the same role.
    if (
      !parsed?.length ||
      parsed.some((role) => {
        const custom = role.custom_role_text ?? null;
        return custom !== null && (custom.length < 2 || custom.length > 60);
      })
    )
      throw fail("Pick a role, or type one between 2 and 60 characters.");
    return { step: "role", roles: parsed };
  }
  if (source.step === "preferences") {
    if (source.skip === true) return { step: "preferences", skip: true };
    const { step: _step, skip: _skip, ...rest } = source;
    const allowed = ["locations", "workplace_types", "experience_level"];
    if (Object.keys(rest).some((key) => !allowed.includes(key)))
      throw new CustomerError(
        400,
        "PROTECTED_FIELDS",
        "Remove unsupported fields from preferences.",
      );
    const parsed = validatePreferencesUpdate(rest);
    if ((parsed.locations?.length ?? 0) > 5)
      throw new CustomerError(400, "VALIDATION_FAILED", "Pick up to 5 places.");
    return {
      step: "preferences",
      skip: false,
      locations: parsed.locations,
      workplace_types: parsed.workplace_types,
      experience_level: parsed.experience_level,
    };
  }
  throw new CustomerError(400, "INVALID_STEP", "Unknown onboarding step.");
}

export type PreferredRoleInput = {
  normalized_role_id?: string | null;
  custom_role_text?: string | null;
};

export type PreferredRole = {
  id: string;
  normalized_role_id: string | null;
  role_name: string | null;
  category_id: string | null;
  category_name: string | null;
  role_family: string | null;
  custom_role_text: string | null;
  preference_priority: number;
};

export type PreferredLocationInput = {
  country_code: string;
  country_name: string;
  state_or_region?: string | null;
  city?: string | null;
  location_type: "country" | "region" | "city";
  normalized_location_id?: string | null;
};

export type PreferredLocation = PreferredLocationInput & {
  id: string;
  preference_priority: number;
};

export type CustomerProfile = {
  id: string;
  user_id: string;
  name: string;
  email: string;
  email_verified: boolean;
  role: "admin" | "user";
  display_name: string | null;
  avatar_url: string | null;
  current_job_title: string | null;
  current_country_code: string | null;
  current_city: string | null;
  experience_level: CustomerExperienceLevel;
  onboarding_status: OnboardingStatus;
  onboarding_current_step: number;
  onboarding_completed_at: string | null;
  /** Where this person goes next; see onboardingNextStep. */
  onboarding_next: OnboardingNext;
  created_at: string;
  updated_at: string;
};

export type CustomerPreferences = {
  experience_level: CustomerExperienceLevel;
  open_to_any_role: boolean;
  open_to_any_location: boolean;
  roles: PreferredRole[];
  locations: PreferredLocation[];
  workplace_types: CustomerWorkplaceType[];
  employment_types: CustomerEmploymentType[];
  updated_at: string;
};

export type CustomerOnboardingData = {
  profile: CustomerProfile;
  preferences: CustomerPreferences;
};

export type CustomerRoleOption = {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  role_family: string;
  aliases: string[];
};

export type CustomerLocationOption = {
  key: string;
  label: string;
  country_code: string;
  country_name: string;
  state_or_region: string | null;
  city: string | null;
  location_type: "country" | "region" | "city";
  normalized_location_id: string | null;
};

export type CustomerPublicJob = {
  id: string;
  title: string;
  company_id: string;
  company_name: string;
  company_logo_url: string | null;
  normalized_role_id: string | null;
  normalized_role_name: string | null;
  job_category_id: string;
  job_category_name: string;
  locations: {
    original_location: string;
    city: string | null;
    state_or_region: string | null;
    country: string | null;
    country_code: string | null;
    location_type: "city" | "country" | "region" | "remote" | "unknown";
  }[];
  workplace_type: "remote" | "hybrid" | "onsite" | "unknown";
  employment_type: string;
  seniority_level: string;
  description_excerpt: string | null;
  salary_ranges: {
    min: number | null;
    max: number | null;
    currency: string | null;
    period: string;
    location: string | null;
  }[];
  source_published_at: string | null;
  discovered_at: string;
  /** Empty while apply_locked. */
  apply_url: string;
  /** Under 2 days old and the viewer isn't Premium (shared/apply-access.ts). */
  apply_locked?: boolean;
  /** When anyone can apply; only with apply_locked. */
  apply_opens_at?: string;
};

export type CustomerPublicCompany = {
  id: string;
  name: string;
  slug: string;
  website_domain: string;
  logo_url: string | null;
  industry: string | null;
  headquarters_city: string | null;
  headquarters_country: string | null;
  description: string | null;
  active_job_count: number;
};

export class CustomerError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;
  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function sanitizeCustomerRedirect(
  target: string | null | undefined,
  fallback = "/home",
): string {
  if (!target || typeof target !== "string") return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (/[\u0000-\u001f\\]/.test(trimmed)) return fallback;
  if (trimmed === "/admin" || trimmed.startsWith("/admin/")) return fallback;
  if (trimmed.startsWith("/api/") || trimmed === "/api") return fallback;
  return trimmed;
}

function cleanOptionalText(
  value: unknown,
  maxLength: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const clean = value
    .replace(/\u0000/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return null;
  if (clean.length > maxLength) return undefined;
  return clean;
}

export type ProfileUpdateInput = {
  display_name?: string | null;
  current_job_title?: string | null;
  current_country_code?: string | null;
  current_city?: string | null;
  experience_level?: CustomerExperienceLevel;
};

export function validateProfileUpdate(raw: unknown): ProfileUpdateInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new CustomerError(
      400,
      "INVALID_INPUT",
      "Submit a profile update object.",
    );
  }
  const source = raw as Record<string, unknown>;
  const allowed = new Set([
    "display_name",
    "current_job_title",
    "current_country_code",
    "current_city",
    "experience_level",
  ]);
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) {
      throw new CustomerError(
        400,
        "PROTECTED_FIELDS",
        "Remove unsupported or protected fields from profile update.",
      );
    }
  }
  const fields: Record<string, string> = {};
  const data: ProfileUpdateInput = {};

  if (Object.hasOwn(source, "display_name")) {
    if (
      source.display_name !== null &&
      typeof source.display_name !== "string"
    ) {
      fields.display_name = "Enter a valid display name.";
    } else {
      const cleaned = cleanOptionalText(source.display_name, 100);
      if (cleaned === undefined && source.display_name !== null) {
        fields.display_name = "Display name must be 100 characters or fewer.";
      } else {
        data.display_name = cleaned ?? null;
      }
    }
  }
  if (Object.hasOwn(source, "current_job_title")) {
    if (
      source.current_job_title !== null &&
      typeof source.current_job_title !== "string"
    ) {
      fields.current_job_title = "Enter a valid job title.";
    } else {
      const cleaned = cleanOptionalText(source.current_job_title, 160);
      if (cleaned === undefined && source.current_job_title !== null) {
        fields.current_job_title = "Job title must be 160 characters or fewer.";
      } else {
        data.current_job_title = cleaned ?? null;
      }
    }
  }
  if (Object.hasOwn(source, "current_country_code")) {
    const val = source.current_country_code;
    if (val === null || val === "") {
      data.current_country_code = null;
    } else if (
      typeof val !== "string" ||
      !/^[A-Z]{2}$/.test(val.trim().toUpperCase())
    ) {
      fields.current_country_code = "Choose a valid 2-letter country code.";
    } else {
      data.current_country_code = val.trim().toUpperCase();
    }
  }
  if (Object.hasOwn(source, "current_city")) {
    if (
      source.current_city !== null &&
      typeof source.current_city !== "string"
    ) {
      fields.current_city = "Enter a valid city name.";
    } else {
      const cleaned = cleanOptionalText(source.current_city, 120);
      if (cleaned === undefined && source.current_city !== null) {
        fields.current_city = "City name must be 120 characters or fewer.";
      } else {
        data.current_city = cleaned ?? null;
      }
    }
  }
  if (Object.hasOwn(source, "experience_level")) {
    if (
      typeof source.experience_level !== "string" ||
      !customerExperienceLevels.includes(
        source.experience_level as CustomerExperienceLevel,
      )
    ) {
      fields.experience_level = "Choose an experience level.";
    } else {
      data.experience_level =
        source.experience_level as CustomerExperienceLevel;
    }
  }

  if (Object.keys(fields).length) {
    throw new CustomerError(
      400,
      "VALIDATION_FAILED",
      "Check the highlighted profile fields.",
      fields,
    );
  }
  return data;
}

export type PreferencesUpdateInput = {
  experience_level?: CustomerExperienceLevel;
  open_to_any_role?: boolean;
  open_to_any_location?: boolean;
  roles?: PreferredRoleInput[];
  locations?: PreferredLocationInput[];
  workplace_types?: CustomerWorkplaceType[];
  employment_types?: CustomerEmploymentType[];
  onboarding_current_step?: number;
};

export function validatePreferencesUpdate(
  raw: unknown,
  allowStep = false,
): PreferencesUpdateInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new CustomerError(
      400,
      "INVALID_INPUT",
      "Submit a valid preferences payload.",
    );
  }
  const source = raw as Record<string, unknown>;
  const allowed = new Set([
    "experience_level",
    "open_to_any_role",
    "open_to_any_location",
    "roles",
    "locations",
    "workplace_types",
    "employment_types",
    ...(allowStep ? ["onboarding_current_step"] : []),
  ]);
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) {
      throw new CustomerError(
        400,
        "PROTECTED_FIELDS",
        "Remove unsupported or protected fields from preferences.",
      );
    }
  }

  const fields: Record<string, string> = {};
  const out: PreferencesUpdateInput = {};

  if (Object.hasOwn(source, "experience_level")) {
    if (
      typeof source.experience_level !== "string" ||
      !customerExperienceLevels.includes(
        source.experience_level as CustomerExperienceLevel,
      )
    ) {
      fields.experience_level = "Choose a supported experience level.";
    } else {
      out.experience_level = source.experience_level as CustomerExperienceLevel;
    }
  }

  if (Object.hasOwn(source, "open_to_any_role")) {
    if (typeof source.open_to_any_role !== "boolean") {
      fields.open_to_any_role = "Invalid role preference flag.";
    } else {
      out.open_to_any_role = source.open_to_any_role;
    }
  }

  if (Object.hasOwn(source, "open_to_any_location")) {
    if (typeof source.open_to_any_location !== "boolean") {
      fields.open_to_any_location = "Invalid location preference flag.";
    } else {
      out.open_to_any_location = source.open_to_any_location;
    }
  }

  if (Object.hasOwn(source, "roles")) {
    if (!Array.isArray(source.roles)) {
      fields.roles = "Submit a list of target job roles.";
    } else if (source.roles.length > 10) {
      fields.roles = "Select up to 10 preferred roles.";
    } else {
      const seenNorm = new Set<string>();
      const seenCustom = new Set<string>();
      const cleanRoles: PreferredRoleInput[] = [];
      for (const item of source.roles) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          fields.roles = "Invalid role selection.";
          break;
        }
        const entry = item as Record<string, unknown>;
        const normId =
          typeof entry.normalized_role_id === "string"
            ? entry.normalized_role_id.trim()
            : null;
        const customText =
          typeof entry.custom_role_text === "string"
            ? entry.custom_role_text
                .replace(/\u0000/g, "")
                .replace(/\s+/g, " ")
                .trim()
            : null;
        if ((normId && customText) || (!normId && !customText)) {
          fields.roles =
            "Each role must be either a standardized role or a custom title.";
          break;
        }
        if (normId) {
          if (!seenNorm.has(normId)) {
            seenNorm.add(normId);
            cleanRoles.push({
              normalized_role_id: normId,
              custom_role_text: null,
            });
          }
        } else if (customText) {
          if (customText.length > 120) {
            fields.roles =
              "Custom role titles must be 120 characters or fewer.";
            break;
          }
          const key = customText.toLowerCase();
          if (!seenCustom.has(key)) {
            seenCustom.add(key);
            cleanRoles.push({
              normalized_role_id: null,
              custom_role_text: customText,
            });
          }
        }
      }
      if (!fields.roles) out.roles = cleanRoles;
    }
  }

  if (Object.hasOwn(source, "locations")) {
    if (!Array.isArray(source.locations)) {
      fields.locations = "Submit a list of preferred locations.";
    } else if (source.locations.length > 10) {
      fields.locations = "Select up to 10 preferred locations.";
    } else {
      const seenLoc = new Set<string>();
      const cleanLocs: PreferredLocationInput[] = [];
      for (const item of source.locations) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          fields.locations = "Invalid location selection.";
          break;
        }
        const entry = item as Record<string, unknown>;
        const cc =
          typeof entry.country_code === "string"
            ? entry.country_code.trim().toUpperCase()
            : "";
        const cn =
          typeof entry.country_name === "string"
            ? entry.country_name.replace(/\s+/g, " ").trim()
            : "";
        const locType = entry.location_type;
        if (
          !/^[A-Z]{2}$/.test(cc) ||
          !cn ||
          cn.length > 120 ||
          !["country", "region", "city"].includes(String(locType))
        ) {
          fields.locations = "Choose valid countries, regions, or cities.";
          break;
        }
        const state = cleanOptionalText(entry.state_or_region, 120) ?? null;
        const city = cleanOptionalText(entry.city, 120) ?? null;
        const normLocId =
          cleanOptionalText(entry.normalized_location_id, 200) ?? null;
        const key = [
          cc,
          (state ?? "").toLowerCase(),
          (city ?? "").toLowerCase(),
          String(locType),
        ].join("|");
        if (!seenLoc.has(key)) {
          seenLoc.add(key);
          cleanLocs.push({
            country_code: cc,
            country_name: cn,
            state_or_region: state,
            city,
            location_type: locType as "country" | "region" | "city",
            normalized_location_id: normLocId,
          });
        }
      }
      if (!fields.locations) out.locations = cleanLocs;
    }
  }

  if (Object.hasOwn(source, "workplace_types")) {
    if (!Array.isArray(source.workplace_types)) {
      fields.workplace_types = "Submit a list of workplace preferences.";
    } else {
      const valid = new Set<CustomerWorkplaceType>();
      for (const w of source.workplace_types) {
        if (
          typeof w !== "string" ||
          !customerWorkplaceTypes.includes(w as CustomerWorkplaceType)
        ) {
          fields.workplace_types = "Choose valid workplace preferences.";
          break;
        }
        valid.add(w as CustomerWorkplaceType);
      }
      if (!fields.workplace_types) out.workplace_types = [...valid];
    }
  }

  if (Object.hasOwn(source, "employment_types")) {
    if (!Array.isArray(source.employment_types)) {
      fields.employment_types = "Submit a list of employment preferences.";
    } else {
      const valid = new Set<CustomerEmploymentType>();
      for (const e of source.employment_types) {
        if (
          typeof e !== "string" ||
          !customerEmploymentTypes.includes(e as CustomerEmploymentType)
        ) {
          fields.employment_types = "Choose valid employment types.";
          break;
        }
        valid.add(e as CustomerEmploymentType);
      }
      if (!fields.employment_types) out.employment_types = [...valid];
    }
  }

  if (allowStep && Object.hasOwn(source, "onboarding_current_step")) {
    const step = Number(source.onboarding_current_step);
    if (!Number.isInteger(step) || step < 1 || step > 6) {
      fields.onboarding_current_step = "Invalid onboarding step.";
    } else {
      out.onboarding_current_step = step;
    }
  }

  if (Object.keys(fields).length) {
    throw new CustomerError(
      400,
      "VALIDATION_FAILED",
      "Check the highlighted preference fields.",
      fields,
    );
  }
  return out;
}
