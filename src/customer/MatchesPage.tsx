import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, Check, Pencil, Search } from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Button } from "@/components/ui/button";
import { JobRow } from "@/components/customer/JobCard";
import { StepShell, TOTAL_STEPS } from "@/components/customer/StepShell";
import {
  prefersReducedMotion,
  Rise,
  useCountUp,
} from "@/components/customer/QuizMotion";
import { capture } from "@/lib/analytics";
import { EXPERIENCE_OPTIONS } from "@/lib/customer/experience";
import {
  KEEP_ANSWERS,
  questionsStarted,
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
 * match the answers, counting up, with the newest few below, in the same
 * card as the questions (Durga, 26 Dec 2026). Numbers come from the public job search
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
  // Edit opens the first question with the answers still picked. A finished
  // account cannot reopen the questions; its answers are in the profile.
  const edit = !guest
    ? "/profile/preferences"
    : next
      ? `${onboardingPaths.role}?next=${encodeURIComponent(next)}`
      : onboardingPaths.role;
  const navigate = useNavigate();
  const location = useLocation();
  function goBack() {
    // "default": the page was opened here, with nothing to go back to.
    if (location.key !== "default") return navigate(-1);
    const to = new URLSearchParams({ step: "experience" });
    if (next) to.set("next", next);
    navigate(`${onboardingPaths.preferences}?${to}`, { replace: true });
  }
  const back = guest && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={goBack}
      className="-ml-2.5"
    >
      <ArrowLeft aria-hidden="true" />
      Back
    </Button>
  );

  useEffect(questionsStarted, []);

  if (!revealed)
    return (
      <StepShell
        key="scanning"
        step={TOTAL_STEPS + 1}
        back={back}
        title="Finding your jobs…"
        hint="Looking through jobs from company careers pages."
      >
        <Scanning answers={answers} tick={tick} />
      </StepShell>
    );

  const headline =
    answers && counts ? weeklyJobsHeadline(answers, counts) : "jobs";
  const found = Boolean(counts && counts.total > 0);

  return (
    <StepShell
      key="matches"
      step={TOTAL_STEPS + 1}
      back={back}
      titleId="matches-title"
      title={
        counts && found ? (
          <>
            <span aria-hidden="true">
              <span className="text-primary tabular-nums">
                {total.toLocaleString()}
              </span>{" "}
              {headline} open right now
            </span>
            <span className="sr-only">
              {counts.total.toLocaleString()} {headline} open right now
            </span>
          </>
        ) : failed ? (
          "Your jobs are ready"
        ) : (
          `No open ${headline} right now`
        )
      }
      hint={
        found
          ? undefined
          : failed
            ? "We couldn’t count them just now. Sign up and we’ll show you everything we have."
            : "New jobs come in every day. Sign up and we’ll show them to you as soon as we find them."
      }
      action={
        <Button asChild variant="outline" size="sm" className="shrink-0">
          <Link to={edit} state={KEEP_ANSWERS} aria-label="Edit my answers">
            <Pencil aria-hidden="true" />
            Edit
          </Link>
        </Button>
      }
      footer={
        <Button asChild className="min-h-11 w-full gap-2">
          <Link to={continueTo}>
            {guest ? "Unlock all the jobs" : "Continue"}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      }
    >
      {counts && counts.latest.length > 0 && (
        <section aria-labelledby="matches-latest">
          <h2
            id="matches-latest"
            className="text-sm font-medium text-foreground"
          >
            Newest for you
          </h2>
          {/* A preview only: the full list opens after sign-up. */}
          <ul className="divide-y divide-border">
            {counts.latest.map((job) => (
              <JobRow key={job.id} job={job} />
            ))}
          </ul>
        </section>
      )}
    </StepShell>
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
      className="flex flex-col items-center gap-6 py-4 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex size-24 items-center justify-center">
        <span className="absolute inset-0 animate-quiz-ring rounded-full bg-primary/25" />
        <span
          className="absolute inset-0 animate-quiz-ring rounded-full bg-primary/20"
          style={SECOND_RING}
        />
        <span className="relative flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Search className="size-7" aria-hidden="true" />
        </span>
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
                      ? "border-line bg-action text-action-foreground"
                      : "border-input bg-popover",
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
