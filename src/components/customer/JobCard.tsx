import { ArrowRight, Clock3, Lock, MapPin, ThumbsDown } from "lucide-react";
import { useContext, useState, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useOptionalCustomerSession } from "@/lib/customer/session";
import {
  markJobNotRelevant,
  undoJobNotRelevant,
} from "@/lib/customer/discovery";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { CustomerPublicJob } from "../../shared/customer";
import {
  buildJobSlug,
  type ApplicationSourceContext,
} from "../../shared/customer-completion";
import type { CustomerJobCardItem } from "../../shared/jobs-discovery";
import { Avatar } from "./Feedback";
import { JobDetailsContext } from "./JobDetailsContext";
import {
  formatEnumLabel,
  formatJobCardCountry,
  formatRelativeTime,
} from "./Formatting";

export function JobCard({
  job,
  density = "comfortable",
  onApply,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
  sourceContext?: ApplicationSourceContext;
  density?: "comfortable" | "compact";
  /** Called when Apply is pressed, before the details open. */
  onApply?: () => void;
}) {
  const [flag, setFlag] = useState<"idle" | "saving" | "flagged" | "error">(
    "idle",
  );
  const openDetails = useContext(JobDetailsContext);
  const session = useOptionalCustomerSession();
  const routerLocation = useLocation();
  // Guests (and the brief loading state) see the role but not the company;
  // every click on the card leads to sign-up and returns them here after.
  const gated = session !== null && session.status !== "authenticated";
  if (gated) {
    const signupHref =
      "/signup?next=" +
      encodeURIComponent(routerLocation.pathname + routerLocation.search);
    return <GuestJobCard job={job} density={density} signupHref={signupHref} />;
  }
  const card = job as Partial<CustomerJobCardItem>;
  const companySlug = card.company_slug;
  const slug = card.slug || buildJobSlug(job.title, job.company_name, job.id);
  const jobPath = "/jobs/" + slug;
  const location = formatJobCardCountry(job.locations);
  const date = job.source_published_at ?? job.discovered_at;
  const employment = formatEnumLabel(job.employment_type);
  const workplace = formatEnumLabel(job.workplace_type);
  const seniority = formatEnumLabel(job.seniority_level);

  function showDetails(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !openDetails ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    openDetails(slug, job.title, event.currentTarget);
  }

  return (
    <Card variant="interactive" padding="none" className="h-full min-w-0">
      <CardContent
        className={cn(
          "flex min-w-0 items-start gap-3 p-4",
          density === "comfortable" && "sm:px-5",
        )}
      >
        <Avatar name={job.company_name} src={job.company_logo_url} />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="line-clamp-2 text-base leading-snug font-semibold break-words">
            <Link
              to={jobPath}
              onClick={showDetails}
              aria-haspopup={openDetails ? "dialog" : undefined}
              className="rounded-sm hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {job.title}
            </Link>
          </h3>
          <p className="truncate text-sm text-foreground/80">
            {companySlug ? (
              <Link
                to={`/companies/${companySlug}`}
                className="hover:underline"
              >
                {job.company_name}
              </Link>
            ) : (
              job.company_name
            )}
          </p>
          <JobMeta
            location={location}
            workplace={workplace}
            employment={employment}
            seniority={seniority}
            date={date}
            posted={Boolean(job.source_published_at)}
          />
          {session?.status === "authenticated" && (
            <NotRelevantButton
              state={flag}
              title={job.title}
              onFlag={async () => {
                setFlag("saving");
                try {
                  await markJobNotRelevant(
                    job.id,
                    session.data?.preferences.roles[0]?.normalized_role_id ??
                      null,
                  );
                  setFlag("flagged");
                } catch {
                  setFlag("error");
                }
              }}
              onUndo={async () => {
                setFlag("saving");
                try {
                  await undoJobNotRelevant(job.id);
                  setFlag("idle");
                } catch {
                  setFlag("error");
                }
              }}
            />
          )}
        </div>
        {/* Apply opens the job details first; the official apply link
            (with click tracking) lives inside the details view. */}
        <Button asChild size="sm" className="min-h-11 shrink-0 sm:min-h-9">
          <Link
            to={jobPath}
            onClick={(event) => {
              onApply?.();
              showDetails(event);
            }}
            aria-haspopup={openDetails ? "dialog" : undefined}
            aria-label={`View job: ${job.title} at ${job.company_name}`}
          >
            {/* Opens our job page; "Apply directly" there goes to the company. */}
            View job
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/** Small "Not relevant" flag: tells us this job does not fit the chosen role. */
function NotRelevantButton({
  state,
  title,
  onFlag,
  onUndo,
}: {
  state: "idle" | "saving" | "flagged" | "error";
  title: string;
  onFlag: () => void;
  onUndo: () => void;
}) {
  if (state === "flagged")
    return (
      <p
        className="flex items-center gap-1 text-xs text-muted-foreground"
        role="status"
      >
        Thanks, we will show fewer jobs like this.
        <Button type="button" variant="link" size="xs" onClick={onUndo}>
          Undo
        </Button>
      </p>
    );
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className="-ml-2 font-normal text-muted-foreground"
      disabled={state === "saving"}
      onClick={onFlag}
      aria-label={`Mark ${title} as not relevant to your role`}
    >
      <ThumbsDown aria-hidden="true" />
      {state === "error" ? "Could not save. Try again" : "Not relevant"}
    </Button>
  );
}

/** One quiet line of facts: place · work type · job type · level · age. */
function JobMeta({
  location,
  workplace,
  employment,
  seniority,
  date,
  posted,
}: {
  location: string | null;
  workplace: string | null;
  employment: string | null;
  seniority: string | null;
  date: string | null;
  posted: boolean;
}) {
  const parts = [
    location && location.toLowerCase() !== workplace?.toLowerCase()
      ? location
      : null,
    workplace,
    employment,
    seniority,
  ].filter((part): part is string => Boolean(part));
  if (!parts.length && !date) return null;
  return (
    // Wraps on narrow screens instead of cutting the place off with "…".
    <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
      {parts.length > 0 && (
        <span className="inline-flex min-w-0 items-start gap-1">
          <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{parts.join(" · ")}</span>
        </span>
      )}
      {date && (
        <span className="inline-flex shrink-0 items-center gap-1 text-xs">
          <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">{posted ? "Posted" : "Found"} </span>
          {formatRelativeTime(date)}
        </span>
      )}
    </p>
  );
}
/**
 * Signed-out card: shows the role, never the company. The company name,
 * logo and description excerpt (which often names the company) are left out
 * of the markup entirely; a blurred placeholder stands in. The whole card,
 * the title and both buttons lead to sign-up.
 */
function GuestJobCard({
  job,
  density,
  signupHref,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
  density: "comfortable" | "compact";
  signupHref: string;
}) {
  const location = formatJobCardCountry(job.locations);
  const date = job.source_published_at ?? job.discovered_at;
  const employment = formatEnumLabel(job.employment_type);
  const workplace = formatEnumLabel(job.workplace_type);
  const seniority = formatEnumLabel(job.seniority_level);

  return (
    <Card
      variant="interactive"
      padding="none"
      className="relative h-full min-w-0"
    >
      {/* Click anywhere on the card -> sign-up. Positioned links below paint above
          this overlay by DOM order; keyboard users use those links. */}
      <Link
        to={signupHref}
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0"
      />
      <CardContent
        className={cn(
          "flex min-w-0 items-start gap-3 p-4",
          density === "comfortable" && "sm:px-5",
        )}
      >
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
          aria-hidden="true"
        >
          <Lock className="size-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="line-clamp-2 text-base leading-snug font-semibold break-words">
            <Link
              to={signupHref}
              className="relative rounded-sm hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {job.title}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground">
            <span
              aria-hidden="true"
              className="pointer-events-none blur-sm select-none"
            >
              Hidden company
            </span>
            <span className="sr-only">
              Company hidden. Create a free account to see it.
            </span>
          </p>
          <JobMeta
            location={location}
            workplace={workplace}
            employment={employment}
            seniority={seniority}
            date={date}
            posted={Boolean(job.source_published_at)}
          />
        </div>
        <Button
          asChild
          size="sm"
          className="relative min-h-11 shrink-0 sm:min-h-9"
        >
          <Link
            to={signupHref}
            aria-label={`Apply for ${job.title}: create a free account to see the company and apply`}
          >
            Apply
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
