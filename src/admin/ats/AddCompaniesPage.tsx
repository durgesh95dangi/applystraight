import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, FileSpreadsheet, RotateCcw, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChoiceCard, ChoiceCardGroup } from "@/components/ui/choice-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader, SectionCard } from "../components/Page";
import { FeedbackNotice } from "../components/FeedbackNotice";
import { companyRequest } from "../companies/api";
import type { Provider } from "../../shared/ats";
import {
  methodColumns,
  methodRegions,
  methodTemplates,
  methodUploadLimits,
  type MethodRowCheck,
  type MethodRowInput,
  type MethodRowResult,
  type MethodTemplate,
} from "../../shared/method-templates";
import { AtsTabs } from "./AtsTabs";
import "./ats.css";

type RowState = {
  row_number: number;
  input: MethodRowInput;
  check?: MethodRowCheck;
  result?: MethodRowResult;
  /** Set on rows that repeat an earlier row's board. */
  repeatOf?: number;
};

type Outcome =
  "waiting" | "ready" | "existing" | "failed" | "added" | "add_failed";

const templates = Object.values(methodTemplates).filter(
  (template): template is MethodTemplate => Boolean(template),
);

function outcome(row: RowState): Outcome {
  if (row.result)
    return row.result.status === "failed"
      ? "add_failed"
      : row.result.status === "existing"
        ? "existing"
        : "added";
  if (row.repeatOf) return "failed";
  return row.check?.status ?? "waiting";
}

const outcomeText: Record<Outcome, string> = {
  waiting: "Checking",
  ready: "Ready to add",
  existing: "Already set up",
  failed: "Needs a fix",
  added: "Added",
  add_failed: "Not added",
};

function OutcomeBadge({ value }: { value: Outcome }) {
  const variant =
    value === "ready" || value === "added" || value === "existing"
      ? "success"
      : value === "waiting"
        ? "outline"
        : "warning";
  return (
    <Badge
      variant={variant}
      className={
        value === "failed" || value === "add_failed"
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : undefined
      }
    >
      {outcomeText[value]}
    </Badge>
  );
}

function problem(row: RowState) {
  if (row.result?.problem) return row.result.problem;
  if (row.repeatOf)
    return `Same board as row ${row.repeatOf}. Only the first row is added.`;
  return row.check?.problem ?? null;
}

function stageText(row: RowState) {
  if (row.repeatOf) return "In this file";
  const stage = row.check?.stage;
  return stage === "data"
    ? "Data"
    : stage === "test"
      ? "Live test"
      : stage === "saved"
        ? "Saved companies"
        : null;
}

