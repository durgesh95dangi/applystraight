import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Crown } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { JobRow } from "@/components/customer/JobCard";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import { PhoneAction } from "@/components/customer/StepShell";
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
import {
  CheckoutFootnote,
  payLabel,
  PlanPicker,
  usePlanChoice,
} from "@/components/customer/PlanPicker";
import { premiumOfferText } from "@/shared/premium-plans";
import { PREMIUM_FEATURES } from "./LegalPages";

/** How many of the newest matching jobs are shown above the paywall. */
const LATEST_COUNT = 3;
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
 * (monthly or weekly) and Dodo checkout. "Not now" goes to the free job list: jobs over 2
 * days old are free to apply to.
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
  const [plan, setPlan] = usePlanChoice();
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
  const intro = billing?.intro_available === true;
  // Every new account starts with a free trial, without a card.
  const trialDays = trialDaysLeft(billing);
  const inTrial = Boolean(billing?.enabled) && !premium && trialDays > 0;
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
      await startPremiumCheckout("onboarding", plan);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const headline = answers && jobs ? weeklyJobsHeadline(answers, jobs) : "";

  return (
    <CustomerPageContainer className="max-w-lg space-y-4">
      <section
        aria-labelledby="welcome-count"
        className="space-y-1 text-center"
      >
        <p className="text-sm font-medium text-muted-foreground">
          You’re all set
        </p>
        {jobs ? (
          jobs.total > 0 ? (
            <h1 id="welcome-count" className="page-title">
              We found{" "}
              <span className="text-primary tabular-nums">
                {jobs.total.toLocaleString()}
              </span>{" "}
              new {headline} this week
            </h1>
          ) : (
            <h1 id="welcome-count" className="page-title">
              No new {headline} this week yet
            </h1>
          )
        ) : jobsFailed ? (
          <h1 id="welcome-count" className="page-title">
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
        <section aria-labelledby="welcome-latest" className="space-y-2">
          <h2
            id="welcome-latest"
            className="text-sm font-medium text-foreground"
          >
            Newest for you
          </h2>
          {jobs ? (
            <Card padding="none">
              <CardContent className="px-4">
                <ul className="divide-y divide-border">
                  {jobs.latest.map((job) => (
                    <JobRow key={job.id} job={job} linked />
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2" aria-label="Loading jobs">
              {Array.from({ length: LATEST_COUNT }, (_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {billing && inTrial ? (
        <Card padding="none" className="border-line">
          <CardContent className="space-y-4 p-5">
            <div className="space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-foreground">
                <Crown className="size-5 text-primary" aria-hidden="true" />
                Your free trial is on
                {billing.mode === "test" && (
                  <Badge variant="outline">Test mode</Badge>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                You can apply to new jobs right away until{" "}
                <span className="font-medium text-foreground">
                  {formatTrialEnd(billing.trial_ends_at)}
                </span>
                . We don’t have your card, so nothing is charged when it ends.
                After that, Premium is {premiumOfferText(intro)}.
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
            <PhoneAction>
              <Button asChild className="min-h-11 w-full">
                <Link
                  to="/explore?welcome=1"
                  onClick={() => window.scrollTo(0, 0)}
                >
                  See all my jobs
                </Link>
              </Button>
            </PhoneAction>
          </CardContent>
        </Card>
      ) : billing && !premium ? (
        <Card padding="none" className="border-line">
          <CardContent className="space-y-4 p-5">
            <div className="space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-foreground">
                <Crown className="size-5 text-primary" aria-hidden="true" />
                Be first to apply with Premium
                {billing.mode === "test" && (
                  <Badge variant="outline">Test mode</Badge>
                )}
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
            {billing.enabled && (
              <PlanPicker plan={plan} onChange={setPlan} intro={intro} />
            )}
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {billing.enabled ? (
              <div className="space-y-3">
                <PhoneAction>
                  <Button
                    type="button"
                    className="min-h-12 w-full gap-2 text-base"
                    loading={busy}
                    onClick={() => void upgrade()}
                  >
                    {payLabel(plan, intro)}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </PhoneAction>
                <CheckoutFootnote
                  testMode={billing.mode === "test"}
                  plan={plan}
                  intro={intro}
                />
              </div>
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
        <PhoneAction>
          <Button asChild className="min-h-11 w-full">
            <Link to="/explore?welcome=1" onClick={() => window.scrollTo(0, 0)}>
              See all my jobs
            </Link>
          </Button>
        </PhoneAction>
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </CustomerPageContainer>
  );
}
