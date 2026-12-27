import { ExternalIcon } from "@/components/ui/icons";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useEffect, useId, useRef, useState } from "react";

import { providers, type CompanyBoard } from "../../shared/ats";
import type { ExtractionPreview, PreviewJob } from "../../shared/extraction";
import { companyRequest } from "../companies/api";
import type { NormalizationBatch } from "../../shared/normalization";
import NormalizedPreview from "../normalization/NormalizedPreview";
import { saveNormalizationReview } from "../normalization/review";
import "../normalization/normalization.css";
import { ImportPreview } from "../jobs/Ingestion";

function when(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Unavailable";
}
function JobDetails({
  job,
  company,
  extractedAt,
}: {
  job: PreviewJob;
  company: string;
  extractedAt: string;
}) {
  return (
    <article className="ats-job-detail">
      <h3>{job.title}</h3>
      <dl className="ats-provider-facts">
        {[
          ["Company", company],
          ["Raw location", job.location_raw],
          ["Source locations", job.locations?.join("; ")],
          ["Teams", job.teams?.join(", ")],
          ["Workplace", job.workplace_type_raw],
          ["Employment", job.employment_type_raw],
          ["Compensation", job.salary_raw],
          ["Departments", job.departments.join(", ")],
          ["Offices", job.offices.join(", ")],
          ["Published by source", when(job.source_published_at)],
          ["Updated by source", when(job.source_updated_at)],
          ["Retrieved", when(extractedAt)],
          ["External ID", job.external_job_id],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "Unavailable"}</dd>
          </div>
        ))}
      </dl>
      <h4>Description</h4>
      <p className="ats-job-text">
        {job.description_text || "Description unavailable."}
      </p>
      {job.abbreviated && <p>Some fields are abbreviated in this preview.</p>}
      {job.metadata.length > 0 && (
        <>
          <h4>Source metadata</h4>
          <dl>
            {job.metadata.map((field, i) => (
              <div key={i}>
                <dt>{field.name}</dt>
                <dd>{field.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {job.extraction_warnings.length > 0 && (
        <p>{job.extraction_warnings.join(" ")}</p>
      )}
      <div className="cmp-actions">
        {job.source_job_url && (
          <a
            className="adm-text-link"
            href={job.source_job_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Original posting <ExternalIcon size="sm" />
          </a>
        )}
        {job.apply_url && (
          <a
            className="adm-text-link"
            href={job.apply_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Application URL <ExternalIcon size="sm" />
          </a>
        )}
      </div>
    </article>
  );
}

function Results({ result }: { result: ExtractionPreview }) {
  const [normalized, setNormalized] = useState<NormalizationBatch | null>(null),
    [normalizing, setNormalizing] = useState(false),
    [normalizationMessage, setNormalizationMessage] = useState("");
  async function normalize() {
    if (normalizing || !result.normalization_preview_id) return;
    setNormalizing(true);
    setNormalizationMessage("");
    try {
      const next = await companyRequest<NormalizationBatch>(
        "/api/admin/normalization/extractions/" +
          result.normalization_preview_id,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
      setNormalized(next);
      saveNormalizationReview(next, result.normalization_preview_id);
    } catch (error) {
      setNormalizationMessage((error as Error).message);
    } finally {
      setNormalizing(false);
    }
  }
  const departmentId = useId();
  const [query, setQuery] = useState(""),
    [department, setDepartment] = useState(""),
    [page, setPage] = useState(1),
    [detail, setDetail] = useState<PreviewJob | null>(null);
  const search = query.trim().toLowerCase(),
    rows = result.jobs.filter(
      (j) =>
        (!department || j.departments.includes(department)) &&
        (j.title.toLowerCase().includes(search) ||
          j.location_raw?.toLowerCase().includes(search)),
    );
  const departments = [
    ...new Set(result.jobs.flatMap((j) => j.departments)),
  ].sort();
  return (
    <>
      <h3>
        {result.status === "failed"
          ? "Extraction failed"
          : result.status === "partial"
            ? "Partial extraction"
            : result.received === 0
              ? "Board returned zero jobs"
              : "Extraction completed"}
      </h3>
      <p>
        {result.company_name} · {providers[result.source_provider].label} ·{" "}
        {result.board_name}
      </p>
      <dl className="ats-provider-facts">
        {[
          ["Source records", result.received ?? "Unavailable"],
          [
            "Eligible source records",
            result.eligible_records ?? result.received ?? "Unavailable",
          ],
          ["Excluded unlisted records", result.excluded_records ?? 0],
          ["Extracted", result.extracted],
          ["Skipped", result.skipped],
          ["Warnings", result.warning_count],
          ["Snapshot", result.snapshot_complete ? "Complete" : "Incomplete"],
          ["Duration", result.duration_ms + " ms"],
          ["Completed", when(result.completed_at)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {result.error && (
        <p role="alert">
          {result.error.message} {result.error.code}
          {result.http_status && " · HTTP " + result.http_status}
          {result.error.retry_after_ms !== null &&
            " · Retry after " +
              Math.ceil(result.error.retry_after_ms / 1000) +
              " seconds."}
        </p>
      )}
      {result.warnings.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="h-auto justify-start px-0 text-left whitespace-normal"
            >
              Validation warnings ({result.warning_count})
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul>
              {result.warnings.map((warning, i) => (
                <li key={i}>{warning}</li>
              ))}
            </ul>
            {result.warning_count > result.warnings.length && (
              <p>Showing the first {result.warnings.length} warnings.</p>
            )}
          </CollapsibleContent>
        </Collapsible>
      )}
      {result.jobs.length > 0 && (
        <>
          <div className="cmp-actions">
            <Button
              disabled={normalizing || !result.normalization_available}
              onClick={() => void normalize()}
            >
              {normalizing
                ? "Normalizing…"
                : normalized
                  ? "Rerun normalization"
                  : "Normalize Jobs"}
            </Button>
            <span>
              Original source rows available for normalization:{" "}
              {result.normalization_available ?? 0}. This temporary sample is
              bounded independently of the full extraction.
            </span>
          </div>
          {normalizationMessage && <p role="alert">{normalizationMessage}</p>}
          {normalized && (
            <ImportPreview
              id={result.normalization_preview_id!}
              version={normalized.version}
            />
          )}
          {normalized && (
            <NormalizedPreview
              key={normalized.version + normalized.duration_ms}
              batch={normalized}
            />
          )}
          <h3>Job preview</h3>
          <p>
            Showing {result.jobs.length} of {result.extracted} extracted
            postings. Preview expires at {when(result.expires_at)}.
          </p>
          <div className="ats-preview-filters">
            <Label>
              Search title or location
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                  setDetail(null);
                }}
              />
            </Label>
            <div className="ats-preview-field">
              <Label htmlFor={departmentId}>Department</Label>
              <SelectField
                id={departmentId}
                value={department}
                onValueChange={(value) => {
                  setDepartment(value);
                  setPage(1);
                  setDetail(null);
                }}
              >
                <SelectOption value="">All departments</SelectOption>
                {departments.map((d) => (
                  <SelectOption key={d}>{d}</SelectOption>
                ))}
              </SelectField>
            </div>
          </div>
          <div
            className="cmp-table-scroll"
            role="region"
            aria-label="Extracted postings"
            tabIndex={0}
          >
            <Table containerClassName="contents" className="cmp-table">
              <TableHeader>
                <TableRow>
                  {[
                    "Job title",
                    "Raw location",
                    "Department",
                    "Updated",
                    "Validation",
                  ].map((h) => (
                    <TableHead key={h} scope="col">
                      {h}
                    </TableHead>
                  ))}
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.slice((page - 1) * 10, page * 10).map((j, i) => (
                  <TableRow key={i}>
                    <TableCell>{j.title}</TableCell>
                    <TableCell>{j.location_raw ?? "Unavailable"}</TableCell>
                    <TableCell>
                      {j.departments.join(", ") || "Unavailable"}
                    </TableCell>

                    <TableCell>{when(j.source_updated_at)}</TableCell>

                    <TableCell>
                      {j.extraction_warnings.length ? "Warnings" : "Valid"}
                    </TableCell>
                    <TableCell>
                      <Button
                        aria-label={j.title}
                        variant="ghost"
                        type="button"
                        className="adm-text-link"
                        onClick={() => setDetail(j)}
                      >
                        Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {rows.length === 0 && <p>No preview postings match these filters.</p>}
          {rows.length > 10 && (
            <nav className="cmp-pagination" aria-label="Preview pages">
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>
                Page {page} of {Math.ceil(rows.length / 10)}
              </span>
              <Button
                variant="outline"
                disabled={page * 10 >= rows.length}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
          {detail && (
            <JobDetails
              job={detail}
              company={result.company_name}
              extractedAt={detail.extracted_at}
            />
          )}
        </>
      )}
    </>
  );
}

export function useExtraction() {
  const [board, setBoard] = useState<CompanyBoard | null>(null),
    [result, setResult] = useState<ExtractionPreview | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const pending = useRef<AbortController | null>(null);
  function clear() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setBoard(null);
    setResult(null);
    setMessage("");
  }
  useEffect(() => {
    window.addEventListener("pagehide", clear);
    return () => {
      pending.current?.abort();
      window.removeEventListener("pagehide", clear);
    };
  }, []);
  useEffect(() => {
    if (!result) return;
    function expire() {
      if (Date.now() >= Date.parse(result!.expires_at)) {
        setResult(null);
        setMessage(
          "This preview expired. Fetch the board again to refresh it.",
        );
      }
    }
    const timer = setTimeout(
      expire,
      Math.max(0, Date.parse(result.expires_at) - Date.now()) + 1,
    );
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [result]);
  async function start(selected: CompanyBoard) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setBoard(selected);
    setResult(null);
    setMessage("");
    try {
      const next = await companyRequest<ExtractionPreview>(
        "/api/admin/boards/" + selected.id + "/extract",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expected_version: selected.version }),
          signal: controller.signal,
        },
      );
      if (!controller.signal.aborted) setResult(next);
    } catch (error) {
      if (!controller.signal.aborted) setMessage((error as Error).message);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return {
    start,
    dialog: board && (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) clear();
        }}
      >
        <DialogContent
          showCloseButton={false}
          overlayClassName="adm-theme cmp-dialog-overlay"
          className="adm-theme cmp-dialog ats-extraction"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById("board-actions-" + board.id)?.focus();
          }}
        >
          <DialogTitle>
            {providers[board.provider].label} job extraction
          </DialogTitle>
          <DialogDescription>
            Temporary preview for {board.board_name}.
          </DialogDescription>
          {busy && (
            <p role="status">
              Fetching published postings from {providers[board.provider].label}
              …
            </p>
          )}
          {message && <p role="alert">{message}</p>}
          {result && <Results result={result} />}
          <div className="cmp-actions">
            {!busy && (
              <Button variant="outline" onClick={() => void start(board)}>
                Fetch again
              </Button>
            )}
            <DialogClose asChild>
              <Button>Close preview</Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    ),
  };
}
