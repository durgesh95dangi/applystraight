import type { Pool, PoolClient } from "pg";
import english from "i18n-iso-countries/langs/en.json" with { type: "json" };
import type { AuthenticatedUser } from "../authorization.ts";
import {
  CustomerError,
  type CustomerExperienceLevel,
  type CustomerLocationOption,
  type CustomerOnboardingData,
  type CustomerPreferences,
  type CustomerProfile,
  type CustomerPublicCompany,
  type CustomerPublicJob,
  type CustomerRoleOption,
  type CustomerWorkplaceType,
  type CustomerEmploymentType,
  type OnboardingStepInput,
  type PreferencesUpdateInput,
  type ProfileUpdateInput,
  onboardingNextStep,
} from "../../src/shared/customer.ts";

const ISO_COUNTRIES: { code: string; name: string }[] = Object.entries(
  english.countries,
)
  .filter(([code]) => code !== "XK")
  .map(([code, names]) => ({
    code,
    name: Array.isArray(names) ? names[0] : names,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function createCustomerRepository(pool: Pool) {
  async function withCustomerTx<T>(
    userId: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(
        "select set_config('directapply.customer_id', $1, true)",
        [userId],
      );
      const value = await fn(client);
      await client.query("commit");
      return value;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async function ensureRecords(client: PoolClient, userId: string) {
    await client.query(
      `insert into public.customer_profiles (user_id) values ($1)
       on conflict (user_id) do nothing`,
      [userId],
    );
    await client.query(
      `insert into public.customer_job_preferences (user_id) values ($1)
       on conflict (user_id) do nothing`,
      [userId],
    );
  }

  async function loadProfile(
    client: PoolClient,
    user: AuthenticatedUser,
  ): Promise<CustomerProfile> {
    await ensureRecords(client, user.id);
    const { rows } = await client.query(
      `select p.*, u.name as auth_name, u.email as auth_email, u."emailVerified" as auth_verified, u.role as auth_role,
              not exists (
                select 1 from directapply_auth.account a
                where a."userId" = u.id
                  and (a."providerId" <> 'credential' or a.password is not null)
              ) as needs_password
       from public.customer_profiles p
       join directapply_auth."user" u on u.id = p.user_id
       where p.user_id = $1`,
      [user.id],
    );
    const row = rows[0];
    if (!row) {
      throw new CustomerError(
        404,
        "PROFILE_NOT_FOUND",
        "Customer profile not found.",
      );
    }
    return {
      id: row.id,
      user_id: row.user_id,
      name: row.auth_name,
      email: row.auth_email,
      email_verified: Boolean(row.auth_verified),
      role: row.auth_role,
      display_name: row.display_name,
      avatar_url: row.avatar_url,
      current_job_title: row.current_job_title,
      current_country_code: row.current_country_code,
      current_city: row.current_city,
      experience_level: row.experience_level as CustomerExperienceLevel,
      onboarding_status: row.onboarding_status,
      onboarding_current_step: row.onboarding_current_step,
      onboarding_completed_at: row.onboarding_completed_at
        ? (row.onboarding_completed_at as Date).toISOString()
        : null,
      onboarding_next: onboardingNextStep({
        onboarding_status: row.onboarding_status,
        onboarding_current_step: row.onboarding_current_step,
        name: row.auth_name,
        display_name: row.display_name,
        // Admins sign in with a password already; never asked here.
        needs_password:
          row.auth_role !== "admin" && Boolean(row.needs_password),
      }),
      created_at: (row.created_at as Date).toISOString(),
      updated_at: (row.updated_at as Date).toISOString(),
    };
  }

  async function loadPreferences(
    client: PoolClient,
    userId: string,
  ): Promise<CustomerPreferences> {
    await ensureRecords(client, userId);
    const prefRow = (
      await client.query(
        "select experience_level, open_to_any_role, open_to_any_location, updated_at from public.customer_job_preferences where user_id = $1",
        [userId],
      )
    ).rows[0];

    const roles = (
      await client.query(
        `select pr.id, pr.normalized_role_id, r.name as role_name, r.category_id, c.name as category_name, r.role_family, pr.custom_role_text, pr.preference_priority
         from public.customer_preferred_roles pr
         left join public.job_roles r on r.id = pr.normalized_role_id
         left join public.job_categories c on c.id = r.category_id
         where pr.user_id = $1
         order by pr.preference_priority asc, pr.created_at asc`,
        [userId],
      )
    ).rows;

    const locations = (
      await client.query(
        `select id, country_code, country_name, state_or_region, city, location_type, normalized_location_id, preference_priority
         from public.customer_preferred_locations
         where user_id = $1
         order by preference_priority asc, created_at asc`,
        [userId],
      )
    ).rows;

    const workplaces = (
      await client.query(
        "select workplace_type from public.customer_preferred_workplace_types where user_id = $1 order by workplace_type asc",
        [userId],
      )
    ).rows.map((r) => r.workplace_type as CustomerWorkplaceType);

    const employments = (
      await client.query(
        "select employment_type from public.customer_preferred_employment_types where user_id = $1 order by employment_type asc",
        [userId],
      )
    ).rows.map((r) => r.employment_type as CustomerEmploymentType);

    return {
      experience_level: prefRow.experience_level as CustomerExperienceLevel,
      open_to_any_role: Boolean(prefRow.open_to_any_role),
      open_to_any_location: Boolean(prefRow.open_to_any_location),
      roles,
      locations,
      workplace_types: workplaces,
      employment_types: employments,
      updated_at: (prefRow.updated_at as Date).toISOString(),
    };
  }

  async function writePreferencesInTx(
    client: PoolClient,
    userId: string,
    input: PreferencesUpdateInput,
  ) {
    await ensureRecords(client, userId);
    if (
      input.experience_level !== undefined ||
      input.open_to_any_role !== undefined ||
      input.open_to_any_location !== undefined
    ) {
      await client.query(
        `update public.customer_job_preferences
         set experience_level = coalesce($2, experience_level),
             open_to_any_role = coalesce($3, open_to_any_role),
             open_to_any_location = coalesce($4, open_to_any_location),
             updated_at = clock_timestamp()
         where user_id = $1`,
        [
          userId,
          input.experience_level ?? null,
          input.open_to_any_role ?? null,
          input.open_to_any_location ?? null,
        ],
      );
      if (input.experience_level !== undefined) {
        await client.query(
          `update public.customer_profiles
           set experience_level = $2, updated_at = clock_timestamp()
           where user_id = $1`,
          [userId, input.experience_level],
        );
      }
    }

    if (input.roles !== undefined) {
      const normalizedIds = input.roles
        .map((r) => r.normalized_role_id)
        .filter((id): id is string => Boolean(id));
      if (normalizedIds.length) {
        const existing = await client.query(
          "select id from public.job_roles where id = any($1::text[]) and is_enabled",
          [normalizedIds],
        );
        const found = new Set(existing.rows.map((r) => r.id as string));
        const missing = normalizedIds.filter((id) => !found.has(id));
        if (missing.length) {
          throw new CustomerError(
            400,
            "INVALID_ROLE",
            "One or more selected roles are unavailable.",
            { roles: "Choose available standardized roles." },
          );
        }
      }
      await client.query(
        "delete from public.customer_preferred_roles where user_id = $1",
        [userId],
      );
      for (let idx = 0; idx < input.roles.length; idx++) {
        const item = input.roles[idx];
        await client.query(
          `insert into public.customer_preferred_roles (user_id, normalized_role_id, custom_role_text, preference_priority)
           values ($1, $2, $3, $4)`,
          [
            userId,
            item.normalized_role_id ?? null,
            item.custom_role_text ?? null,
            idx + 1,
          ],
        );
      }
    }

    if (input.locations !== undefined) {
      await client.query(
        "delete from public.customer_preferred_locations where user_id = $1",
        [userId],
      );
      for (let idx = 0; idx < input.locations.length; idx++) {
        const loc = input.locations[idx];
        await client.query(
          `insert into public.customer_preferred_locations
             (user_id, country_code, country_name, state_or_region, city, location_type, normalized_location_id, preference_priority)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            userId,
            loc.country_code,
            loc.country_name,
            loc.state_or_region ?? null,
            loc.city ?? null,
            loc.location_type,
            loc.normalized_location_id ?? null,
            idx + 1,
          ],
        );
      }
    }

    if (input.workplace_types !== undefined) {
      await client.query(
        "delete from public.customer_preferred_workplace_types where user_id = $1",
        [userId],
      );
      for (const wp of input.workplace_types) {
        await client.query(
          "insert into public.customer_preferred_workplace_types (user_id, workplace_type) values ($1, $2)",
          [userId, wp],
        );
      }
    }

    if (input.employment_types !== undefined) {
      await client.query(
        "delete from public.customer_preferred_employment_types where user_id = $1",
        [userId],
      );
      for (const emp of input.employment_types) {
        await client.query(
          "insert into public.customer_preferred_employment_types (user_id, employment_type) values ($1, $2)",
          [userId, emp],
        );
      }
    }
  }

  async function getFullState(
    user: AuthenticatedUser,
  ): Promise<CustomerOnboardingData> {
    return withCustomerTx(user.id, async (client) => ({
      profile: await loadProfile(client, user),
      preferences: await loadPreferences(client, user.id),
    }));
  }

  async function updateProfile(
    user: AuthenticatedUser,
    input: ProfileUpdateInput,
  ): Promise<CustomerProfile> {
    return withCustomerTx(user.id, async (client) => {
      await ensureRecords(client, user.id);
      const sets: string[] = [];
      const values: unknown[] = [user.id];
      const add = (col: string, val: unknown) => {
        values.push(val);
        sets.push(`${col} = $${values.length}`);
      };
      if (Object.hasOwn(input, "display_name"))
        add("display_name", input.display_name ?? null);
      if (Object.hasOwn(input, "current_job_title"))
        add("current_job_title", input.current_job_title ?? null);
      if (Object.hasOwn(input, "current_country_code"))
        add("current_country_code", input.current_country_code ?? null);
      if (Object.hasOwn(input, "current_city"))
        add("current_city", input.current_city ?? null);
      if (Object.hasOwn(input, "experience_level") && input.experience_level)
        add("experience_level", input.experience_level);

      if (sets.length) {
        sets.push("updated_at = clock_timestamp()");
        await client.query(
          `update public.customer_profiles set ${sets.join(", ")} where user_id = $1`,
          values,
        );
      }
      if (Object.hasOwn(input, "experience_level") && input.experience_level) {
        await client.query(
          `update public.customer_job_preferences set experience_level = $2, updated_at = clock_timestamp() where user_id = $1`,
          [user.id, input.experience_level],
        );
      }
      if (input.display_name) {
        await client.query(
          `update directapply_auth."user" set name = $2, "updatedAt" = now() where id = $1`,
          [user.id, input.display_name],
        );
      }
      return loadProfile(client, user);
    });
  }

  async function updatePreferences(
    user: AuthenticatedUser,
    input: PreferencesUpdateInput,
  ): Promise<CustomerPreferences> {
    return withCustomerTx(user.id, async (client) => {
      const before = await loadPreferences(client, user.id);
      await writePreferencesInTx(client, user.id, input);
      const after = await loadPreferences(client, user.id);
      assertNoPreferenceEmptied(before, after);
      return after;
    });
  }

  async function saveOnboardingProgress(
    user: AuthenticatedUser,
    input: PreferencesUpdateInput,
  ): Promise<CustomerOnboardingData> {
    return withCustomerTx(user.id, async (client) => {
      await writePreferencesInTx(client, user.id, input);
      const step = input.onboarding_current_step;
      await client.query(
        `update public.customer_profiles
         set onboarding_status = case when onboarding_status = 'completed' then 'completed' else 'in_progress' end,
             onboarding_current_step = coalesce($2, onboarding_current_step),
             updated_at = clock_timestamp()
         where user_id = $1`,
        [user.id, step ?? null],
      );
      return {
        profile: await loadProfile(client, user),
        preferences: await loadPreferences(client, user.id),
      };
    });
  }

  async function completeOnboarding(
    user: AuthenticatedUser,
    input?: PreferencesUpdateInput,
  ): Promise<CustomerOnboardingData> {
    return withCustomerTx(user.id, async (client) => {
      if (input) {
        await writePreferencesInTx(client, user.id, input);
      }
      const prefs = await loadPreferences(client, user.id);
      if (!prefs.open_to_any_role && prefs.roles.length === 0) {
        throw new CustomerError(
          400,
          "ROLES_REQUIRED",
          "Select at least one target job role or choose Open to any role.",
          { roles: "Select at least one role or mark Open to any role." },
        );
      }
      await client.query(
        `update public.customer_profiles
         set onboarding_status = 'completed',
             onboarding_current_step = 6,
             onboarding_completed_at = coalesce(onboarding_completed_at, clock_timestamp()),
             updated_at = clock_timestamp()
         where user_id = $1`,
        [user.id],
      );
      return {
        profile: await loadProfile(client, user),
        preferences: prefs,
      };
    });
  }

  async function searchRoles(
    query: string,
    categoryId?: string,
    options: { all?: boolean } = {},
  ): Promise<{
    categories: { id: string; name: string }[];
    roles: CustomerRoleOption[];
  }> {
    const categories = (
      await pool.query(
        "select id, name from public.job_categories where is_enabled order by display_order asc, name asc",
      )
    ).rows;
    const term = query.trim();
    const values: unknown[] = [];
    const conditions = ["r.is_enabled", "r.onboarding_enabled", "c.is_enabled"];
    if (categoryId) {
      values.push(categoryId);
      conditions.push(`r.category_id = $${values.length}`);
    }
    if (term) {
      values.push(`%${term.replace(/[\\%_]/g, "\\$&")}%`);
      const p = `$${values.length}`;
      conditions.push(
        `(r.name ilike ${p} or r.role_family ilike ${p} or c.name ilike ${p} or exists (select 1 from public.role_aliases a where a.role_id = r.id and a.is_enabled and a.title ilike ${p}))`,
      );
    }
    const roles = (
      await pool.query(
        `select r.id, r.name, r.category_id, c.name as category_name, r.role_family,
                coalesce((select array_agg(distinct a.title order by a.title) from public.role_aliases a where a.role_id = r.id and a.is_enabled), '{}') as aliases
         from public.job_roles r
         join public.job_categories c on c.id = r.category_id
         where ${conditions.join(" and ")}
         order by c.display_order asc, r.name asc
         limit ${options.all ? 5000 : 120}`,
        values,
      )
    ).rows as CustomerRoleOption[];

    return { categories, roles };
  }

  async function searchLocations(
    query: string,
  ): Promise<CustomerLocationOption[]> {
    const q = query.trim().toLowerCase();
    const results: CustomerLocationOption[] = [];
    const seen = new Set<string>();

    const matchingCountries = q
      ? ISO_COUNTRIES.filter(
          (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q,
        ).slice(0, 15)
      : ISO_COUNTRIES.filter((c) =>
          ["US", "GB", "CA", "DE", "IN", "AU", "FR", "NL", "SG"].includes(
            c.code,
          ),
        );

    for (const c of matchingCountries) {
      const key = `country|${c.code}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        key,
        label: c.name,
        country_code: c.code,
        country_name: c.name,
        state_or_region: null,
        city: null,
        location_type: "country",
        normalized_location_id: `country:${c.code}`,
      });
    }

    const dbParams: unknown[] = [];
    let where =
      "country_code is not null and country is not null and location_type in ('city', 'region') and (city is not null or state_or_region is not null)";
    if (q) {
      dbParams.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
      where += ` and (city ilike $1 or state_or_region ilike $1 or country ilike $1)`;
    }
    const { rows } = await pool.query(
      `select country_code, max(country) as country_name, state_or_region, city, location_type, count(*)::int as cnt
       from public.job_effective_locations
       where ${where}
       group by country_code, state_or_region, city, location_type
       order by cnt desc
       limit 60`,
      dbParams,
    );
    for (const row of rows) {
      const countryObj = ISO_COUNTRIES.find((c) => c.code === row.country_code);
      const countryName = countryObj?.name ?? row.country_name;
      const cityName = typeof row.city === "string" ? row.city.trim() : null;
      const regionName =
        typeof row.state_or_region === "string"
          ? row.state_or_region.trim()
          : null;
      const redundantRegion =
        regionName &&
        ((cityName && regionName.toLowerCase() === cityName.toLowerCase()) ||
          regionName.toLowerCase() === String(countryName).toLowerCase() ||
          regionName.toLowerCase() === String(row.country_code).toLowerCase() ||
          /^(uk|united kindom|great britain)$/i.test(regionName));
      const cleanRegion = redundantRegion ? null : regionName;
      const dedupeKey =
        row.location_type === "city" && cityName
          ? `city|${row.country_code}|${cityName.toLowerCase()}`
          : `${row.location_type}|${row.country_code}|${(cleanRegion ?? "").toLowerCase()}|${(cityName ?? "").toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const key = `${row.location_type}|${row.country_code}|${row.state_or_region ?? ""}|${row.city ?? ""}`;
      const parts = [cityName, cleanRegion, countryName].filter(Boolean);
      results.push({
        key,
        label: parts.join(", "),
        country_code: row.country_code,
        country_name: countryName,
        state_or_region: row.state_or_region,
        city: row.city,
        location_type: row.location_type === "region" ? "region" : "city",
        normalized_location_id: key,
      });
    }
    return results.slice(0, 35);
  }

  /**
   * Projects only customer-eligible active published jobs using effective values.
   * Deliberately excludes raw payloads, internal notes, ATS errors, override history, and audit fields.
   */
  async function getEligibleJobsProjection(
    limit = 12,
  ): Promise<CustomerPublicJob[]> {
    const bounded = Math.max(1, Math.min(50, Math.floor(limit)));
    const { rows } = await pool.query(
      `select
         j.id,
         e.title_normalized as title,
         c.id as company_id,
         c.name as company_name,
         c.logo_url as company_logo_url,
         e.normalized_role_id,
         r.name as normalized_role_name,
         e.job_category_id,
         cat.name as job_category_name,
         e.workplace_type,
         e.employment_type,
         e.seniority_level,
         e.data->'locations' as locations,
         e.data->'salary_ranges' as salary_ranges,
         left(nullif(btrim(e.data->>'description_text'), ''), 260) as description_excerpt,
         j.source_published_at,
         j.first_seen_at as discovered_at,
         e.data->>'apply_url' as apply_url
       from public.jobs j
       join public.companies c on c.id = j.company_id
       join public.job_effective_values e on e.job_id = j.id
       join public.job_categories cat on cat.id = e.job_category_id
       left join public.job_roles r on r.id = e.normalized_role_id
       where j.is_customer_eligible
         and c.status = 'active'
         and e.data->>'apply_url' is not null
       order by coalesce(j.source_published_at, j.first_seen_at) desc, j.id desc
       limit $1`,
      [bounded],
    );

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      company_id: row.company_id,
      company_name: row.company_name,
      company_logo_url: row.company_logo_url ?? null,
      normalized_role_id: row.normalized_role_id ?? null,
      normalized_role_name: row.normalized_role_name ?? null,
      job_category_id: row.job_category_id,
      job_category_name: row.job_category_name,
      locations: Array.isArray(row.locations) ? row.locations : [],
      workplace_type: row.workplace_type,
      employment_type: row.employment_type,
      seniority_level: row.seniority_level,
      description_excerpt: row.description_excerpt ?? null,
      salary_ranges: Array.isArray(row.salary_ranges) ? row.salary_ranges : [],
      source_published_at: row.source_published_at
        ? (row.source_published_at as Date).toISOString()
        : null,
      discovered_at: (row.discovered_at as Date).toISOString(),
      apply_url: row.apply_url,
    }));
  }

  /**
   * Projects safe company directory cards without exposing internal_notes, ATS boards, or sync errors.
   */
  async function getEligibleCompaniesProjection(
    limit = 12,
  ): Promise<CustomerPublicCompany[]> {
    const bounded = Math.max(1, Math.min(50, Math.floor(limit)));
    const { rows } = await pool.query(
      `select
         c.id,
         c.name,
         c.slug,
         c.website_domain,
         c.logo_url,
         c.industry,
         c.headquarters_city,
         c.headquarters_country,
         left(nullif(btrim(c.description), ''), 240) as description,
         (select count(*)::int from public.jobs j where j.company_id = c.id and j.is_customer_eligible) as active_job_count
       from public.companies c
       where c.status = 'active'
       order by active_job_count desc, c.name asc
       limit $1`,
      [bounded],
    );
    return rows;
  }

  /**
   * Saves one onboarding screen (name, role or preferences) and moves the
   * step forward. The step never moves back, so a refresh or a second tab
   * cannot undo progress. Preferences (answered or skipped) finish onboarding.
   */
  async function saveOnboardingStep(
    user: AuthenticatedUser,
    input: OnboardingStepInput,
  ): Promise<CustomerOnboardingData> {
    return withCustomerTx(user.id, async (client) => {
      await ensureRecords(client, user.id);
      const advance = (step: number) =>
        client.query(
          `update public.customer_profiles
           set onboarding_status = case when onboarding_status = 'completed' then 'completed' else 'in_progress' end,
               onboarding_current_step = greatest(onboarding_current_step, $2),
               updated_at = clock_timestamp()
           where user_id = $1`,
          [user.id, step],
        );
      if (input.step === "name") {
        await client.query(
          `update public.customer_profiles set display_name = $2, updated_at = clock_timestamp() where user_id = $1`,
          [user.id, input.name],
        );
        await client.query(
          `update directapply_auth."user" set name = $2, "updatedAt" = now() where id = $1`,
          [user.id, input.name],
        );
        await advance(2);
      } else if (input.step === "role") {
        const current = await loadProfile(client, user);
        if (current.onboarding_next === "name")
          throw new CustomerError(
            409,
            "NAME_FIRST",
            "Tell us your name first.",
          );
        await writePreferencesInTx(client, user.id, {
          roles: input.roles,
          open_to_any_role: false,
        });
        await advance(3);
      } else {
        const prefs = await loadPreferences(client, user.id);
        if (!prefs.open_to_any_role && prefs.roles.length === 0)
          throw new CustomerError(409, "ROLE_FIRST", "Pick a role first.");
        // First onboarding needs a password (email-code accounts only).
        if ((await loadProfile(client, user)).onboarding_next === "password")
          throw new CustomerError(
            409,
            "PASSWORD_FIRST",
            "Set a password first.",
          );
        if (!input.skip) {
          await writePreferencesInTx(client, user.id, {
            locations: input.locations ?? [],
            open_to_any_location: !input.locations?.length,
            workplace_types: input.workplace_types ?? [],
            experience_level: input.experience_level ?? "open",
          });
        }
        await client.query(
          `update public.customer_profiles
           set onboarding_status = 'completed',
               onboarding_current_step = 6,
               onboarding_completed_at = coalesce(onboarding_completed_at, clock_timestamp()),
               updated_at = clock_timestamp()
           where user_id = $1`,
          [user.id],
        );
      }
      return {
        profile: await loadProfile(client, user),
        preferences: await loadPreferences(client, user.id),
      };
    });
  }

  return {
    getFullState,
    updateProfile,
    updatePreferences,
    saveOnboardingStep,
    saveOnboardingProgress,
    completeOnboarding,
    searchRoles,
    searchLocations,
    getEligibleJobsProjection,
    getEligibleCompaniesProjection,
  };
}

/**
 * Durga's rule (16 Dec 2026): from the profile a customer can switch a
 * preference but never empty one they already had. Roles and locations also
 * count "Open to any role" / "No location preference" as a value. A list that
 * was already empty (onboarding skipped) may stay empty.
 */
export function assertNoPreferenceEmptied(
  before: CustomerPreferences,
  after: CustomerPreferences,
) {
  const checks: [string, string, boolean, boolean][] = [
    [
      "roles",
      "Keep at least one target role, or choose Open to any role.",
      before.open_to_any_role || before.roles.length > 0,
      after.open_to_any_role || after.roles.length > 0,
    ],
    [
      "locations",
      "Keep at least one location, or choose No location preference.",
      before.open_to_any_location || before.locations.length > 0,
      after.open_to_any_location || after.locations.length > 0,
    ],
    [
      "workplace_types",
      "Keep at least one workplace.",
      before.workplace_types.length > 0,
      after.workplace_types.length > 0,
    ],
    [
      "employment_types",
      "Keep at least one job type.",
      before.employment_types.length > 0,
      after.employment_types.length > 0,
    ],
  ];
  for (const [field, message, had, has] of checks) {
    if (had && !has)
      throw new CustomerError(400, "PREFERENCE_REQUIRED", message, {
        [field]: message,
      });
  }
}
