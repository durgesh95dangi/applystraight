import type { Pool } from "pg";
import { CustomerError } from "../../src/shared/customer.ts";
import type {
  CompanyDirectoryFilters,
  CustomerCompanyDirectoryItem,
  CustomerCompanyDirectoryResponse,
  CustomerCompanyProfile,
} from "../../src/shared/customer-completion.ts";
import { getPublicDiscoveryCache, setPublicDiscoveryCache } from "./cache.ts";
import { customerListedSql } from "./duplicates.ts";
import { validateSafeApplyUrl } from "./eligibility.ts";
import {
  companyDisplayDescription,
  companyDisplayName,
  companyWebsite,
} from "../../src/shared/company-display.ts";

type CompanyCursor = {
  v: 1;
  sort: CompanyDirectoryFilters["sort"];
  jobs?: number;
  name: string;
  created?: string;
  id: string;
};

function encodeCompanyCursor(payload: CompanyCursor): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeCompanyCursor(
  raw: string | null,
  expectedSort: CompanyDirectoryFilters["sort"],
): CompanyCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as CompanyCursor;
    if (
      !parsed ||
      parsed.v !== 1 ||
      parsed.sort !== expectedSort ||
      typeof parsed.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(parsed.id) ||
      typeof parsed.name !== "string"
    ) {
      throw new Error("bad company cursor");
    }
    return parsed;
  } catch {
    throw new CustomerError(
      400,
      "INVALID_CURSOR",
      "Pagination cursor is invalid or expired.",
    );
  }
}

function toDirectoryItem(
  row: Record<string, any>,
): CustomerCompanyDirectoryItem {
  // Dec 14 review: website from the careers page domain, never a name match;
  // name never a web address; HTML codes decoded; no domain as description.
  const safeWebsite = validateSafeApplyUrl(
    companyWebsite(row.website_url, row.careers_url),
  );
  return {
    id: String(row.id),
    name: companyDisplayName(String(row.name), String(row.website_domain)),
    slug: String(row.slug),
    website_domain: String(row.website_domain),
    website_url: safeWebsite,
    careers_url: validateSafeApplyUrl(row.careers_url),
    logo_url: validateSafeApplyUrl(row.logo_url),
    industry: typeof row.industry === "string" ? row.industry : null,
    company_size:
      typeof row.company_size === "string" ? row.company_size : null,
    headquarters_city:
      typeof row.headquarters_city === "string" ? row.headquarters_city : null,
    headquarters_country:
      typeof row.headquarters_country === "string"
        ? row.headquarters_country
        : null,
    description: companyDisplayDescription(row.description, row.website_domain),
    active_job_count: Number(row.active_job_count ?? 0),
  };
}

async function getCompanyDirectoryFacets(
  pool: Pool,
): Promise<CustomerCompanyDirectoryResponse["facets"]> {
  const cached =
    getPublicDiscoveryCache<CustomerCompanyDirectoryResponse["facets"]>(
      "company-facets",
    );
  if (cached) return cached;

  const [indRes, countryRes, sizeRes] = await Promise.all([
    pool.query(
      `select industry as value, count(*)::int as count
       from public.companies
       where status = 'active' and industry is not null and btrim(industry) <> ''
       group by industry
       order by count desc, industry asc
       limit 50`,
    ),
    pool.query(
      `select headquarters_country as value, count(*)::int as count
       from public.companies
       where status = 'active'
         and headquarters_country is not null
         and btrim(headquarters_country) <> ''
       group by headquarters_country
       order by count desc, headquarters_country asc
       limit 80`,
    ),
    pool.query(
      `select company_size as value, count(*)::int as count
       from public.companies
       where status = 'active' and company_size is not null
       group by company_size
       order by count desc, company_size asc`,
    ),
  ]);

  const facets: CustomerCompanyDirectoryResponse["facets"] = {
    industries: indRes.rows.map((r) => ({
      value: String(r.value),
      count: Number(r.count),
    })),
    countries: countryRes.rows.map((r) => ({
      value: String(r.value),
      count: Number(r.count),
    })),
    sizes: sizeRes.rows.map((r) => ({
      value: String(r.value),
      count: Number(r.count),
    })),
  };
  setPublicDiscoveryCache("company-facets", facets);
  return facets;
}

