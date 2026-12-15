import { Compass, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  MultiSelectField,
  SelectField,
  SelectOption,
} from "@/components/ui/select-field";
import { FilterChip } from "@/components/customer/Controls";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/customer/Feedback";
import { JobCard } from "@/components/customer/JobCard";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import {
  fetchJobFilterFacets,
  fetchPublicJobs,
  fetchRecommendedJobs,
} from "@/lib/customer/discovery";
import { useCustomerSession } from "@/lib/customer/session";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { track } from "@/lib/onboarding-analytics";
import { cn } from "@/lib/utils";
import {
  buildSearchQueryString,
  parseCustomerSearchParams,
  type CustomerFeedResponse,
  type CustomerFilterFacets,
  type CustomerJobCardItem,
  type CustomerSearchFilters,
  type CustomerSortOption,
  type DiscoveredWindow,
  type DiscoveryWorkplaceFilter,
  EXPLORE_DEFAULT_WINDOW,
} from "../shared/jobs-discovery";

const DISCOVERED_WINDOW_LABELS: { value: DiscoveredWindow; label: string }[] = [
  { value: "24h", label: "Today" },
  { value: "3d", label: "Last 3 days" },
  { value: "7d", label: "This week" },
  { value: "14d", label: "Last 2 weeks" },
  { value: "30d", label: "This month" },
  { value: "any", label: "Any date" },
];

const DEFAULT_WINDOW: DiscoveredWindow = EXPLORE_DEFAULT_WINDOW;

function createEmptyFilters(): CustomerSearchFilters {
  return {
    q: "",
    roles: [],
    categories: [],
    countries: [],
    regions: [],
    cities: [],
    workplaces: [],
    employments: [],
    seniorities: [],
    companies: [],
    discovered: "any",
    salaryMin: null,
    salaryCurrency: null,
    salaryPeriod: null,
    sort: "published",
    hasExplicitSort: false,
    limit: 20,
    cursor: null,
  };
}

function toggleStringValue(list: string[], val: string): string[] {
  return list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
}

function countActiveFilters(filters: CustomerSearchFilters): number {
  let count = 0;
  if (filters.q) count += 1;
  count += filters.roles.length;
  count += filters.categories.length;
  count += filters.countries.length;
  count += filters.regions.length;
  count += filters.cities.length;
  count += filters.workplaces.length;
  count += filters.employments.length;
  count += filters.seniorities.length;
  count += filters.companies.length;
  if (filters.discovered !== DEFAULT_WINDOW) count += 1;
  if (filters.salaryMin !== null) count += 1;
  return count;
}

function toUrlParams(filters: CustomerSearchFilters): URLSearchParams {
  const clean: Partial<CustomerSearchFilters> = {
    ...filters,
    sort: filters.hasExplicitSort ? filters.sort : undefined,
    cursor: undefined,
    limit: filters.limit !== 20 ? filters.limit : undefined,
  };
  return new URLSearchParams(buildSearchQueryString(clean));
}

/**
 * Role is set in onboarding and changed in Profile, so it is not here. Up
 * front there is only the "Remote only" switch; country, job type and date sit
 * behind one Filters button. Role, categories, cities, companies and salary work
 * from a link and shows as a removable chip, but is not asked for here.
 */
