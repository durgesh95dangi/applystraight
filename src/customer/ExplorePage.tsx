// Design-system justification: bracket variants size the phone filter sheet to the dynamic
// viewport (85dvh) and pad it for the iOS home-indicator safe area; they are structural
// geometry, not palette/spacing overrides.
import { CheckIcon, JobIcon, LocationIcon } from "@/components/ui/icons";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FilterChip } from "@/components/customer/Controls";
import { useIsMobile } from "@/hooks/use-mobile";
import { FilterPanel } from "@/components/ui/filter-panel";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/customer/Feedback";
import { JobCard } from "@/components/customer/JobCard";
import {
  PAYMENT_RETURN_PARAMS,
  PaymentReturn,
} from "@/components/customer/PaymentReturn";
import { RolePrompt } from "@/components/customer/RolePrompt";
import { formatEnumLabel } from "@/components/customer/Formatting";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import {
  fetchJobFilterFacets,
  fetchPublicJobs,
} from "@/lib/customer/discovery";
import { readPageData } from "@/lib/customer/page-data";
import { EXPLORE_DESCRIPTION } from "@/shared/seo-text";
import { useCustomerSession } from "@/lib/customer/session";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import {
  ALL_JOBS,
  answersQuery,
  draftAnswers,
  filterQuery,
  rememberFilters,
  startQuery,
} from "@/lib/customer/list-filters";
import { listSort } from "@/shared/job-preferences";
import { countryFromCode } from "@/shared/job-text";
import { track } from "@/lib/onboarding-analytics";
import { capture } from "@/lib/analytics";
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
  customerExperienceBands,
  EXPERIENCE_BAND_LABELS,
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

/** One filter of a list and how the list looks without it. */
type ListFilter = {
  key: string;
  label: string;
  without: CustomerSearchFilters;
};

/** The parts of the address that are not filters. */
const PASS_ALONG = ["welcome", "pick", ...PAYMENT_RETURN_PARAMS];

function toUrlParams(filters: CustomerSearchFilters): URLSearchParams {
  return new URLSearchParams(
    buildSearchQueryString({
      ...filters,
      sort: undefined,
      cursor: undefined,
      limit: filters.limit !== 20 ? filters.limit : undefined,
    }),
  );
}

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
    <Label className="flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-line bg-popover px-3 text-sm font-semibold transition-colors hover:bg-accent active:bg-press">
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
 * get a check mark and turn light green.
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
      variant="choice"
      role={kind}
      aria-checked={checked}
      onClick={onClick}
      className="max-w-full gap-1.5"
    >
      {checked && <CheckIcon />}
      <span className="truncate">{label}</span>
      {count !== undefined && (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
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
}: {
  title: string;
  /** Without a count while it loads. */
  options: CountedOption[];
  selected: string[];
  onToggle: (value: string) => void;
  /** Show only this many until "Show all" is tapped (chosen ones always show). */
  initialVisible?: number;
  moreLabel?: (total: number) => string;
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
  /** Jobs per work type, job type and country (with the other draft choices). */
  workplaces: CustomerFacetOption[];
  employments: CustomerFacetOption[];
  countries: CustomerFacetOption[];
};

/**
 * Live counts for the Filters panel, from the panel's draft (not yet applied).
 * While the panel is open it asks the jobs list for one job per "Found"
 * choice, with every other draft choice as it is, and reads `total`; work
 * types, job types and countries come counted the same way in one request. Each number is what the list will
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
        fetchJobFilterFacets(controller.signal, draftRef.current),
      ])
        .then(([posted, { workplaces, employments, countries }]) =>
          setCounts({
            posted: new Map(posted),
            workplaces,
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

// Location order: these countries first, in this order, then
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

/** Work types to pick, in the words of the sign-up questions. */
const WORK_OPTIONS: { value: DiscoveryWorkplaceFilter; label: string }[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "Office" },
];

