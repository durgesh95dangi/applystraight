import { NewBadge } from "@/components/customer/NewBadge";
import {
  BackIcon,
  ExternalIcon,
  JobIcon,
  LocationIcon,
  LockedIcon,
  NextIcon,
  ReportIcon,
  ShareIcon,
  SuccessIcon,
  TimeIcon,
} from "@/components/ui/icons";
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
import { Skeleton } from "@/components/ui/skeleton";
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
  formatRelativeTime,
  formatSalaryRange,
  formatSingleLocation,
  safeExternalUrl,
} from "@/components/customer/Formatting";
import { JobCard } from "@/components/customer/JobCard";
import { UnlockApplyButton } from "@/components/customer/PremiumUnlock";
import {
  SignUpToApplyButton,
  TrialOfferLine,
} from "@/components/customer/SignUpToApply";
import { FREE_TRIAL_ON } from "@/shared/paywall";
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
import { readPageData } from "@/lib/customer/page-data";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import {
  jobReportReasonLabels,
  jobReportReasons,
  type CustomerJobDetailResponse,
  type JobReportReason,
} from "../shared/customer-completion";
import {
  jobSummary,
  jobTeaser,
  LOCKED_DETAILS,
  LOCKED_INTRO,
  LOCKED_TITLE,
  originalLinkText,
} from "../shared/job-summary";
import {
  jobDocumentTitle,
  jobPageDescription,
  jobPageTitle,
} from "../shared/seo-text";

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
  const guest = useOptionalCustomerSession()?.status !== "authenticated";

  // From the page's own HTML when it was opened directly (page-data.ts).
  const [detail, setDetail] = useState<CustomerJobDetailResponse | null>(() =>
    embedded ? null : readPageData(`/jobs/${slug}`),
  );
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
  // The viewer has no Premium: the server leaves the apply
  // link and the full details out (server/customer/premium-access.ts).
  const applyLocked = activeJob?.apply_locked === true;
  // With the launch offer on, only the apply link is left out.
  const detailsLocked = !FREE_TRIAL_ON && applyLocked;
  // It needs an account first, then (after the free trial) a plan.
  const askSignUp = FREE_TRIAL_ON && applyLocked && guest;
  // Guests sign up first; /welcome then offers Premium.
  const signupHref = `/signup?next=${encodeURIComponent(`/jobs/${slug}`)}`;
  const unlockHref = guest ? signupHref : undefined;

  useCustomerDocumentMeta({
    enabled: !embedded,
    title: activeJob
      ? jobDocumentTitle(activeJob)
      : closedJob
        ? jobPageTitle(closedJob.title, closedJob.company_name)
        : notFound
          ? "Job not found"
          : "Job Details",
    description: activeJob
      ? jobPageDescription(activeJob)
      : "A job from a company careers page, on ApplyStraight.",
    canonicalPath: activeJob
      ? `/jobs/${activeJob.slug}`
      : closedJob
        ? `/jobs/${closedJob.slug}`
        : undefined,
    // While loading, or when the API doesn't answer, the server's own tag
    // stays: a "noindex" here would take open jobs out of search engines.
    robots: activeJob
      ? "index, follow"
      : closedJob
        ? "noindex, follow"
        : notFound
          ? "noindex, nofollow"
          : null,
    ogType: activeJob ? "article" : "website",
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
        setShareMessage("Link copied.");
        return;
      }
      setShareFailedUrl(publicUrl);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(publicUrl);
          setShareMessage("Link copied.");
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

  if (loading && !detail) {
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
            <BackIcon />
            Back
          </Button>
        </div>
        <EmptyState
          icon={JobIcon}
          title="We can’t find this job"
          description="The company may have taken it down, or the link is wrong."
          action={
            <div className="flex flex-wrap gap-2">
              <Button asChild className="min-h-11">
                <Link to="/explore">Explore open jobs</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/jobs" reloadDocument>
                  Browse jobs by role
                </Link>
              </Button>
            </div>
          }
        />
      </CustomerPageContainer>
    );
  }

  if (error && !detail) {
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
            <BackIcon />
            Back
          </Button>
        </div>

        <Card className="job-head">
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
              <div className="flex items-center gap-3">
                <Avatar
                  name={closed.company_name}
                  src={closed.company_logo_url}
                  size="default"
                />
                <p className="min-w-0 truncate font-semibold text-foreground">
                  {closed.company_name}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <h1 className="page-title">{closed.title}</h1>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {closed.locations.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <LocationIcon />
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
              <AlertTitle>This job has closed</AlertTitle>
              <AlertDescription>
                {closed.company_name || "The company"} took it off its careers
                page.
                {detail.alternative_jobs.length > 0 &&
                  " Similar open jobs are below."}
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>

        {detail.alternative_jobs.length > 0 && (
          <section aria-label="Alternative open jobs" className="space-y-4">
            <SectionHeader
              title="Similar open jobs"
              description="From company careers pages, newest first."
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
  // The page's own data is a guest's. Premium may have the link: wait for the
  // API before offering Premium to someone who already has it.
  const checkingAccess = applyLocked && loading;
  const locationHeadline = formatJobLocationHeadline(job);
  const employmentLabel = formatEnumLabel(job.employment_type);
  const levelLabel = formatEnumLabel(job.seniority_level);
  const jobTypeLabels = [employmentLabel].filter(Boolean);
  // The line above the tags already says it, except for several places.
  const workplaceLabel = /^(Remote|Hybrid|Onsite)/.test(locationHeadline)
    ? null
    : formatEnumLabel(job.workplace_type);
  const salaryTexts = (job.salary_ranges ?? [])
    .map((s) => formatSalaryRange(s, true))
    .filter((s): s is string => Boolean(s));

  // Both dates, side by side: an old job must not look new (Durga, 2 Jan
  // 2027). The exact posted date is also in the summary.
  const discoveredText = `Found ${formatRelativeTime(job.discovered_at)}`;
  const postedText = job.source_published_at
    ? `Posted ${formatRelativeTime(job.source_published_at)}`
    : "The company does not say when it posted this";

  // Secondary action beside Apply, always in the same line (Durga).
  const shareButton = (
    <Button
      type="button"
      variant="outline"
      size="icon-lg"
      onClick={() => void handleShare(job.slug, job.title, job.company_name)}
      aria-label={shareMessage ? "Link copied" : `Share ${job.title}`}
      title="Share job"
    >
      {shareMessage ? <SuccessIcon className="text-primary" /> : <ShareIcon />}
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
            <BackIcon />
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
            Copy this link
          </AlertTitle>
          <AlertDescription className="text-xs break-all select-all">
            {shareFailedUrl}
          </AlertDescription>
        </Alert>
      )}
      {reportSubmitted && (
        <Alert role="status" className="py-2.5">
          <AlertTitle className="text-sm font-medium">
            Thank you for telling us
          </AlertTitle>
          <AlertDescription>
            We will look at this job and fix what is wrong.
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
          <Card className="job-head">
            <CardContent className="space-y-5 p-5 sm:p-6">
              <Link
                to={`/companies/${job.company_slug}`}
                className="flex items-center gap-3 rounded-md border border-input bg-popover p-3 transition-colors hover:border-primary hover:bg-accent active:bg-press"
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
                <NextIcon className="text-muted-foreground" />
              </Link>

              <div className="space-y-3">
                <h1 className="text-2xl leading-tight font-semibold tracking-tight text-foreground sm:text-3xl">
                  {job.title}
                </h1>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <LocationIcon />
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

                {(detail.other_postings?.length ?? 0) > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Also open in:{" "}
                    {detail.other_postings?.map((posting, index) => (
                      <span key={posting.slug}>
                        {index > 0 && "; "}
                        <Link to={`/jobs/${posting.slug}`} className="link">
                          {posting.places.join(", ")}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  <NewBadge foundAt={job.discovered_at} />
                  {workplaceLabel && (
                    <Badge variant="secondary">{workplaceLabel}</Badge>
                  )}
                  {jobTypeLabels.map((label) => (
                    <Badge key={label} variant="secondary">
                      {label}
                    </Badge>
                  ))}
                  {job.normalized_role_name && (
                    <Badge variant="outline">{job.normalized_role_name}</Badge>
                  )}
                  {levelLabel && <Badge variant="outline">{levelLabel}</Badge>}
                  {job.departments.map((dept) => (
                    <Badge key={dept} variant="outline">
                      {dept}
                    </Badge>
                  ))}
                  {salaryTexts.map((sal) => (
                    <Badge
                      key={sal}
                      variant="info"
                      className="max-w-full shrink justify-start whitespace-normal"
                    >
                      {sal}
                    </Badge>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <TimeIcon size="sm" />
                    {postedText} · {discoveredText}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Our own summary (src/shared/job-summary.ts), also in the HTML */}
          <Card className="job-section">
            <CardHeader divided>
              <CardTitle className="text-lg">
                <h2>In short</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-5 sm:p-6">
              {detailsLocked ? (
                <p className="text-foreground">{jobTeaser(job)}</p>
              ) : (
                <dl className="space-y-3 text-sm">
                  {jobSummary(job).map((row) => (
                    <div key={row.term}>
                      <dt className="text-xs font-medium text-muted-foreground">
                        {row.term}
                      </dt>
                      <dd className="[overflow-wrap:anywhere] text-foreground">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                  {job.skills.length > 0 && (
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">
                        Skills
                      </dt>
                      <dd>
                        <ul className="flex flex-wrap gap-1.5">
                          {job.skills.map((skill) => (
                            <li key={skill}>
                              <Badge variant="outline">{skill}</Badge>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                </dl>
              )}
              {applyHref && (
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
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm link"
                >
                  {originalLinkText(job.company_name)}
                  <ExternalIcon size="sm" />
                </a>
              )}
            </CardContent>
          </Card>

          {/* The company's own full text, sanitized and folded; or, without
              access, what Premium adds. */}
          <Card className="job-section">
            <CardHeader divided>
              <CardTitle className="text-lg">
                <h2>{detailsLocked ? LOCKED_TITLE : "Job description"}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 p-5 sm:p-6">
              {!FREE_TRIAL_ON && checkingAccess ? (
                <Skeleton className="h-40" />
              ) : detailsLocked ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {LOCKED_INTRO}
                  </p>
                  <ul className="space-y-3">
                    {LOCKED_DETAILS.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-sm">
                        <LockedIcon className="mt-0.5 shrink-0 text-muted-foreground" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <>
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
                      The company gives no description for this job. Open its
                      own page to read more.
                    </p>
                  )}
                </>
              )}

              <div className="border-t border-border pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto max-w-full gap-2 px-2 whitespace-normal"
                  onClick={() => {
                    setReportError(null);
                    setReportOpen(true);
                  }}
                >
                  <ReportIcon />
                  <span>Report incorrect or expired listing</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Desktop Right Sidebar */}
        <aside
          className={cn(
            "hidden min-w-0",
            !embedded && "lg:sticky lg:top-24 lg:col-span-4 lg:block",
          )}
        >
          <Card className="job-section">
            <CardContent className="space-y-4 p-5">
              {checkingAccess ? (
                <Skeleton className="h-12" />
              ) : askSignUp ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    {shareButton}
                    <SignUpToApplyButton href={signupHref} />
                  </div>
                  <TrialOfferLine />
                </div>
              ) : applyLocked ? (
                <div className="flex items-center gap-2">
                  {shareButton}
                  <UnlockApplyButton
                    className="flex-1"
                    signupHref={unlockHref}
                  />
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
                        <ExternalIcon />
                      </a>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    We don’t have the company’s apply link for this job right
                    now.
                  </p>
                  {shareButton}
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* More jobs from the same company */}
      {detail.more_company_jobs.length > 0 && (
        <section
          aria-label={`More jobs from ${job.company_name}`}
          className="space-y-4 border-t border-border pt-6"
        >
          <SectionHeader
            title={`More jobs at ${job.company_name}`}
            description="Also on its careers page right now."
            action={
              <Button asChild variant="outline" size="sm">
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

      {/* Related jobs: the same role tag (server/customer/job-detail.ts) */}
      {detail.related_jobs.length > 0 && (
        <section
          aria-label="Related jobs"
          className="space-y-4 border-t border-border pt-6"
        >
          <SectionHeader
            title="Related jobs"
            description="The same role at other companies."
          />
          <div className="space-y-4">
            {detail.related_jobs.map((rel) => (
              <JobCard key={rel.id} job={rel} sourceContext="related" />
            ))}
          </div>
        </section>
      )}

      {/* Helps search engines more than people, so it comes last (Durga). */}
      {detail.role_page && (
        <p className="border-t border-border pt-6 text-sm">
          <a href={detail.role_page.path} className="link">
            {detail.role_page.label}: {detail.role_page.count} listed
          </a>
        </p>
      )}

      {/* Sticky Mobile Apply Action Bar: Apply + Share (locked: no apply link is sent) */}
      <div
        className={cn(
          "bottom-0 border-t border-line bg-popover px-4 py-3",
          embedded ? "sticky" : "fixed inset-x-0 z-dropdown lg:hidden",
        )}
        role="region"
        aria-label="Apply action bar"
      >
        {/* One line: the Share icon, then Apply in the rest of the width. */}
        {checkingAccess ? (
          <Skeleton className="h-12" />
        ) : askSignUp ? (
          <div className="space-y-2">
            <TrialOfferLine />
            <div className="flex items-center gap-2">
              {shareButton}
              <SignUpToApplyButton href={signupHref} />
            </div>
          </div>
        ) : applyLocked ? (
          <div className="flex items-center gap-2">
            {shareButton}
            <UnlockApplyButton className="flex-1" signupHref={unlockHref} />
          </div>
        ) : !applyHref ? (
          <div className="flex">{shareButton}</div>
        ) : (
          <div className="flex items-center gap-2">
            {shareButton}
            <Button
              asChild
              size="lg"
              className="h-12 min-w-0 flex-1 px-6 text-base"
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
                <ExternalIcon />
              </a>
            </Button>
          </div>
        )}
      </div>

      {/* Report Incorrect / Expired Job Dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report incorrect or expired listing</DialogTitle>
            <DialogDescription>
              Tell us what is wrong and we will check it.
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
