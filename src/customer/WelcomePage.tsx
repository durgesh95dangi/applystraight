import { useEffect, useMemo, useState } from "react";
import { Check, Crown, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { JobCard } from "@/components/customer/JobCard";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import {
  startPremiumCheckout,
  type BillingSummary,
} from "@/components/customer/PlanCard";
import { capture } from "@/lib/analytics";
import { customerRequest } from "@/lib/customer/api";
import { trialDaysLeft } from "@/lib/customer/plan";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import {
  fetchWeeklyJobs,
  weeklyJobsHeadline,
  type WeeklyJobs,
  type WeeklyJobsAnswers,
} from "@/lib/customer/weekly-jobs";
import { PREMIUM_FEATURES, PREMIUM_PRICE } from "./LegalPages";

/** How many of the newest matching jobs are shown above the paywall. */
const LATEST_COUNT = 3;
/**
 * After the free trial, the first 2 show as locked cards (role, place, date;
 * the server leaves out company and apply link) and the 3rd is blurred with
 * "Unlock all" and the price (Durga, 19 Dec 2026).
 */
const FREE_PREVIEW = 2;

function formatTrialEnd(iso: string | null | undefined) {
  if (!iso) return "the end of your trial";
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
  });
}

/**
 * /welcome, right after onboarding: how many jobs we found this week for the
 * person's roles, work style and places, the newest few, then Premium
 * ($9/month, Dodo checkout). "Not now" goes to the free job list, so a
 * non-payer can still browse everything (browsing stays free).
 */