/** How many of the panel's filters are set to something else than `own`. */
function countPanelFilters(
  filters: CustomerSearchFilters,
  own: CustomerSearchFilters,
): number {
  // "unknown" comes along with hybrid and office (job-preferences.ts).
  const same = (a: string[], b: string[]) =>
    [...a]
      .filter((v) => v !== "unknown")
      .sort()
      .join("|") ===
    [...b]
      .filter((v) => v !== "unknown")
      .sort()
      .join("|");
  const lists = ["workplaces", "countries", "cities", "employments"] as const;
  return (
    lists.filter((key) => filters[key].length && !same(filters[key], own[key]))
      .length +
    (filters.experience && filters.experience !== own.experience ? 1 : 0) +
    (filters.discovered !== DEFAULT_WINDOW ? 1 : 0)
  );
}

/**
 * One "Filters" button beside "Remote only". It opens a panel with Work type,
 * Location, City, Experience, Job type and Found: from the right on desktop, and on phones a full-width
 * sheet that slides up from the bottom (iOS style). Taps change a draft only;
 * the job list stays as it is until "Apply". Closing without Apply drops the
 * draft. Role is set in onboarding and changed in Profile, so it is not here.
 * Role, categories, companies and salary work from a link and show as a
 * removable chip, but are not asked for here. Someone logged in gets their own
 * answers quietly (`own`): no chip, not counted, and Reset goes back to them. On phones the removable chips
 * are in this sheet, not above the list (Durga, 2 Jan 2027).
 */
