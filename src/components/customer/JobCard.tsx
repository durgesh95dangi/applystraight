import {
  ArrowRight,
  BriefcaseBusiness,
  Clock3,
  Lock,
  MapPin,
  ThumbsDown,
} from "lucide-react";
import { useContext, useState, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useOptionalCustomerSession } from "@/lib/customer/session";
import { usePremiumLock } from "@/lib/customer/plan";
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
import { formatEnumLabel, formatRelativeTime } from "./Formatting";

/** "Not relevant" on job cards is hidden for now (19 Dec 2026); set to true to bring it back. */
const SHOW_NOT_RELEVANT = false;

export function JobCard({
  job,
  density = "comfortable",
  onApply,
  unlocked = false,
  preview = false,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
  sourceContext?: ApplicationSourceContext;
  density?: "comfortable" | "compact";
  /** Called when Apply is pressed, before the details open. */
  onApply?: () => void;
  /** Shown in full even to a Free customer (the /welcome teaser jobs). */
  unlocked?: boolean;
  /** Onboarding preview (MatchesPage): no Apply button on a guest card. */
  preview?: boolean;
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
  // Signed-in Free customers while Premium checkout is on: same hidden
  // company, and clicks lead to Premium (see lib/customer/plan.ts).
  const lock = usePremiumLock();
  if (gated) {
    const signupHref =
      "/signup?next=" +
      encodeURIComponent(routerLocation.pathname + routerLocation.search);
    return (
      <GuestJobCard
        job={job}
        density={density}
        signupHref={signupHref}
        hideAction={preview}
      />
    );
  }
  if (lock !== "open" && !unlocked)
    return (
      <GuestJobCard
        job={job}
        density={density}
        signupHref="/pricing"
        premium
        hideAction={preview}
      />
    );
  const card = job as Partial<CustomerJobCardItem>;
  const companySlug = card.company_slug;
  const slug = card.slug || buildJobSlug(job.title, job.company_name, job.id);
  const jobPath = "/jobs/" + slug;
  const date = job.discovered_at;
  const employment = formatEnumLabel(job.employment_type);
  const workplace = cardWorkplace(job);
  const places = cardPlaces(job, workplace === "Remote");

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
          "flex min-w-0 flex-wrap items-start gap-3 p-4 sm:flex-nowrap",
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
            places={places}
            workplace={workplace}
            employment={employment}
            date={date}
          />
          {SHOW_NOT_RELEVANT && session?.status === "authenticated" && (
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
        <Button
          asChild
          size="sm"
          className="min-h-11 w-full shrink-0 basis-full sm:min-h-9 sm:w-auto sm:basis-auto"
        >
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
      className="-ml-2 min-h-11 font-normal text-muted-foreground sm:min-h-0"
      disabled={state === "saving"}
      onClick={onFlag}
      aria-label={`Mark ${title} as not relevant to your role`}
    >
      <ThumbsDown aria-hidden="true" />
      {state === "error" ? "Could not save. Try again" : "Not relevant"}
    </Button>
  );
}

// One fact chip: white (card) background, grey border, small text.
const metaChip =
  "inline-flex h-7 max-w-full min-w-0 items-center gap-1 rounded-chip border border-border bg-card px-2.5 text-xs text-muted-foreground";

/**
 * Work type for the card. A job that can be done remotely shows only
 * "Remote", even when it also lists offices or is marked hybrid/onsite or
 * unknown: any of its locations being remote ("Remote", "Remote, USA") wins.
 */
function cardWorkplace(
  job: Pick<CustomerPublicJob, "workplace_type" | "locations">,
): string | null {
  // By the location's own words: the importer also tags a location written
  // just "Hybrid" as location_type "remote", so that field is not used here.
  const remoteLocation = job.locations.some((loc) =>
    /\bremote\b/i.test(loc.original_location ?? ""),
  );
  if (remoteLocation) return "Remote";
  return formatEnumLabel(job.workplace_type);
}

// Location entries that only name a work type, not a place.
const WORK_TYPE_ONLY = /^(remote|hybrid|on-?site|office|in office)$/i;

/**
 * Places for the location chip, most important first, no repeats.
 * Remote jobs: the countries people may work from ("Portugal", "Germany").
 * Hybrid, office and unknown: the offices themselves ("Austin, United States
 * of America", or the job's own wording when it was not matched to a city).
 */
function cardPlaces(
  job: Pick<CustomerPublicJob, "locations">,
  remote: boolean,
): string[] {
  const names = job.locations.map((loc) => {
    const country = (loc.country ?? "").trim();
    if (remote) return country;
    const original = (loc.original_location ?? "").trim();
    if (WORK_TYPE_ONLY.test(original)) return "";
    // "City, Country": the matched city, else the first part of the job's own
    // wording ("London, England" → "London"), so one office is named once.
    const city = (loc.city ?? original.split(",")[0] ?? "").trim();
    if (!city) return country;
    return country && country.toLowerCase() !== city.toLowerCase()
      ? `${city}, ${country}`
      : city;
  });
  return [...new Set(names.filter((name) => name.length > 0))];
}

// Longest first-place name shown in the location chip; longer ones end in
// "…". The "+N" and the work type after it are always shown in full.
const PLACE_CHAR_LIMIT = 24;

// Common long names written the way people say them.
const SHORT_PLACE_NAMES: [RegExp, string][] = [
  [/United States of America/g, "USA"],
  [/United Kingdom/g, "UK"],
];

function shortenPlace(fullPlace: string): string {
  const place = SHORT_PLACE_NAMES.reduce(
    (text, [long, short]) => text.replace(long, short),
    fullPlace,
  );
  return place.length > PLACE_CHAR_LIMIT
    ? `${place.slice(0, PLACE_CHAR_LIMIT - 1).trimEnd()}…`
    : place;
}

/**
 * The job's facts as chips: location (first place, "+N" more, and the work
 * type, e.g. "Portugal +5 · Remote" or "London, UK +2 · Hybrid"), job type,
 * age. Hovering a shortened location shows every place.
 */
function JobMeta({
  places,
  workplace,
  employment,
  date,
}: {
  places: string[];
  workplace: string | null;
  employment: string | null;
  date: string | null;
}) {
  const [first, ...rest] = places;
  if (!first && !workplace && !employment && !date) return null;
  const more = rest.length ? ` +${rest.length}` : "";
  const fullLocation = [places.join("; "), workplace]
    .filter(Boolean)
    .join(" · ");
  const shortLocation = [first && shortenPlace(first) + more, workplace]
    .filter(Boolean)
    .join(" · ");
  return (
    // Chips wrap to a new row on narrow screens.
    <ul className="flex min-w-0 flex-wrap items-center gap-1.5 pt-2">
      {fullLocation && (
        <li
          className={metaChip}
          title={shortLocation !== fullLocation ? fullLocation : undefined}
        >
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          {shortLocation !== fullLocation ? (
            <>
              <span aria-hidden="true" className="truncate">
                {shortLocation}
              </span>
              <span className="sr-only">{fullLocation}</span>
            </>
          ) : (
            <span className="truncate">{fullLocation}</span>
          )}
        </li>
      )}
      {employment && (
        <li className={metaChip}>
          <BriefcaseBusiness className="size-3.5 shrink-0" aria-hidden="true" />
          {employment}
        </li>
      )}
      {date && (
        <li className={metaChip}>
          <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">Found </span>
          {formatRelativeTime(date)}
        </li>
      )}
    </ul>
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
  premium = false,
  hideAction = false,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
  density: "comfortable" | "compact";
  signupHref: string;
  /** Signed-in Free customer: the same card, leading to Premium. */
  premium?: boolean;
  /** No Apply button (onboarding preview). */
  hideAction?: boolean;
}) {
  const date = job.discovered_at;
  const employment = formatEnumLabel(job.employment_type);
  const workplace = cardWorkplace(job);
  const places = cardPlaces(job, workplace === "Remote");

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
          "flex min-w-0 flex-wrap items-start gap-3 p-4 sm:flex-nowrap",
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
              {premium
                ? "Company hidden. Unlock Premium to see it."
                : "Company hidden. Create a free account to see it."}
            </span>
          </p>
          <JobMeta
            places={places}
            workplace={workplace}
            employment={employment}
            date={date}
          />
        </div>
        {!hideAction && (
          <Button
            asChild
            size="sm"
            className="relative min-h-11 w-full shrink-0 basis-full sm:min-h-9 sm:w-auto sm:basis-auto"
          >
            <Link
              to={signupHref}
              aria-label={
                premium
                  ? `Unlock ${job.title}: get Premium to see the company and apply`
                  : `Apply for ${job.title}: create a free account to see the company and apply`
              }
            >
              {premium ? "Unlock" : "Apply"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
