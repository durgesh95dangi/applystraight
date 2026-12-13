import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Fragment, useState } from "react";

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
            <div className="cmp-table-scroll">
              <Table containerClassName="contents" className="cmp-table">
                <TableHeader>
                  <TableRow>
                    {[
                      "Company / Board",
                      "Status",
                      "Started",
                      "New / Updated / Unchanged",
                      "Action",
                    ].map((label) => (
                      <TableHead key={label}>{label}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.data.items.map((run) => (
                    <Fragment key={run.id}>
                      <TableRow>
                        <TableCell>
                          {run.company_name}
                          <p>{run.board_name}</p>
                        </TableCell>
                        <TableCell>{run.status}</TableCell>
                        <TableCell>
                          {new Date(run.started_at).toLocaleString()}
                        </TableCell>
                        <TableCell>
                          {run.new_jobs} / {run.updated_jobs} /{" "}
                          {run.unchanged_jobs}
                        </TableCell>
                        <TableCell>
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
                        </TableCell>
                      </TableRow>
                      {selected === run.id && (
                        <TableRow>
                          <TableCell colSpan={5}>
                            <IngestionResult run={run} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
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
