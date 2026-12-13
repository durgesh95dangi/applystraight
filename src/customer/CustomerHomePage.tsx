import {
  ArrowRight,
  Clock3,
  Compass,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SearchInput } from "@/components/customer/Controls";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/customer/Feedback";
import { JobCard } from "@/components/customer/JobCard";
import {
  CustomerPageContainer,
  PageHeader,
  SectionHeader,
} from "@/components/customer/PageHeader";
import {
  fetchJobFilterFacets,
  fetchRecentJobs,
  fetchRecommendedJobs,
} from "@/lib/customer/discovery";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import {
  customerEmploymentLabels,
  customerExperienceLabels,
  customerWorkplaceDetails,
} from "../shared/customer";
import type {
  CustomerFilterFacets,
  CustomerJobCardItem,
  CustomerRecommendationsResponse,
} from "../shared/jobs-discovery";

export function CustomerHomePage() {
  const { status, data } = useCustomerSession();
  const isAuthenticated = status === "authenticated" && Boolean(data);
  const navigate = useNavigate();

  useCustomerDocumentMeta({
    title: "Home",
    description:
      "Discover relevant and recently collected jobs directly from official company career pages.",
    canonicalPath: "/home",
    noindex: isAuthenticated,
  });

  const [quickQuery, setQuickQuery] = useState("");
  const [recentJobs, setRecentJobs] = useState<CustomerJobCardItem[]>([]);
  const [recentTotal, setRecentTotal] = useState(0);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentError, setRecentError] = useState<string | null>(null);

  const [facets, setFacets] = useState<CustomerFilterFacets | null>(null);

  const [recommendations, setRecommendations] =
    useState<CustomerRecommendationsResponse | null>(null);
  const [exactItems, setExactItems] = useState<CustomerJobCardItem[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [recLoadingMore, setRecLoadingMore] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const prefSignature = isAuthenticated
    ? JSON.stringify(data?.preferences ?? null)
    : "guest";

  // Always load Recently Discovered + dynamic category counts from PostgreSQL
  useEffect(() => {
    const controller = new AbortController();
    setRecentLoading(true);
    setRecentError(null);

    Promise.all([
      fetchRecentJobs({ limit: 8 }, controller.signal),
      fetchJobFilterFacets(controller.signal).catch(() => null),
    ])
      .then(([recentRes, facetRes]) => {
        setRecentJobs(recentRes.items);
        setRecentTotal(recentRes.total);
        if (facetRes) setFacets(facetRes);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setRecentError(
          err instanceof Error
            ? err.message
            : "Could not load recently discovered jobs.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecentLoading(false);
      });

    return () => controller.abort();
  }, [reloadNonce]);

  // Load personalized For You recommendations whenever authenticated or preferences update
  useEffect(() => {
    if (!isAuthenticated) {
      setRecommendations(null);
      setExactItems([]);
      setRecLoading(false);
      setRecError(null);
      return;
    }

    const controller = new AbortController();
    setRecLoading(true);
    setRecError(null);

    fetchRecommendedJobs({ limit: 8 }, controller.signal)
      .then((res) => {
        setRecommendations(res);
        setExactItems(res.exact_matches);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setRecError(
          err instanceof Error
            ? err.message
            : "Could not load personalized recommendations.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecLoading(false);
      });

    return () => controller.abort();
  }, [isAuthenticated, prefSignature, reloadNonce]);

  async function handleLoadMoreRecommendations() {
    if (!recommendations?.next_cursor || recLoadingMore) return;
    setRecLoadingMore(true);
    try {
      const next = await fetchRecommendedJobs({
        limit: 8,
        cursor: recommendations.next_cursor,
      });
      setRecommendations(next);
      setExactItems((prev) => {
        const seen = new Set(prev.map((j) => j.id));
        return [...prev, ...next.exact_matches.filter((j) => !seen.has(j.id))];
      });
    } catch (err) {
      setRecError(
        err instanceof Error ? err.message : "Could not load more matches.",
      );
    } finally {
      setRecLoadingMore(false);
    }
  }

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const cleaned = quickQuery.replace(/\s+/g, " ").trim();
    navigate(
      cleaned ? `/explore?q=${encodeURIComponent(cleaned)}` : "/explore",
    );
  }

  const displayName = data
    ? data.profile.display_name || data.profile.name
    : "";
  const roles = data?.preferences.roles ?? [];
  const locations = data?.preferences.locations ?? [];
  const incomplete =
    isAuthenticated && data?.profile.onboarding_status !== "completed";
  const popularCategories =
    facets?.categories.filter((c) => c.count > 0).slice(0, 8) ?? [];

  return (
    <CustomerPageContainer className="space-y-8">
      <PageHeader
        eyebrow={
          isAuthenticated ? "Customer Workspace" : "Direct Job Discovery"
        }
        title={
          isAuthenticated
            ? `Welcome back, ${displayName}`
            : "Discover jobs directly from company career pages"
        }
        description="Verified opportunities synced directly from employer career boards with transparent matching and official apply links."
        actions={
          <Button asChild className="min-h-11 gap-2">
            <Link to="/explore">
              <Search className="size-4" aria-hidden="true" />
              Explore jobs
            </Link>
          </Button>
        }
      />

      {/* Quick search entry */}
      <form
        onSubmit={handleQuickSearch}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <div className="min-w-0 flex-1">
          <SearchInput
            label="Quick job search"
            value={quickQuery}
            onChange={setQuickQuery}
            placeholder="Search job title, role, or company…"
          />
        </div>
        <Button type="submit" className="min-h-11 shrink-0 gap-2">
          <Search className="size-4" aria-hidden="true" />
          Search jobs
        </Button>
      </form>

      {/* Non-blocking Guest Sign-in Invitation OR Authenticated Onboarding Reminder */}
      {status === "guest" && (
        <Card variant="highlight">
          <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                Sign in for personalized For You matches
              </h2>
              <p className="text-sm text-muted-foreground">
                Save your target roles, preferred locations, and workplace
                preferences to unlock transparent rule-based matching.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/login?next=%2Fhome">Sign in</Link>
              </Button>
              <Button asChild className="min-h-11">
                <Link to="/signup">Create free account</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {incomplete && (
        <Card variant="highlight">
          <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                Finish setting your job preferences
              </h2>
              <p className="text-sm text-muted-foreground">
                Select your target roles and locations to improve your For You
                job recommendations.
              </p>
            </div>
            <Button asChild className="min-h-11 shrink-0">
              <Link to="/onboarding">Continue onboarding</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {/* Personalized For You section for authenticated users */}
          {status === "loading" && <LoadingSkeleton rows={2} />}

          {isAuthenticated && (
            <section aria-label="Recommended for you" className="space-y-4">
              <SectionHeader
                title="For you"
                description="Ranked deterministically from your saved roles, locations, workplace, and experience preferences."
                action={
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="min-h-10"
                  >
                    <Link to="/profile/preferences">Edit preferences</Link>
                  </Button>
                }
              />

              {recError ? (
                <ErrorState
                  title="Could not load personalized feed"
                  description={recError}
                  onRetry={() => setReloadNonce((n) => n + 1)}
                />
              ) : recLoading ? (
                <LoadingSkeleton rows={3} />
              ) : exactItems.length > 0 ? (
                <div className="space-y-4">
                  {exactItems.map((job) => (
                    <JobCard key={job.id} job={job} sourceContext="for_you" />
                  ))}
                  {recommendations?.has_more && recommendations.next_cursor && (
                    <div className="flex justify-center pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 px-6"
                        disabled={recLoadingMore}
                        onClick={() => void handleLoadMoreRecommendations()}
                      >
                        {recLoadingMore
                          ? "Loading more matches…"
                          : "Load more matches"}
                      </Button>
                    </div>
                  )}
                </div>
              ) : recommendations &&
                recommendations.broader_matches.length > 0 ? (
                <EmptyState
                  icon={Sparkles}
                  title="No jobs for your role yet"
                  description="Similar jobs are listed below. You can also add more roles or places to your preferences."
                  action={
                    <Button asChild variant="outline" className="min-h-11">
                      <Link to="/profile/preferences">Adjust preferences</Link>
                    </Button>
                  }
                />
              ) : recommendations &&
                recommendations.recent_fallback.length > 0 ? (
                <div className="space-y-4">
                  <Card variant="muted">
                    <CardContent className="flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
                      <p className="text-sm text-muted-foreground">
                        No exact preference matches are published yet. Showing
                        recently discovered jobs you might still find useful.
                      </p>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="min-h-10 shrink-0"
                      >
                        <Link to="/profile/preferences">
                          Update preferences
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                  {recommendations.recent_fallback.map((job) => (
                    <JobCard key={job.id} job={job} sourceContext="recent" />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Sparkles}
                  title="No matching published jobs yet"
                  description="We only recommend verified, eligible jobs that match your saved constraints without fabricating relevance."
                  action={
                    <Button asChild variant="outline" className="min-h-11">
                      <Link to="/explore">Browse Explore</Link>
                    </Button>
                  }
                />
              )}

              {/* Explicitly separated broader/uncertain geographic or workplace matches */}
              {!recLoading &&
                recommendations &&
                recommendations.broader_matches.length > 0 && (
                  <div className="space-y-3 border-t border-border pt-6">
                    <SectionHeader
                      title="Similar jobs"
                      description="Close to what you asked for: a similar role, or a job where the location or remote rules are unclear. Kept apart from your matches."
                    />
                    <div className="space-y-4">
                      {recommendations.broader_matches.map((job) => (
                        <JobCard
                          key={job.id}
                          job={job}
                          sourceContext="for_you"
                        />
                      ))}
                    </div>
                  </div>
                )}
            </section>
          )}

          {/* Recently Discovered feed (live from PostgreSQL for Guests & Signed-in users) */}
          <section aria-label="Recently discovered jobs" className="space-y-4">
            <SectionHeader
              title="Recently discovered"
              description={
                recentTotal > 0
                  ? `${recentTotal.toLocaleString()} eligible opportunities ordered by latest discovery timestamp.`
                  : "Latest eligible opportunities collected directly from official company career pages."
              }
              action={
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-10 gap-1.5"
                >
                  <Link to="/explore?sort=discovered">
                    View all
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              }
            />

            {recentError ? (
              <ErrorState
                title="Could not load recent jobs"
                description={recentError}
                onRetry={() => setReloadNonce((n) => n + 1)}
              />
            ) : recentLoading ? (
              <LoadingSkeleton rows={3} />
            ) : recentJobs.length > 0 ? (
              <div className="space-y-4">
                {recentJobs.map((job) => (
                  <JobCard key={job.id} job={job} sourceContext="recent" />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Clock3}
                title="No recently discovered jobs published yet"
                description="Once active company career boards finish syncing and jobs are published, newly discovered roles appear here automatically."
                action={
                  <Button asChild variant="outline" className="min-h-11">
                    <Link to="/explore">Open Explore</Link>
                  </Button>
                }
              />
            )}
          </section>
        </div>

        {/* Right Sidebar: Preferences summary (Auth) or Dynamic Popular Categories (Guest + Auth) */}
        <aside className="space-y-6">
          {isAuthenticated && data && (
            <Card>
              <CardHeader divided>
                <CardTitle className="flex items-center justify-between text-base">
                  <span>Your preferences</span>
                  <SlidersHorizontal
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4 text-sm">
                <div>
                  <p className="text-label">Preferred roles</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {data.preferences.open_to_any_role ? (
                      <Badge variant="secondary">Open to any role</Badge>
                    ) : roles.length ? (
                      roles.map((r) => {
                        const shortcutHref = r.normalized_role_id
                          ? `/explore?role=${encodeURIComponent(r.normalized_role_id)}`
                          : r.custom_role_text
                            ? `/explore?q=${encodeURIComponent(r.custom_role_text)}`
                            : "/explore";
                        return (
                          <Link
                            key={r.id}
                            to={shortcutHref}
                            className="inline-flex min-h-8 items-center rounded-md border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                          >
                            {r.role_name ?? r.custom_role_text}
                          </Link>
                        );
                      })
                    ) : (
                      <span className="text-muted-foreground">
                        Not selected
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-label">Preferred locations</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {data.preferences.open_to_any_location ? (
                      <Badge variant="secondary">Any location</Badge>
                    ) : locations.length ? (
                      locations.map((l) => (
                        <Badge key={l.id} variant="outline">
                          {[l.city, l.state_or_region, l.country_name]
                            .filter(Boolean)
                            .join(", ")}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-muted-foreground">
                        Not selected
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-label">Workplace & employment</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {data.preferences.workplace_types.map((w) => (
                      <Badge key={w} variant="outline">
                        {customerWorkplaceDetails[w]?.label ?? w}
                      </Badge>
                    ))}
                    {data.preferences.employment_types.map((e) => (
                      <Badge key={e} variant="outline">
                        {customerEmploymentLabels[e] ?? e}
                      </Badge>
                    ))}
                    <Badge variant="outline">
                      {customerExperienceLabels[data.profile.experience_level]}
                    </Badge>
                  </div>
                </div>

                <Button asChild variant="outline" className="min-h-11 w-full">
                  <Link to="/profile/preferences">Edit preferences</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Dynamic categories driven 100% by PostgreSQL filter facets */}
          <Card>
            <CardHeader divided>
              <CardTitle className="flex items-center gap-2 text-base">
                <Compass
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                Popular job categories
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-4 text-sm">
              {popularCategories.length > 0 ? (
                <div className="space-y-1.5">
                  {popularCategories.map((cat) => (
                    <Link
                      key={cat.value}
                      to={`/explore?category=${encodeURIComponent(cat.value)}`}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border px-3 py-2 transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <span className="truncate font-medium">{cat.label}</span>
                      <Badge
                        variant="secondary"
                        className="shrink-0 tabular-nums"
                      >
                        {cat.count.toLocaleString()}
                      </Badge>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  Categories populate dynamically from published eligible roles.
                </p>
              )}
              <Button asChild variant="ghost" className="min-h-10 w-full">
                <Link to="/explore">Browse all jobs & filters</Link>
              </Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </CustomerPageContainer>
  );
}
export default CustomerHomePage;
