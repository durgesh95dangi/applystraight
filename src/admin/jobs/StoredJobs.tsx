import { DataTable } from "../components/DataTable";
import { Button } from "@/components/ui/button";
import { useState } from "react";

import type { IngestionRun } from "../../shared/jobs";

import { useCompanyResource } from "../companies/api";
import { ErrorState, SectionCard } from "../components/Page";
import { IngestionResult } from "./Ingestion";
import { CompanyLoading } from "../companies/components";
type History = {
  items: IngestionRun[];
  page: number;
  pages: number;
  total: number;
};
export function IngestionHistory({ company }: { company?: string }) {
  const [page, setPage] = useState(1),
    [selected, setSelected] = useState<string | null>(null),
    query = new URLSearchParams({ page: String(page), page_size: "10" });
  if (company) query.set("company_id", company);
  const data = useCompanyResource<History>("/api/admin/ingestions?" + query);
  return (
    <SectionCard
      className="adm-desktop-list"
      title="Ingestion history"
      description="Recorded imports, including manual and automatic attempts with failed and partial results."
      action={
        <span className="adm-list-result">
          {data.loading
            ? "Loading imports…"
            : data.data
              ? data.data.total.toLocaleString() + " recorded imports"
              : "Imports unavailable"}
        </span>
      }
    >
      {data.loading ? (
        <CompanyLoading />
      ) : data.error ? (
        <ErrorState description={data.error.message} onRetry={data.reload} />
      ) : (
        <>
          {data.data?.items.length ? (
            <DataTable
              label="Import runs"
              rows={data.data.items}
              rowKey={(run) => run.id}
              expanded={(run) =>
                selected === run.id ? <IngestionResult run={run} /> : null
              }
              columns={[
                {
                  id: "company",
                  header: "Company / Board",
                  width: "auto",
                  cell: (run) => (
                    <>
                      {run.company_name}
                      <p>{run.board_name}</p>
                    </>
                  ),
                },
                {
                  id: "status",
                  header: "Status",
                  kind: "status",
                  cell: (run) => run.status,
                },
                {
                  id: "started",
                  header: "Started",
                  kind: "date",
                  cell: (run) => new Date(run.started_at).toLocaleString(),
                },
                {
                  id: "counts",
                  header: "New / Updated / Unchanged",
                  kind: "text",
                  width: 200,
                  cell: (run) =>
                    `${run.new_jobs} / ${run.updated_jobs} / ${run.unchanged_jobs}`,
                },
                {
                  id: "action",
                  header: "Action",
                  kind: "actions",
                  width: 120,
                  cell: (run) => (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-expanded={selected === run.id}
                      aria-label={
                        run.company_name +
                        " · " +
                        run.board_name +
                        " · " +
                        run.status
                      }
                      onClick={() =>
                        setSelected(selected === run.id ? null : run.id)
                      }
                    >
                      Details
                    </Button>
                  ),
                },
              ]}
            />
          ) : (
            <p>No imports recorded.</p>
          )}
          <nav className="cmp-pagination" aria-label="Ingestion pages">
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>
              Page {page} of {data.data?.pages ?? 1}
            </span>
            <Button
              variant="outline"
              disabled={page >= (data.data?.pages ?? 1)}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </nav>
        </>
      )}
    </SectionCard>
  );
}
export { default } from "./JobList";
