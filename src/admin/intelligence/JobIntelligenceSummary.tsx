import { Link } from "react-router-dom";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionCard, ErrorState, LoadingSkeleton } from "../components/Page";
import { companyRequest, useCompanyResource } from "../companies/api";
import type { ClassificationResult } from "../../shared/intelligence";
export default function JobIntelligenceSummary({ id }: { id: string }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const resource = useCompanyResource<{
    status: string | null;
    result: ClassificationResult | null;
    queue_status: string | null;
    protected_override: boolean;
    last_classified_at: string | null;
  }>("/api/admin/intelligence/job/" + id);
  return (
    <SectionCard title="Job intelligence">
      {resource.loading ? (
        <LoadingSkeleton />
      ) : resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : (
        resource.data && (
          <>
            <p>
              {resource.data.status ?? "Unclassified"} · Queue:{" "}
              {resource.data.queue_status ?? "Not queued"}
              {resource.data.protected_override
                ? " · Protected administrator correction"
                : ""}
            </p>
            <p>{resource.data.result?.explanation}</p>
            <div className="flex flex-wrap gap-2">
              {resource.data.result?.assigned.map((role) => (
                <Badge key={role.role_id} variant="secondary">
                  {role.name} · {role.is_primary ? "Primary" : "Secondary"} ·{" "}
                  {role.score}
                </Badge>
              ))}
            </div>
            <p>
              Skills:{" "}
              {resource.data.result?.skills
                .map((skill) => skill.name)
                .join(", ") || "None extracted"}
            </p>
            <Link
              className="adm-text-link"
              to={"/admin/intelligence/review?job_id=" + id}
            >
              Review roles and skills
            </Link>
            {resource.data.protected_override && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await companyRequest(
                      "/api/admin/intelligence/release-override",
                      {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ job_ids: [id] }),
                      },
                    );
                    resource.reload();
                    setMessage(
                      "Override released. Background reclassification is queued.",
                    );
                  } catch (error) {
                    setMessage((error as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Release override and reprocess
              </Button>
            )}
          </>
        )
      )}
      {message && <p role="status">{message}</p>}
    </SectionCard>
  );
}
