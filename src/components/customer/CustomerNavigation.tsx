import { BrandMark } from "@/components/ui/brand-mark";
import {
  ExpandIcon,
  SaveIcon,
  SignOutIcon,
  UserIcon,
} from "@/components/ui/icons";
import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchField } from "@/components/ui/search-field";
import { fetchJobSuggestions } from "@/lib/customer/discovery";
import {
  isSearchReady,
  LIVE_SEARCH_DELAY_MS,
  LIVE_SEARCH_MIN_CHARS,
} from "@/lib/live-search";
import { cn } from "@/lib/utils";
import type { CustomerOnboardingData } from "../../shared/customer";
import type { CustomerSuggestion } from "../../shared/jobs-discovery";
import {
  trialDaysLeft,
  usePaymentConfirming,
  usePlan,
  usePremiumLock,
} from "@/lib/customer/plan";
import { GUIDE_LINKS, POPULAR_SEARCHES } from "@/shared/seo-text";
import { Avatar } from "./Feedback";
import { PremiumUnlockBar } from "./PremiumUnlock";
import { BUSINESS } from "@/customer/LegalPages";

const suggestionTypeLabels: Record<CustomerSuggestion["type"], string> = {
  role: "Role",
  alias: "Title match",
  company: "Company",
  location: "Location",
};

/**
 * The address a new search starts from: the filters in use, without the role.
 * A search for "designer" must not look only among frontend jobs.
 */
function searchBase(location: { pathname: string; search: string }) {
  const params = new URLSearchParams(
    location.pathname === "/explore" ? location.search : "",
  );
  for (const key of ["role", "adjacent", "all", "cursor"]) params.delete(key);
  return params;
}

/** With the search cleared, the list goes back to the person's own filters. */
const exploreSearch = (params: URLSearchParams) =>
  params.has("q") && params.size > 0 ? `?${params.toString()}` : "";

