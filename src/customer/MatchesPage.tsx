import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Search, Sparkles } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { JobCard } from "@/components/customer/JobCard";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import {
  prefersReducedMotion,
  Rise,
  useCountUp,
} from "@/components/customer/QuizMotion";
import { capture } from "@/lib/analytics";
import { EXPERIENCE_OPTIONS } from "@/lib/customer/experience";
import {
  readOnboardingDraft,
  WELCOME_PATH,
} from "@/lib/customer/onboarding-draft";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import {
  fetchMatchCounts,
  rolesPhrase,
  weeklyJobsHeadline,
  type MatchCounts,
  type WeeklyJobsAnswers,
} from "@/lib/customer/weekly-jobs";
import { experienceBandFromLevel } from "@/lib/customer/experience";
import { cn } from "@/lib/utils";
import { onboardingPaths, sanitizeCustomerRedirect } from "../shared/customer";

/** The newest matches shown under the numbers. */
const PREVIEW_COUNT = 3;
/** The search animation runs at least this long, so it reads as work done. */
const SCAN_MS = 2100;
/** Each scan line is ticked off after this long. */
const SCAN_STEP_MS = 650;

const WORK_LABEL: Record<string, string> = {
  remote: "remote",
  hybrid: "hybrid",
  onsite: "office",
};

/**
 * The aha screen (21 Dec 2026), after the last quiz question: a short
 * "searching" animation while the real numbers load, then how many open jobs
 * match the answers and how many were posted this week, counting up, with
 * the newest few below. Numbers come from the public job search
 * (fetchMatchCounts), the same one Explore uses. Visitors sign up next;
 * signed-in people go on to /welcome.
 */
export function MatchesPage() {
  useCustomerDocumentMeta({
    title: "Your matches",
    description: "Jobs that match you on ApplyStraight.",
    noindex: true,
  });
  const [params] = useSearchParams();
  const next = params.get("next");
  const { status, data } = useCustomerSession();
  const guest = status === "guest";

  const answers = useMemo<WeeklyJobsAnswers | null>(() => {
    if (guest) {
      const draft = readOnboardingDraft();
      const prefs =
        draft?.preferences && !draft.preferences.skip
          ? draft.preferences
          : null;
      return {
        roles: draft?.roles ?? [],
        workplace_types: prefs?.workplace_types ?? [],
        locations: prefs?.locations ?? [],
        experience_level: prefs?.experience_level ?? null,
      };
    }
    const prefs = data?.preferences;
    if (!prefs) return null;
    return {
      roles: prefs.roles.map((r) => ({
        normalized_role_id: r.normalized_role_id,
        custom_role_text: r.custom_role_text,
        label: r.role_name ?? r.custom_role_text ?? "",
      })),
      workplace_types: prefs.workplace_types,
      locations: prefs.locations,
      experience_level: prefs.experience_level,
    };
  }, [guest, data]);

  const [counts, setCounts] = useState<MatchCounts | null>(null);
  const [failed, setFailed] = useState(false);
  const [scanDone, setScanDone] = useState(() => prefersReducedMotion());
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!answers) return;
    const controller = new AbortController();
    fetchMatchCounts(answers, PREVIEW_COUNT, controller.signal)
      .then(setCounts)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [answers]);

  useEffect(() => {
    if (scanDone) return;
    const steps = window.setInterval(
      () => setTick((t) => Math.min(t + 1, 3)),
      SCAN_STEP_MS,
    );
    const done = window.setTimeout(() => setScanDone(true), SCAN_MS);
    return () => {
      window.clearInterval(steps);
      window.clearTimeout(done);
    };
  }, [scanDone]);

  const revealed = scanDone && (counts !== null || failed);
  const total = useCountUp(counts?.total ?? null, revealed, 1500);
  const week = useCountUp(counts?.thisWeek ?? null, revealed, 1300);

  useEffect(() => {
    if (!revealed || !counts) return;
    capture("matches_viewed", {
      total: counts.total,
      this_week: counts.thisWeek,
      signed_in: !guest,
    });
  }, [revealed, counts, guest]);

  const continueTo = guest
    ? next
      ? `/signup?next=${encodeURIComponent(next)}`
      : "/signup"
    : sanitizeCustomerRedirect(next, WELCOME_PATH);
  const changeAnswers = next
    ? `${onboardingPaths.role}?next=${encodeURIComponent(next)}`
    : onboardingPaths.role;

  if (!revealed)
    return (
      <CustomerPageContainer className="max-w-xl">
        <Scanning answers={answers} tick={tick} />
      </CustomerPageContainer>
    );

  const headline =
    answers && counts ? weeklyJobsHeadline(answers, counts) : "jobs";

  return (
    <CustomerPageContainer className="max-w-xl space-y-6">
      <section
        aria-labelledby="matches-title"
        className="space-y-5 text-center"
      >
        <Rise>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Your matches are ready
          </p>
        </Rise>

        {counts && counts.total > 0 ? (
          <>
            <Rise delay={120}>
              <h1 id="matches-title" className="space-y-1">
                <span
                  className="block text-6xl font-semibold tracking-tight text-primary tabular-nums sm:text-7xl"
                  aria-hidden="true"
                >
                  {total.toLocaleString()}
                </span>
                <span
                  className="block text-lg font-semibold text-foreground sm:text-xl"
                  aria-hidden="true"
                >
                  {headline.charAt(0).toUpperCase() + headline.slice(1)} open
                  right now
                </span>
                <span className="sr-only">
                  {counts.total.toLocaleString()} {headline} open right now
                </span>
              </h1>
            </Rise>
            <Rise delay={320}>
              <div
                className={cn(
                  "mx-auto flex max-w-sm items-center justify-center gap-3 rounded-xl border border-border bg-card px-4 py-3",
                )}
              >
                <span className="relative flex size-2.5 shrink-0">
                  <span className="absolute inset-0 animate-quiz-ring rounded-full bg-success" />
                  <span className="relative size-2.5 rounded-full bg-success" />
                </span>
                <p className="text-sm text-foreground">
                  <span className="font-semibold tabular-nums">
                    {week.toLocaleString()}
                  </span>{" "}
                  posted this week
                </p>
              </div>
            </Rise>
            <Rise delay={420}>
              <p className="text-sm text-muted-foreground">
                Taken straight from each company’s own careers page. You apply
                on their site.
              </p>
            </Rise>
          </>
        ) : (
          <Rise delay={120}>
            <h1
              id="matches-title"
              className="text-2xl font-semibold tracking-tight text-foreground"
            >
              {failed ? "Your jobs are ready" : `No open ${headline} right now`}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {failed
                ? "We couldn’t count them just now. Sign up and we’ll show you everything we have."
                : "New jobs come in every day. Sign up and we’ll show them to you as soon as companies post them."}
            </p>
          </Rise>
        )}
      </section>

      {/* The next step sits right under the numbers, so nobody has to
          scroll for it (Durga, 21 Dec 2026). */}
      <Rise delay={counts?.latest.length ? 480 : 520} className="space-y-3">
        <Button asChild className="min-h-12 w-full gap-2 text-base">
          <Link to={continueTo}>
            {guest ? "Sign up to see my jobs" : "Continue"}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
        <p className="text-center text-sm">
          <Link className="text-link" to={changeAnswers}>
            Change my answers
          </Link>
        </p>
      </Rise>

      {counts && counts.latest.length > 0 && (
        <section aria-labelledby="matches-latest" className="space-y-3">
          <Rise delay={520}>
            <h2
              id="matches-latest"
              className="text-sm font-medium text-foreground"
            >
              Newest for you
            </h2>
          </Rise>
          {/* A preview only: the full list opens after sign-up. */}
          <div className="space-y-3" inert>
            {counts.latest.map((job, index) => (
              <Rise key={job.id} delay={620 + index * 110}>
                <JobCard job={job} density="compact" preview />
              </Rise>
            ))}
          </div>
        </section>
      )}
    </CustomerPageContainer>
  );
}