function ExploreFiltersButton({
  filters,
  facets,
  own,
  personal,
  listFilters,
  onChange,
}: {
  filters: CustomerSearchFilters;
  facets: CustomerFilterFacets | null;
  /** The answers of the person who is logged in; empty for a visitor. */
  own: CustomerSearchFilters;
  personal: boolean;
  listFilters: (filters: CustomerSearchFilters) => ListFilter[];
  onChange: (next: CustomerSearchFilters) => void;
}) {
  const [open, setOpen] = useState(false);
  // What the panel shows; copied from the applied filters each time it opens.
  const [draft, setDraft] = useState(filters);
  const set = (patch: Partial<CustomerSearchFilters>) =>
    setDraft((current) => ({ ...current, ...patch, cursor: null }));
  const isMobile = useIsMobile();
  // Phones show no chips above the list, so there the number counts them all.
  const applied = isMobile
    ? listFilters(filters).length
    : countPanelFilters(filters, own);
  const chosen = isMobile ? listFilters(draft) : [];
  const counts = useDraftCounts(draft, open);
  // Cities of the picked countries, and those already picked.
  const cities: CountedOption[] = (facets?.cities ?? [])
    .filter((city) => draft.countries.includes(city.country_code))
    .map(({ value }) => ({ value, label: value }));
  for (const city of draft.cities)
    if (!cities.some((option) => option.value === city))
      cities.unshift({ value: city, label: city });
  const cleared: CustomerSearchFilters = {
    ...draft,
    countries: own.countries,
    cities: own.cities,
    regions: own.regions,
    experience: own.experience,
    seniorities: own.seniorities,
    employments: own.employments,
    workplaces: own.workplaces,
    discovered: DEFAULT_WINDOW,
  };

  return (
    <FilterPanel
      count={applied}
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(filters);
        setOpen(next);
      }}
      clearLabel={personal ? "Reset" : "Clear"}
      clearDisabled={filterQuery(cleared) === filterQuery(draft)}
      onClear={() => set(cleared)}
      applyLabel="Apply"
      onApply={() => onChange({ ...draft, cursor: null })}
    >
      {chosen.length > 0 && (
        <FilterSection
          title="Chosen filters"
          role="group"
          footer={
            !personal &&
            chosen.length > 1 && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="mt-2 px-0"
                onClick={() => setDraft(createEmptyFilters())}
              >
                Show all jobs
              </Button>
            )
          }
        >
          {chosen.map((chip) => (
            <FilterChip
              key={chip.key}
              label={chip.label}
              onRemove={() => setDraft(chip.without)}
            />
          ))}
        </FilterSection>
      )}
      <ChipOptions
        title="Work type"
        options={WORK_OPTIONS.map((option) => ({
          ...option,
          count: counts?.workplaces.find((w) => w.value === option.value)
            ?.count,
        }))}
        selected={draft.workplaces}
        onToggle={(value) =>
          set({
            workplaces: toggleStringValue(
              draft.workplaces.filter((type) => type !== "unknown"),
              value,
            ) as DiscoveryWorkplaceFilter[],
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
        moreLabel={(total) => `Show all ${total} countries`}
        onToggle={(value) =>
          // A city of a country that is taken off goes too.
          set({
            countries: toggleStringValue(draft.countries, value),
            cities: [],
            regions: [],
          })
        }
      />
      {cities.length > 0 && !isRemoteOnly(draft) && (
        <ChipOptions
          title="City"
          options={cities}
          selected={draft.cities}
          initialVisible={8}
          moreLabel={(total) => `Show all ${total} cities`}
          onToggle={(value) =>
            set({ cities: toggleStringValue(draft.cities, value) })
          }
        />
      )}
      <FilterSection title="Experience" role="radiogroup">
        {([null, ...customerExperienceBands] as const).map((band) => (
          <OptionChip
            key={band ?? "any"}
            kind="radio"
            label={band ? EXPERIENCE_BAND_LABELS[band] : "Any level"}
            checked={(draft.experience ?? null) === band}
            onClick={() => set({ experience: band })}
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
      <FilterSection title="Found" role="radiogroup">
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
    </FilterPanel>
  );
}

/** A list this short gets ideas for more under it. */
const FEW_JOBS = 5;

type Idea = { label: string; filters: CustomerSearchFilters };

/** Ways to a longer list, each changing one thing. */
function ideasFor(
  filters: CustomerSearchFilters,
  homeCity: string | null,
): Idea[] {
  const ideas: Idea[] = [];
  const add = (label: string, patch: Partial<CustomerSearchFilters>) =>
    ideas.push({ label, filters: { ...filters, ...patch, cursor: null } });
  const country =
    filters.countries.length === 1 ? countryFromCode(filters.countries[0]) : "";
  if (isRemoteOnly(filters)) {
    if (homeCity)
      add(`Try hybrid in ${homeCity}`, {
        workplaces: ["remote", "hybrid"],
        cities: [homeCity],
      });
    add(country ? `Try hybrid anywhere in ${country}` : "Add hybrid jobs", {
      workplaces: ["remote", "hybrid"],
      cities: [],
    });
  }
  if (filters.cities.length || filters.regions.length)
    add(country ? `Look in all of ${country}` : "Look in every city", {
      cities: [],
      regions: [],
    });
  if (filters.workplaces.length)
    add("Show every work type", { workplaces: [] });
  if (filters.experience)
    add("Show every experience level", { experience: null, seniorities: [] });
  if (filters.discovered !== DEFAULT_WINDOW)
    add("Show older jobs too", { discovered: DEFAULT_WINDOW });
  if (filters.employments.length)
    add("Show every job type", { employments: [] });
  return ideas;
}

/**
 * Help under an empty or short list: one press changes the filters, with the
 * real number of jobs that gives.
 */
function ListHelp({
  filters,
  total,
  homeCity,
  onPick,
}: {
  filters: CustomerSearchFilters;
  total: number;
  homeCity: string | null;
  onPick: (next: CustomerSearchFilters) => void;
}) {
  const [ideas, setIdeas] = useState<(Idea & { total: number })[]>([]);
  const few = total < FEW_JOBS;
  const query = filterQuery({ ...filters, discovered: "any" });
  useEffect(() => {
    setIdeas([]);
    if (!few) return;
    const controller = new AbortController();
    Promise.all(
      ideasFor(filters, homeCity).map(async (idea) => ({
        ...idea,
        total: (
          await fetchPublicJobs(
            { ...idea.filters, limit: 1 },
            controller.signal,
          )
        ).total,
      })),
    )
      .then((counted) =>
        setIdeas(counted.filter((idea) => idea.total > total).slice(0, 4)),
      )
      .catch(() => {
        // Ideas are extra: without them the other buttons still work.
      });
    return () => controller.abort();
    // The query says everything about the filters.
  }, [query, filters.discovered, few, homeCity, total]);

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {few && total > 0 && ideas.length > 0 && (
        <p className="text-sm text-muted-foreground">
          That is all we have for this today. More jobs to look at:
        </p>
      )}
      {ideas.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {ideas.map((idea) => (
            <Button
              key={idea.label}
              type="button"
              variant="outline"
              className="h-auto min-h-11 whitespace-normal"
              onClick={() => {
                window.scrollTo(0, 0);
                onPick(idea.filters);
              }}
            >
              {idea.label} ({idea.total.toLocaleString()})
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  useCustomerDocumentMeta({
    title: "Explore jobs",
    description: EXPLORE_DESCRIPTION,
    canonicalPath: "/explore",
    // The server's own tag stays: open to search engines, but not a search
    // or filter, which would be an endless number of addresses.
    robots: null,
  });
  const parsedState = useMemo(() => {
    try {
      const parsed = parseCustomerSearchParams(searchParams);
      // No sort control: best fit first when the list is made for someone,
      // else the newest, also for old links that still carry ?sort=.
      parsed.sort = listSort(parsed);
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
  const signedIn = status === "authenticated";
  const who = (signedIn && data?.profile.user_id) || "guest";
  const answers = useMemo(
    () => answersQuery(signedIn ? data?.preferences : draftAnswers()),
    [signedIn, data],
  );
  // The list of someone logged in is always about their answers; "all jobs" is
  // for visitors (Durga, 2 Jan 2027).
  const personal = signedIn && answers !== "";
  const own = useMemo(() => {
    try {
      if (personal)
        return parseCustomerSearchParams(new URLSearchParams(answers));
    } catch {
      // Answers that make no valid address: the list works like a visitor's.
    }
    return createEmptyFilters();
  }, [personal, answers]);
  // An address without any filter opens with the person's own ones, written
  // into the address. Until the session is known there is nothing to show.
  const bare = [...searchParams.keys()].every(
    (key) =>
      PASS_ALONG.includes(key) ||
      (key === ALL_JOBS && (personal || status === "loading")),
  );
  const opening = !bare
    ? ""
    : status === "loading"
      ? null
      : startQuery(who, answers);
  const waiting = opening === null || opening !== "";
  // ?welcome=1 marks the first visit right after onboarding: remember it for
  // the first_results_viewed event, then drop it from the address.
  const firstVisit = useRef(searchParams.get("welcome") === "1");
  useEffect(() => {
    if (!searchParams.has("welcome")) return;
    const cleaned = new URLSearchParams(searchParams);
    cleaned.delete("welcome");
    setSearchParams(cleaned, { replace: true });
  }, [searchParams, setSearchParams]);
  useEffect(() => {
    if (!opening) return;
    const next = new URLSearchParams(opening);
    for (const [key, value] of searchParams)
      if (key !== "welcome" && key !== ALL_JOBS) next.set(key, value);
    setSearchParams(next, { replace: true });
  }, [opening, searchParams, setSearchParams]);
  const { filters, paramError } = parsedState;
  // One event per search the person commits (the box updates the address).
  const searchedFor = filters.q.trim();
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
  const queryKey = useMemo(() => toUrlParams(filters).toString(), [filters]);

  const [facets, setFacets] = useState<CustomerFilterFacets | null>(null);
  // From the page's own HTML when a guest opened it directly (page-data.ts):
  // the list without a search.
  const [first] = useState(() =>
    searchParams.size ? null : readPageData<CustomerFeedResponse>("/explore"),
  );
  const [firstKey] = useState(queryKey);
  const [feed, setFeed] = useState<CustomerFeedResponse | null>(first);
  const [items, setItems] = useState<CustomerJobCardItem[]>(first?.items ?? []);
  // The filters the jobs on screen belong to. Jobs of other filters are never
  // shown while new ones load (Durga, 2 Jan 2027).
  const [shownKey, setShownKey] = useState(first ? queryKey : null);
  /** Jobs taken off the list with Hide or Not relevant. */
  const [removed, setRemoved] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  // Premium came on while this page was open: the list was loaded without the
  // details that come with it.
  const [paid, setPaid] = useState(false);
  const stale = paid && items.some((item) => item.apply_locked);
  useEffect(() => {
    if (!stale) return;
    setPaid(false);
    setReloadNonce((n) => n + 1);
  }, [stale]);

  function commitFilters(picked: CustomerSearchFilters) {
    const next = personal && !filterQuery(picked) ? own : picked;
    // The search was cleared: back to the person's own filters.
    if (filters.q && !next.q) {
      setSearchParams(new URLSearchParams(), { replace: true });
      return;
    }
    rememberFilters(who, answers, next);
    const params = toUrlParams(next);
    if (!params.size) params.set(ALL_JOBS, "1");
    setSearchParams(params, { replace: true });
  }

  const clearAllFilters = () => commitFilters(own);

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
    if (waiting) return;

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
        setShownKey(queryKey);
        setRemoved(0);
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
        // The list from the HTML stays: search engines can't open the API.
        if (first && queryKey === firstKey && reloadNonce === 0) return;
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
  }, [queryKey, paramError, reloadNonce, waiting, first, firstKey]);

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

  const roleLabelById = new Map([
    ...(facets?.roles ?? []).map((r) => [r.value, r.label] as const),
    ...(feed?.role_scope?.chosen ?? []).map((r) => [r.id, r.name] as const),
  ]);
  const employmentLabels = new Map(
    (facets?.employments ?? []).map((e) => [e.value, e.label] as const),
  );
  /**
   * One chip for each value of a filter; its × takes off just that one. What
   * comes from the person's own answers gets no chip, and is back when the
   * last picked value of that filter goes.
   */
  const listFilters = (filters: CustomerSearchFilters): ListFilter[] => {
    const chipsOf = <K extends keyof CustomerSearchFilters>(
      key: K,
      values: string[],
      label: (value: string) => string,
    ): ListFilter[] => {
      const mine = own[key] as string[];
      return values
        .filter((value) => !mine.includes(value))
        .map((value) => {
          const left = values.filter((other) => other !== value);
          return {
            key: `${key}:${value}`,
            label: label(value),
            without: {
              ...filters,
              [key]: left.length ? left : mine,
              cursor: null,
            },
          };
        });
    };
    return [
      ...chipsOf(
        "roles",
        filters.roles,
        (role) => `Role: ${roleLabelById.get(role) ?? "Selected role"}`,
      ),
      // "unknown" comes along with hybrid and office (job-preferences.ts).
      ...chipsOf(
        "workplaces",
        filters.workplaces.filter((type) => type !== "unknown"),
        (type) => WORK_OPTIONS.find((w) => w.value === type)?.label ?? type,
      ),
      ...chipsOf("countries", filters.countries, countryFromCode),
      ...chipsOf("regions", filters.regions, (region) => region),
      ...chipsOf("cities", filters.cities, (city) => city),
      ...(filters.experience && filters.experience !== own.experience
        ? [
            {
              key: "experience",
              label: EXPERIENCE_BAND_LABELS[filters.experience],
              without: {
                ...filters,
                experience: own.experience,
                seniorities: own.seniorities,
              },
            },
          ]
        : []),
      ...chipsOf(
        "employments",
        filters.employments,
        (type) =>
          employmentLabels.get(type) ?? formatEnumLabel(type) ?? "Job type",
      ),
      ...(filters.discovered !== DEFAULT_WINDOW
        ? [
            {
              key: "found",
              label:
                DISCOVERED_WINDOW_LABELS.find(
                  (w) => w.value === filters.discovered,
                )?.label ?? "Found",
              without: { ...filters, discovered: DEFAULT_WINDOW },
            },
          ]
        : []),
      ...(filters.q && filters.q !== own.q
        ? [
            {
              key: "q",
              label: `Search: "${filters.q}"`,
              without: { ...filters, q: "" },
            },
          ]
        : []),
      ...chipsOf(
        "categories",
        filters.categories,
        (cat) => `Category: ${categoryLabelMap.get(cat) ?? cat}`,
      ),
      ...chipsOf(
        "companies",
        filters.companies,
        (comp) => `Company: ${companyLabelMap.get(comp) ?? comp}`,
      ),
      ...(filters.salaryMin !== null
        ? [
            {
              key: "salary",
              label: `Salary ≥ ${filters.salaryCurrency ?? "USD"} ${filters.salaryMin.toLocaleString()} (${filters.salaryPeriod ?? "annual"})`,
              without: {
                ...filters,
                salaryMin: null,
                salaryCurrency: null,
                salaryPeriod: null,
              },
            },
          ]
        : []),
    ];
  };
  const active = listFilters(filters);
  const filtered = filterQuery(filters) !== "";
  const canClear = filterQuery(filters) !== filterQuery(own);

  const ready = !waiting && shownKey === queryKey;
  const total = Math.max(0, (feed?.total ?? 0) - removed);
  const shown = Math.max(0, items.length - removed);
  // The city the person lives in, for "Try hybrid in Bengaluru".
  const homeCity =
    (signedIn ? data?.preferences : draftAnswers())?.locations?.find(
      (place) =>
        place.city &&
        (!filters.countries.length ||
          filters.countries.includes(place.country_code)),
    )?.city ?? null;
  const help = ready && !error && (
    <ListHelp
      filters={filters}
      total={feed?.total ?? 0}
      homeCity={homeCity}
      onPick={commitFilters}
    />
  );

  return (
    <CustomerPageContainer className="max-w-feed space-y-6">
      <PaymentReturn onPremium={() => setPaid(true)} />
      <RolePrompt />
      <section aria-label="Job filters" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
          <h1 className="page-title">
            {signedIn ? "Your jobs" : "Find a job"}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <RemoteOnlySwitch filters={filters} onChange={commitFilters} />
            <ExploreFiltersButton
              filters={filters}
              facets={facets}
              own={own}
              personal={personal}
              listFilters={listFilters}
              onChange={commitFilters}
            />
          </div>
        </div>
      </section>

      {signedIn &&
        data &&
        !data.preferences.locations.length &&
        !data.preferences.open_to_any_location && (
          <Alert>
            <LocationIcon />
            <AlertDescription>
              <p>
                Which country are you in? Tell us and we leave out remote jobs
                that are not open to you.{" "}
                <Link to="/profile/preferences" className="link">
                  Add my country
                </Link>
              </p>
            </AlertDescription>
          </Alert>
        )}

      <section aria-label="Job search results" className="min-w-0 space-y-4">
        {/* One chip per filter the person picked; its × removes only that one.
            Phones have them in the Filters sheet. */}
        {active.length > 0 && (
          <ul
            aria-label="Applied filters"
            className="hidden flex-wrap items-center gap-2 md:flex"
          >
            {active.map((chip) => (
              <li key={chip.key}>
                <FilterChip
                  label={chip.label}
                  onRemove={() => commitFilters(chip.without)}
                />
              </li>
            ))}
            {!personal && active.length > 1 && (
              <li>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={clearAllFilters}
                >
                  Show all jobs
                </Button>
              </li>
            )}
          </ul>
        )}
        {!error && (
          <p
            role="status"
            className="text-sm text-muted-foreground tabular-nums"
          >
            {!ready
              ? "Loading jobs…"
              : total === 0
                ? "0 jobs"
                : shown < total
                  ? `Showing ${shown.toLocaleString()} of ${total.toLocaleString()} jobs`
                  : `${total.toLocaleString()} ${total === 1 ? "job" : "jobs"}`}
          </p>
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
        ) : !ready ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={JobIcon}
            title={
              filters.q
                ? `No jobs match “${filters.q}”`
                : filtered
                  ? "No open jobs fit all of this today"
                  : "No jobs yet"
            }
            description={
              filtered
                ? "We would rather say so than show you jobs that don’t fit. Here is what you can do:"
                : "New jobs show up here as soon as they are found on company career pages."
            }
            action={
              <div className="space-y-4">
                {help}
                {canClear && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11"
                    onClick={clearAllFilters}
                  >
                    Clear filters
                  </Button>
                )}
                {personal && !canClear && (
                  <Button asChild variant="outline" className="min-h-11">
                    <Link to="/profile/preferences">Change my answers</Link>
                  </Button>
                )}
              </div>
            }
          />
        ) : (
          <>
            <div
              className="grid min-w-0 grid-cols-1 gap-3"
              aria-busy={loading || undefined}
            >
              {items.map((job, index) => (
                <JobCard
                  key={job.id}
                  job={job}
                  sourceContext="explore"
                  density="comfortable"
                  home={filters.countries}
                  showWhy
                  actions
                  onRemoved={(gone) => setRemoved((n) => n + (gone ? 1 : -1))}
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
            {!feed?.has_more && help}
          </>
        )}
      </section>
    </CustomerPageContainer>
  );
}
export default ExplorePage;
