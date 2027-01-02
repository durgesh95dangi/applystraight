import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SaveIcon } from "@/components/ui/icons";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/customer/Feedback";
import { JobCard } from "@/components/customer/JobCard";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import { fetchSavedJobs } from "@/lib/customer/discovery";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";

/** /saved: the jobs kept with Save that are still on our list. */
export function SavedJobsPage() {
  useCustomerDocumentMeta({
    title: "Saved jobs",
    description: "The jobs you saved on ApplyStraight.",
    noindex: true,
  });
  const { data } = useCustomerSession();
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof fetchSavedJobs>
  > | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetchSavedJobs(controller.signal)
      .then(setResult)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [round]);
  const home = data?.preferences.locations.map((place) => place.country_code);
  const gone = result ? result.saved - result.total : 0;
  return (
    <CustomerPageContainer className="max-w-feed space-y-6">
      <h1 className="page-title">Saved jobs</h1>
      {failed ? (
        <ErrorState
          title="Unable to load your saved jobs"
          description="Please try again."
          onRetry={() => setRound((n) => n + 1)}
        />
      ) : !result ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <>
          {gone > 0 && (
            <p className="text-sm text-muted-foreground">
              {gone === 1
                ? "1 job you saved is no longer on our list."
                : `${gone} jobs you saved are no longer on our list.`}
            </p>
          )}
          {result.items.length ? (
            <div className="grid min-w-0 grid-cols-1 gap-3">
              {result.items.map((job) => (
                <JobCard key={job.id} job={job} home={home} actions />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={SaveIcon}
              title="No saved jobs"
              description="Press Save on a job to keep it here."
              action={
                <Button asChild variant="outline" className="min-h-11">
                  <Link to="/explore">See jobs</Link>
                </Button>
              }
            />
          )}
        </>
      )}
    </CustomerPageContainer>
  );
}
