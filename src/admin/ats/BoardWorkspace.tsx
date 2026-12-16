import { FeedbackNotice } from "../components/FeedbackNotice";
import { AdminHeading } from "../components/Page";
import { RowActions } from "../components/RowActions";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import {
  CheckCircle2,
  CircleDashed,
  Plug,
  Plus,
  Search,
  TriangleAlert,
} from "lucide-react";

import { Input } from "../../components/ui/input";
import {
  providers,
  type BoardList,
  type CompanyBoard,
  type ConnectionResult,
} from "../../shared/ats";
import { ActiveFilters, FilterDrawer } from "../components/FilterDrawer";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  SectionCard,
  StatusBadge,
} from "../components/Page";
import { StatCard } from "../Dashboard";
import { companyRequest, useCompanyResource } from "../companies/api";
import { CompanyLoading } from "../companies/components";
import {
  BoardFormDialog,
  BoardViewDialog,
  ConnectionResultPanel,
} from "./BoardForm";
import { useExtraction } from "./ExtractionDialog";
import { useJobImport } from "../jobs/Ingestion";
import "./ats.css";
import { AtsTabs } from "./AtsTabs";
import { BoardSyncSettings } from "../SynchronizationPage";

export function BoardConnectionBadge({ board }: { board: CompanyBoard }) {
  return (
    <StatusBadge
      tone={board.connection_status === "connected" ? "success" : "neutral"}
    >
      {board.connection_status === "connected"
        ? "Connected"
        : board.connection_status === "failed"
          ? "Failed"
          : "Untested"}
    </StatusBadge>
  );
}
const boardFilterLabels: Record<string, string> = {
  provider: "Provider",
  status: "Connection status",
  enabled: "Enabled status",
};
function BoardFilters({
  params,
  onChange,
  onAdd,
}: {
  onAdd: () => void;
  params: URLSearchParams;
  onChange: (next: URLSearchParams) => void;
}) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    if (q) next.set("q", q);
    else next.delete("q");
    next.delete("page");
    onChange(next);
  }
  const activeItems = [
    ...(params.get("q")
      ? [{ key: "q", label: "Search", value: params.get("q")! }]
      : []),
    ...Object.entries(boardFilterLabels).flatMap(([key, label]) =>
      params.get(key)
        ? [
            {
              key,
              label,
              value:
                key === "enabled"
                  ? params.get(key) === "true"
                    ? "Enabled"
                    : "Disabled"
                  : params.get(key)!,
            },
          ]
        : [],
    ),
  ];
  return (
    <>
      <div className="adm-list-toolbar">
        <form
          id="board-search-form"
          className="adm-list-search"
          role="search"
          onSubmit={search}
          key={params.get("q") ?? ""}
        >
          <div>
            <Label className="adm-sr-only" htmlFor="board-search">
              Search boards
            </Label>
            <Search size={17} aria-hidden="true" />
            <Input
              id="board-search"
              name="q"
              type="search"
              maxLength={200}
              defaultValue={params.get("q") ?? ""}
              placeholder="Search companies or board identifiers…"
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        <div className="adm-table-actions flex flex-wrap items-center gap-3">
          <FilterDrawer
            title="Filter ATS boards"
            params={params}
            count={
              Object.keys(boardFilterLabels).filter((key) => params.has(key))
                .length
            }
            onApply={(form) => {
              const next = new URLSearchParams(params);
              for (const key of Object.keys(boardFilterLabels)) {
                const value = String(form.get(key) ?? "").trim();
                if (value) next.set(key, value);
                else next.delete(key);
              }
              next.delete("page");
              onChange(next);
            }}
          >
            {(values) => (
              <fieldset className="adm-filter-section">
                <legend>Board configuration</legend>
                <Label>
                  Provider
                  <SelectField
                    aria-label="Provider"
                    name="provider"
                    defaultValue={values.get("provider") ?? ""}
                  >
                    <SelectOption value="">All providers</SelectOption>
                    {Object.values(providers).map((provider) => (
                      <SelectOption key={provider.id} value={provider.id}>
                        {provider.label}
                      </SelectOption>
                    ))}
                  </SelectField>
                </Label>
                <Label>
                  Connection status
                  <SelectField
                    aria-label="Connection status"
                    name="status"
                    defaultValue={values.get("status") ?? ""}
                  >
                    <SelectOption value="">All connections</SelectOption>
                    <SelectOption value="connected">Connected</SelectOption>
                    <SelectOption value="failed">Failed</SelectOption>
                    <SelectOption value="untested">Untested</SelectOption>
                  </SelectField>
                </Label>
                <Label>
                  Enabled status
                  <SelectField
                    aria-label="Enabled status"
                    name="enabled"
                    defaultValue={values.get("enabled") ?? ""}
                  >
                    <SelectOption value="">All boards</SelectOption>
                    <SelectOption value="true">Enabled</SelectOption>
                    <SelectOption value="false">Disabled</SelectOption>
                  </SelectField>
                </Label>
              </fieldset>
            )}
          </FilterDrawer>
          <Button type="button" onClick={onAdd}>
            <Plus size={16} aria-hidden="true" />
            Add ATS Board
          </Button>
        </div>
      </div>
      <ActiveFilters
        items={activeItems}
        onRemove={(key) => {
          const next = new URLSearchParams(params);
          next.delete(key);
          next.delete("page");
          onChange(next);
        }}
        onClear={() => {
          const next = new URLSearchParams(params);
          for (const key of [...Object.keys(boardFilterLabels), "q", "page"])
            next.delete(key);
          onChange(next);
        }}
      />
    </>
  );
}
function BoardEnabledDialog({
  board,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  board: CompanyBoard | null;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const action = board?.is_enabled ? "Disable" : "Enable";
  return (
    <AlertDialog
      open={!!board}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      <AlertDialogContent
        overlayClassName="adm-theme cmp-dialog-overlay"
        className="adm-theme cmp-dialog"
      >
        <AlertDialogTitle>{action} ATS board?</AlertDialogTitle>
        <AlertDialogDescription>
          {board?.board_name}.{" "}
          {board?.is_enabled
            ? "The configuration and future associated jobs will be preserved. This board will be excluded from future automatic synchronization."
            : "The board will retain its connection status. Enabling a board does not start synchronization or activate its company."}
        </AlertDialogDescription>
        {error && (
          <p className="cmp-field-error" role="alert">
            {error}
          </p>
        )}
        <div className="cmp-actions">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabled={busy}>
              Cancel
            </Button>
          </AlertDialogCancel>
          <Button disabled={busy} onClick={onConfirm}>
            {busy ? "Saving…" : `${action} board`}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
export default function BoardWorkspace({
  company,
}: {
  company?: { id: string; name: string; status: string };
}) {
  const [params, setParams] = useSearchParams();
  const [showProviderStats, setShowProviderStats] = useState(false);
  const extraction = useExtraction();
  const query = new URLSearchParams(params);
  query.delete("tab");
  if (company) query.set("company_id", company.id);
  const resource = useCompanyResource<BoardList>(
      `/api/admin/boards${query.size ? `?${query}` : ""}`,
    ),
    [form, setForm] = useState<CompanyBoard | "new" | null>(null),
    [view, setView] = useState<CompanyBoard | null>(null),
    [syncBoard, setSyncBoard] = useState<CompanyBoard | null>(null),
    [selected, setSelected] = useState<CompanyBoard | null>(null),
    [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [result, setResult] = useState<ConnectionResult | null>(null);
  const ingestion = useJobImport(resource.reload);
  function apply(next: URLSearchParams) {
    if (company) next.set("tab", "ats");
    setParams(next);
    setError("");
  }
  async function test(board: CompanyBoard) {
    if (busy) return;
    setBusy(board.id);
    setError("");
    setResult(null);
    try {
      const response = await companyRequest<{
        result: ConnectionResult;
        board: CompanyBoard;
      }>(`/api/admin/boards/${board.id}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected_version: board.version }),
      });
      setResult(response.result);
      setNotice(
        `${board.board_name}: ${response.result.status === "connected" ? "connection verified" : "connection failed"}.`,
      );
      resource.reload();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function toggle() {
    if (!selected || busy) return;
    setBusy(selected.id);
    setError("");
    try {
      await companyRequest(`/api/admin/boards/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_enabled: !selected.is_enabled,
          expected_version: selected.version,
        }),
      });
      setNotice(
        `${selected.board_name} is now ${selected.is_enabled ? "disabled" : "enabled"}.`,
      );
      setSelected(null);
      resource.reload();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const stats = company
    ? ([
        ["Configured boards", "total", Plug],
        ["Enabled boards", "enabled", CheckCircle2],
        ["Verified connections", "connected", CheckCircle2],
        ["Failed connections", "failed", TriangleAlert],
      ] as const)
    : ([
        ["Configured boards", "total", Plug],
        ["Connected boards", "connected", CheckCircle2],
        ["Failed connections", "failed", TriangleAlert],
        ["Untested boards", "untested", CircleDashed],
      ] as const);
  return (
    <div className="ats-workspace">
      {company ? (
        <div className="ats-company-heading">
          <div>
            <AdminHeading
              title="ATS Configuration"
              description="Connect one or more official boards, or keep this company ready for future manual job management."
            />
          </div>
        </div>
      ) : (
        <>
          <AdminPageHeader
            title="Fetch Methods"
            description="Connect company boards for each fetch method and verify connections. Connection tests do not import jobs."
          />
          <AtsTabs active="boards" />
        </>
      )}
      {company?.status === "inactive" && (
        <FeedbackNotice>
          This company is inactive. Its boards can be configured and tested, but
          are ineligible for future automatic synchronization.
        </FeedbackNotice>
      )}
      {notice && <FeedbackNotice role="status">{notice}</FeedbackNotice>}
      {error && !selected && (
        <ErrorState
          title="ATS request could not be completed"
          description={error}
          onRetry={() => {
            setError("");
            resource.reload();
          }}
        />
      )}
      {result && <ConnectionResultPanel result={result} />}
      <div className="adm-stats-grid">
        {stats.map(([title, key, icon]) => (
          <StatCard
            key={key}
            title={title}
            value={resource.data?.summary[key] ?? null}
            loading={resource.loading}
            icon={icon}
            supporting="Connection tests, shared extraction and permanent ingestion"
          />
        ))}
      </div>
      {!company && resource.data && (
        <>
          <Button
            variant="outline"
            onClick={() => setShowProviderStats(!showProviderStats)}
            aria-expanded={showProviderStats}
            className="adm-detail-disclosure"
            aria-controls="ats-provider-summary"
          >
            Provider breakdown
          </Button>
          {showProviderStats && (
            <div id="ats-provider-summary" className="ats-provider-grid">
              {Object.values(providers).map((provider) => (
                <SectionCard key={provider.id} title={provider.label}>
                  <dl className="ats-provider-facts">
                    {(
                      [
                        ["Configured boards", "total"],
                        ["Enabled boards", "enabled"],
                        ["Verified connections", "connected"],
                        ["Failed connections", "failed"],
                        ["Untested configurations", "untested"],
                      ] as const
                    ).map(([title, key]) => (
                      <div key={key}>
                        <dt>{title}</dt>
                        <dd>{resource.data!.providers[provider.id][key]}</dd>
                      </div>
                    ))}
                  </dl>
                  <p>
                    Public extraction, normalization and import supported.{" "}
                    {provider.capabilities.pagination
                      ? "Bounded pagination. "
                      : "Single board response. "}
                    {provider.capabilities.regional
                      ? "Global and EU endpoints. "
                      : ""}
                    {provider.capabilities.publication_timestamp
                      ? "Source publication dates when supplied."
                      : "Source publication dates unavailable."}
                  </p>
                </SectionCard>
              ))}
            </div>
          )}
        </>
      )}
      {resource.loading ? (
        <CompanyLoading />
      ) : resource.error ? (
        <ErrorState
          title="ATS configurations unavailable"
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : (
        resource.data && (
          <SectionCard
            className="adm-desktop-list"
            title="Configured ATS boards"
            description="Connection status and enabled status are managed independently."
            action={
              <span className="adm-list-result">
                {resource.data.total.toLocaleString()} matching boards
              </span>
            }
          >
            <BoardFilters
              params={query}
              onChange={apply}
              onAdd={() => setForm("new")}
            />
            {resource.data.items.length ? (
              <div
                className="cmp-table-scroll"
                role="region"
                aria-label="ATS board records"
                tabIndex={0}
              >
                <Table
                  containerClassName="contents"
                  className="cmp-table ats-table"
                >
                  <TableCaption className="adm-sr-only">
                    ATS board configurations and connection tests
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      {[
                        ...(!company ? ["Company"] : []),
                        "Board",
                        "Provider",
                        "Connection",
                        "Stored jobs",
                        "Actions",
                      ].map((title) => (
                        <TableHead key={title} scope="col">
                          {title}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resource.data.items.map((board) => (
                      <TableRow key={board.id}>
                        {!company && (
                          <TableCell>
                            <Link
                              className="adm-text-link"
                              to={`/admin/companies/${board.company_id}?tab=ats`}
                            >
                              {board.company_name}
                            </Link>
                          </TableCell>
                        )}
                        <TableCell>
                          <Button
                            variant="ghost"
                            type="button"
                            className="adm-text-link"
                            onClick={() => setView(board)}
                          >
                            {board.board_name}
                          </Button>
                        </TableCell>
                        <TableCell>
                          {providers[board.provider].label}
                          {!providers[board.provider].extractionEndpoint && (
                            <small className="ats-extraction-hint">
                              Extraction unavailable
                            </small>
                          )}
                        </TableCell>

                        <TableCell>
                          <BoardConnectionBadge board={board} />
                        </TableCell>

                        <TableCell>
                          <Link
                            className="adm-text-link"
                            to={
                              "/admin/jobs?board_id=" +
                              board.id +
                              "&company_id=" +
                              board.company_id
                            }
                          >
                            {board.stored_job_count ?? 0} stored jobs
                          </Link>
                        </TableCell>

                        <TableCell>
                          <RowActions
                            view={{
                              onClick: () => setView(board),
                              label: `View ${board.board_name}`,
                              title: "View configuration",
                            }}
                            edit={{
                              onClick: () => setForm(board),
                              label: `Edit ${board.board_name}`,
                              title: "Edit configuration",
                            }}
                            remove={{
                              onClick: () => {
                                setError("");
                                setSelected(board);
                              },
                              isInactive: !board.is_enabled,
                              label: `${board.is_enabled ? "Disable" : "Enable"} ${board.board_name}`,
                              title: board.is_enabled
                                ? "Disable board"
                                : "Enable board",
                            }}
                            more={{
                              id: "board-actions-" + board.id,
                              label: `Actions for ${board.board_name}`,
                              disabled: !!busy,
                              children: (
                                <>
                                  <DropdownMenuItem
                                    className="adm-menu-item"
                                    onSelect={() => setSyncBoard(board)}
                                  >
                                    Synchronization settings / Sync Now
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link
                                      className="adm-menu-item"
                                      to={
                                        "/admin/jobs?board_id=" +
                                        board.id +
                                        "&company_id=" +
                                        board.company_id
                                      }
                                    >
                                      View stored jobs
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link
                                      className="adm-menu-item"
                                      to={
                                        "/admin/companies/" +
                                        board.company_id +
                                        "?tab=sync"
                                      }
                                    >
                                      View ingestion history
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="adm-menu-item"
                                    disabled={!!busy}
                                    onSelect={() => void test(board)}
                                  >
                                    Test connection
                                  </DropdownMenuItem>
                                  {providers[board.provider]
                                    .extractionEndpoint && (
                                    <DropdownMenuItem
                                      className="adm-menu-item"
                                      disabled={
                                        !board.is_enabled ||
                                        board.connection_status !==
                                          "connected" ||
                                        board.company_status !== "active"
                                      }
                                      onSelect={() =>
                                        void extraction.start(board)
                                      }
                                    >
                                      Fetch Jobs
                                    </DropdownMenuItem>
                                  )}
                                  {providers[board.provider]
                                    .extractionEndpoint && (
                                    <DropdownMenuItem
                                      className="adm-menu-item"
                                      disabled={
                                        !board.is_enabled ||
                                        board.connection_status !==
                                          "connected" ||
                                        board.company_status !== "active"
                                      }
                                      onSelect={() => ingestion.open(board)}
                                    >
                                      Import Jobs
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem asChild>
                                    <a
                                      className="adm-menu-item"
                                      href={board.board_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      Open official board ↗
                                    </a>
                                  </DropdownMenuItem>
                                </>
                              ),
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState
                title={
                  resource.data.summary.total
                    ? "No boards match your filters"
                    : "No ATS boards configured"
                }
                description={
                  resource.data.summary.total
                    ? "Try a different provider, connection status or search."
                    : "Add an official ATS board (Greenhouse, Lever, Ashby, Workable, Teamtailor, SmartRecruiters, Recruitee or BambooHR), then test, preview, normalize and import published jobs."
                }
              />
            )}
            <nav className="cmp-pagination" aria-label="ATS board pagination">
              <p>
                {resource.data.total
                  ? `${((resource.data.page - 1) * resource.data.page_size + 1).toLocaleString()}–${Math.min(resource.data.page * resource.data.page_size, resource.data.total).toLocaleString()} of ${resource.data.total.toLocaleString()} matching boards`
                  : "0 matching boards"}
              </p>
              <div>
                <Label className="adm-table-meta">
                  Per page
                  <SelectField
                    aria-label="Per page"
                    value={query.get("page_size") ?? "25"}
                    onValueChange={(value) => {
                      const next = new URLSearchParams(query);
                      next.delete("company_id");
                      next.set("page_size", value);
                      next.delete("page");
                      apply(next);
                    }}
                  >
                    {[10, 25, 50, 100].map((size) => (
                      <SelectOption key={size} value={size}>
                        {size}
                      </SelectOption>
                    ))}
                  </SelectField>
                </Label>
                <Button
                  variant="outline"
                  disabled={resource.data.page <= 1}
                  onClick={() => {
                    const next = new URLSearchParams(query);
                    next.delete("company_id");
                    next.set("page", String(resource.data!.page - 1));
                    apply(next);
                  }}
                >
                  Previous
                </Button>
                <span>
                  Page {resource.data.page} of {resource.data.pages}
                </span>
                <Button
                  variant="outline"
                  disabled={resource.data.page >= resource.data.pages}
                  onClick={() => {
                    const next = new URLSearchParams(query);
                    next.delete("company_id");
                    next.set("page", String(resource.data!.page + 1));
                    apply(next);
                  }}
                >
                  Next
                </Button>
              </div>
            </nav>
          </SectionCard>
        )
      )}
      {extraction.dialog}
      {syncBoard && (
        <div>
          <Button variant="outline" onClick={() => setSyncBoard(null)}>
            Close synchronization settings
          </Button>
          <BoardSyncSettings id={syncBoard.id} />
        </div>
      )}
      {ingestion.dialog}
      {busy && <p role="status">Completing ATS request…</p>}
      {form && (
        <BoardFormDialog
          board={form === "new" ? undefined : form}
          company={company}
          onClose={() => setForm(null)}
          onSaved={(board) => {
            setForm(null);
            setNotice(
              `${board.board_name} saved${board.connection_status === "untested" ? " as an untested draft" : ""}.`,
            );
            resource.reload();
          }}
        />
      )}
      {view && <BoardViewDialog board={view} onClose={() => setView(null)} />}
      <BoardEnabledDialog
        board={selected}
        busy={!!busy}
        error={error}
        onCancel={() => {
          setSelected(null);
          setError("");
        }}
        onConfirm={() => void toggle()}
      />
    </div>
  );
}