function csvCell(value: string) {
  const text = /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

function downloadProblems(template: MethodTemplate, rows: RowState[]) {
  const columns = methodColumns(template),
    lines = [
      [...columns.map((column) => column.header), "Problem"],
      ...rows.map((row) => [
        ...columns.map((column) => row.input[column.key] ?? ""),
        problem(row) ?? "",
      ]),
    ];
  const blob = new Blob(
      ["﻿" + lines.map((line) => line.map(csvCell).join(",")).join("\r\n")],
      { type: "text/csv" },
    ),
    link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${template.provider}-rows-to-fix.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

function MethodPicker({
  selected,
  onSelect,
}: {
  selected: Provider;
  onSelect: (provider: Provider) => void;
}) {
  return (
    <ChoiceCardGroup legend="Fetch method" className="ats-method-grid">
      {templates.map((template) => (
        <ChoiceCard
          key={template.provider}
          type="radio"
          checked={template.provider === selected}
          onCheckedChange={() => onSelect(template.provider)}
          title={template.label}
          description={
            "Links on " +
            new URL(template.boardPlaceholder).hostname.replace(
              /^[^.]+\.(?=wd\d+\.|bamboohr)/,
              "*.",
            )
          }
        />
      ))}
    </ChoiceCardGroup>
  );
}

function OneCompanyForm({
  template,
  busy,
  onSubmit,
}: {
  template: MethodTemplate;
  busy: boolean;
  onSubmit: (input: MethodRowInput) => void;
}) {
  const columns = methodColumns(template),
    [values, setValues] = useState<MethodRowInput>({}),
    regions = methodRegions(template.provider);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(
      Object.entries(values).filter(([, value]) => value?.trim()),
    ) as MethodRowInput;
    onSubmit(input);
  }
  return (
    <form className="cmp-form" onSubmit={submit}>
      <div className="cmp-form-grid">
        {columns.map((column) => {
          const id = `add-${column.key}`,
            set = (value: string) =>
              setValues((current) => ({ ...current, [column.key]: value }));
          return (
            <div
              key={column.key}
              className={`cmp-field ${column.key === "board" || column.key === "internal_notes" ? "cmp-field-wide" : ""}`}
            >
              <Label htmlFor={id}>
                {column.header.replace(" (optional)", "")}
                {column.required && <span aria-hidden="true"> *</span>}
              </Label>
              {column.key === "region" ? (
                <SelectField
                  id={id}
                  value={values.region ?? ""}
                  disabled={busy}
                  onValueChange={set}
                >
                  <SelectOption value="">
                    From the link (or global)
                  </SelectOption>
                  {regions.map((region) => (
                    <SelectOption key={region} value={region}>
                      {region}
                    </SelectOption>
                  ))}
                </SelectField>
              ) : (
                <Input
                  id={id}
                  value={values[column.key] ?? ""}
                  required={column.required}
                  disabled={busy}
                  maxLength={column.key === "internal_notes" ? 10000 : 2048}
                  placeholder={
                    column.key === "board"
                      ? template.boardPlaceholder
                      : column.key === "website_url"
                        ? "https://example.com"
                        : undefined
                  }
                  aria-describedby={`${id}-help`}
                  onChange={(event) => set(event.target.value)}
                />
              )}
              <p id={`${id}-help`} className="cmp-help">
                {column.help}
              </p>
            </div>
          );
        })}
      </div>
      <div className="cmp-actions">
        <Button type="submit" disabled={busy}>
          Check and test
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            setValues({
              company_name: template.samples[0].company_name,
              website_url: template.samples[0].website_url,
              board: template.samples[0].board,
            })
          }
        >
          Fill with a sample
        </Button>
      </div>
    </form>
  );
}

