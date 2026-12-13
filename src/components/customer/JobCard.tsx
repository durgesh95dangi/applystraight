import { ArrowRight, Clock3, Lock, MapPin } from "lucide-react";
import { useContext, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useOptionalCustomerSession } from "@/lib/customer/session";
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
          <h3 className="truncate text-base leading-snug font-semibold">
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
            aria-label={`Apply for ${job.title} at ${job.company_name}: view job details`}
          >
            Apply
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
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
    <p className="flex min-w-0 items-center gap-2 text-sm whitespace-nowrap text-muted-foreground">
      {parts.length > 0 && (
        <span className="inline-flex min-w-0 items-center gap-1">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{parts.join(" · ")}</span>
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
          <h3 className="truncate text-base leading-snug font-semibold">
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
