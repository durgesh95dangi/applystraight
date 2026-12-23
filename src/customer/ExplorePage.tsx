// Design-system justification: bracket variants size the phone filter sheet to the dynamic
// viewport (85dvh) and pad it for the iOS home-indicator safe area; they are structural
// geometry, not palette/spacing overrides.
import { Check, Compass, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { FilterChip } from "@/components/customer/Controls";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/customer/Feedback";
import { JobCard } from "@/components/customer/JobCard";
import { RolePrompt } from "@/components/customer/RolePrompt";
import { formatEnumLabel } from "@/components/customer/Formatting";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import {
  fetchJobFilterFacets,
  fetchPublicJobs,
} from "@/lib/customer/discovery";
import { useCustomerSession } from "@/lib/customer/session";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { track } from "@/lib/onboarding-analytics";
import { capture } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import {
  buildSearchQueryString,
  parseCustomerSearchParams,
  type CustomerFacetOption,
  type CustomerFeedResponse,
  type CustomerFilterFacets,
  type CustomerJobCardItem,
  type CustomerSearchFilters,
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
    sort: "discovered",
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

// Shared box for the two controls beside the title (Remote only, Filters),
// so the toggle and the button look the same.
const controlBox =
  "h-9 shrink-0 rounded-md border border-border bg-card px-3 text-sm font-medium shadow-none";

/** "Remote only" switch in a box; sits on the right of the page title. */
function RemoteOnlySwitch({
  filters,
  onChange,
}: {
  filters: CustomerSearchFilters;
  onChange: (next: CustomerSearchFilters) => void;
}) {
  const remoteOnly =
    filters.workplaces.length === 1 && filters.workplaces[0] === "remote";
  return (
    <Label
      className={cn(
        controlBox,
        "flex cursor-pointer items-center gap-2 transition-colors hover:bg-accent",
      )}
    >
      <Switch
        checked={remoteOnly}
        onCheckedChange={(on) =>
          onChange({
            ...filters,
            workplaces: (on ? ["remote"] : []) as DiscoveryWorkplaceFilter[],
            cursor: null,
          })
        }
      />
      Remote only
    </Label>
  );
}

/** A titled section in the Filters panel; its options wrap as chips. */
function FilterSection({
  title,
  role,
  children,
  footer,
}: {
  title: string;
  /** "radiogroup" for one-choice sections, "group" for many-choice. */
  role: "group" | "radiogroup";
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = `filter-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section className="min-w-0">
      <h3 id={titleId} className="mb-3 text-sm font-semibold text-foreground">
        {title}
      </h3>
      <div
        role={role}
        aria-labelledby={titleId}
        className="flex flex-wrap gap-2"
      >
        {children}
      </div>
      {footer}
    </section>
  );
}

/**
 * A tappable chip. Several sit on one row when there is room. Chosen chips
 * get a check mark and the primary outline.
 */
function OptionChip({
  label,
  count,
  checked,
  kind,
  onClick,
}: {
  label: string;
  count?: number;
  checked: boolean;
  kind: "checkbox" | "radio";
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      role={kind}
      aria-checked={checked}
      onClick={onClick}
      className={cn(
        "h-10 min-h-10 max-w-full gap-1.5 rounded-full px-4 font-normal shadow-none",
        checked
          ? "border-primary bg-accent font-medium text-primary hover:bg-accent hover:text-primary"
          : "border-border bg-card text-foreground hover:bg-accent",
      )}
    >
      {checked && <Check className="size-4 shrink-0" aria-hidden="true" />}
      <span className="truncate">{label}</span>
      {count !== undefined && (
        <span
          className={cn(
            "shrink-0 text-xs tabular-nums",
            checked ? "text-primary" : "text-muted-foreground",
          )}
        >
          ({count.toLocaleString()})
        </span>
      )}
    </Button>
  );
}

/** Many-choice chips, each with its job count. */
function ChipOptions({
  title,
  options,
  selected,
  onToggle,
  initialVisible,
  moreLabel,
  leading,
}: {
  title: string;
  /** Without a count while it loads. */
  options: CountedOption[];
  selected: string[];
  onToggle: (value: string) => void;
  /** Show only this many until "Show all" is tapped (chosen ones always show). */
  initialVisible?: number;
  moreLabel?: (total: number) => string;
  /** Chips shown before the options (Location: "Remote"). */
  leading?: ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const limited = initialVisible !== undefined && !showAll;
  const visible = limited
    ? options.filter(
        (opt, index) => index < initialVisible || selected.includes(opt.value),
      )
    : options;
  const canExpand =
    initialVisible !== undefined && options.length > initialVisible;
  return (
    <FilterSection
      title={title}
      role="group"
      footer={
        canExpand && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="mt-2 px-0"
            onClick={() => setShowAll((open) => !open)}
          >
            {showAll
              ? "Show fewer"
              : (moreLabel?.(options.length) ?? "Show all")}
          </Button>
        )
      }
    >
      {leading}
      {options.length ? (
        visible.map((opt) => (
          <OptionChip
            key={opt.value}
            kind="checkbox"
            label={opt.label}
            count={opt.count}
            checked={selected.includes(opt.value)}
            onClick={() => onToggle(opt.value)}
          />
        ))
      ) : (
        <p className="text-sm text-muted-foreground">Nothing to pick yet.</p>
      )}
    </FilterSection>
  );
}

type DraftCounts = {
  /** Jobs per "Posted" choice. */
  posted: Map<DiscoveredWindow, number>;
  /** Jobs if "Remote" is on (with the other draft choices). */
  remote: number;
  /** Jobs per job type and per country (with the other draft choices). */
  employments: CustomerFacetOption[];
  countries: CustomerFacetOption[];
};

/**
 * Live counts for the Filters panel, from the panel's draft (not yet applied).
 * While the panel is open it asks the jobs list for one job per "Posted"
 * choice and once for Remote, with every other draft choice (the search and
 * the profile role too) as it is, and reads `total`; job types and countries
 * come counted the same way in one request. Each number is what the list will
 * show after Apply with just that option picked in its group. Asks again
 * 250 ms after the draft stops changing. Null while loading.
 */
function useDraftCounts(
  draft: CustomerSearchFilters,
  enabled: boolean,
): DraftCounts | null {
  const [counts, setCounts] = useState<DraftCounts | null>(null);
  const key = toUrlParams(draft).toString();
  const draftRef = useRef(draft);
  draftRef.current = draft;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const count = (patch: Partial<CustomerSearchFilters>) =>
      fetchPublicJobs(
        { ...draftRef.current, ...patch, limit: 1, cursor: null },
        controller.signal,
      ).then((res) => res.total);
    const timer = window.setTimeout(() => {
      Promise.all([
        Promise.all(
          DISCOVERED_WINDOW_LABELS.map(({ value }) =>
            count({ discovered: value }).then((n) => [value, n] as const),
          ),
        ),
        count({ workplaces: ["remote"] as DiscoveryWorkplaceFilter[] }),
        fetchJobFilterFacets(controller.signal, draftRef.current),
      ])
        .then(([posted, remote, { employments, countries }]) =>
          setCounts({
            posted: new Map(posted),
            remote,
            employments,
            countries,
          }),
        )
        .catch(() => {
          // Counts are a hint: on failure the chips keep their last numbers.
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, key]);
  return enabled ? counts : null;
}

// Location order after "Remote": these countries first, in this order, then
// the rest by job count (the order the server sends).
const PINNED_COUNTRIES = ["US", "IN"];

type CountedOption = Omit<CustomerFacetOption, "count"> & { count?: number };

/** The same chips with no number, until the counts for this list arrive. */
const withoutCounts = (options: CustomerFacetOption[] = []): CountedOption[] =>
  options.map((option) => ({ ...option, count: undefined }));

function orderCountries<T extends { value: string }>(options: T[]): T[] {
  const pinned = PINNED_COUNTRIES.flatMap((code) =>
    options.filter((opt) => opt.value === code),
  );
  return [
    ...pinned,
    ...options.filter((opt) => !PINNED_COUNTRIES.includes(opt.value)),
  ];
}

function isRemoteOnly(filters: CustomerSearchFilters): boolean {
  return filters.workplaces.length === 1 && filters.workplaces[0] === "remote";
}

/** How many of the panel's filters (remote, location, job type, posted) are set. */
function countPanelFilters(filters: CustomerSearchFilters): number {
  return (
    (isRemoteOnly(filters) ? 1 : 0) +
    (filters.countries.length ? 1 : 0) +
    (filters.employments.length ? 1 : 0) +
    (filters.discovered !== DEFAULT_WINDOW ? 1 : 0)
  );
}

/**
 * One "Filters" button beside "Remote only". It opens a panel with Location,
 * Job type and Posted: from the right on desktop, and on phones a full-width
 * sheet that slides up from the bottom (iOS style). Taps change a draft only;
 * the job list stays as it is until "Apply". Closing without Apply drops the
 * draft. Role is set in onboarding and changed in Profile, so it is not here.
 * Role, categories, cities, companies and salary work from a link and show as
 * a removable chip, but are not asked for here.
 */
function ExploreFiltersButton({
  filters,
  facets,
  onChange,
}: {
  filters: CustomerSearchFilters;
  facets: CustomerFilterFacets | null;
  onChange: (next: CustomerSearchFilters) => void;
}) {
  const [open, setOpen] = useState(false);
  // What the panel shows; copied from the applied filters each time it opens.
  const [draft, setDraft] = useState(filters);
  const set = (patch: Partial<CustomerSearchFilters>) =>
    setDraft((current) => ({ ...current, ...patch, cursor: null }));
  const applied = countPanelFilters(filters);
  const isMobile = useIsMobile();
  const counts = useDraftCounts(draft, open);
  const remoteOnly = isRemoteOnly(draft);
  const draftHasChoices = countPanelFilters(draft) > 0;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(filters);
        setOpen(next);
      }}
    >
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={applied ? `Filters, ${applied} applied` : "Filters"}
          className={cn(controlBox, "gap-2 has-[>svg]:px-3")}
        >
          <SlidersHorizontal aria-hidden="true" />
          Filters
          {applied > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
              {applied}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        // No description line under the title (tells Radix there isn't one).
        aria-describedby={undefined}
        className={cn(
          "gap-0",
          isMobile
            ? "max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
            : "w-full sm:max-w-sm",
        )}
      >
        {isMobile && (
          <div
            aria-hidden="true"
            className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-border"
          />
        )}
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="text-lg">Filters</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-6">
          <FilterSection title="Posted" role="radiogroup">
            {DISCOVERED_WINDOW_LABELS.map((opt) => (
              <OptionChip
                key={opt.value}
                kind="radio"
                label={opt.label}
                count={counts?.posted.get(opt.value)}
                checked={draft.discovered === opt.value}
                onClick={() => set({ discovered: opt.value })}
              />
            ))}
          </FilterSection>
          <ChipOptions
            title="Job type"
            options={counts?.employments ?? withoutCounts(facets?.employments)}
            selected={draft.employments}
            onToggle={(value) =>
              set({
                employments: toggleStringValue(draft.employments, value),
              })
            }
          />
          <ChipOptions
            title="Location"
            options={orderCountries<CountedOption>(
              counts?.countries ?? withoutCounts(facets?.countries),
            )}
            selected={draft.countries}
            initialVisible={7}
            leading={
              // Same filter as the "Remote only" switch (applied with Apply).
              <OptionChip
                kind="checkbox"
                label="Remote"
                count={counts?.remote}
                checked={remoteOnly}
                onClick={() =>
                  set({
                    workplaces: (remoteOnly
                      ? []
                      : ["remote"]) as DiscoveryWorkplaceFilter[],
                  })
                }
              />
            }
            moreLabel={(total) => `Show all ${total} countries`}
            onToggle={(value) =>
              set({ countries: toggleStringValue(draft.countries, value) })
            }
          />
        </div>
        <SheetFooter className="flex-row gap-3 border-t border-border px-5 py-4">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={!draftHasChoices}
            onClick={() =>
              set({
                countries: [],
                employments: [],
                discovered: DEFAULT_WINDOW,
                workplaces: [],
              })
            }
          >
            Clear
          </Button>
          {/* Soft blue-grey, so Apply is clear but not loud. */}
          <Button
            type="button"
            variant="secondary"
            className="flex-1 bg-accent text-accent-foreground hover:bg-accent/70"
            onClick={() => {
              onChange({ ...draft, cursor: null });
              setOpen(false);
            }}
          >
            Apply
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  useCustomerDocumentMeta({
    title: "Explore jobs",
    description:
      "Search and filter publicly available jobs collected directly from official company career pages.",
    canonicalPath: "/explore",
    // Role pages (/jobs/...) are the ones for search engines.
    robots: "noindex, follow",
  });
  const parsedState = useMemo(() => {
    try {
      const parsed = parseCustomerSearchParams(searchParams);
      // New jobs are the point of the page: default to this week.
      if (!searchParams.has("discovered")) parsed.discovered = DEFAULT_WINDOW;
      // No sort control: newest found jobs always come first, even for old
      // links that still carry ?sort=.
      parsed.sort = "discovered";
      parsed.hasExplicitSort = false;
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
  // With no search and only the bar filters used, the list shows the jobs
  // for the roles saved on the profile; a search or a filter from a link
  // (role, category, company…) shows plain results instead.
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
      (key) => barOnlyKeys.has(key) || key === "welcome" || key === "pick",
    );
  const { filters: urlFilters, paramError } = parsedState;
  // One event per search the person commits (the box updates the address).
  const searchedFor = urlFilters.q.trim();
  // Only a new search counts, not a sign-in status change.
  const searchSignedInRef = useRef(false);
  searchSignedInRef.current = status === "authenticated";
  useEffect(() => {
    if (searchedFor)
      capture("job_searched", {
        query: searchedFor.slice(0, 100),
        signed_in: searchSignedInRef.current,
      });
  }, [searchedFor]);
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
  // Only typed-in roles that match no role we know: no job carries such a
  // role, so say so instead of listing every job.
  const savedRoles = data?.preferences?.roles ?? [];
  const typedRolesOnly =
    showMatches &&
    !urlFilters.roles.length &&
    savedRoles.length > 0 &&
    preferredRoleIds.length === 0;
  const typedRoleNames = savedRoles
    .map((role) => role.role_name ?? role.custom_role_text)
    .filter(Boolean)
    .join(" or ");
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

  // Names of the filter options. Their counts are loaded by the Filters panel,
  // for the search and filters in use (useDraftCounts).
  useEffect(() => {
    const controller = new AbortController();
    fetchJobFilterFacets(controller.signal)
      .then((res) => setFacets(res))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
      });
    return () => controller.abort();
  }, [reloadNonce]);

  // Search again when the filters really change (queryKey), not when the
  // session finishes loading and rebuilds an equal filters object: that
  // re-run made results flash back to placeholders and draw twice (Dec 14
  // review, mobile with ?q=).
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const signedInRef = useRef(false);
  signedInRef.current = status === "authenticated";
  useEffect(() => {
    if (paramError) {
      setLoading(false);
      setError(paramError);
      return;
    }
    if (typedRolesOnly) {
      setFeed(null);
      setItems([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    // Only a list loaded with the account's saved roles counts as the first
    // results after onboarding.
    const signedInRequest = signedInRef.current;
    fetchPublicJobs(filtersRef.current, controller.signal)
      .then((res) => {
        setFeed(res);
        setItems(res.items);
        if (firstVisit.current && signedInRequest) {
          firstVisit.current = false;
          track("first_results_viewed", {
            result_count: res.total,
            used_fallback: false,
          });
        }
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
  }, [queryKey, paramError, reloadNonce, typedRolesOnly]);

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
  // Panel filters: each choice is its own chip with an × that removes just it.
  if (isRemoteOnly(urlFilters)) {
    activeChips.push({
      key: "remote",
      label: "Remote",
      remove: () =>
        commitFilters({ ...urlFilters, workplaces: [], cursor: null }),
    });
  }
  const countryLabels = new Map(
    (facets?.countries ?? []).map((c) => [c.value, c.label] as const),
  );
  for (const country of urlFilters.countries) {
    activeChips.push({
      key: `country:${country}`,
      // Facet names load a moment later; the browser's name avoids a bare "IN".
      label:
        countryLabels.get(country) ??
        new Intl.DisplayNames(["en"], { type: "region" }).of(country) ??
        country,
      remove: () =>
        commitFilters({
          ...urlFilters,
          countries: urlFilters.countries.filter((x) => x !== country),
          cursor: null,
        }),
    });
  }
  const employmentLabels = new Map(
    (facets?.employments ?? []).map((e) => [e.value, e.label] as const),
  );
  for (const employment of urlFilters.employments) {
    activeChips.push({
      key: `employment:${employment}`,
      label:
        employmentLabels.get(employment) ??
        formatEnumLabel(employment) ??
        employment,
      remove: () =>
        commitFilters({
          ...urlFilters,
          employments: urlFilters.employments.filter((x) => x !== employment),
          cursor: null,
        }),
    });
  }
  if (urlFilters.discovered !== DEFAULT_WINDOW) {
    activeChips.push({
      key: "posted",
      label:
        DISCOVERED_WINDOW_LABELS.find((w) => w.value === urlFilters.discovered)
          ?.label ?? "Posted",
      remove: () =>
        commitFilters({
          ...urlFilters,
          discovered: DEFAULT_WINDOW,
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

  return (
    <CustomerPageContainer className="max-w-feed space-y-6">
      <RolePrompt />
      <section aria-label="Job filters" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
          <h1 className="min-w-0 text-xl font-semibold tracking-tight sm:text-2xl">
            {signedIn ? "Your jobs" : "Find a job"}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <RemoteOnlySwitch filters={filters} onChange={commitFilters} />
            <ExploreFiltersButton
              filters={filters}
              facets={facets}
              onChange={commitFilters}
            />
          </div>
        </div>
      </section>

      <section aria-label="Job search results" className="min-w-0 space-y-4">
        {/* One chip per applied filter; its × removes only that filter. */}
        {activeChips.length > 0 && (
          <ul
            aria-label="Applied filters"
            className="flex flex-wrap items-center gap-2"
          >
            {activeChips.map((chip) => (
              <li key={chip.key}>
                <FilterChip label={chip.label} onRemove={chip.remove} />
              </li>
            ))}
          </ul>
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
        ) : typedRolesOnly ? (
          <EmptyState
            icon={Compass}
            title={`No ${typedRoleNames} jobs right now.`}
            description="New ones show up here as companies post them."
            action={
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/profile/preferences">Change your role</Link>
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Compass}
            title={
              filters.q
                ? `No jobs match “${filters.q}”`
                : activeFilterCount > 0
                  ? "No jobs match these filters"
                  : "No jobs yet"
            }
            description={
              activeFilterCount > 0
                ? filters.discovered === "any"
                  ? "Try removing a filter, picking a wider location, or another job title."
                  : "Try a longer time under Filters, a wider location, or another job title."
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
              {items.map((job, index) => (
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
                            position_in_list: index + 1,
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
