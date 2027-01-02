import type { Pool } from "pg";
import type { AuthenticatedUser } from "../authorization.ts";
import { readJson } from "../input.ts";
import { CustomerError } from "../../src/shared/customer.ts";
import {
  validateApplyClickInput,
  validateCompanyDirectoryParams,
  validateJobReportInput,
} from "../../src/shared/customer-completion.ts";
import {
  EXPLORE_DEFAULT_WINDOW,
  parseCustomerSearchParams,
} from "../../src/shared/jobs-discovery.ts";
import { companyAbout } from "./company-about.ts";
import {
  getPublicCompanyProfile,
  listPublicCompanies,
} from "./companies-directory.ts";
import {
  deriveAnonymousKey,
  getPublicJobDetail,
  recordJobApplyClick,
  submitCustomerJobReport,
} from "./job-detail.ts";
import { peekSeoCatalogue } from "./seo-catalogue.ts";
import { loadJobSignals } from "./signals.ts";
import {
  countJobsEverFound,
  getPublicFilterFacets,
  getPublicSuggestions,
  searchPublicJobs,
} from "./search.ts";

export function createPublicJobsService(
  pool: Pool,
  options?: {
    resolveOptionalUser?: (
      request: Request,
    ) => Promise<AuthenticatedUser | null>;
    checkOrigin?: (request: Request) => Promise<void>;
    analyticsSalt?: string;
  },
) {
  async function checkRateLimit(
    key: string,
    maxPerWindow: number,
    windowMs: number,
    message: string,
  ) {
    const now = Date.now();
    try {
      const { rows } = await pool.query(
        `insert into directapply_auth."rateLimit"(key, count, "lastRequest")
         values ($1, 1, $2)
         on conflict (key) do update set
           count = case
             when directapply_auth."rateLimit"."lastRequest" < $2 - $3 then 1
             else directapply_auth."rateLimit".count + 1
           end,
           "lastRequest" = case
             when directapply_auth."rateLimit"."lastRequest" < $2 - $3 then $2
             else directapply_auth."rateLimit"."lastRequest"
           end
         returning count`,
        [key, now, windowMs],
      );
      if (Number(rows[0]?.count ?? 0) > maxPerWindow) {
        throw new CustomerError(429, "RATE_LIMITED", message);
      }
    } catch (error) {
      if (error instanceof CustomerError) throw error;
      // Do not fail public search if rate-limit table cleanup overlaps
    }
  }

  function clientIp(request: Request) {
    return (
      request.headers.get("cf-connecting-ip")?.trim().slice(0, 64) ||
      "127.0.0.1"
    );
  }

  return async function publicDiscoveryApi(
    request: Request,
    path: string,
  ): Promise<Response> {
    try {
      const ip = clientIp(request);

      const applyClickMatch = /^\/api\/jobs\/([^/]+)\/apply-click$/.exec(path);
      if (applyClickMatch) {
        if (request.method !== "POST") {
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "POST" } },
          );
        }
        await options?.checkOrigin?.(request);
        await checkRateLimit(
          `public-apply-click:${ip}`,
          60,
          60_000,
          "Too many outbound click requests. Please pause briefly.",
        );
        const body = await readJson(request).catch(() => ({}));
        const parsed = validateApplyClickInput(body);
        const user = options?.resolveOptionalUser
          ? await options.resolveOptionalUser(request).catch(() => null)
          : null;
        const result = await recordJobApplyClick(pool, {
          jobIdOrSlug: decodeURIComponent(applyClickMatch[1]),
          userId: user?.id ?? null,
          sourceContext: parsed.source_context,
          sessionKey: user
            ? null
            : deriveAnonymousKey(ip, options?.analyticsSalt || "apply-click"),
        });
        return Response.json(result, {
          status: 202,
          headers: { "Cache-Control": "no-store" },
        });
      }

      const reportMatch = /^\/api\/jobs\/([^/]+)\/report$/.exec(path);
      if (reportMatch) {
        if (request.method !== "POST") {
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "POST" } },
          );
        }
        await options?.checkOrigin?.(request);
        const user = options?.resolveOptionalUser
          ? await options.resolveOptionalUser(request).catch(() => null)
          : null;
        await checkRateLimit(
          `job-report:${user?.id ?? ip}`,
          10,
          600_000,
          "You have submitted several job reports recently. Please wait before submitting another.",
        );
        const parsed = validateJobReportInput(await readJson(request));
        const result = await submitCustomerJobReport(pool, {
          jobIdOrSlug: decodeURIComponent(reportMatch[1]),
          userId: user?.id ?? null,
          reporterKey: user
            ? null
            : deriveAnonymousKey(ip, options?.analyticsSalt || "job-report"),
          reason: parsed.reason,
          description: parsed.description,
        });
        return Response.json(result, {
          status: 201,
          headers: { "Cache-Control": "no-store" },
        });
      }

      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "GET" } },
        );
      }

      await checkRateLimit(
        `public-jobs:${ip}`,
        180,
        60_000,
        "Too many job search requests. Please pause briefly and try again.",
      );
      const url = new URL(request.url);
      const params = url.searchParams;

      if (path === "/api/jobs") {
        const filters = parseCustomerSearchParams(params);
        const viewer = request.headers.has("cookie")
          ? await options?.resolveOptionalUser?.(request).catch(() => null)
          : null;
        return Response.json(
          await searchPublicJobs(pool, filters, {
            logAnalytics: true,
            signals: viewer ? await loadJobSignals(pool, viewer.id) : null,
          }),
        );
      }

      if (path === "/api/jobs/recent") {
        const filters = parseCustomerSearchParams(params, {
          sort: "discovered",
          defaultLimit: 20,
        });
        // Latest found first, the date the card shows.
        filters.sort = "discovered";
        return Response.json(await searchPublicJobs(pool, filters));
      }

      if (path === "/api/jobs/suggestions") {
        const q = params.get("q") ?? "";
        if (q.length > 120 || /\u0000/.test(q)) {
          throw new CustomerError(
            400,
            "INVALID_QUERY",
            "Suggestion query must be 120 characters or fewer.",
          );
        }
        // The rest of the query string is the page's current filters, so each
        // count matches the results shown after the pick (Dec 14 review).
        const contextParams = new URLSearchParams(params);
        for (const key of ["q", "cursor", "sort", "limit", "welcome"])
          contextParams.delete(key);
        const context = parseCustomerSearchParams(contextParams);
        if (!contextParams.has("discovered"))
          context.discovered = EXPLORE_DEFAULT_WINDOW;
        return Response.json({
          suggestions: await getPublicSuggestions(pool, q, context),
        });
      }

      if (path === "/api/jobs/filters") {
        // The same parameters as /api/jobs, so counts are for that list.
        return Response.json(
          await getPublicFilterFacets(pool, parseCustomerSearchParams(params)),
        );
      }

      if (path === "/api/jobs/found") {
        const roles = params.getAll("role");
        const titles = params.getAll("title").map((title) => title.trim());
        if (
          roles.length + titles.length > 10 ||
          [...roles, ...titles].some(
            (value) => value.length < 2 || value.length > 100,
          ) ||
          /\u0000/.test([...roles, ...titles].join(""))
        )
          throw new CustomerError(
            400,
            "INVALID_QUERY",
            "Give up to 10 roles of 2 to 100 characters.",
          );
        return Response.json(await countJobsEverFound(pool, roles, titles));
      }

      const jobDetailMatch = /^\/api\/jobs\/([^/]+)$/.exec(path);
      if (jobDetailMatch) {
        const detail = await getPublicJobDetail(
          pool,
          decodeURIComponent(jobDetailMatch[1]),
        );
        return Response.json(detail, {
          status: detail.availability === "closed" ? 410 : 200,
          headers:
            detail.availability === "closed"
              ? { "Cache-Control": "no-store" }
              : {},
        });
      }

      if (path === "/api/companies") {
        const dirFilters = validateCompanyDirectoryParams(params);
        return Response.json(await listPublicCompanies(pool, dirFilters));
      }

      const compJobsMatch = /^\/api\/companies\/([^/]+)\/jobs$/.exec(path);
      if (compJobsMatch) {
        const company = await getPublicCompanyProfile(
          pool,
          decodeURIComponent(compJobsMatch[1]),
        );
        const filters = parseCustomerSearchParams(params);
        filters.companies = [company.slug];
        const feed = await searchPublicJobs(pool, filters);
        const about = companyAbout(peekSeoCatalogue(pool), company);
        return Response.json({ company, about, ...feed });
      }

      const compProfileMatch = /^\/api\/companies\/([^/]+)$/.exec(path);
      if (compProfileMatch) {
        const company = await getPublicCompanyProfile(
          pool,
          decodeURIComponent(compProfileMatch[1]),
        );
        return Response.json({ company });
      }

      return Response.json(
        { error: "Unknown public discovery route" },
        { status: 404 },
      );
    } catch (error) {
      if (error instanceof CustomerError) {
        return Response.json(
          {
            error: error.message,
            code: error.code,
            fields: error.fields,
          },
          {
            status: error.status,
            headers: error.status === 429 ? { "Retry-After": "60" } : {},
          },
        );
      }
      throw error;
    }
  };
}