function ExploreFilterBar({
  filters,
  facets,
  roleFilterCount,
  onChange,
}: {
  filters: CustomerSearchFilters;
  facets: CustomerFilterFacets | null;
  /** Roles picked from search or a link (not the saved preference). */
  roleFilterCount: number;
  onChange: (next: CustomerSearchFilters) => void;
}) {
  const set = (patch: Partial<CustomerSearchFilters>) =>
    onChange({ ...filters, ...patch, cursor: null });
  // Same light border as the job cards, so the page has one border colour.
  const field = "w-full min-w-0 border-border shadow-none";
  const menu = "w-72 max-w-full";
  const remoteOnly =
    filters.workplaces.length === 1 && filters.workplaces[0] === "remote";
  // The role picked from search counts too, so the badge matches the chips.
  const hiddenCount =
    roleFilterCount +
    filters.countries.length +
    filters.employments.length +
    (filters.discovered !== DEFAULT_WINDOW ? 1 : 0);

  return (
    <div className="flex items-center justify-between gap-3">
      <Label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium">
        <Switch
          checked={remoteOnly}
          onCheckedChange={(on) =>
            set({
              workplaces: (on ? ["remote"] : []) as DiscoveryWorkplaceFilter[],
            })
          }
        />
        Remote only
      </Label>

      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="min-h-10 gap-2 border-border shadow-none"
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filters
            {hiddenCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs leading-5 font-semibold text-primary-foreground tabular-nums">
                {hiddenCount}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 max-w-full space-y-4 p-4">
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Location</Label>
            <MultiSelectField
              aria-label="Location"
              allLabel="Anywhere"
              summaryLabel={(n) => `${n} countries`}
              options={facets?.countries ?? []}
              selected={filters.countries}
              searchable
              searchPlaceholder="Search countries…"
              closeOnSelect
              onClear={() => set({ countries: [] })}
              onToggle={(value) =>
                set({ countries: toggleStringValue(filters.countries, value) })
              }
              className={field}
              contentClassName={menu}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Job type</Label>
            <MultiSelectField
              aria-label="Job type"
              allLabel="Any job type"
              summaryLabel={(n) => `${n} job types`}
              options={facets?.employments ?? []}
              selected={filters.employments}
              onClear={() => set({ employments: [] })}
              onToggle={(value) =>
                set({
                  employments: toggleStringValue(filters.employments, value),
                })
              }
              className={field}
              contentClassName={menu}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Date found</Label>
            <SelectField
              aria-label="Date found"
              value={filters.discovered}
              onValueChange={(value) =>
                set({ discovered: value as DiscoveredWindow })
              }
              className={field}
            >
              {DISCOVERED_WINDOW_LABELS.map((win) => (
                <SelectOption key={win.value} value={win.value}>
                  {win.label}
                </SelectOption>
              ))}
            </SelectField>
          </div>
          {hiddenCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() =>
                set({
                  roles: [],
                  countries: [],
                  employments: [],
                  discovered: DEFAULT_WINDOW,
                })
              }
            >
              Reset filters
            </Button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
function SortField({
  filters,
  onChange,
}: {
  filters: CustomerSearchFilters;
  onChange: (next: CustomerSearchFilters) => void;
}) {
  return (
    <SelectField
      aria-label="Sort jobs by"
      size="sm"
      value={filters.sort}
      onValueChange={(value) =>
        onChange({
          ...filters,
          sort: value as CustomerSortOption,
          hasExplicitSort: true,
          cursor: null,
        })
      }
      className="w-44 border-border shadow-none"
    >
      {(filters.q || filters.sort === "relevance") && (
        <SelectOption value="relevance">Best match</SelectOption>
      )}
      <SelectOption value="published">Newest first</SelectOption>
      <SelectOption value="discovered">Recently found</SelectOption>
      <SelectOption value="salary_desc">Highest salary</SelectOption>
      {filters.sort === "company" && (
        <SelectOption value="company">Company (A–Z)</SelectOption>
      )}
      {filters.sort === "salary_asc" && (
        <SelectOption value="salary_asc">Lowest salary</SelectOption>
      )}
    </SelectField>
  );
}

function ListHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border pb-2">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  useCustomerDocumentMeta({
    title: "Explore Jobs",
    description:
      "Search and filter publicly available jobs collected directly from official company career pages.",
    canonicalPath: "/explore",
    robots: searchParams.size > 0 ? "noindex, follow" : "index, follow",
  });
  const parsedState = useMemo(() => {
    try {
      const parsed = parseCustomerSearchParams(searchParams);
      // New jobs are the point of the page: default to this week.
      if (!searchParams.has("discovered")) parsed.discovered = DEFAULT_WINDOW;
      return {
        filters: parsed,
        paramError: null as string | null,
      };
    } catch (error) {
      return {
        filters: createEmptyFilters(),
        paramError:
          error instanceof Error
            ? error.message
            : "Some filter parameters in this URL are invalid.",
      };
    }
  }, [searchParams]);

  const { status, data } = useCustomerSession();
  const [matches, setMatches] = useState<CustomerJobCardItem[]>([]);
  const [broaderMatches, setBroaderMatches] = useState<CustomerJobCardItem[]>(
    [],
  );
  const [elsewhereMatches, setElsewhereMatches] = useState<
    CustomerJobCardItem[]
  >([]);
  const [matchesLoaded, setMatchesLoaded] = useState(false);
  // "Jobs for you" stays while only the bar filters are used; a search or a
  // filter from a link (role, category, company…) shows plain results instead.
  const barOnlyKeys = new Set([
    "workplace",
    "country",
    "employment",
    "discovered",
    "adjacent",
  ]);
  // ?welcome=1 marks the first visit right after onboarding: remember it for
  // the first_results_viewed event, then drop it from the address.
  const firstVisit = useRef(searchParams.get("welcome") === "1");
  useEffect(() => {
    if (!searchParams.has("welcome")) return;
    const cleaned = new URLSearchParams(searchParams);
    cleaned.delete("welcome");
    setSearchParams(cleaned, { replace: true });
  }, [searchParams, setSearchParams]);
  const showMatches =
    status === "authenticated" &&
    [...searchParams.keys()].every(
      (key) => barOnlyKeys.has(key) || key === "welcome",
    );
  useEffect(() => {
    setMatches([]);
    setBroaderMatches([]);
    setElsewhereMatches([]);
    setMatchesLoaded(false);
    if (!showMatches) return;
    const controller = new AbortController();
    // Hand-picked similar roles are always fetched; the page shows them only
    // when the chosen role has few jobs (no switch).
    fetchRecommendedJobs({ limit: 30, adjacent: true }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setMatches(result.exact_matches);
          setBroaderMatches(result.broader_matches);
          setElsewhereMatches(result.elsewhere_matches ?? []);
          setMatchesLoaded(true);
          if (firstVisit.current) {
            firstVisit.current = false;
            track("first_results_viewed", {
              result_count:
                result.exact_matches.length +
                result.broader_matches.length +
                (result.elsewhere_matches?.length ?? 0),
              used_fallback: result.exact_matches.length === 0,
            });
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [showMatches, data]);
  const { filters: urlFilters, paramError } = parsedState;
  // Signed in with a chosen role and no search: "All jobs" also lists only
  // that role (by each job's stored role tag), so no unrelated titles appear.
  const preferredRoleIds = useMemo(
    () =>
      (data?.preferences?.roles ?? [])
        .map((role) => role.normalized_role_id)
        .filter((id): id is string => Boolean(id)),
    [data],
  );
  const filters = useMemo(
    () =>
      showMatches && preferredRoleIds.length && !urlFilters.roles.length
        ? { ...urlFilters, roles: preferredRoleIds }
        : urlFilters,
    [showMatches, preferredRoleIds, urlFilters],
  );
  const roleFromPreferences = filters !== urlFilters;
  const queryKey = useMemo(() => toUrlParams(filters).toString(), [filters]);

  const [facets, setFacets] = useState<CustomerFilterFacets | null>(null);
  const [feed, setFeed] = useState<CustomerFeedResponse | null>(null);
  const [items, setItems] = useState<CustomerJobCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  function commitFilters(next: CustomerSearchFilters) {
    // The preferred role is applied by the page, not written to the address.
    const params = toUrlParams(
      roleFromPreferences && next.roles === filters.roles
        ? { ...next, roles: urlFilters.roles }
        : next,
    );
    // "this week" is the default and stays out of the URL; "any date" must
    // be written because leaving it out means the default.
    if (next.discovered === DEFAULT_WINDOW) params.delete("discovered");
    else if (next.discovered === "any") params.set("discovered", "any");
    setSearchParams(params, { replace: true });
  }

  function clearAllFilters() {
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  // Filter options. Location counts follow the role being shown (picked or
  // from preferences), so a country's number matches what you would see.
  const roleKey = filters.roles.join(",");
  const adjacentOn = Boolean(filters.adjacent);
  useEffect(() => {
    const controller = new AbortController();
    fetchJobFilterFacets(controller.signal, {
      roles: roleKey ? roleKey.split(",") : [],
      adjacent: adjacentOn,
    })
      .then((res) => setFacets(res))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
      });
    return () => controller.abort();
  }, [reloadNonce, roleKey, adjacentOn]);

  // Search again when the filters really change (queryKey), not when the
  // session finishes loading and rebuilds an equal filters object: that
  // re-run made results flash back to placeholders and draw twice (Dec 14
  // review, mobile with ?q=).
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  useEffect(() => {
    if (paramError) {
      setLoading(false);
      setError(paramError);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchPublicJobs(filtersRef.current, controller.signal)
      .then((res) => {
        setFeed(res);
        setItems(res.items);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load matching jobs right now.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [queryKey, paramError, reloadNonce]);

  // Preserve scroll position when returning to Explore from a job detail page
  useEffect(() => {
    const key = `exploreScroll:${queryKey}`;
    if (!loading && items.length > 0) {
      try {
        const savedY = sessionStorage.getItem(key);
        if (savedY) {
          const y = Number(savedY);
          if (Number.isFinite(y) && y > 0) {
            window.scrollTo(0, y);
          }
          sessionStorage.removeItem(key);
        }
      } catch {
        /* ignore session storage errors */
      }
    }
    return () => {
      try {
        sessionStorage.setItem(key, String(Math.round(window.scrollY)));
      } catch {
        /* ignore */
      }
    };
  }, [queryKey, loading, items.length]);

  async function handleLoadMore() {
    if (!feed?.next_cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = await fetchPublicJobs({
        ...filters,
        cursor: feed.next_cursor,
      });
      setFeed(nextPage);
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const added = nextPage.items.filter((item) => !seen.has(item.id));
        return [...prev, ...added];
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load additional job results.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  // Build readable labels for active filter chips using dynamic facets
  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of facets?.categories ?? []) map.set(c.value, c.label);
    return map;
  }, [facets]);

  const companyLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const comp of facets?.companies ?? []) {
      map.set(comp.slug, comp.label);
      map.set(comp.value, comp.label);
    }
    return map;
  }, [facets]);

  const activeFilterCount = countActiveFilters(urlFilters);

  const activeChips: { key: string; label: string; remove: () => void }[] = [];
  // A role picked from the search suggestions gets a chip like other filters.
  const roleLabelById = new Map([
    ...(facets?.roles ?? []).map((r) => [r.value, r.label] as const),
    ...(feed?.role_scope?.chosen ?? []).map((r) => [r.id, r.name] as const),
  ]);
  for (const role of urlFilters.roles) {
    activeChips.push({
      key: `role:${role}`,
      label: `Role: ${roleLabelById.get(role) ?? "Selected role"}`,
      remove: () =>
        commitFilters({
          ...urlFilters,
          roles: urlFilters.roles.filter((x) => x !== role),
          cursor: null,
        }),
    });
  }
  if (filters.q) {
    activeChips.push({
      key: "q",
      label: `Search: "${filters.q}"`,
      remove: () => commitFilters({ ...filters, q: "", cursor: null }),
    });
  }
  for (const cat of filters.categories) {
    activeChips.push({
      key: `cat:${cat}`,
      label: `Category: ${categoryLabelMap.get(cat) ?? cat}`,
      remove: () =>
        commitFilters({
          ...filters,
          categories: filters.categories.filter((x) => x !== cat),
          cursor: null,
        }),
    });
  }
  for (const city of filters.cities) {
    activeChips.push({
      key: `city:${city}`,
      label: `City: ${city}`,
      remove: () =>
        commitFilters({
          ...filters,
          cities: filters.cities.filter((x) => x !== city),
          cursor: null,
        }),
    });
  }
  for (const sen of filters.seniorities) {
    activeChips.push({
      key: `sen:${sen}`,
      label: `Level: ${sen}`,
      remove: () =>
        commitFilters({
          ...filters,
          seniorities: filters.seniorities.filter((x) => x !== sen),
          cursor: null,
        }),
    });
  }
  for (const comp of filters.companies) {
    activeChips.push({
      key: `comp:${comp}`,
      label: `Company: ${companyLabelMap.get(comp) ?? comp}`,
      remove: () =>
        commitFilters({
          ...filters,
          companies: filters.companies.filter((x) => x !== comp),
          cursor: null,
        }),
    });
  }
  if (filters.salaryMin !== null) {
    activeChips.push({
      key: "salary",
      label: `Salary ≥ ${filters.salaryCurrency ?? "USD"} ${filters.salaryMin.toLocaleString()} (${filters.salaryPeriod ?? "annual"})`,
      remove: () =>
        commitFilters({
          ...filters,
          salaryMin: null,
          salaryCurrency: null,
          salaryPeriod: null,
          cursor: null,
        }),
    });
  }

  const signedIn = status === "authenticated";
  // The bar filters apply to "Jobs for you" too (remote only, country, job
  // type, date), so the two lists never disagree.
  const windowMs: Record<DiscoveredWindow, number | null> = {
    any: null,
    "24h": 24 * 3_600_000,
    "3d": 3 * 24 * 3_600_000,
    "7d": 7 * 24 * 3_600_000,
    "14d": 14 * 24 * 3_600_000,
    "30d": 30 * 24 * 3_600_000,
  };
  const maxAge = windowMs[filters.discovered];
  const barFilter = (list: CustomerJobCardItem[]) =>
    list
      .filter(
        (job) =>
          !filters.workplaces.length ||
          filters.workplaces.includes(
            job.workplace_type as DiscoveryWorkplaceFilter,
          ),
      )
      .filter(
        (job) =>
          !filters.countries.length ||
          job.locations.some((loc) =>
            filters.countries.includes(loc.country_code ?? ""),
          ),
      )
      .filter(
        (job) =>
          !filters.employments.length ||
          filters.employments.includes(job.employment_type),
      )
      .filter(
        (job) =>
          maxAge === null ||
          Date.now() - Date.parse(job.discovered_at) <= maxAge,
      );
  // Jobs for the chosen role in the chosen places come first. When there are
  // few, the same role in other places, then hand-picked similar roles; never
  // unrelated jobs.
  const forYou = showMatches ? barFilter(matches).slice(0, 10) : [];
  const fewMatches = forYou.length < 3;
  const otherPlaces =
    showMatches && fewMatches ? barFilter(elsewhereMatches).slice(0, 6) : [];
  const similarRoles =
    showMatches && fewMatches ? barFilter(broaderMatches).slice(0, 4) : [];
  const personal = [...forYou, ...otherPlaces, ...similarRoles];
  const hasMatches = personal.length > 0;
  // "Jobs for Product Designer in Bengaluru", from the saved preferences.
  const prefs = data?.preferences;
  // Every chosen role, e.g. "Product Designer or UX Designer".
  const roleNames = (prefs?.roles ?? [])
    .map((r) => r.role_name ?? r.custom_role_text)
    .filter((n): n is string => Boolean(n));
  const roleName = roleNames.length
    ? roleNames.length <= 3
      ? roleNames.length === 1
        ? roleNames[0]
        : `${roleNames.slice(0, -1).join(", ")} or ${roleNames[roleNames.length - 1]}`
      : `${roleNames.slice(0, 3).join(", ")} or ${roleNames.length - 3} more`
    : null;
  const placeNames = (prefs?.locations ?? [])
    .map((l) => l.city ?? l.state_or_region ?? l.country_name)
    .filter(Boolean);
  const matchSummary = roleName
    ? `Newest jobs for ${roleName}${placeNames.length ? ` in ${placeNames.join(", ")}` : ""}.`
    : null;

  return (
    <CustomerPageContainer className="max-w-feed space-y-6">
      <section aria-label="Job filters" className="space-y-4">
        <div className="min-w-0 space-y-1">
          <h1 className="page-title">
            {signedIn ? "Your jobs" : "Find a job"}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Newest first, straight from each company’s own careers page. You
            apply on their site.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <ExploreFilterBar
            filters={filters}
            facets={facets}
            roleFilterCount={urlFilters.roles.length}
            onChange={commitFilters}
          />
        </div>
      </section>

      {signedIn &&
        showMatches &&
        matchesLoaded &&
        roleName &&
        forYou.length === 0 && (
          <div
            role="status"
            className="rounded-xl border border-border bg-card p-4 text-sm"
          >
            <p className="font-medium text-foreground">
              No {roleName} jobs
              {placeNames.length ? ` in ${placeNames.join(", ")}` : ""} right
              now.
            </p>
            <p className="mt-1 text-muted-foreground">
              New ones show up here as companies post them.
              {otherPlaces.length > 0
                ? " Meanwhile, here are the same jobs in other places."
                : ""}{" "}
              <Link className="text-link" to="/profile/preferences">
                Change your role or places
              </Link>
            </p>
          </div>
        )}
      {(
        [
          ["Jobs for you", forYou, 0],
          [
            roleName ? `${roleName} jobs in other places` : "In other places",
            otherPlaces,
            forYou.length,
          ],
          ["Similar roles", similarRoles, forYou.length + otherPlaces.length],
        ] as [string, CustomerJobCardItem[], number][]
      ).map(([title, list, offset]) =>
        list.length ? (
          <section key={title} aria-label={title} className="space-y-3">
            <ListHeading
              title={title}
              // What the list is for, and how to change it, on the title's
              // own row so the jobs start higher.
              action={
                offset === 0 && matchSummary ? (
                  <p className="text-sm text-muted-foreground">
                    {matchSummary}{" "}
                    <Link className="text-link" to="/profile/preferences">
                      Change preferences
                    </Link>
                  </p>
                ) : undefined
              }
            />
            <div className="space-y-3">
              {list.map((job, index) => (
                <JobCard
                  key={job.id}
                  job={job}
                  sourceContext="for_you"
                  onApply={() =>
                    track("job_apply_clicked", {
                      job_id: job.id,
                      position_in_list: offset + index + 1,
                    })
                  }
                />
              ))}
            </div>
          </section>
        ) : null,
      )}
      <section aria-label="Job search results" className="min-w-0 space-y-4">
        {hasMatches && (
          <ListHeading
            title={
              roleFromPreferences && roleName
                ? `All ${roleName} jobs`
                : "All jobs"
            }
          />
        )}
        {/* Result count, sort, and chips for filters not in the bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p role="status">
            {loading ? (
              "Searching jobs…"
            ) : feed ? (
              <>
                Showing{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {items.length.toLocaleString()}
                </strong>{" "}
                of{" "}
                <span className="tabular-nums">
                  {feed.total.toLocaleString()}
                </span>{" "}
                open {feed.total === 1 ? "job" : "jobs"}
              </>
            ) : (
              "0 jobs"
            )}
          </p>
          <SortField filters={filters} onChange={commitFilters} />
        </div>
        {activeFilterCount > 0 && (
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
              className="gap-1 text-xs"
              onClick={clearAllFilters}
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear all filters
            </Button>
          </div>
        )}
        {error ? (
          <ErrorState
            title="Unable to load jobs"
            description={error}
            onRetry={() => {
              if (paramError) {
                clearAllFilters();
              } else {
                setReloadNonce((n) => n + 1);
              }
            }}
            action={
              paramError ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={clearAllFilters}
                  className="min-h-9"
                >
                  Reset filters
                </Button>
              ) : undefined
            }
          />
        ) : loading && items.length === 0 ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Compass}
            title={
              activeFilterCount > 0
                ? "No jobs match these filters"
                : "No jobs yet"
            }
            description={
              activeFilterCount > 0
                ? "Try removing a filter, picking a wider location, or another job title."
                : "New jobs show up here as soon as they are found on company career pages."
            }
            action={
              activeFilterCount > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={clearAllFilters}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div
              className={cn(
                "grid min-w-0 grid-cols-1 gap-3 transition-opacity",
                loading && "opacity-60",
              )}
              aria-busy={loading || undefined}
            >
              {(hasMatches
                ? items.filter(
                    (job) => !personal.some((match) => match.id === job.id),
                  )
                : items
              ).map((job, index) => (
                <JobCard
                  key={job.id}
                  job={job}
                  sourceContext="explore"
                  density="comfortable"
                  onApply={
                    signedIn
                      ? () =>
                          track("job_apply_clicked", {
                            job_id: job.id,
                            position_in_list: personal.length + index + 1,
                          })
                      : undefined
                  }
                />
              ))}
            </div>

            {feed?.has_more && feed.next_cursor && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 px-6"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  {loadingMore ? "Loading more jobs…" : "Load more jobs"}
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </CustomerPageContainer>
  );
}
export default ExplorePage;