function ExcelUpload({
  template,
  busy,
  onFile,
}: {
  template: MethodTemplate;
  busy: boolean;
  onFile: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    required = methodColumns(template).filter((column) => column.required);
  return (
    <div className="ats-upload">
      <ol className="ats-upload-steps">
        <li>
          <strong>Download the {template.label} template.</strong> It has the
          columns {template.label} needs:{" "}
          {required.map((column) => column.header).join(", ")}
          {methodRegions(template.provider).length > 1 ? " and Region" : ""},
          plus optional details. The second sheet explains each column.
        </li>
        <li>
          <strong>Add one company per row</strong> (up to{" "}
          {methodUploadLimits.maxRows}). Paste the board link or the ID, either
          works.
        </li>
        <li>
          <strong>Upload it.</strong> Every row is checked and its board is
          tested live. Nothing is saved until you press Add.
        </li>
      </ol>
      <div className="cmp-actions">
        <Button variant="outline" asChild>
          <a
            href={`/api/admin/ats/methods/${template.provider}/template.xlsx`}
            download
          >
            <Download aria-hidden="true" />
            {template.label} template
          </a>
        </Button>
        <Button variant="outline" asChild>
          <a
            href={`/api/admin/ats/methods/${template.provider}/sample.xlsx`}
            download
          >
            <FileSpreadsheet aria-hidden="true" />
            Sample file ({template.samples.length}{" "}
            {template.samples.length === 1 ? "company" : "companies"})
          </a>
        </Button>
      </div>
      <p className="cmp-help">{template.sampleNote}</p>
      <form
        className="cmp-filters"
        onSubmit={(event) => {
          event.preventDefault();
          const file = input.current?.files?.[0];
          if (file) onFile(file);
        }}
      >
        <Label>
          Filled {template.label} template (.xlsx)
          <Input
            ref={input}
            type="file"
            name="file"
            required
            disabled={busy}
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          />
        </Label>
        <Button type="submit" disabled={busy}>
          <Upload aria-hidden="true" />
          Upload and check
        </Button>
      </form>
    </div>
  );
}

function Results({
  template,
  rows,
  busy,
  progress,
  onAdd,
  onRecheck,
  onClear,
}: {
  template: MethodTemplate;
  rows: RowState[];
  busy: boolean;
  progress: string;
  onAdd: () => void;
  onRecheck: () => void;
  onClear: () => void;
}) {
  const [filter, setFilter] = useState<"all" | "problems" | "ready">("all");
  const counts = useMemo(() => {
    const value: Record<Outcome, number> = {
      waiting: 0,
      ready: 0,
      existing: 0,
      failed: 0,
      added: 0,
      add_failed: 0,
    };
    for (const row of rows) value[outcome(row)]++;
    return value;
  }, [rows]);
  const problems = rows.filter((row) =>
      ["failed", "add_failed"].includes(outcome(row)),
    ),
    retestable = rows.filter(
      (row) =>
        !row.result &&
        !row.repeatOf &&
        (!row.check || row.check.stage === "test"),
    ),
    shown = rows.filter((row) =>
      filter === "all"
        ? true
        : filter === "ready"
          ? ["ready", "added", "existing"].includes(outcome(row))
          : ["failed", "add_failed"].includes(outcome(row)),
    ),
    checked = rows.length - counts.waiting,
    summary =
      counts.waiting > 0 && !busy
        ? `${counts.waiting} of ${rows.length} rows were not checked. Press "Check again" to finish.`
        : counts.waiting > 0
          ? `Checking ${checked} of ${rows.length}…`
          : problems.length === 0
            ? rows.length === 1
              ? "This company is configured and tested."
              : `All ${rows.length} rows are configured and tested.`
            : `${rows.length - problems.length} of ${rows.length} rows are configured and tested. ${problems.length} need a fix.`;
  return (
    <SectionCard
      title="Check results"
      description={`${template.label}: each row is checked for valid data, compared with saved companies, and its board is tested live.`}
      action={
        <div className="cmp-actions">
          <Button
            onClick={onAdd}
            disabled={busy || counts.ready === 0 || counts.waiting > 0}
          >
            Add {counts.ready} ready{" "}
            {counts.ready === 1 ? "company" : "companies"}
          </Button>
        </div>
      }
    >
      <p role="status" className="ats-result-summary">
        <strong>{summary}</strong> {progress}
      </p>
      <div className="ats-result-counts">
        {(
          [
            ["ready", "Ready to add"],
            ["added", "Added"],
            ["existing", "Already set up"],
            ["failed", "Need a fix"],
            ["add_failed", "Not added"],
          ] as [Outcome, string][]
        )
          .filter(
            ([key]) => counts[key] > 0 || key === "ready" || key === "failed",
          )
          .map(([key, label]) => (
            <div key={key} className="ats-result-count">
              <span>{label}</span>
              <strong>{counts[key]}</strong>
            </div>
          ))}
      </div>
      <div className="cmp-actions">
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as typeof filter)}
        >
          <TabsList>
            <TabsTrigger value="all">All ({rows.length})</TabsTrigger>
            <TabsTrigger value="ready">
              Working ({counts.ready + counts.added + counts.existing})
            </TabsTrigger>
            <TabsTrigger value="problems">
              Need a fix ({problems.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {retestable.length > 0 && (
          <Button variant="outline" disabled={busy} onClick={onRecheck}>
            <RotateCcw aria-hidden="true" />
            Check {retestable.length} {retestable.length === 1 ? "row" : "rows"}{" "}
            again
          </Button>
        )}
        {problems.length > 0 && (
          <Button
            variant="outline"
            onClick={() => downloadProblems(template, problems)}
          >
            <Download aria-hidden="true" />
            Download rows to fix
          </Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={onClear}>
          Start over
        </Button>
      </div>
      <div
        className="cmp-table-scroll"
        role="region"
        aria-label="Check results"
        tabIndex={0}
      >
        <Table
          containerClassName="contents"
          className="cmp-table ats-results-table"
        >
          <TableCaption className="adm-sr-only">
            Check results for each row
          </TableCaption>
          <TableHeader>
            <TableRow>
              {["Company", "Board", "Result", "Jobs found", "Details"].map(
                (title) => (
                  <TableHead key={title} scope="col">
                    {title}
                  </TableHead>
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row) => {
              const value = outcome(row),
                issue = problem(row),
                stage = stageText(row),
                companyId = row.result?.company_id ?? row.check?.company?.id;
              return (
                <TableRow key={row.row_number}>
                  <TableCell>
                    {companyId && value !== "failed" ? (
                      <Link
                        className="adm-text-link"
                        to={`/admin/companies/${companyId}`}
                      >
                        {row.result?.company_name ||
                          row.check?.company?.name ||
                          row.input.company_name}
                      </Link>
                    ) : (
                      row.input.company_name || "—"
                    )}
                    <p className="cmp-help">
                      Row {row.row_number}
                      {row.check?.website_domain
                        ? " · " + row.check.website_domain
                        : ""}
                    </p>
                  </TableCell>
                  <TableCell className="wrap-anywhere">
                    {row.check?.board_identifier ? (
                      <>
                        {row.check.board_url ? (
                          <a
                            className="adm-text-link"
                            href={row.check.board_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {row.check.board_identifier}
                          </a>
                        ) : (
                          row.check.board_identifier
                        )}
                        {row.check.api_region &&
                          row.check.api_region !== "global" && (
                            <p className="cmp-help">
                              Region {row.check.api_region}
                            </p>
                          )}
                      </>
                    ) : (
                      row.input.board || "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <OutcomeBadge value={value} />
                  </TableCell>
                  <TableCell>{row.check?.job_count ?? "—"}</TableCell>
                  <TableCell>
                    {issue && (
                      <p>
                        {stage && <strong>{stage}: </strong>}
                        {issue}
                      </p>
                    )}
                    {value === "ready" && !issue && (
                      <p>
                        {row.check?.company
                          ? `Adds the board to ${row.check.company.name}.`
                          : "Adds a new company and its board."}
                      </p>
                    )}
                    {value === "added" && (
                      <p>
                        {row.result?.company_created
                          ? "Company and board added. It syncs on its schedule."
                          : "Board added to the existing company."}
                      </p>
                    )}
                    {row.check?.notes.map((note) => (
                      <p key={note} className="cmp-help">
                        {note}
                      </p>
                    ))}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </SectionCard>
  );
}

export default function AddCompaniesPage() {
  const [params, setParams] = useSearchParams(),
    requested = params.get("method"),
    template =
      templates.find((item) => item.provider === requested) ?? templates[0],
    [mode, setMode] = useState<"upload" | "one">("upload"),
    [rows, setRows] = useState<RowState[]>([]),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");

  function markRepeats(list: RowState[]) {
    const seen = new Map<string, number>();
    return list.map((row) => {
      const key = row.check?.board_key;
      if (!key || row.result) return { ...row, repeatOf: undefined };
      const first = seen.get(key);
      if (first !== undefined && first !== row.row_number)
        return { ...row, repeatOf: first };
      seen.set(key, row.row_number);
      return { ...row, repeatOf: undefined };
    });
  }

  async function checkRows(targets: RowState[], all: RowState[]) {
    let current = all;
    const batches = chunks(targets, methodUploadLimits.checkBatch);
    for (const [index, batch] of batches.entries()) {
      setProgress(
        batches.length > 1 ? `Batch ${index + 1} of ${batches.length}.` : "",
      );
      const response = await companyRequest<{ rows: MethodRowCheck[] }>(
        `/api/admin/ats/methods/${template.provider}/check`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: batch.map((row) => ({
              row_number: row.row_number,
              input: row.input,
            })),
          }),
        },
      );
      const byNumber = new Map(
        response.rows.map((row) => [row.row_number, row]),
      );
      current = markRepeats(
        current.map((row) =>
          byNumber.has(row.row_number)
            ? { ...row, check: byNumber.get(row.row_number), result: undefined }
            : row,
        ),
      );
      setRows(current);
    }
    setProgress("");
    return current;
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
      setProgress("");
    } finally {
      setBusy(false);
    }
  }

  const uploadFile = (file: File) =>
    run(async () => {
      setRows([]);
      const parsed = await companyRequest<{
        rows: { row_number: number; input: MethodRowInput }[];
        ignored_columns: string[];
      }>(`/api/admin/ats/methods/${template.provider}/upload`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-Filename": encodeURIComponent(file.name),
        },
        body: file,
      });
      if (parsed.ignored_columns.length)
        setNotice(
          `These columns are not used by the ${template.label} template and were ignored: ${parsed.ignored_columns.join(", ")}.`,
        );
      const initial = parsed.rows.map((row) => ({ ...row }));
      setRows(initial);
      await checkRows(initial, initial);
    });

  const checkOne = (input: MethodRowInput) =>
    run(async () => {
      const row = { row_number: 1, input };
      setRows([row]);
      await checkRows([row], [row]);
    });

  const recheck = () =>
    run(async () => {
      const targets = rows.filter(
        (row) =>
          !row.result &&
          !row.repeatOf &&
          (!row.check || row.check.stage === "test"),
      );
      await checkRows(targets, rows);
    });

  const add = () =>
    run(async () => {
      const ready = rows.filter((row) => outcome(row) === "ready");
      let current = rows;
      const batches = chunks(ready, methodUploadLimits.addBatch);
      for (const [index, batch] of batches.entries()) {
        setProgress(
          batches.length > 1
            ? `Adding batch ${index + 1} of ${batches.length}.`
            : "Adding…",
        );
        const response = await companyRequest<{ rows: MethodRowResult[] }>(
          `/api/admin/ats/methods/${template.provider}/add`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              rows: batch.map((row) => ({
                row_number: row.row_number,
                input: row.input,
                verification_receipt: row.check?.verification_receipt,
              })),
            }),
          },
        );
        const byNumber = new Map(
          response.rows.map((row) => [row.row_number, row]),
        );
        current = current.map((row) =>
          byNumber.has(row.row_number)
            ? { ...row, result: byNumber.get(row.row_number) }
            : row,
        );
        setRows(current);
      }
      setProgress("");
      const added = current.filter((row) => outcome(row) === "added").length;
      setNotice(
        `${added} ${added === 1 ? "company was" : "companies were"} added with a tested ${template.label} board. They sync on their schedule; you can sync one now from its company page.`,
      );
    });

  return (
    <div className="ats-workspace">
      <AdminPageHeader
        title="Fetch Methods"
        description="Add companies by method: pick how their jobs are fetched, then add one company or upload an Excel file. Every row is tested live before it is saved."
      />
      <AtsTabs active="add" />
      <SectionCard
        title="1. Choose a method"
        description="Each method has its own Excel template with the columns it needs."
      >
        <MethodPicker
          selected={template.provider}
          onSelect={(provider) => {
            if (busy) return;
            setRows([]);
            setError("");
            setNotice("");
            setParams({ method: provider });
          }}
        />
        <p className="cmp-help">
          Need a method that is not listed (career-page scraping, Oracle,
          SuccessFactors)? Those are set up per company under{" "}
          <Link className="adm-text-link" to="/admin/integrations">
            Boards
          </Link>
          . See{" "}
          <Link
            className="adm-text-link"
            to={`/admin/methods?method=${template.provider}`}
          >
            how {template.label} works
          </Link>
          .
        </p>
      </SectionCard>
      <SectionCard title={`2. Add ${template.label} companies`}>
        <Tabs
          value={mode}
          onValueChange={(value) => setMode(value as typeof mode)}
        >
          <TabsList>
            <TabsTrigger value="upload">Upload Excel</TabsTrigger>
            <TabsTrigger value="one">Add one company</TabsTrigger>
          </TabsList>
          <TabsContent value="upload">
            <ExcelUpload template={template} busy={busy} onFile={uploadFile} />
          </TabsContent>
          <TabsContent value="one">
            <OneCompanyForm
              key={template.provider}
              template={template}
              busy={busy}
              onSubmit={checkOne}
            />
          </TabsContent>
        </Tabs>
      </SectionCard>
      {error && (
        <FeedbackNotice role="alert" onDismiss={() => setError("")}>
          {error}
        </FeedbackNotice>
      )}
      {notice && (
        <FeedbackNotice onDismiss={() => setNotice("")}>
          {notice}
        </FeedbackNotice>
      )}
      {rows.length > 0 && (
        <Results
          template={template}
          rows={rows}
          busy={busy}
          progress={progress}
          onAdd={add}
          onRecheck={recheck}
          onClear={() => {
            setRows([]);
            setNotice("");
          }}
        />
      )}
    </div>
  );
}
