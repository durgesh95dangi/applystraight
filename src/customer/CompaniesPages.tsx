import {
  BackIcon,
  CompanyIcon,
  ExternalIcon,
  JobIcon,
  LocationIcon,
} from "@/components/ui/icons";
import { useEffect, useMemo, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FilterPanel } from "@/components/ui/filter-panel";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { CompanyCard } from "@/components/customer/CompanyCard";
import {
  FilterChip,
  SearchInput,
  useUrlSyncedQuery,
} from "@/components/customer/Controls";
import {
  Avatar,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/customer/Feedback";
import { safeExternalUrl } from "@/components/customer/Formatting";
import { JobCard } from "@/components/customer/JobCard";
import {
  CustomerPageContainer,
  PageHeader,
  SectionHeader,
} from "@/components/customer/PageHeader";
import {
  fetchJobFilterFacets,
  fetchPublicCompanies,
  fetchPublicCompanyJobs,
} from "@/lib/customer/discovery";
import { readPageData } from "@/lib/customer/page-data";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import type {
  CompanyAbout,
  CompanyDirectoryFilters,
  CompanyDirectorySort,
  CustomerCompanyDirectoryItem,
  CustomerCompanyDirectoryResponse,
  CustomerCompanyProfile,
} from "../shared/customer-completion";
import {
  parseCustomerSearchParams,
  type CustomerFeedResponse,
  type CustomerFilterFacets,
  type CustomerJobCardItem,
  type CustomerSortOption,
  type DiscoveryWorkplaceFilter,
} from "../shared/jobs-discovery";
import {
  COMPANIES_DESCRIPTION,
  companyDocumentTitle,
  companyLead,
  companyPageDescription,
  companyPageTitle,
  MIN_INDEXED_COMPANY_JOBS,
} from "../shared/seo-text";

function parseCompanyUrlFilters(
  params: URLSearchParams,
): CompanyDirectoryFilters {
  const q = (params.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const industry = params.get("industry")?.trim() || null;
  const country = params.get("country")?.trim() || null;
  const size = params.get("size")?.trim() || null;
  const hasJobs =
    params.get("has_jobs") === "true" || params.get("has_jobs") === "1";
  const sortRaw = params.get("sort") || "jobs_desc";
  const sort: CompanyDirectorySort =
    sortRaw === "name_asc" || sortRaw === "recent" ? sortRaw : "jobs_desc";
  return {
    q,
    industry,
    country,
    size,
    hasJobs,
    sort,
    limit: 24,
    cursor: null,
  };
}

function companyFiltersToUrl(
  filters: CompanyDirectoryFilters,
): URLSearchParams {
  const p = new URLSearchParams();
  if (filters.q) p.set("q", filters.q);
  if (filters.industry) p.set("industry", filters.industry);
  if (filters.country) p.set("country", filters.country);
  if (filters.size) p.set("size", filters.size);
  if (filters.hasJobs) p.set("has_jobs", "true");
  if (filters.sort !== "jobs_desc") p.set("sort", filters.sort);
  return p;
}

export function CompaniesDirectoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(
    () => parseCompanyUrlFilters(searchParams),
    [searchParams],
  );

  useCustomerDocumentMeta({
    title: "Companies",
    description: COMPANIES_DESCRIPTION,
    canonicalPath: "/companies",
    // The server's own tag stays: open to search engines, but not a search
    // or filter, which would be an endless number of addresses.
    robots: null,
  });

  const { draftQ, setDraftQ, markCommitted } = useUrlSyncedQuery(
    filters.q,
    (clean) => {
      commitFilters({ ...filters, q: clean });
    },
  );
  // From the page's own HTML when a guest opened it directly (page-data.ts):
  // the list without a search or filter.
  const [first] = useState(() =>
    searchParams.size
      ? null
      : readPageData<CustomerCompanyDirectoryResponse>("/companies"),
  );
  const [response, setResponse] =
    useState<CustomerCompanyDirectoryResponse | null>(first);
  const [items, setItems] = useState<CustomerCompanyDirectoryItem[]>(
    first?.items ?? [],
  );
  const [loading, setLoading] = useState(!first);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftFilters, setDraftFilters] =
    useState<CompanyDirectoryFilters>(filters);

  function commitFilters(next: CompanyDirectoryFilters) {
    markCommitted(next.q);
    setSearchParams(companyFiltersToUrl(next), { replace: true });
  }

  const queryKey = useMemo(
    () => companyFiltersToUrl(filters).toString(),
    [filters],
  );

  useEffect(() => {
    const controller = new AbortController();
    // The list from the HTML stays on screen while a fresh one loads, and when
    // the API doesn't answer: search engines can't open it.
    const hasFirst = first !== null && !queryKey && reloadNonce === 0;
    if (!hasFirst) setLoading(true);
    setError(null);
    setLoadMoreError(null);

    fetchPublicCompanies(filters, controller.signal)
      .then((res) => {
        setResponse(res);
        setItems(res.items);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (hasFirst) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load company directory.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [queryKey, filters, reloadNonce, first]);

  async function handleLoadMore() {
    if (!response?.next_cursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const next = await fetchPublicCompanies({
        ...filters,
        cursor: response.next_cursor,
      });
      setResponse(next);
      setItems((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...next.items.filter((c) => !seen.has(c.id))];
      });
    } catch (err) {
      setLoadMoreError(
        err instanceof Error
          ? err.message
          : "Could not load additional companies.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  function clearFilters() {
    markCommitted("");
    setDraftQ("");
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  const activeChips: { key: string; label: string; remove: () => void }[] = [];
  if (filters.q) {
    activeChips.push({
      key: "q",
      label: `Search: "${filters.q}"`,
      remove: () => {
        setDraftQ("");
        commitFilters({ ...filters, q: "" });
      },
    });
  }
  if (filters.industry) {
    activeChips.push({
      key: "ind",
      label: `Industry: ${filters.industry}`,
      remove: () => commitFilters({ ...filters, industry: null }),
    });
  }
  if (filters.country) {
    activeChips.push({
      key: "ctry",
      label: `HQ: ${filters.country}`,
      remove: () => commitFilters({ ...filters, country: null }),
    });
  }
  if (filters.size) {
    activeChips.push({
      key: "size",
      label: `Size: ${filters.size}`,
      remove: () => commitFilters({ ...filters, size: null }),
    });
  }
  if (filters.hasJobs) {
    activeChips.push({
      key: "open",
      label: "With open jobs",
      remove: () => commitFilters({ ...filters, hasJobs: false }),
    });
  }

  const filterForm = (
    target: CompanyDirectoryFilters,
    onChange: (next: CompanyDirectoryFilters) => void,
  ) => (
    <div className="grid gap-4 text-left">
      <div className="flex items-center gap-2.5">
        <Checkbox
          id="comp-has-jobs"
          checked={target.hasJobs}
          onCheckedChange={(checked) =>
            onChange({ ...target, hasJobs: checked === true })
          }
        />
        <Label
          htmlFor="comp-has-jobs"
          className="min-w-0 cursor-pointer text-left leading-5"
        >
          With open jobs only
        </Label>
      </div>

      <div className="grid min-w-0 gap-1.5">
        <Label
          htmlFor="comp-industry-select"
          className="block text-left leading-5"
        >
          Industry
        </Label>
        <SelectField
          id="comp-industry-select"
          aria-label="Filter by industry"
          value={target.industry ?? ""}
          onValueChange={(val) =>
            onChange({ ...target, industry: val || null })
          }
        >
          <SelectOption value="">All industries</SelectOption>
          {(response?.facets.industries ?? []).map((opt) => (
            <SelectOption key={opt.value} value={opt.value}>
              {opt.value} ({opt.count})
            </SelectOption>
          ))}
        </SelectField>
      </div>

      <div className="grid min-w-0 gap-1.5">
        <Label
          htmlFor="comp-country-select"
          className="block text-left leading-5"
        >
          Headquarters country
        </Label>
        <SelectField
          id="comp-country-select"
          aria-label="Filter by headquarters country"
          value={target.country ?? ""}
          onValueChange={(val) => onChange({ ...target, country: val || null })}
        >
          <SelectOption value="">All countries</SelectOption>
          {(response?.facets.countries ?? []).map((opt) => (
            <SelectOption key={opt.value} value={opt.value}>
              {opt.value} ({opt.count})
            </SelectOption>
          ))}
        </SelectField>
      </div>

      {(response?.facets.sizes.length ?? 0) > 0 && (
        <div className="grid min-w-0 gap-1.5">
          <Label
            htmlFor="comp-size-select"
            className="block text-left leading-5"
          >
            Company size
          </Label>
          <SelectField
            id="comp-size-select"
            aria-label="Filter by company size"
            value={target.size ?? ""}
            onValueChange={(val) => onChange({ ...target, size: val || null })}
          >
            <SelectOption value="">All sizes</SelectOption>
            {(response?.facets.sizes ?? []).map((opt) => (
              <SelectOption key={opt.value} value={opt.value}>
                {opt.value} employees ({opt.count})
              </SelectOption>
            ))}
          </SelectField>
        </div>
      )}
    </div>
  );

  return (
    <CustomerPageContainer className="space-y-6">
      <PageHeader
        eyebrow="Employer Directory"
        title="Companies"
        description="Browse organizations whose official career pages connect to ApplyStraight."
        actions={
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/explore">Explore all jobs</Link>
          </Button>
        }
      />

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          const rawValue =
            (
              e.currentTarget.querySelector(
                'input[type="search"]',
              ) as HTMLInputElement | null
            )?.value ?? draftQ;
          if (rawValue !== draftQ) setDraftQ(rawValue);
          commitFilters({
            ...filters,
            q: rawValue.replace(/\s+/g, " ").trim(),
          });
        }}
      >
        <div className="min-w-0 flex-1">
          <SearchInput
            label="Search companies"
            value={draftQ}
            onChange={(val) => {
              setDraftQ(val);
              if (val === "") commitFilters({ ...filters, q: "" });
            }}
            placeholder="Search by company name, domain, industry, or headquarters…"
          />
        </div>
        <Button type="submit" className="shrink-0 gap-2">
          Search
        </Button>
      </form>

      <div className="space-y-3">
        <Card padding="toolbar">
          <div className="flex flex-wrap items-center gap-2.5">
            <FilterPanel
              title="Filter companies"
              description="Filter employers by industry, headquarters, size, or open jobs."
              count={activeChips.length}
              open={drawerOpen}
              onOpenChange={(next) => {
                if (next) setDraftFilters(filters);
                setDrawerOpen(next);
              }}
              clearLabel="Reset"
              onClear={() =>
                setDraftFilters(parseCompanyUrlFilters(new URLSearchParams()))
              }
              onApply={() => commitFilters(draftFilters)}
            >
              {filterForm(draftFilters, setDraftFilters)}
            </FilterPanel>

            <p className="text-sm text-muted-foreground">
              {loading ? (
                "Loading companies…"
              ) : response ? (
                <>
                  <strong className="font-semibold text-foreground tabular-nums">
                    {response.total.toLocaleString()}
                  </strong>{" "}
                  {response.total === 1 ? "company" : "companies"}
                </>
              ) : (
                "0 companies"
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Label
              htmlFor="companies-sort-select"
              className="hidden shrink-0 text-xs font-medium whitespace-nowrap text-muted-foreground sm:inline"
            >
              Sort by
            </Label>
            <SelectField
              id="companies-sort-select"
              aria-label="Sort companies by"
              value={filters.sort}
              onValueChange={(val) =>
                commitFilters({ ...filters, sort: val as CompanyDirectorySort })
              }
            >
              <SelectOption value="jobs_desc">Most open roles</SelectOption>
              <SelectOption value="name_asc">
                Company name (A to Z)
              </SelectOption>
              <SelectOption value="recent">Recently added</SelectOption>
            </SelectField>
          </div>
        </Card>

        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <FilterChip
                key={chip.key}
                label={chip.label}
                onRemove={chip.remove}
              />
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-10 text-xs"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          </div>
        )}
      </div>

      <section aria-label="Companies list" className="min-w-0 space-y-4">
        {error ? (
          <ErrorState
            title="Unable to load companies"
            description={error}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : loading ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={CompanyIcon}
            title={
              activeChips.length > 0
                ? "No companies match your active filters"
                : "No active public companies available yet"
            }
            description={
              activeChips.length > 0
                ? "Try removing a filter or searching another company name."
                : "Active employer profiles connected to ApplyStraight appear here."
            }
            action={
              activeChips.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {items.map((company) => (
                <CompanyCard key={company.id} company={company} />
              ))}
            </div>

            {loadMoreError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{loadMoreError}</AlertDescription>
              </Alert>
            )}

            {response?.has_more && response.next_cursor && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 min-h-12 px-6"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  {loadingMore
                    ? "Loading more companies…"
                    : "Load more companies"}
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </CustomerPageContainer>
  );
}

/** "acme-labs" -> "Acme Labs": the tab title until the company has loaded. */
const nameFromSlug = (slug: string) =>
  slug
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ") || "Company";

/** A short list of links as pills. Role pages are not screens of the app. */
function AboutLinks({
  title,
  links,
}: {
  title: string;
  links: CompanyAbout["roles"];
}) {
  if (!links.length) return null;
  return (
    <div>
      <SectionHeader title={title} />
      <ul className="flex flex-wrap gap-2">
        {links.map((item) => (
          <li key={item.href}>
            <Button asChild variant="outline" className="min-h-11">
              {item.href.startsWith("/companies/") ? (
                <Link to={item.href}>{item.label}</Link>
              ) : (
                <a href={item.href}>{item.label}</a>
              )}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The same questions, answers and links as in the page's own HTML. */
function CompanyAboutSection({
  name,
  about,
}: {
  name: string;
  about: CompanyAbout;
}) {
  return (
    <section aria-label={`About jobs at ${name}`} className="space-y-8">
      <div>
        <SectionHeader title={`Questions about ${name}`} />
        <Card>
          <CardContent className="space-y-5 p-5 sm:p-6">
            {about.faqs.map((item) => (
              <div key={item.q}>
                <h3 className="font-medium">{item.q}</h3>
                <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
                  {item.a}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <AboutLinks title="Roles it hires for" links={about.roles} />
      {about.similar && (
        <AboutLinks title={about.similar.title} links={about.similar.links} />
      )}
    </section>
  );
}

export function CompanyProfilePage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const parsedFilters = useMemo(() => {
    try {
      return parseCustomerSearchParams(searchParams);
    } catch {
      return parseCustomerSearchParams(new URLSearchParams());
    }
  }, [searchParams]);

  const { draftQ, setDraftQ, markCommitted } = useUrlSyncedQuery(
    parsedFilters.q,
    (clean) => {
      updateJobParams((next) => {
        if (clean) next.set("q", clean);
        else next.delete("q");
      });
    },
  );
  // From the page's own HTML when it was opened directly (page-data.ts). It
  // has the unfiltered list.
  const [first] = useState(() =>
    searchParams.size
      ? null
      : readPageData<
          CustomerFeedResponse & {
            company: CustomerCompanyProfile;
            about?: CompanyAbout | null;
          }
        >(`/companies/${slug}`),
  );
  const [company, setCompany] = useState<CustomerCompanyProfile | null>(
    first?.company ?? null,
  );
  const [about, setAbout] = useState(first?.about ?? null);
  const [feed, setFeed] = useState<CustomerFeedResponse | null>(first);
  const [jobs, setJobs] = useState<CustomerJobCardItem[]>(first?.items ?? []);
  /** When the newest job was found; only the unfiltered list knows. */
  const [newest, setNewest] = useState(first?.items[0]?.discovered_at ?? null);
  /** The filters the list on screen belongs to. */
  const [shownKey, setShownKey] = useState(first ? "" : null);
  const [facets, setFacets] = useState<CustomerFilterFacets | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const queryKey = searchParams.toString();

  useEffect(() => {
    const controller = new AbortController();
    fetchJobFilterFacets(controller.signal)
      .then((res) => setFacets(res))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError(null);

    fetchPublicCompanyJobs(slug, parsedFilters, controller.signal)
      .then((res) => {
        setCompany(res.company);
        setAbout(res.about ?? null);
        setFeed(res);
        setJobs(res.items);
        setShownKey(queryKey);
        if (!queryKey) setNewest(res.items[0]?.discovered_at ?? null);
        if (slug !== res.company.slug) {
          navigate(
            `/companies/${res.company.slug}${queryKey ? `?${queryKey}` : ""}`,
            { replace: true },
          );
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const status = (err as { status?: number })?.status;
        if (status === 404) {
          setNotFound(true);
          setCompany(null);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load company profile.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [slug, queryKey, parsedFilters, reloadNonce, navigate]);

  useCustomerDocumentMeta({
    title: company
      ? companyDocumentTitle(company.name, company.active_job_count)
      : notFound
        ? "Company not found"
        : companyPageTitle(nameFromSlug(slug)),
    description: company
      ? companyPageDescription(company.name, company.active_job_count)
      : "Public company profile on ApplyStraight.",
    canonicalPath: company ? `/companies/${company.slug}` : undefined,
    // While loading, or when the API doesn't answer, the server's tag stays.
    robots: company
      ? company.active_job_count >= MIN_INDEXED_COMPANY_JOBS
        ? "index, follow"
        : "noindex, follow"
      : notFound
        ? "noindex, nofollow"
        : null,
  });

  function updateJobParams(mutator: (next: URLSearchParams) => void) {
    const next = new URLSearchParams(searchParams);
    next.delete("cursor");
    mutator(next);
    markCommitted(next.get("q") ?? "");
    setSearchParams(next, { replace: true });
  }

  async function handleLoadMoreJobs() {
    if (!company || !feed?.next_cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await fetchPublicCompanyJobs(company.slug, {
        ...parsedFilters,
        cursor: feed.next_cursor,
      });
      setFeed(next);
      setJobs((prev) => {
        const seen = new Set(prev.map((j) => j.id));
        const merged = [...prev, ...next.items.filter((j) => !seen.has(j.id))];
        return merged;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load more openings.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading && !company) {
    return (
      <CustomerPageContainer className="space-y-6">
        <LoadingSkeleton rows={4} />
      </CustomerPageContainer>
    );
  }

  if (notFound) {
    return (
      <CustomerPageContainer className="space-y-6">
        <Button asChild variant="ghost" className="min-h-11 gap-2">
          <Link to="/companies">
            <BackIcon />
            All companies
          </Link>
        </Button>
        <EmptyState
          icon={CompanyIcon}
          title="Company not found"
          description="This employer profile is currently unavailable on ApplyStraight."
          action={
            <Button asChild className="min-h-11">
              <Link to="/companies">Browse company directory</Link>
            </Button>
          }
        />
      </CustomerPageContainer>
    );
  }

  if (error && !company) {
    return (
      <CustomerPageContainer className="space-y-6">
        <ErrorState
          title="Could not load company profile"
          description={error}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      </CustomerPageContainer>
    );
  }

  if (!company) return null;

  const hq = [company.headquarters_city, company.headquarters_country]
    .filter(Boolean)
    .join(", ");
  // All three are left out by the server without Premium.
  const websiteHref = safeExternalUrl(company.website_url);
  const careersHref = safeExternalUrl(company.careers_url);
  const linkedinHref = safeExternalUrl(company.linkedin_url);

  return (
    <CustomerPageContainer className="space-y-8">
      <div>
        <Button asChild variant="ghost" className="min-h-11 gap-2 px-2.5">
          <Link to="/companies">
            <BackIcon />
            All companies
          </Link>
        </Button>
      </div>

      {/* Company Overview Header */}
      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <Avatar name={company.name} src={company.logo_url} size="lg" />
              <div className="min-w-0 space-y-2">
                <h1 className="page-title">{companyPageTitle(company.name)}</h1>
                <p className="text-sm text-muted-foreground">
                  {companyLead(company.name, company.active_job_count, newest)}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {company.industry && <span>{company.industry}</span>}
                  {hq && (
                    <span className="inline-flex items-center gap-1">
                      <LocationIcon size="sm" />
                      {hq}
                    </span>
                  )}
                  {company.company_size && (
                    <Badge variant="outline">
                      {company.company_size} employees
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <Badge
              variant={company.active_job_count > 0 ? "secondary" : "outline"}
              className="shrink-0 gap-1.5 self-start"
            >
              <JobIcon size="sm" />
              <span>
                {company.active_job_count === 0
                  ? "No current openings"
                  : `${company.active_job_count} open ${
                      company.active_job_count === 1 ? "role" : "roles"
                    }`}
              </span>
            </Badge>
          </div>

          {company.description && (
            <p className="max-w-prose text-sm leading-relaxed text-muted-foreground sm:text-base">
              {company.description}
            </p>
          )}

          {(websiteHref || careersHref || linkedinHref) && (
            <div className="flex flex-wrap gap-2.5">
              {websiteHref && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-11 gap-1.5"
                >
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>Official website</span>
                    <ExternalIcon size="sm" />
                  </a>
                </Button>
              )}
              {careersHref && (
                <Button asChild size="sm" className="min-h-11 gap-1.5">
                  <a
                    href={careersHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>Official career page</span>
                    <ExternalIcon size="sm" />
                  </a>
                </Button>
              )}
              {linkedinHref && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-11 gap-1.5"
                >
                  <a
                    href={linkedinHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>LinkedIn</span>
                    <ExternalIcon size="sm" />
                  </a>
                </Button>
              )}
            </div>
          )}

          <Alert className="bg-muted/40 py-2.5">
            <AlertDescription className="text-xs text-muted-foreground">
              ApplyStraight collects publicly available job listings directly
              from official employer career pages and is not affiliated with or
              endorsed by {company.name}.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      {/* Company-specific Jobs powered directly by Step 14 search engine */}
      <section
        id="jobs"
        aria-label={`Open jobs at ${company.name}`}
        className="space-y-4"
      >
        <SectionHeader
          title={`Open roles at ${company.name}`}
          description={
            feed
              ? `${feed.total.toLocaleString()} eligible ${feed.total === 1 ? "job" : "jobs"} matching your filters.`
              : "Customer-eligible openings collected from official career boards."
          }
        />

        {/* Inline search + core attribute filters reusing Step 14 query parameters */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <SearchInput
                  label={`Search jobs at ${company.name}`}
                  value={draftQ}
                  onChange={setDraftQ}
                  placeholder={`Search roles at ${company.name}…`}
                />
              </div>
              <div className="md:col-span-2">
                <SelectField
                  aria-label="Filter by workplace"
                  value={parsedFilters.workplaces[0] ?? ""}
                  onValueChange={(val) =>
                    updateJobParams((next) => {
                      if (val)
                        next.set("workplace", val as DiscoveryWorkplaceFilter);
                      else next.delete("workplace");
                    })
                  }
                >
                  <SelectOption value="">All workplaces</SelectOption>
                  <SelectOption value="remote">Remote</SelectOption>
                  <SelectOption value="hybrid">Hybrid</SelectOption>
                  <SelectOption value="onsite">Onsite</SelectOption>
                </SelectField>
              </div>
              <div className="md:col-span-3">
                <SelectField
                  aria-label="Filter by location country"
                  value={parsedFilters.countries[0] ?? ""}
                  onValueChange={(val) =>
                    updateJobParams((next) => {
                      if (val) next.set("country", val);
                      else next.delete("country");
                    })
                  }
                >
                  <SelectOption value="">All locations</SelectOption>
                  {(facets?.countries ?? []).map((c) => (
                    <SelectOption key={c.value} value={c.value}>
                      {c.label}
                    </SelectOption>
                  ))}
                </SelectField>
              </div>
              <div className="md:col-span-2">
                <SelectField
                  aria-label="Sort company jobs"
                  value={parsedFilters.sort}
                  onValueChange={(val) =>
                    updateJobParams((next) =>
                      next.set("sort", val as CustomerSortOption),
                    )
                  }
                >
                  <SelectOption value="discovered">Latest</SelectOption>
                  <SelectOption value="salary_desc">
                    Highest salary
                  </SelectOption>
                </SelectField>
              </div>
            </div>

            {searchParams.size > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-9 text-xs"
                  onClick={() => {
                    markCommitted("");
                    setDraftQ("");
                    setSearchParams(new URLSearchParams(), { replace: true });
                  }}
                >
                  Clear job filters
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {loading && shownKey !== queryKey ? (
          <LoadingSkeleton rows={3} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={JobIcon}
            title={
              company.active_job_count === 0
                ? `No current openings listed for ${company.name}`
                : `No openings match those filters at ${company.name}`
            }
            description={
              company.active_job_count === 0
                ? `There are currently no published customer-eligible jobs for this employer on ApplyStraight.${careersHref ? " You can still check their official career page directly." : ""}`
                : "Try clearing filters or viewing all available openings at this company."
            }
            action={
              <div className="flex flex-wrap gap-2">
                {searchParams.size > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      markCommitted("");
                      setDraftQ("");
                      setSearchParams(new URLSearchParams(), { replace: true });
                    }}
                  >
                    Clear job filters
                  </Button>
                )}
                {careersHref && (
                  <Button
                    asChild
                    variant="outline"
                    className="min-h-11 gap-1.5"
                  >
                    <a
                      href={careersHref}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>Visit {company.name} careers</span>
                      <ExternalIcon />
                    </a>
                  </Button>
                )}
              </div>
            }
          />
        ) : (
          <div className="space-y-4">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} sourceContext="company_profile" />
            ))}
            {feed?.has_more && feed.next_cursor && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 min-h-12 px-6"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMoreJobs()}
                >
                  {loadingMore
                    ? "Loading more jobs…"
                    : "Load more company jobs"}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      {about && <CompanyAboutSection name={company.name} about={about} />}
    </CustomerPageContainer>
  );
}

export default CompaniesDirectoryPage;
