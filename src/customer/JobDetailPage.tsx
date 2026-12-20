import {
  ArrowLeft,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronRight,
  Clock3,
  ExternalLink,
  Flag,
  Globe,
  Lock,
  MapPin,
  Share2,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import {
  Avatar,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  StatusIndicator,
} from "@/components/customer/Feedback";
import {
  formatEnumLabel,
  formatJobLocationHeadline,
  formatLastCheckedLabel,
  formatRelativeTime,
  formatSalaryRange,
  formatSingleLocation,
  safeExternalUrl,
} from "@/components/customer/Formatting";
import { JobCard } from "@/components/customer/JobCard";
import { UnlockApplyButton } from "@/components/customer/PremiumUnlock";
import { usePremiumLock } from "@/lib/customer/plan";
import { useOptionalCustomerSession } from "@/lib/customer/session";
import {
  CustomerPageContainer,
  SectionHeader,
} from "@/components/customer/PageHeader";
import { cn } from "@/lib/utils";
import {
  fetchPublicJobDetail,
  submitJobReport,
  trackJobApplyClick,
} from "@/lib/customer/discovery";
import { capture } from "@/lib/analytics";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import {
  jobReportReasonLabels,
  jobReportReasons,
  type CustomerJobDetail,
  type CustomerJobDetailResponse,
  type JobReportReason,
} from "../shared/customer-completion";

const EMPLOYMENT_SCHEMA_MAP: Record<string, string> = {
  full_time: "FULL_TIME",
  part_time: "PART_TIME",
  contract: "CONTRACTOR",
  temporary: "TEMPORARY",
  internship: "INTERN",
  freelance: "CONTRACTOR",
  volunteer: "VOLUNTEER",
};

const SALARY_UNIT_MAP: Record<string, string> = {
  hourly: "HOUR",
  daily: "DAY",
  weekly: "WEEK",
  monthly: "MONTH",
  annual: "YEAR",
};

function buildClientJobPostingJsonLd(
  job: CustomerJobDetail,
  origin: string,
): Record<string, unknown> | null {
  if (
    !job.title.trim() ||
    !job.company_name.trim() ||
    !job.description_text?.trim() ||
    !job.source_published_at
  ) {
    return null;
  }

  const physicalPlaces = (job.locations ?? [])
    .filter((loc) => loc.country_code || loc.country || loc.city)
    .map((loc) => ({
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(loc.city ? { addressLocality: loc.city } : {}),
        ...(loc.state_or_region ? { addressRegion: loc.state_or_region } : {}),
        ...(loc.country_code || loc.country
          ? { addressCountry: loc.country_code ?? loc.country }
          : {}),
      },
    }));

  const isRemote = job.workplace_type === "remote";
  if (isRemote) {
    const hasKnownScope =
      job.remote_eligibility === "worldwide" ||
      (job.remote_eligibility === "country_restricted" &&
        job.remote_eligible_countries.length > 0) ||
      (job.remote_eligibility === "region_restricted" &&
        job.remote_eligible_regions.length > 0) ||
      physicalPlaces.length > 0;
    if (!hasKnownScope) return null;
  } else if (!physicalPlaces.length) {
    return null;
  }

  const out: Record<string, unknown> = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: job.title,
    description: job.description_html || job.description_text,
    datePosted: job.source_published_at,
    url: `${origin}/jobs/${job.slug}`,
    identifier: {
      "@type": "PropertyValue",
      name: job.company_name,
      value: job.id,
    },
    hiringOrganization: {
      "@type": "Organization",
      name: job.company_name,
      sameAs: job.company_website_url,
      ...(job.company_logo_url ? { logo: job.company_logo_url } : {}),
    },
  };
  if (isRemote) {
    out.jobLocationType = "TELECOMMUTE";
    if (
      job.remote_eligibility === "country_restricted" &&
      job.remote_eligible_countries.length > 0
    ) {
      out.applicantLocationRequirements = job.remote_eligible_countries.map(
        (cc) => ({ "@type": "Country", name: cc }),
      );
    } else if (
      job.remote_eligibility === "region_restricted" &&
      job.remote_eligible_regions.length > 0
    ) {
      out.applicantLocationRequirements = job.remote_eligible_regions.map(
        (name) => ({ "@type": "AdministrativeArea", name }),
      );
    }
  }
  if (physicalPlaces.length) {
    out.jobLocation =
      physicalPlaces.length === 1 ? physicalPlaces[0] : physicalPlaces;
  }
  const emp = EMPLOYMENT_SCHEMA_MAP[job.employment_type];
  if (emp) out.employmentType = emp;
  const sal = job.salary_ranges?.[0];
  const unit = sal?.period ? SALARY_UNIT_MAP[sal.period] : undefined;
  if (sal && sal.currency && unit && (sal.min != null || sal.max != null)) {
    const val: Record<string, unknown> = {
      "@type": "QuantitativeValue",
      unitText: unit,
    };
    if (sal.min != null && sal.max != null && sal.min !== sal.max) {
      val.minValue = sal.min;
      val.maxValue = sal.max;
    } else {
      val.value = sal.min ?? sal.max;
    }
    out.baseSalary = {
      "@type": "MonetaryAmount",
      currency: sal.currency,
      value: val,
    };
  }
  return out;
}

