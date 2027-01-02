import {
  CheckIcon,
  HideIcon,
  type Icon,
  JobIcon,
  LocationIcon,
  NotRelevantIcon,
  SaveIcon,
  TimeIcon,
} from "@/components/ui/icons";
import { useContext, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { useOptionalCustomerSession } from "@/lib/customer/session";
import { useOpenedJob } from "@/lib/customer/opened-jobs";
import {
  markJob,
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
import { jobPlaceNames, jobWhere } from "../../shared/job-text";
import { Avatar } from "./Feedback";
import { JobDetailsContext } from "./JobDetailsContext";
import { formatEnumLabel, formatRelativeTime } from "./Formatting";
import { NewBadge } from "./NewBadge";

/** What the person did with the card's own buttons. */
type Mark = "none" | "hidden" | "flagged";

export function JobCard({
  job,
  density = "comfortable",
  onApply,
  home,
  showWhy = false,
  actions = false,
  onRemoved,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
  sourceContext?: ApplicationSourceContext;
  density?: "comfortable" | "compact";
  /** Called when Apply is pressed, before the details open. */
  onApply?: () => void;
  /** The reader's countries: "Remote, India allowed". */
  home?: string[];
  /** The line that says why this job is in the list. */
  showWhy?: boolean;
  /** Save, Hide and Not relevant, for a signed-in person. */
  actions?: boolean;
  /** The job left the list (true) or came back (false). */
  onRemoved?: (removed: boolean) => void;
}) {
  const [mark, setMark] = useState<Mark>("none");
  const [saved, setSaved] = useState(
    Boolean((job as Partial<CustomerJobCardItem>).saved),
  );
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const openDetails = useContext(JobDetailsContext);
  const session = useOptionalCustomerSession();
  const [opened, markOpened] = useOpenedJob(job.id);
  const card = job as Partial<CustomerJobCardItem>;
  const companySlug = card.company_slug;
  const slug = card.slug || buildJobSlug(job.title, job.company_name, job.id);
  const jobPath = "/jobs/" + slug;
  const date = job.discovered_at;
  const employment = formatEnumLabel(job.employment_type);
  const signedIn = session?.status === "authenticated";

  async function run(request: () => Promise<unknown>, done: () => void) {
    setSaving(true);
    setFailed(false);
    try {
      await request();
      done();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  const roleId =
    session?.data?.preferences.roles[0]?.normalized_role_id ?? null;
  const change = (next: Mark) => () => {
    setMark(next);
    onRemoved?.(next !== "none");
  };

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

  if (mark !== "none")
    return (
      <Card padding="none" className="min-w-0 bg-muted">
        <CardContent className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-3">
          <p className="min-w-0 text-sm text-muted-foreground" role="status">
            {mark === "hidden"
              ? `Hidden: ${job.title}`
              : "Thanks, we will show fewer jobs like this."}
            {failed && " Could not undo. Try again."}
          </p>
          <Button
            type="button"
            variant="link"
            size="sm"
            disabled={saving}
            onClick={() =>
              void run(
                () =>
                  mark === "hidden"
                    ? markJob(job.id, "hidden", false)
                    : undoJobNotRelevant(job.id),
                change("none"),
              )
            }
          >
            Undo
          </Button>
        </CardContent>
      </Card>
    );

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
            {companySlug && signedIn ? (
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
          <JobMeta job={job} home={home} employment={employment} />
          {showWhy && <WhyLine job={card} />}
          {actions && signedIn && (
            <div className="-ml-2 flex flex-wrap items-center pt-1">
              <CardAction
                icon={saved ? CheckIcon : SaveIcon}
                label={saved ? "Saved" : "Save"}
                about={`${saved ? "Remove from saved jobs" : "Save"}: ${job.title}`}
                pressed={saved}
                disabled={saving}
                onClick={() =>
                  void run(
                    () => markJob(job.id, "saved", !saved),
                    () => setSaved(!saved),
                  )
                }
              />
              <CardAction
                icon={HideIcon}
                label="Hide"
                about={`Hide: ${job.title}`}
                disabled={saving}
                onClick={() =>
                  void run(
                    () => markJob(job.id, "hidden", true),
                    change("hidden"),
                  )
                }
              />
              <CardAction
                icon={NotRelevantIcon}
                label="Not relevant"
                about={`Not relevant to me: ${job.title}`}
                disabled={saving}
                onClick={() =>
                  void run(
                    () => markJobNotRelevant(job.id, roleId),
                    change("flagged"),
                  )
                }
              />
              {failed && (
                <p role="alert" className="px-2 text-xs text-destructive">
                  Could not save. Try again.
                </p>
              )}
            </div>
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
export function JobSummary({
  job,
  home,
}: {
  job: CustomerPublicJob;
  home?: string[];
}) {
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
          job={job}
          home={home}
          employment={formatEnumLabel(job.employment_type)}
        />
      </div>
    </>
  );
}

/** One job as a short row, for the welcome screen: title, then the facts. */
export function JobRow({
  job,
  home,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
  home?: string[];
}) {
  const facts = [
    job.company_name,
    jobWhere(job, home),
    job.discovered_at && `Found ${formatRelativeTime(job.discovered_at)}`,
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

/** A small button under a job's facts: Save, Hide, Not relevant. */
function CardAction({
  icon: ActionIcon,
  label,
  about,
  pressed,
  disabled,
  onClick,
}: {
  icon: Icon;
  label: string;
  about: string;
  pressed?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className={cn(
        "min-h-11 font-normal text-muted-foreground sm:min-h-8",
        pressed && "font-medium text-foreground",
      )}
      aria-pressed={pressed}
      aria-label={about}
      disabled={disabled}
      onClick={onClick}
    >
      <ActionIcon />
      {label}
    </Button>
  );
}

/** "Matches: Frontend Developer, 3 to 5 years. Not given: which countries." */
function WhyLine({ job }: { job: Partial<CustomerJobCardItem> }) {
  const reasons = job.match_reasons ?? [];
  const gaps = job.match_gaps ?? [];
  return (
    <p className="pt-1 text-sm text-foreground/80">
      {reasons.length
        ? `Matches: ${reasons.join(", ")}.`
        : "One of the newest jobs we found."}
      {gaps.length > 0 && (
        <span className="text-muted-foreground">
          {" "}
          The company does not say: {gaps.join(", ")}.
        </span>
      )}
    </p>
  );
}

// One fact chip: white (card) background, grey border, small text.
const metaChip =
  "inline-flex min-h-7 max-w-full min-w-0 items-center gap-1 rounded-md border border-border bg-popover px-2 py-0.5 text-xs text-muted-foreground";

/** "3 Dec", with the year when it is not this year. */
function shortDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === new Date().getFullYear()
      ? {}
      : { year: "numeric" }),
  });
}

/**
 * The job's facts as chips: where, job type, and both dates: when the company
 * posted it (if it says) and when we found it (Durga, 2 Jan 2027: an old job
 * must not look new).
 */
function JobMeta({
  job,
  home,
  employment,
}: {
  job: CustomerPublicJob | CustomerJobCardItem;
  home?: string[];
  employment: string | null;
}) {
  const where = jobWhere(job, home);
  const names = jobPlaceNames(job);
  return (
    // Chips wrap to a new row on narrow screens.
    <ul className="flex min-w-0 flex-wrap items-center gap-1.5 pt-2">
      {where && (
        <li
          className={metaChip}
          title={names.length > 1 ? names.join("; ") : undefined}
        >
          <LocationIcon size="sm" />
          <span className="min-w-0 break-words">{where}</span>
          {names.length > 1 && (
            <span className="sr-only">: {names.join("; ")}</span>
          )}
        </li>
      )}
      {employment && (
        <li className={metaChip}>
          <JobIcon size="sm" />
          {employment}
        </li>
      )}
      {(job.source_published_at || job.discovered_at) && (
        <li className={metaChip}>
          <TimeIcon size="sm" />
          <span>
            {job.source_published_at &&
              `Posted ${shortDate(job.source_published_at)} · `}
            Found {formatRelativeTime(job.discovered_at)}
          </span>
        </li>
      )}
    </ul>
  );
}