/** The second radar ring starts half a beat later (timing, like Rise's delay). */
const SECOND_RING: CSSProperties = { animationDelay: "800ms" };

/** "Searching" while the numbers load: radar rings and three lines ticked off. */
function Scanning({
  answers,
  tick,
}: {
  answers: WeeklyJobsAnswers | null;
  tick: number;
}) {
  const roles = answers ? rolesPhrase(answers) : "";
  const work = answers?.workplace_types.find((w) => WORK_LABEL[w]);
  const level = EXPERIENCE_OPTIONS.find(
    (o) => o.value === experienceBandFromLevel(answers?.experience_level),
  );
  const lines = [
    roles ? `Looking for ${roles} jobs` : "Looking at new jobs",
    work ? `Keeping ${WORK_LABEL[work]} jobs` : "Checking how you want to work",
    level
      ? `Matching ${level.label.toLowerCase()} roles`
      : "Matching your level",
  ];
  return (
    <div
      className="flex flex-col items-center gap-8 py-12 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex size-24 items-center justify-center">
        <span className="absolute inset-0 animate-quiz-ring rounded-full bg-primary/25" />
        <span
          className="absolute inset-0 animate-quiz-ring rounded-full bg-primary/20"
          style={SECOND_RING}
        />
        <span className="relative flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md">
          <Search className="size-7" aria-hidden="true" />
        </span>
      </div>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Finding your jobs…
        </h1>
        <p className="text-sm text-muted-foreground">
          Checking thousands of company careers pages.
        </p>
      </div>
      <div
        className="h-1 w-48 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <div className="h-full w-1/3 animate-quiz-scan rounded-full bg-primary" />
      </div>
      <ul className="w-full max-w-xs space-y-3 text-left">
        {lines.map((line, index) => {
          const done = tick > index;
          return (
            <li key={line}>
              <Rise delay={index * 180} className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-panel-close",
                    done
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card",
                  )}
                  aria-hidden="true"
                >
                  {done && (
                    <Check className="size-3 animate-in duration-panel-close zoom-in-50" />
                  )}
                </span>
                <span
                  className={cn(
                    "text-sm transition-colors duration-panel-close",
                    done ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {line}
                </span>
              </Rise>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