export async function listPublicCompanies(
  pool: Pool,
  filters: CompanyDirectoryFilters,
): Promise<CustomerCompanyDirectoryResponse> {
  const cursor = decodeCompanyCursor(filters.cursor, filters.sort);
  const values: unknown[] = [];
  const bind = (val: unknown) => {
    values.push(val);
    return `$${values.length}`;
  };

  const where: string[] = ["c.status = 'active'"];
  if (filters.q) {
    const escaped = filters.q.replace(/[\\%_]/g, "\\$&");
    const pattern = bind(`%${escaped}%`);
    // A web address only from its start: "alten" is in "universaltennis.com",
    // which is another company (Dec 23 test).
    const domain = bind(
      `${escaped.replace(/^(https?:\/\/)?(www\.)?/i, "").replace(/\/.*$/, "")}%`,
    );
    where.push(
      `(c.name ilike ${pattern}
        or regexp_replace(c.website_domain, '^www\\.', '') ilike ${domain}
        or coalesce(c.industry, '') ilike ${pattern}
        or coalesce(c.headquarters_city, '') ilike ${pattern}
        or coalesce(c.headquarters_country, '') ilike ${pattern})`,
    );
  }
  if (filters.industry) {
    where.push(`lower(c.industry) = lower(${bind(filters.industry)})`);
  }
  if (filters.country) {
    where.push(
      `lower(c.headquarters_country) = lower(${bind(filters.country)})`,
    );
  }
  if (filters.size) {
    where.push(`c.company_size = ${bind(filters.size)}`);
  }

  const listedSql = await customerListedSql(pool);
  const eligibleSub = `
    eligible_counts as (
      select j.company_id, count(*)::int as active_job_count
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${listedSql}
      group by j.company_id
    )
  `;

  const baseWhere = where.join(" and ");
  const hasJobsFilter = filters.hasJobs
    ? "and coalesce(ec.active_job_count, 0) > 0"
    : "";

  const countValuesCount = values.length;
  const cursorConditions: string[] = [];
  if (cursor) {
    const pId = bind(cursor.id);
    if (filters.sort === "name_asc") {
      const pName = bind(cursor.name);
      cursorConditions.push(
        `(lower(c.name), c.id) > (${pName}::text, ${pId}::uuid)`,
      );
    } else if (filters.sort === "recent") {
      const pCreated = bind(cursor.created ?? new Date().toISOString());
      cursorConditions.push(
        `(c.created_at, c.id) < (${pCreated}::timestamptz, ${pId}::uuid)`,
      );
    } else {
      const pJobs = bind(cursor.jobs ?? 0);
      const pName = bind(cursor.name);
      cursorConditions.push(
        `(coalesce(ec.active_job_count, 0) < ${pJobs}::int
          or (coalesce(ec.active_job_count, 0) = ${pJobs}::int and (lower(c.name), c.id) > (${pName}::text, ${pId}::uuid)))`,
      );
    }
  }

  const orderBy =
    filters.sort === "name_asc"
      ? "order by lower(c.name) asc, c.id asc"
      : filters.sort === "recent"
        ? "order by c.created_at desc, c.id desc"
        : "order by coalesce(ec.active_job_count, 0) desc, lower(c.name) asc, c.id asc";

  const cursorSql = cursorConditions.length
    ? `and ${cursorConditions.join(" and ")}`
    : "";

  const limitParam = bind(filters.limit + 1);

  const countQuery = `
    with ${eligibleSub}
    select count(*)::int as total
    from public.companies c
    left join eligible_counts ec on ec.company_id = c.id
    where ${baseWhere} ${hasJobsFilter}
  `;

  const countSlice = values.slice(0, countValuesCount);

  const listQuery = `
    with ${eligibleSub}
    select
      c.id,
      c.name,
      c.slug,
      c.website_domain,
      c.website_url,
      c.careers_url,
      c.logo_url,
      c.industry,
      c.company_size,
      c.headquarters_city,
      c.headquarters_country,
      left(nullif(btrim(c.description), ''), 240) as description,
      c.created_at,
      to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_created_at,
      coalesce(ec.active_job_count, 0)::int as active_job_count
    from public.companies c
    left join eligible_counts ec on ec.company_id = c.id
    where ${baseWhere} ${hasJobsFilter} ${cursorSql}
    ${orderBy}
    limit ${limitParam}
  `;

  const [countRes, listRes, facets] = await Promise.all([
    pool.query(countQuery, countSlice),
    pool.query(listQuery, values),
    getCompanyDirectoryFacets(pool),
  ]);

  const total = Number(countRes.rows[0]?.total ?? 0);
  const hasMore = listRes.rows.length > filters.limit;
  const pageRows = hasMore
    ? listRes.rows.slice(0, filters.limit)
    : listRes.rows;

  let nextCursor: string | null = null;
  if (hasMore && pageRows.length > 0) {
    const last = pageRows[pageRows.length - 1];
    nextCursor = encodeCompanyCursor({
      v: 1,
      sort: filters.sort,
      jobs: Number(last.active_job_count ?? 0),
      name: String(last.name).toLowerCase(),
      created: String(
        last.cursor_created_at ?? (last.created_at as Date).toISOString(),
      ),
      id: String(last.id),
    });
  }

  return {
    items: pageRows.map(toDirectoryItem),
    total,
    limit: filters.limit,
    next_cursor: nextCursor,
    has_more: hasMore,
    facets,
  };
}

export async function getPublicCompanyProfile(
  pool: Pool,
  slugOrId: string,
): Promise<CustomerCompanyProfile> {
  const clean = slugOrId.trim().slice(0, 260);
  if (!clean || /\u0000/.test(clean)) {
    throw new CustomerError(404, "COMPANY_NOT_FOUND", "Company not found.");
  }

  const cacheKey = `company-profile:${clean.toLowerCase()}`;
  const cached = getPublicDiscoveryCache<CustomerCompanyProfile>(cacheKey);
  if (cached) return cached;

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      clean,
    );

  const listedSql = await customerListedSql(pool);
  // Never project internal_notes, created_by, or ATS configuration
  const { rows } = await pool.query(
    `
    select
      c.id,
      c.name,
      c.slug,
      c.website_domain,
      c.website_url,
      c.careers_url,
      c.logo_url,
      c.industry,
      c.company_size,
      c.headquarters_city,
      c.headquarters_country,
      nullif(btrim(c.description), '') as description,
      c.linkedin_url,
      (
        select count(*)::int
        from public.jobs j
        join public.job_effective_values e on e.job_id = j.id
        where j.company_id = c.id and ${listedSql}
      ) as active_job_count
    from public.companies c
    where c.status = 'active'
      and (${isUuid ? "c.id = $1::uuid" : "lower(c.slug) = lower($1)"})
    `,
    [clean],
  );

  const row = rows[0];
  if (!row) {
    throw new CustomerError(404, "COMPANY_NOT_FOUND", "Company not found.");
  }

  const profile: CustomerCompanyProfile = {
    ...toDirectoryItem(row),
    linkedin_url: validateSafeApplyUrl(row.linkedin_url),
  };

  setPublicDiscoveryCache(cacheKey, profile);
  return profile;
}
