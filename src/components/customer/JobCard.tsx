import {
  JobIcon,
  LocationIcon,
  NotRelevantIcon,
  TimeIcon,
} from "@/components/ui/icons";
import { useContext, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { useOptionalCustomerSession } from "@/lib/customer/session";
import { useOpenedJob } from "@/lib/customer/opened-jobs";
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
import { NewBadge } from "./NewBadge";

/** "Not relevant" on job cards is hidden for now (19 Dec 2026); set to true to bring it back. */
const SHOW_NOT_RELEVANT = false;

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
  const [opened, markOpened] = useOpenedJob(job.id);
  const card = job as Partial<CustomerJobCardItem>;
  const companySlug = card.company_slug;
  const slug = card.slug || buildJobSlug(job.title, job.company_name, job.id);
  const jobPath = "/jobs/" + slug;
  const date = job.discovered_at;
  const employment = formatEnumLabel(job.employment_type);
  const workplace = cardWorkplace(job);
  const places = cardPlaces(job, workplace === "Remote");

  function showDetails(event: MouseEvent<HTMLAnchorElement>) {
    markOpened();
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

  // A middle click opens the job in a new tab.
  function openInNewTab(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button === 1) markOpened();
  }

  return (
    <Card
      variant="interactive"
      padding="none"
      data-opened={opened || undefined}
      className={cn("h-full min-w-0", opened && "bg-muted")}
    >
      <CardContent
        className={cn(
          "flex min-w-0 flex-wrap items-start gap-3 p-4 sm:flex-nowrap",
          density === "comfortable" && "sm:px-5",
        )}
      >
        <Avatar name={job.company_name} src={job.company_logo_url} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start gap-2">
            <h3 className="line-clamp-2 min-w-0 text-base leading-snug font-semibold break-words">
              <Link
                to={jobPath}
                onClick={showDetails}
                onAuxClick={openInNewTab}
                aria-haspopup={openDetails ? "dialog" : undefined}
                className={cn("hover:link", opened && "text-muted-foreground")}
              >
                {job.title}
              </Link>
            </h3>
            <NewBadge foundAt={date} />
          </div>
          <p className="truncate text-sm text-foreground/80">
            {companySlug && session?.status === "authenticated" ? (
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
          variant={opened ? "secondary" : "default"}
          className={cn(
            "w-full shrink-0 basis-full sm:w-auto sm:basis-auto",
            opened && "text-muted-foreground",
          )}
        >
          <Link
            to={jobPath}
            onClick={(event) => {
              onApply?.();
              showDetails(event);
            }}
            onAuxClick={openInNewTab}
            aria-haspopup={openDetails ? "dialog" : undefined}
            aria-label={`View job: ${job.title} at ${job.company_name}${opened ? " (opened before)" : ""}`}
          >
            {/* Opens our job page; "Apply directly" there goes to the company. */}
            View job
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/** The inside of a card in JobStack: company, full title, facts. No links. */
export function JobSummary({ job }: { job: CustomerPublicJob }) {
  const workplace = cardWorkplace(job);
  return (
    <>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={job.company_name} src={job.company_logo_url} />
        <p className="min-w-0 flex-1 truncate text-sm text-foreground/80">
          {job.company_name}
        </p>
        <NewBadge foundAt={job.discovered_at} />
      </div>
      <h3 className="text-lg leading-snug font-semibold break-words">
        {job.title}
      </h3>
      <div className="mt-auto">
        <JobMeta
          places={cardPlaces(job, workplace === "Remote")}
          workplace={workplace}
          employment={formatEnumLabel(job.employment_type)}
          date={job.discovered_at}
        />
      </div>
    </>
  );
}

/** One job as a short row, for the welcome screen: title, then the facts. */
export function JobRow({
  job,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
}) {
  const workplace = cardWorkplace(job);
  const [first, ...rest] = cardPlaces(job, workplace === "Remote");
  const facts = [
    job.company_name,
    first && shortenPlace(first) + (rest.length ? ` +${rest.length}` : ""),
    workplace,
    job.discovered_at && formatRelativeTime(job.discovered_at),
  ].filter(Boolean);
  const slug =
    (job as Partial<CustomerJobCardItem>).slug ||
    buildJobSlug(job.title, job.company_name, job.id);
  return (
    <li className="flex min-w-0 items-center gap-3 py-4">
      <Avatar name={job.company_name} src={job.company_logo_url} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 truncate text-base leading-snug font-semibold">
            <Link to={"/jobs/" + slug} className="hover:link">
              {job.title}
            </Link>
          </h3>
          <NewBadge foundAt={job.discovered_at} />
        </div>
        <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p>
      </div>
    </li>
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
      <NotRelevantIcon />
      {state === "error" ? "Could not save. Try again" : "Not relevant"}
    </Button>
  );
}

// One fact chip: white (card) background, grey border, small text.
const metaChip =
  "inline-flex h-7 max-w-full min-w-0 items-center gap-1 rounded-md border border-border bg-popover px-2 text-xs text-muted-foreground";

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
          <LocationIcon size="sm" />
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
          <JobIcon size="sm" />
          {employment}
        </li>
      )}
      {date && (
        <li className={metaChip}>
          <TimeIcon size="sm" />
          <span className="sr-only">Found </span>
          {formatRelativeTime(date)}
        </li>
      )}
    </ul>
  );
}
