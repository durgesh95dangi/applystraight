import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRef, useState } from "react";

import { Link } from "react-router-dom";

import type { CompanyBoard } from "../../shared/ats";
import {
  importDecisions,
  type ImportDecision,
  type ImportForecast,
  type IngestionRun,
} from "../../shared/jobs";
import { companyRequest } from "../companies/api";
export function IngestionResult({ run }: { run: IngestionRun }) {
  return (
    <section className="cmp-notice" aria-label="Ingestion result">
      <h3>Import {run.status}</h3>
      <p>
        {run.company_name} · {run.board_name} · {run.source_provider}
      </p>
      <dl className="ats-provider-facts">
        {Object.entries({
          "Source records": run.source_records_received ?? "Unavailable",
          "Eligible source records":
            run.eligible_records ??
            run.source_records_received ??
            "Unavailable",
          "Excluded records": run.excluded_records ?? 0,
          "Excluded pending role review": run.role_review_exclusions ?? 0,
          Extracted: run.extracted_records,
          Normalized: run.normalized_records,
          "New jobs": run.new_jobs,
          "Updated jobs": run.updated_jobs,
          "Normalization only": run.normalization_only_updates,
          "Unchanged jobs": run.unchanged_jobs,
          "Skipped jobs": run.skipped_jobs,
          "Failed jobs": run.failed_jobs,
          "Source duplicates": run.duplicate_source_records,
          "Potential duplicates flagged": run.potential_duplicate_candidates,
          Duration: (run.duration_ms ?? 0) + " ms",
          "Ingestion timestamp": new Date(run.started_at).toLocaleString(),
          Rules: run.normalization_version ?? "Unavailable",
          Snapshot: run.snapshot_complete ? "Complete" : "Incomplete",
        }).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {run.error_message && (
        <p role="alert">
          {run.error_message} ({run.error_code})
        </p>
      )}
      {run.warnings.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="h-auto justify-start px-0 text-left whitespace-normal"
            >
              Import warnings
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul>
              {run.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
      <p>
        Imported jobs are saved permanently as drafts. Existing visibility
        settings and first discovery dates are preserved.
      </p>
      <Link
        className="adm-text-link"
        to={"/admin/jobs?company_id=" + run.company_id}
      >
        View stored jobs
      </Link>
    </section>
  );
}
export function ImportPreview({
  id,
  version,
}: {
  id: string;
  version: string;
}) {
  const pending = useRef(false),
    [busy, setBusy] = useState(false),
    [run, setRun] = useState<IngestionRun | null>(null),
    [error, setError] = useState("");
  async function start() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      setRun(
        await companyRequest<IngestionRun>(
          "/api/admin/ingestion/previews/" + id,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ expected_normalization_version: version }),
          },
        ),
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        Importing saves the available normalized sample permanently to
        PostgreSQL as draft jobs. Use the board’s Import Jobs action to import
        its full available response.
      </p>
      <Button disabled={busy} onClick={() => void start()}>
        {busy ? "Importing…" : "Import Normalized Jobs"}
      </Button>
      {error && <p role="alert">{error}</p>}
      {run && <IngestionResult run={run} />}
    </>
  );
}
export function useJobImport(onImported?: () => void) {
  const [board, setBoard] = useState<CompanyBoard | null>(null),
    [forecast, setForecast] = useState<ImportForecast | null>(null),
    [busy, setBusy] = useState(false),
    [run, setRun] = useState<IngestionRun | null>(null),
    [error, setError] = useState(""),
    pending = useRef(false);
  async function start(dryRun = false) {
    if (!board || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (dryRun) {
        setForecast(
          await companyRequest<ImportForecast>(
            "/api/admin/boards/" + board.id + "/import",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                expected_version: board.version,
                dry_run: true,
              }),
            },
          ),
        );
        return;
      }
      setForecast(null);
      setRun(
        await companyRequest<IngestionRun>(
          "/api/admin/boards/" + board.id + "/import",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ expected_version: board.version }),
          },
        ),
      );
      onImported?.();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return {
    open: (selected: CompanyBoard) => {
      if (pending.current) return;
      setBoard(selected);
      setForecast(null);
      setRun(null);
      setError("");
    },
    dialog: board && (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && !pending.current) setBoard(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          overlayClassName="adm-theme cmp-dialog-overlay"
          className="adm-theme cmp-dialog ats-extraction"
          onEscapeKeyDown={(e) => {
            if (pending.current) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (pending.current) e.preventDefault();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            document.getElementById("board-actions-" + board.id)?.focus();
          }}
        >
          <DialogTitle>Import jobs to PostgreSQL</DialogTitle>
          <DialogDescription>
            {board.company_name} · {board.board_name}. Import jobs this board
            has not been seen with before, for enabled roles. Listings posted
            more than 30 days ago (7 days on a board's first import) are
            skipped; missing dates are allowed. Existing jobs are checked for
            updates.
          </DialogDescription>
          {busy && <p role="status">Checking board jobs…</p>}
          {error && <p role="alert">{error}</p>}
          {forecast && (
            <section aria-label="Import preview">
              <h3>Import preview</h3>
              {!forecast.enabledRoles && (
                <p>No new jobs will be imported. Enable a role in Job Roles.</p>
              )}
              {!forecast.complete && (
                <p>Partial board response. Counts cover extracted jobs only.</p>
              )}
              <dl className="ats-provider-facts">
                {(Object.keys(importDecisions) as ImportDecision[]).map(
                  (key) => (
                    <div key={key}>
                      <dt>{importDecisions[key]}</dt>
                      <dd>
                        {forecast.counts[key]}
                        {forecast.examples[key]?.length
                          ? " · " + forecast.examples[key]?.join(", ")
                          : ""}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
            </section>
          )}
          {run && <IngestionResult run={run} />}
          <div className="cmp-actions">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void start(true)}
            >
              Preview import
            </Button>
            <Button disabled={busy} onClick={() => void start()}>
              {busy ? "Importing…" : run ? "Import again" : "Import Jobs"}
            </Button>
            <DialogClose asChild>
              <Button variant="outline" disabled={busy}>
                Close import
              </Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    ),
  };
}