export function WelcomePage() {
  useCustomerDocumentMeta({
    title: "Your jobs this week",
    description: "New jobs for you this week on ApplyStraight.",
    noindex: true,
  });
  const { data } = useCustomerSession();
  const prefs = data?.preferences;
  const answers = useMemo<WeeklyJobsAnswers | null>(
    () =>
      prefs
        ? {
            roles: prefs.roles.map((r) => ({
              normalized_role_id: r.normalized_role_id,
              custom_role_text: r.custom_role_text,
              label: r.role_name ?? r.custom_role_text ?? "",
            })),
            workplace_types: prefs.workplace_types,
            locations: prefs.locations,
          }
        : null,
    [prefs],
  );
  const [jobs, setJobs] = useState<WeeklyJobs | null>(null);
  const [jobsFailed, setJobsFailed] = useState(false);
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!answers) return;
    const controller = new AbortController();
    fetchWeeklyJobs(answers, LATEST_COUNT, controller.signal)
      .then(setJobs)
      .catch(() => {
        if (!controller.signal.aborted) setJobsFailed(true);
      });
    return () => controller.abort();
  }, [answers]);

  useEffect(() => {
    let active = true;
    customerRequest<BillingSummary>("/api/customer/billing")
      .then((res) => active && setBilling(res))
      .catch(
        () =>
          active &&
          setBilling({
            enabled: false,
            mode: null,
            plan: "free",
            subscription: null,
          }),
      );
    return () => {
      active = false;
    };
  }, []);

  const premium = billing?.plan === "premium";
  // New accounts start a 14-day free trial (no card): everything is open.
  const trialDays = trialDaysLeft(billing);
  const inTrial = Boolean(billing?.enabled) && !premium && trialDays > 0;
  const locked = Boolean(billing?.enabled) && !premium && !inTrial;
  useEffect(() => {
    if (!jobs || !billing) return;
    capture("paywall_viewed", {
      from: "onboarding",
      jobs_this_week: jobs.total,
      checkout_enabled: billing.enabled,
      plan: billing.plan,
      trial_days_left: trialDays,
    });
  }, [jobs, billing]);

  async function upgrade() {
    setBusy(true);
    setError("");
    try {
      await startPremiumCheckout("onboarding");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const headline =
    answers && jobs ? weeklyJobsHeadline(answers, jobs.total) : "";

  return (
    <CustomerPageContainer className="max-w-2xl space-y-6">
      <section
        aria-labelledby="welcome-count"
        className="space-y-1 text-center"
      >
        <p className="text-sm font-medium text-muted-foreground">
          You’re all set
        </p>
        {jobs ? (
          jobs.total > 0 ? (
            <h1
              id="welcome-count"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              We found{" "}
              <span className="text-primary tabular-nums">
                {jobs.total.toLocaleString()}
              </span>{" "}
              new {headline} this week
            </h1>
          ) : (
            <h1
              id="welcome-count"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              No new {headline} this week yet
            </h1>
          )
        ) : jobsFailed ? (
          <h1
            id="welcome-count"
            className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            Your jobs are ready
          </h1>
        ) : (
          <Skeleton
            className="mx-auto h-9 w-3/4"
            aria-label="Counting your jobs"
          />
        )}
        <p className="text-sm text-muted-foreground">
          Taken straight from each company’s own careers page in the last 7
          days. You apply on their site.
        </p>
      </section>

      {(jobs === null && !jobsFailed) || (jobs && jobs.latest.length > 0) ? (
        <section aria-labelledby="welcome-latest" className="space-y-3">
          <h2
            id="welcome-latest"
            className="text-sm font-medium text-foreground"
          >
            Newest for you
          </h2>
          {jobs ? (
            <div className="space-y-3">
              {jobs.latest.map((job, index) =>
                // Free after the trial: the 2 newest as locked cards, the 3rd
                // blurred with "Unlock all" and the price.
                locked && index >= FREE_PREVIEW ? (
                  <div key={job.id} className="relative">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none blur-[3px] select-none"
                    >
                      <JobCard job={job} density="compact" />
                    </div>
                    <div className="absolute inset-0 flex items-center justify-center p-3">
                      <Button
                        type="button"
                        className="min-h-11 shadow-md"
                        loading={busy}
                        onClick={() => void upgrade()}
                      >
                        <Lock className="size-4" aria-hidden="true" />
                        {jobs.total > FREE_PREVIEW
                          ? `Unlock all ${jobs.total.toLocaleString()} jobs · ${PREMIUM_PRICE}/month`
                          : `Unlock all · ${PREMIUM_PRICE}/month`}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <JobCard key={job.id} job={job} density="compact" />
                ),
              )}
            </div>
          ) : (
            <div className="space-y-3" aria-label="Loading jobs">
              {Array.from({ length: LATEST_COUNT }, (_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-xl" />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {billing && inTrial ? (
        <Card className="border-primary/40">
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-foreground">
                <Crown className="size-5 text-primary" aria-hidden="true" />
                Your {billing.trial_days ?? 14}-day free trial has started
                {billing.mode === "test" && (
                  <Badge variant="outline">Test mode</Badge>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                Every company and apply link is open until{" "}
                <span className="font-medium text-foreground">
                  {formatTrialEnd(billing.trial_ends_at)}
                </span>
                . No card needed. After that, Premium is {PREMIUM_PRICE} a
                month.
              </p>
            </div>
            <ul className="space-y-2 text-sm text-foreground">
              {PREMIUM_FEATURES.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  {feature}
                </li>
              ))}
            </ul>
            <Button asChild className="min-h-11 w-full">
              <Link
                to="/explore?welcome=1"
                onClick={() => window.scrollTo(0, 0)}
              >
                See all my jobs
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : billing && !premium ? (
        <Card className="border-primary/40">
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-foreground">
                <Crown className="size-5 text-primary" aria-hidden="true" />
                Be first to apply with Premium
                {billing.mode === "test" && (
                  <Badge variant="outline">Test mode</Badge>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                <span className="text-2xl font-semibold text-foreground">
                  {PREMIUM_PRICE}
                </span>{" "}
                a month. Cancel anytime.
              </p>
            </div>
            <ul className="space-y-2 text-sm text-foreground">
              {PREMIUM_FEATURES.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  {feature}
                </li>
              ))}
            </ul>
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {billing.enabled ? (
              <Button
                type="button"
                className="min-h-11 w-full"
                loading={busy}
                onClick={() => void upgrade()}
              >
                Get Premium for {PREMIUM_PRICE}/month
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">
                Premium checkout is coming soon.
              </p>
            )}
            <Button
              asChild
              variant="ghost"
              className="min-h-11 w-full"
              disabled={busy}
            >
              <Link
                to="/explore?welcome=1"
                onClick={() => {
                  capture("paywall_skipped", { from: "onboarding" });
                  // This page is long on phones: open the list at its top.
                  window.scrollTo(0, 0);
                }}
              >
                Not now, show me my jobs
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : billing ? (
        <Button asChild className="min-h-11 w-full">
          <Link to="/explore?welcome=1" onClick={() => window.scrollTo(0, 0)}>
            See all my jobs
          </Link>
        </Button>
      ) : (
        <Skeleton className="h-64 w-full rounded-xl" />
      )}
    </CustomerPageContainer>
  );
}