export function JobDetailPage() {
  const { slug = "" } = useParams();
  return <JobDetailContent key={slug} slug={slug} />;
}

export function JobDetailContent({
  slug,
  onBack,
}: {
  slug: string;
  onBack?: () => void;
}) {
  const embedded = !!onBack;
  const navigate = useNavigate();
  // Free customers while Premium checkout is on: "Unlock to apply" instead
  // of the company's apply link (lib/customer/plan.ts).
  const lock = usePremiumLock();
  const guest = useOptionalCustomerSession()?.status !== "authenticated";

  const [detail, setDetail] = useState<CustomerJobDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [shareFailedUrl, setShareFailedUrl] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<JobReportReason>("expired");
  const [reportDescription, setReportDescription] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSubmitted, setReportSubmitted] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError(null);
    setShareMessage(null);
    setShareFailedUrl(null);
    setReportSubmitted(false);

    fetchPublicJobDetail(slug, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setDetail(res);
        capture("job_viewed", {
          job_id: res.availability === "available" ? res.job.id : null,
          job_title: res.availability === "available" ? res.job.title : null,
          company_name:
            res.availability === "available" ? res.job.company_name : null,
          available: res.availability === "available",
          view: embedded ? "panel" : "page",
        });
        if (!embedded && res.redirect_recommended && res.canonical_slug) {
          navigate(`/jobs/${res.canonical_slug}`, { replace: true });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const status = (err as { status?: number })?.status;
        if (status === 404) {
          setNotFound(true);
          setDetail(null);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load this job listing.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [slug, reloadNonce, navigate, embedded]);

  const activeJob = detail?.availability === "available" ? detail.job : null;
  const closedJob = detail?.availability === "closed" ? detail.job : null;
  // The server leaves out the company and apply link for guests and Free
  // accounts after the trial (company_name is empty then).
  const applyLocked =
    lock !== "open" || (activeJob !== null && !activeJob.company_name);
  // Guests sign up (14 days free) instead of going to checkout.
  const unlockHref = guest
    ? `/signup?next=${encodeURIComponent(`/jobs/${slug}`)}`
    : "/pricing";
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://applystraight.com";

  useCustomerDocumentMeta({
    enabled: !embedded,
    title: activeJob
      ? applyLocked
        ? activeJob.title
        : `${activeJob.title} at ${activeJob.company_name}`
      : closedJob
        ? "Job no longer available"
        : notFound
          ? "Job not found"
          : "Job Details",
    description: activeJob
      ? (
          activeJob.description_text?.slice(0, 155) ||
          `${activeJob.title} at ${activeJob.company_name}. Apply directly on the official company career page.`
        )
          .replace(/\s+/g, " ")
          .trim()
      : "ApplyStraight verified job details.",
    canonicalPath: activeJob
      ? `/jobs/${activeJob.slug}`
      : closedJob
        ? `/jobs/${closedJob.slug}`
        : undefined,
    noindex: !activeJob,
    ogType: activeJob ? "article" : "website",
    jsonLd: activeJob ? buildClientJobPostingJsonLd(activeJob, origin) : null,
  });

  function handleBack() {
    if (onBack) return onBack();
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/explore");
    }
  }

  async function handleShare(
    canonicalSlug: string,
    jobTitle: string,
    company: string,
  ) {
    const publicUrl = `${window.location.origin}/jobs/${canonicalSlug}`;
    setShareMessage(null);
    setShareFailedUrl(null);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: `${jobTitle} at ${company}`,
          url: publicUrl,
        });
        setShareMessage("Job shared.");
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(publicUrl);
        setShareMessage("Canonical job link copied to clipboard.");
        return;
      }
      setShareFailedUrl(publicUrl);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(publicUrl);
          setShareMessage("Canonical job link copied to clipboard.");
          return;
        }
      } catch {
        // Fall back to visible read-only URL box
      }
      setShareFailedUrl(publicUrl);
    }
  }

  async function handleReportSubmit(e: FormEvent) {
    e.preventDefault();
    const jobId = activeJob?.id ?? closedJob?.id;
    if (!jobId || reportBusy) return;
    setReportBusy(true);
    setReportError(null);
    try {
      await submitJobReport(jobId, {
        reason: reportReason,
        description: reportDescription.trim() || null,
      });
      setReportSubmitted(true);
      setReportOpen(false);
      setReportDescription("");
    } catch (err) {
      setReportError(
        err instanceof Error
          ? err.message
          : "Could not submit your report. Please try again.",
      );
    } finally {
      setReportBusy(false);
    }
  }

  if (loading) {
    return (
      <CustomerPageContainer className="space-y-6">
        <LoadingSkeleton rows={4} />
      </CustomerPageContainer>
    );
  }

  if (notFound) {
    return (
      <CustomerPageContainer className="space-y-6">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 gap-2"
            onClick={handleBack}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </Button>
        </div>
        <EmptyState
          icon={BriefcaseBusiness}
          title="Job listing not found"
          description="This opportunity is unavailable or may have been removed by the employer."
          action={
            <div className="flex flex-wrap gap-2">
              <Button asChild className="min-h-11">
                <Link to="/explore">Explore open jobs</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/companies">Browse companies</Link>
              </Button>
            </div>
          }
        />
      </CustomerPageContainer>
    );
  }

  if (error) {
    return (
      <CustomerPageContainer className="space-y-6">
        <ErrorState
          title="Could not load job details"
          description={error}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      </CustomerPageContainer>
    );
  }

  if (detail?.availability === "closed") {
    const closed = detail.job;

    return (
      <CustomerPageContainer className="space-y-8">
        <div>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 gap-2"
            onClick={handleBack}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </Button>
        </div>

        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <StatusIndicator tone="warning" label="No longer available" />
              {closed.closed_at && (
                <span className="text-xs text-muted-foreground">
                  Closed {formatRelativeTime(closed.closed_at)}
                </span>
              )}
            </div>

            {closed.company_name && (
              <Link
                to={`/companies/${closed.company_slug}`}
                className="flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/50"
              >
                <Avatar
                  name={closed.company_name}
                  src={closed.company_logo_url}
                  size="default"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">
                    {closed.company_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    View company profile
                  </p>
                </div>
                <ChevronRight
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            )}

            <div className="space-y-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {closed.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {closed.locations.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-4" aria-hidden="true" />
                    {closed.locations.map(formatSingleLocation).join(" · ")}
                  </span>
                )}
                {formatEnumLabel(closed.workplace_type) && (
                  <Badge variant="secondary">
                    {formatEnumLabel(closed.workplace_type)}
                  </Badge>
                )}
                {formatEnumLabel(closed.employment_type) && (
                  <Badge variant="outline">
                    {formatEnumLabel(closed.employment_type)}
                  </Badge>
                )}
              </div>
            </div>

            <Alert>
              <AlertTitle>This position is closed</AlertTitle>
              <AlertDescription>
                This role is no longer accepting applications through
                ApplyStraight.{" "}
                {closed.company_name ? (
                  <>
                    Explore other verified openings at{" "}
                    <Link
                      to={`/companies/${closed.company_slug}`}
                      className="font-medium text-primary underline"
                    >
                      {closed.company_name}
                    </Link>{" "}
                    or browse open opportunities below.
                  </>
                ) : (
                  "Browse open opportunities below."
                )}
              </AlertDescription>
            </Alert>

            <div className="flex flex-wrap gap-3">
              <Button type="button" disabled className="min-h-11">
                Applications closed
              </Button>
              {closed.company_name && (
                <Button asChild variant="outline" className="min-h-11">
                  <Link to={`/companies/${closed.company_slug}`}>
                    View company jobs
                  </Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {detail.alternative_jobs.length > 0 && (
          <section aria-label="Alternative open jobs" className="space-y-4">
            <SectionHeader
              title="Open alternative roles"
              description="Active opportunities currently available on company career pages."
            />
            <div className="space-y-4">
              {detail.alternative_jobs.map((alt) => (
                <JobCard key={alt.id} job={alt} sourceContext="related" />
              ))}
            </div>
          </section>
        )}
      </CustomerPageContainer>
    );
  }

  if (detail?.availability !== "available") return null;

  const job = detail.job;
  const applyHref = safeExternalUrl(job.apply_url);
  // Locked: no links to the company's site either (they lead to the job).
  const companyWebsite = applyLocked
    ? null
    : safeExternalUrl(job.company_website_url);
  const companyCareers = applyLocked
    ? null
    : safeExternalUrl(job.company_careers_url);
  const locationHeadline = formatJobLocationHeadline(job);
  const employmentLabel = formatEnumLabel(job.employment_type);
  const contractLabel = formatEnumLabel(job.contract_type);
  const hoursLabel = formatEnumLabel(job.working_hours_type);
  const workplaceLabel =
    job.remote_label ?? formatEnumLabel(job.workplace_type);
  const salaryTexts = (job.salary_ranges ?? [])
    .map((s) => formatSalaryRange(s, true))
    .filter((s): s is string => Boolean(s));

  // Customers see only the date we found the job; the company's own posted
  // date is admin-only (removed for customers 16 Dec 2026).
  const discoveredText = `Found ${formatRelativeTime(job.discovered_at)}`;
  const checkedText = formatLastCheckedLabel(job.last_checked_at);

  const companyHq = [
    job.company_headquarters_city,
    job.company_headquarters_country,
  ]
    .filter(Boolean)
    .join(", ");

  // Secondary action that sits next to Apply (sidebar and phone bar).
  const shareButton = (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="h-12 min-h-12 shrink-0 gap-2"
      onClick={() => void handleShare(job.slug, job.title, job.company_name)}
      aria-label={`Share ${job.title}`}
    >
      {shareMessage ? (
        <Check className="size-4 text-primary" aria-hidden="true" />
      ) : (
        <Share2 className="size-4" aria-hidden="true" />
      )}
      <span>{shareMessage ? "Link copied" : "Share job"}</span>
    </Button>
  );

  return (
    <CustomerPageContainer className="space-y-6">
      {/* Top action bar: Back (Share sits next to Apply) */}
      {!embedded && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            className="h-12 min-h-12 gap-2 px-2.5"
            onClick={handleBack}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back</span>
          </Button>
        </div>
      )}

      {shareMessage && (
        <Alert role="status" className="py-2.5">
          <AlertDescription>{shareMessage}</AlertDescription>
        </Alert>
      )}
      {shareFailedUrl && (
        <Alert role="status" className="space-y-1.5 py-2.5">
          <AlertTitle className="text-sm font-medium">
            Copy this public job URL
          </AlertTitle>
          <AlertDescription className="text-xs break-all select-all">
            {shareFailedUrl}
          </AlertDescription>
        </Alert>
      )}
      {reportSubmitted && (
        <Alert role="status" className="py-2.5">
          <AlertTitle className="text-sm font-medium">
            Report submitted
          </AlertTitle>
          <AlertDescription>
            Thank you. Our team will review this listing while keeping active
            discovery rules accurate.
          </AlertDescription>
        </Alert>
      )}

      {/* Main layout: Primary Column + Right Desktop Sticky Sidebar */}
      <div
        className={cn(
          "grid gap-6",
          !embedded && "lg:grid-cols-12 lg:items-start",
        )}
      >
        <div className={cn("min-w-0 space-y-6", !embedded && "lg:col-span-8")}>
          {/* Job Header Card */}
          <Card>
            <CardContent className="space-y-5 p-5 sm:p-6">
              {applyLocked ? (
                <Link
                  to={unlockHref}
                  className="flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Lock
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">
                      Company hidden
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Premium shows the company and the apply link.
                    </p>
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              ) : (
                <Link
                  to={`/companies/${job.company_slug}`}
                  className="flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Avatar
                    name={job.company_name}
                    src={job.company_logo_url}
                    size="default"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">
                      {job.company_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      View company profile
                    </p>
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              )}

              <div className="space-y-3">
                <h1 className="text-2xl leading-tight font-semibold tracking-tight text-foreground sm:text-3xl">
                  {job.title}
                </h1>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <MapPin className="size-4 shrink-0" aria-hidden="true" />
                    <span>{locationHeadline}</span>
                  </span>
                </div>

                {job.locations.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {job.locations.map((loc, idx) => (
                      <Badge
                        key={`${loc.original_location}-${idx}`}
                        variant="outline"
                      >
                        {formatSingleLocation(loc)}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {workplaceLabel && (
                    <Badge variant="secondary">{workplaceLabel}</Badge>
                  )}
                  {employmentLabel && (
                    <Badge variant="secondary">{employmentLabel}</Badge>
                  )}
                  {job.normalized_role_name && (
                    <Badge variant="outline">{job.normalized_role_name}</Badge>
                  )}
                  {job.departments.map((dept) => (
                    <Badge key={dept} variant="outline">
                      {dept}
                    </Badge>
                  ))}
                  {salaryTexts.map((sal) => (
                    <Badge key={sal} variant="info">
                      {sal}
                    </Badge>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="size-3.5" aria-hidden="true" />
                    {discoveredText}
                  </span>
                  {checkedText && <span>{checkedText}</span>}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Complete Sanitized Job Description */}
          <Card>
            <CardHeader divided>
              <CardTitle className="text-lg">Job description</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 p-5 sm:p-6">
              {job.description_html ? (
                <article
                  className={cn(
                    "max-w-prose space-y-3 text-sm leading-relaxed text-foreground sm:text-base",
                    "[overflow-wrap:anywhere]",
                    "[&_h1]:pt-3 [&_h1]:text-xl [&_h1]:font-semibold",
                    "[&_h2]:pt-3 [&_h2]:text-lg [&_h2]:font-semibold",
                    "[&_h3]:pt-2 [&_h3]:text-base [&_h3]:font-semibold",
                    "[&_h4]:pt-2 [&_h4]:text-sm [&_h4]:font-semibold",
                    "[&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5",
                    "[&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5",
                    "[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
                    "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
                    "[&_table]:my-3 [&_table]:block [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-x-auto",
                    "[&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold",
                    "[&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:text-xs",
                    "[&_hr]:my-4 [&_hr]:border-border",
                  )}
                  // Strictly pre-sanitized server-side via sanitize-html allowlist
                  dangerouslySetInnerHTML={{ __html: job.description_html }}
                />
              ) : job.description_text ? (
                <div className="max-w-prose space-y-3 text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-foreground sm:text-base">
                  {job.description_text}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No full job description text is available for this listing.
                </p>
              )}

              <div className="border-t border-border pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 min-h-11 gap-2 px-2 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setReportError(null);
                    setReportOpen(true);
                  }}
                >
                  <Flag className="size-4" aria-hidden="true" />
                  <span>Report incorrect or expired listing</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Desktop Right Sidebar */}
        <aside
          className={cn(
            "min-w-0 space-y-5",
            !embedded && "lg:sticky lg:top-24 lg:col-span-4",
          )}
        >
          <Card className={cn("hidden", !embedded && "lg:block")}>
            <CardContent className="space-y-4 p-5">
              {applyLocked ? (
                <div className="flex items-center gap-2">
                  {shareButton}
                  <div className="min-w-0 flex-1">
                    <UnlockApplyButton
                      signupHref={guest ? unlockHref : undefined}
                    />
                  </div>
                </div>
              ) : applyHref ? (
                <div className="space-y-2 text-center">
                  <div className="flex items-center gap-2">
                    {shareButton}
                    <Button
                      asChild
                      size="lg"
                      className="h-12 min-h-12 min-w-0 flex-1 gap-2 text-base"
                    >
                      <a
                        href={applyHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          void trackJobApplyClick(job.id, "job_detail", {
                            job_title: job.title,
                            company_name: job.company_name,
                          })
                        }
                        aria-label={`Apply directly on ${job.company_name} official website (opens in a new tab)`}
                      >
                        <span>Apply directly</span>
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                      </a>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Official application URL is currently unavailable.
                  </p>
                  {shareButton}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader divided className="pb-3">
              <CardTitle className="text-base">Role details</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">
                    Category
                  </dt>
                  <dd className="text-foreground">{job.job_category_name}</dd>
                </div>
                {job.normalized_role_name && (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      Standardized role
                    </dt>
                    <dd className="text-foreground">
                      {job.normalized_role_name}
                    </dd>
                  </div>
                )}
                {workplaceLabel && (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      Workplace
                    </dt>
                    <dd className="text-foreground">{workplaceLabel}</dd>
                  </div>
                )}
                {employmentLabel && (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      Employment type
                    </dt>
                    <dd className="text-foreground">{employmentLabel}</dd>
                  </div>
                )}
                {contractLabel && (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      Contract type
                    </dt>
                    <dd className="text-foreground">{contractLabel}</dd>
                  </div>
                )}
                {hoursLabel && (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      Working hours
                    </dt>
                    <dd className="text-foreground">{hoursLabel}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">
                    Compensation
                  </dt>
                  <dd className="text-foreground">
                    {salaryTexts.length > 0 ? (
                      <ul className="space-y-1">
                        {salaryTexts.map((sal) => (
                          <li key={sal}>{sal}</li>
                        ))}
                      </ul>
                    ) : (
                      "Not disclosed"
                    )}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {!applyLocked && (
            <Card>
              <CardHeader divided className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  About {job.company_name}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-sm">
                {job.company_description && (
                  <p className="line-clamp-4 text-muted-foreground">
                    {job.company_description}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {job.company_industry && (
                    <Badge variant="outline">{job.company_industry}</Badge>
                  )}
                  {job.company_size && (
                    <Badge variant="outline">
                      {job.company_size} employees
                    </Badge>
                  )}
                  {companyHq && (
                    <Badge variant="outline">HQ: {companyHq}</Badge>
                  )}
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    asChild
                    variant="outline"
                    className="min-h-11 w-full justify-between"
                  >
                    <Link to={`/companies/${job.company_slug}`}>
                      <span>View company profile</span>
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                  {detail.company_open_job_count > 1 && (
                    <Button
                      asChild
                      variant="ghost"
                      className="min-h-10 w-full justify-between"
                    >
                      <Link to={`/companies/${job.company_slug}#jobs`}>
                        <span>
                          View all {detail.company_open_job_count} open roles
                        </span>
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                  <div className="flex flex-wrap gap-3 pt-1 text-xs">
                    {companyWebsite && (
                      <a
                        href={companyWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        <Globe className="size-3.5" aria-hidden="true" />
                        Company website
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    )}
                    {companyCareers && (
                      <a
                        href={companyCareers}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        Official career page
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>

      {/* More jobs from the same company */}
      {!applyLocked && detail.more_company_jobs.length > 0 && (
        <section
          aria-label={`More jobs from ${job.company_name}`}
          className="space-y-4 border-t border-border pt-6"
        >
          <SectionHeader
            title={`More jobs at ${job.company_name}`}
            description="Additional eligible roles collected directly from this employer's career board."
            action={
              <Button asChild variant="outline" size="sm" className="min-h-10">
                <Link to={`/companies/${job.company_slug}`}>
                  View all company jobs
                </Link>
              </Button>
            }
          />
          <div className="space-y-4">
            {detail.more_company_jobs.map((other) => (
              <JobCard
                key={other.id}
                job={other}
                sourceContext="company_profile"
              />
            ))}
          </div>
        </section>
      )}

      {/* Related jobs (deterministic rule matching) */}
      {detail.related_jobs.length > 0 && (
        <section
          aria-label="Related jobs"
          className="space-y-4 border-t border-border pt-6"
        >
          <SectionHeader
            title="Related jobs"
            description="Similar roles matched by role category, workplace compatibility, and location."
          />
          <div className="space-y-4">
            {detail.related_jobs.map((rel) => (
              <JobCard key={rel.id} job={rel} sourceContext="related" />
            ))}
          </div>
        </section>
      )}

      {/* Sticky Mobile Apply Action Bar: Apply + Share (locked: no apply link is sent) */}
      <div
        className={cn(
          "bottom-0 border-t border-border bg-card px-4 py-3",
          embedded ? "sticky" : "fixed inset-x-0 z-dropdown lg:hidden",
        )}
        role="region"
        aria-label="Apply action bar"
      >
        {/* Share on the left edge, Apply on the right edge, space between. */}
        {applyLocked ? (
          <div className="flex items-center justify-between gap-4">
            {shareButton}
            <div className="min-w-0">
              <UnlockApplyButton
                className="rounded-xl"
                signupHref={guest ? unlockHref : undefined}
              />
            </div>
          </div>
        ) : !applyHref ? (
          <div className="flex">{shareButton}</div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            {shareButton}
            <div className="flex min-w-0 flex-col items-center gap-1">
              <Button
                asChild
                size="lg"
                className="h-12 min-h-12 gap-2 rounded-xl px-6 text-base"
              >
                <a
                  href={applyHref ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    void trackJobApplyClick(job.id, "job_detail", {
                      job_title: job.title,
                      company_name: job.company_name,
                    })
                  }
                  aria-label={`Apply directly on ${job.company_name} official website (opens in a new tab)`}
                >
                  <span>Apply directly</span>
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Report Incorrect / Expired Job Dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report incorrect or expired listing</DialogTitle>
            <DialogDescription>
              Help keep ApplyStraight accurate. Submitting a report flags this
              listing for administrator review and never automatically modifies
              or deletes employer listings.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleReportSubmit(e)}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="job-report-reason">Reason</Label>
              <SelectField
                id="job-report-reason"
                aria-label="Report reason"
                value={reportReason}
                onValueChange={(val) => setReportReason(val as JobReportReason)}
              >
                {jobReportReasons.map((reason) => (
                  <SelectOption key={reason} value={reason}>
                    {jobReportReasonLabels[reason]}
                  </SelectOption>
                ))}
              </SelectField>
            </div>

            <div className="space-y-2">
              <Label htmlFor="job-report-description">
                Additional details (optional)
              </Label>
              <Textarea
                id="job-report-description"
                rows={4}
                maxLength={1000}
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                placeholder="Share what looks inaccurate or broken (up to 1,000 characters)…"
              />
            </div>

            {reportError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{reportError}</AlertDescription>
              </Alert>
            )}

            <DialogFooter className="gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={reportBusy}
                onClick={() => setReportOpen(false)}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={reportBusy} className="min-h-11">
                {reportBusy ? "Submitting…" : "Submit report"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </CustomerPageContainer>
  );
}

export default JobDetailPage;