function CustomerHeaderSearch({ className }: { className?: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const inputId = useId();
  const listboxId = useId();
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const pendingInputRef = useRef(false);
  const currentQuery =
    location.pathname === "/explore"
      ? (new URLSearchParams(location.search).get("q") ?? "")
      : "";
  const [query, setQuery] = useState(currentQuery);
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<CustomerSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  useEffect(() => {
    setQuery(currentQuery);
    setSuggestions([]);
    pendingInputRef.current = false;
  }, [currentQuery, location.pathname]);

  useEffect(() => {
    if (!pendingInputRef.current) return;
    const normalized = query.replace(/\s+/g, " ").trim();
    if (location.pathname === "/explore" && normalized === currentQuery) {
      pendingInputRef.current = false;
      return;
    }
    if (!normalized && location.pathname !== "/explore") {
      pendingInputRef.current = false;
      return;
    }
    // Live search: one character is not worth a search; Enter still runs it.
    if (!isSearchReady(normalized)) return;

    const timer = window.setTimeout(() => {
      const params = searchBase(location);
      if (normalized) params.set("q", normalized);
      else params.delete("q");
      pendingInputRef.current = false;
      navigate(
        {
          pathname: "/explore",
          search: exploreSearch(params),
        },
        { replace: location.pathname === "/explore" },
      );
    }, LIVE_SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [currentQuery, location.pathname, location.search, navigate, query]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!focused || trimmed.length < LIVE_SEARCH_MIN_CHARS) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSuggestionsLoading(true);
      fetchJobSuggestions(trimmed, controller.signal, searchBase(location))
        .then((result) => setSuggestions(result.suggestions))
        .catch((error) => {
          if (error instanceof DOMException && error.name === "AbortError")
            return;
          setSuggestions([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSuggestionsLoading(false);
        });
    }, LIVE_SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [focused, query, location.pathname, location.search]);

  useEffect(() => {
    if (!focused) return;
    function handlePointerDown(event: globalThis.MouseEvent) {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setFocused(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [focused]);

  // Dec 14 review: the list stayed open after Enter or a pick and covered the
  // filter chips and "Clear all filters". Close it and leave the box.
  function closeSuggestions() {
    setFocused(false);
    setSuggestions([]);
    setSuggestionsLoading(false);
    const active = document.activeElement;
    if (active instanceof HTMLElement && searchBoxRef.current?.contains(active))
      active.blur();
  }

  function submitQuery() {
    const normalized = query.replace(/\s+/g, " ").trim();
    pendingInputRef.current = false;
    closeSuggestions();
    if (location.pathname === "/explore" && normalized === currentQuery) return;
    const params = searchBase(location);
    if (normalized) params.set("q", normalized);
    else params.delete("q");
    navigate(
      {
        pathname: "/explore",
        search: exploreSearch(params),
      },
      { replace: location.pathname === "/explore" },
    );
  }

  function applySuggestion(suggestion: CustomerSuggestion) {
    const params = searchBase(location);
    const filterKey = suggestion.filter_key;
    if (filterKey === "q") {
      params.set("q", suggestion.value);
    } else {
      params.delete("q");
      const current = (params.get(filterKey) ?? "").split(",").filter(Boolean);
      if (!current.includes(suggestion.value)) current.push(suggestion.value);
      params.set(filterKey, current.join(","));
      if (params.get("sort") === "relevance") params.delete("sort");
    }
    pendingInputRef.current = false;
    setFocused(false);
    setQuery(filterKey === "q" ? suggestion.value : "");
    setSuggestions([]);
    closeSuggestions();
    navigate(
      {
        pathname: "/explore",
        search: params.size > 0 ? `?${params.toString()}` : "",
      },
      { replace: location.pathname === "/explore" },
    );
  }

  return (
    <div
      ref={searchBoxRef}
      role="search"
      aria-label="Search jobs"
      onFocusCapture={() => setFocused(true)}
      onClick={(event) => {
        // After Escape the box still has focus: a click shows the list again.
        if (event.target instanceof HTMLInputElement) setFocused(true);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && focused) {
          event.preventDefault();
          setFocused(false);
        }
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          // Buttons (a suggestion, the clear button) handle their own Enter.
          if (!(event.target instanceof HTMLInputElement)) return;
          event.preventDefault();
          submitQuery();
        }
      }}
      className={cn("relative min-w-0", className)}
    >
      <SearchField
        id={inputId}
        label="Search jobs"
        aria-controls={listboxId}
        aria-expanded={
          focused && (suggestions.length > 0 || suggestionsLoading)
        }
        aria-autocomplete="list"
        value={query}
        onValueChange={(value) => {
          pendingInputRef.current = true;
          setFocused(true);
          setQuery(value.slice(0, 120));
        }}
        placeholder="Search jobs, companies, or skills…"
        className="w-full min-w-0"
      />
      {focused && (suggestions.length > 0 || suggestionsLoading) && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Job search suggestions"
          className="absolute right-0 left-0 z-dropdown mt-1.5 max-h-80 overflow-y-auto rounded-md border border-line bg-popover p-1 text-popover-foreground"
        >
          {suggestionsLoading && suggestions.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              Finding matching roles and companies…
            </p>
          ) : (
            suggestions.map((suggestion) => (
              <Button
                variant="ghost"
                key={`${suggestion.type}:${suggestion.value}`}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applySuggestion(suggestion)}
                className="flex h-auto min-h-11 w-full items-center justify-between gap-3 rounded-sm px-3 py-2 text-left font-normal whitespace-normal"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {suggestion.label}
                  </span>
                  {suggestion.meta && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {suggestion.meta}
                    </span>
                  )}
                </span>
                <Badge variant="outline" className="shrink-0">
                  {suggestionTypeLabels[suggestion.type]}
                </Badge>
              </Button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function CustomerHeader({
  session,
  onSignOut,
  showSearch = true,
}: {
  session: CustomerOnboardingData | null;
  onSignOut?: () => Promise<void>;
  showSearch?: boolean;
}) {
  const displayName = session
    ? session.profile.display_name || session.profile.name
    : "";

  return (
    <header className="sticky top-0 z-dropdown bg-background">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:flex-nowrap sm:px-6 sm:py-0 lg:gap-4">
        <Link
          to={session ? "/home" : "/"}
          aria-label="ApplyStraight home"
          className="inline-flex min-h-12 shrink-0 items-center gap-2 text-lg font-bold tracking-tight whitespace-nowrap text-foreground"
        >
          <span className="inline-flex text-brand-icon-text">
            <BrandMark className="size-8" />
          </span>
          <span>ApplyStraight</span>
        </Link>

        {showSearch && (
          <CustomerHeaderSearch className="order-3 basis-full sm:order-none sm:mx-auto sm:max-w-lg sm:min-w-0 sm:flex-1 sm:basis-auto" />
        )}

        <div className="ml-auto flex items-center gap-2">
          {session ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="pr-2.5 pl-1.5"
                  aria-label="Account menu"
                >
                  <span data-private>
                    <Avatar
                      name={displayName}
                      src={session.profile.avatar_url}
                      size="sm"
                    />
                  </span>
                  <span
                    className="hidden max-w-36 truncate text-sm font-medium lg:inline"
                    data-private
                  >
                    {displayName}
                  </span>
                  <ExpandIcon className="text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="space-y-0.5" data-private>
                  <p className="truncate font-medium text-foreground">
                    {displayName}
                  </p>
                  <p className="truncate text-xs font-normal text-muted-foreground">
                    {session.profile.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/saved">
                    <SaveIcon />
                    Saved jobs
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/profile">
                    <UserIcon />
                    Profile
                  </Link>
                </DropdownMenuItem>
                {onSignOut && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => {
                        void onSignOut();
                      }}
                    >
                      <SignOutIcon />
                      Sign out
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost">
                <Link to="/login">Sign in</Link>
              </Button>
              {/* The quiz ends in sign-up, so it has one button: Continue. */}
              {showSearch && (
                <Button asChild>
                  <Link to="/signup">Create account</Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

const PUBLIC_SITE_PATHS =
  /^\/(pricing|terms|privacy|refund-policy|jobs\/[^/]+)\/?$/;

/** The quiz, its results and the plan screen: the same look, signed in or not. */
const FLOW_PATHS = /^\/(onboarding|welcome)(\/|$)/;
/** The quiz and its results have no footer; the plan screen keeps it. */
const ONBOARDING_PATHS = /^\/onboarding(\/|$)/;

export function CustomerLayout({
  session,
  onSignOut,
  hideNavigation = false,
  children,
}: {
  session: CustomerOnboardingData | null;
  onSignOut?: () => Promise<void>;
  hideNavigation?: boolean;
  children: ReactNode;
}) {
  const lock = usePremiumLock();
  const plan = usePlan();
  const paying = usePaymentConfirming();
  // Last 3 days of the free trial: a reminder in the same bar.
  const trialDays = trialDaysLeft(plan);
  const trialEnding =
    lock === "open" &&
    Boolean(plan?.enabled) &&
    plan?.plan !== "premium" &&
    trialDays > 0 &&
    trialDays <= 3;
  const { pathname } = useLocation();
  // Job lists of a Free customer while checkout is on (not the job page,
  // which has its own unlock button, nor pricing or the profile).
  const showUnlockBar =
    Boolean(session) &&
    !hideNavigation &&
    !paying &&
    (lock === "locked" || trialEnding) &&
    !/^\/(jobs|pricing|profile|privacy|terms|refund-policy)(\/|$)/.test(
      pathname,
    );
  // The pages visitors read before signing up look like the homepage
  // (src/public-pages.css). Signed in, they look like the app.
  const flow = FLOW_PATHS.test(pathname);
  const publicSite = flow || (!session && PUBLIC_SITE_PATHS.test(pathname));
  return (
    // Column layout: on a short page the footer sits at the bottom of the
    // window, with no grey band under it (Dec 14 review).
    <div
      className={cn(
        "customer-shell flex min-h-screen flex-col bg-background text-foreground",
        publicSite && "public-site",
        flow && "public-flow",
      )}
    >
      <CustomerHeader
        session={session}
        onSignOut={onSignOut}
        showSearch={!hideNavigation}
      />
      <main
        className={cn(
          "min-w-0 flex-1",
          hideNavigation ? "pb-10" : "pb-12",
          showUnlockBar && "pb-36 sm:pb-24",
        )}
      >
        {children}
      </main>
      {!ONBOARDING_PATHS.test(pathname) && (
        <CustomerFooter signedIn={Boolean(session)} />
      )}
      {showUnlockBar && (
        <PremiumUnlockBar trialDaysLeft={trialEnding ? trialDays : 0} />
      )}
    </div>
  );
}

type FooterLink = readonly [href: string, label: string];

/**
 * The same footer as the homepage and the job pages (marketing-site and
 * server/customer/seo-html.ts): popular searches, then the brand beside four
 * columns, then the name in large type. Pricing, policy and contact links must
 * stay on every customer page (Dodo Payments website review), except the
 * onboarding screens, which sell nothing (Durga, 26 Dec 2026).
 */
export function CustomerFooter({ signedIn = false }: { signedIn?: boolean }) {
  const columns: ReadonlyArray<
    readonly [heading: string, links: ReadonlyArray<FooterLink>]
  > = [
    [
      "Jobs",
      [
        ["/jobs", "All roles"],
        [signedIn ? "/explore" : "/onboarding/role", "Find jobs"],
        ["/pricing", "Pricing"],
        ...(signedIn
          ? []
          : ([
              ["/login?next=%2Fexplore", "Sign in"],
              ["/signup?next=%2Fexplore", "Create account"],
            ] as const)),
      ],
    ],
    [
      "Company",
      [
        ["/about", "About"],
        ["/how-it-works", "How it works"],
        ["/blog", "Blog"],
        [
          `mailto:${BUSINESS.contactEmail}`,
          `Contact us: ${BUSINESS.contactEmail}`,
        ],
      ],
    ],
    ["Guides", GUIDE_LINKS],
    [
      "Legal",
      [
        ["/terms", "Terms of Service"],
        ["/privacy", "Privacy Policy"],
        ["/refund-policy", "Refund and Cancellation Policy"],
      ],
    ],
  ];
  // Plain links: some of these are server pages, not app screens.
  const list = (links: ReadonlyArray<FooterLink>) => (
    <ul>
      {links.map(([href, label]) => (
        <li key={href}>
          <a href={href}>
            <span>
              {/* The email may only break after its @. */}
              {label.split(/(?<=@)/).map((part, index) => (
                <Fragment key={part}>
                  {index > 0 && <wbr />}
                  {part}
                </Fragment>
              ))}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <footer className="site-footer">
      <nav aria-label="Popular searches" className="foot-wrap foot-popular">
        <h2>Popular searches</h2>
        {list(POPULAR_SEARCHES)}
      </nav>
      <div className="foot-wrap foot-grid">
        <div className="foot-brand">
          <Link to="/" className="foot-home" aria-label="ApplyStraight home">
            <span className="foot-logo" aria-hidden="true">
              <BrandMark className="size-8" />
            </span>
            ApplyStraight
          </Link>
          <p>
            Tech and design jobs, read straight from company careers pages. You
            apply on the company’s own site.
          </p>
          <a
            className="foot-badge"
            href="https://peerpush.com/p/applystraight"
            target="_blank"
            rel="noopener"
          >
            <img
              src="https://peerpush.com/p/applystraight/badge.png"
              alt="ApplyStraight on PeerPush"
              width="230"
              height="65"
              loading="lazy"
            />
          </a>
        </div>
        {columns.map(([heading, links]) => (
          <nav key={heading} aria-label={heading}>
            <h2>{heading}</h2>
            {list(links)}
          </nav>
        ))}
      </div>
      <p className="foot-word" aria-hidden="true">
        ApplyStraight
      </p>
      <div className="foot-wrap foot-bottom">
        © {new Date().getFullYear()} ApplyStraight. All rights reserved.
      </div>
    </footer>
  );
}
