import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { CloseIcon, ExpandIcon } from "@/components/ui/icons";
import { Link } from "react-router-dom";

import { Input } from "../../components/ui/input";
import {
  apiEndpoint,
  detectBoard,
  detectCareerSite,
  isCustomProvider,
  providers,
  validateBoard,
  boardStatusLabels,
  type ApiRegion,
  type BoardInput,
  type CompanyBoard,
  type ConnectionResult,
  type Detection,
  type Provider,
} from "../../shared/ats";
import type { CompanyList } from "../../shared/companies";
import { ApiError, companyRequest, useCompanyResource } from "../companies/api";
import { ErrorState, StatusBadge } from "../components/Page";
import {
  cleanJsonApiDraft,
  emptyJsonApiDraft,
  JsonApiSettings,
  type JsonApiDraft,
} from "./JsonApiSettings";
import {
  cleanHtmlPageDraft,
  emptyHtmlPageDraft,
  HtmlPageSettings,
  type HtmlPageDraft,
} from "./HtmlPageSettings";
function restoreBoardFocus(board?: CompanyBoard, view = false) {
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(".ats-workspace button"),
  );
  const target = board
    ? buttons.find((button) =>
        view
          ? button.textContent?.trim() === board.board_name
          : button.getAttribute("aria-label") ===
            `Actions for ${board.board_name}`,
      )
    : undefined;
  (
    target ??
    buttons.find((button) => button.textContent?.trim() === "Add ATS Board")
  )?.focus();
}

export function ConnectionResultPanel({
  result,
}: {
  result: ConnectionResult;
}) {
  return (
    <div className="ats-test-result" role="status">
      <StatusBadge tone={result.status === "connected" ? "success" : "neutral"}>
        {result.status === "connected"
          ? "Connection successful"
          : "Connection failed"}
      </StatusBadge>
      <h3>
        {providers[result.provider].label} · {result.board_identifier}
      </h3>
      {result.error_message && (
        <p>
          {result.error_message} ({result.error_code})
        </p>
      )}
      <dl>
        <div>
          <dt>HTTP status</dt>
          <dd>{result.http_status ?? "No response"}</dd>
        </div>
        <div>
          <dt>
            {result.provider === "lever"
              ? "Jobs in sample page"
              : "Jobs returned"}
          </dt>
          <dd>{result.job_count ?? "Unavailable"}</dd>
        </div>
        <div>
          <dt>Response time</dt>
          <dd>{result.response_time_ms.toLocaleString()} ms</dd>
        </div>
        <div>
          <dt>Tested</dt>
          <dd>{new Date(result.tested_at).toLocaleString()}</dd>
        </div>
      </dl>
      {result.preview && result.preview.length > 0 && (
        <>
          <h4>First jobs as mapped</h4>
          <ul className="ats-preview-list">
            {result.preview.map((job) => (
              <li key={job.id}>
                <strong>{job.title}</strong> · {job.location ?? "No location"}
                {" · "}
                {job.posted_at
                  ? new Date(job.posted_at).toLocaleDateString()
                  : "No posting date"}
                <br />
                <small>
                  ID {job.id}
                  {job.url ? " · " + job.url : " · No job URL"}
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>Connection tests do not import jobs or perform synchronization.</p>
    </div>
  );
}
function CompanyPicker({ onSelect }: { onSelect: (id: string) => void }) {
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState("");
  const resource = useCompanyResource<CompanyList>(
    `/api/admin/companies?page_size=10&q=${encodeURIComponent(query)}`,
  );
  return (
    <div className="ats-company-picker">
      <Label htmlFor="board-company-search">Find an existing company</Label>
      <div className="cmp-actions">
        <Input
          id="board-company-search"
          value={search}
          maxLength={200}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Company name or domain"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => setQuery(search.trim())}
        >
          Find companies
        </Button>
      </div>
      <Label htmlFor="board-company">Company *</Label>
      <SelectField
        id="board-company"
        required
        defaultValue=""
        onValueChange={(value) => onSelect(value)}
      >
        <SelectOption value="">Select a company</SelectOption>
        {resource.data?.items.map((company) => (
          <SelectOption key={company.id} value={company.id}>
            {company.name} ({company.website_domain})
          </SelectOption>
        ))}
      </SelectField>
      <p className="cmp-help">
        Showing up to 10 matching companies. Refine the search to find another
        company.
      </p>
      {resource.error && (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
    </div>
  );
}
export function BoardForm({
  board,
  company,
  onSaved,
  onCancel,
}: {
  board?: CompanyBoard;
  company?: { id: string; name: string };
  onSaved: (board: CompanyBoard) => void;
  onCancel: () => void;
}) {
  const initial: BoardInput = {
    company_id: board?.company_id ?? company?.id ?? "",
    board_name: board?.board_name ?? "",
    provider: board?.provider ?? "greenhouse",
    board_identifier: board?.board_identifier ?? "",
    api_region: board?.api_region ?? "global",
    board_url: board?.board_url ?? "",
    is_enabled: board?.is_enabled ?? true,
    ...(board?.source_config ? { source_config: board.source_config } : {}),
  };
  const [values, setValues] = useState(initial),
    [pageUrl, setPageUrl] = useState(initial.board_url),
    [choices, setChoices] = useState<
      Extract<Detection, { status: "supported" }>[]
    >([]),
    [explicitProvider, setExplicitProvider] = useState(
      board?.provider === "successfactors_site",
    ),
    [detection, setDetection] = useState<Detection | null>(null),
    [result, setResult] = useState<ConnectionResult | null>(null),
    [receipt, setReceipt] = useState<string | undefined>(),
    [inspecting, setInspecting] = useState(false),
    [busy, setBusy] = useState<"test" | "save" | null>(null),
    [error, setError] = useState<ApiError | Error | null>(null),
    // JSON API settings as typed; values.source_config holds the cleaned copy.
    [jsonDraft, setJsonDraft] = useState<JsonApiDraft>(
      board?.provider === "json_api"
        ? (board.source_config as unknown as JsonApiDraft)
        : emptyJsonApiDraft,
    ),
    [htmlDraft, setHtmlDraft] = useState<HtmlPageDraft>(
      board?.provider === "html_page"
        ? (board.source_config as unknown as HtmlPageDraft)
        : emptyHtmlPageDraft,
    ),
    // Remounts the JSON API section when a preset fills it in.
    [jsonKey, setJsonKey] = useState(0);
  const form = useRef<HTMLFormElement>(null),
    inFlight = useRef(false),
    saved = useRef(false);
  const dirty = JSON.stringify(initial) !== JSON.stringify(values);
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      if (!saved.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty]);
  const update = (changes: Partial<BoardInput>, connection = false) => {
    setValues((current) => ({ ...current, ...changes }));
    setError(null);
    if (connection) {
      setResult(null);
      setReceipt(undefined);
      setDetection(null);
    }
  };
  let endpoint = "";
  try {
    endpoint = apiEndpoint(values);
  } catch {
    /* Show endpoint only after valid manual input or detection. */
  }
  function accept(hit: Extract<Detection, { status: "supported" }>) {
    update(
      { source_config: undefined, ...hit.config, board_url: hit.board_url },
      true,
    );
    if (hit.config.source_config) {
      setJsonDraft(hit.config.source_config as JsonApiDraft);
      setJsonKey((key) => key + 1);
    }
    setChoices([]);
    setDetection(hit);
  }
  // SAP Career Site: the domain is the whole setup.
  function changeCareerSite(raw: string) {
    const site = detectCareerSite(raw);
    if (site.status === "supported") accept(site);
    else {
      update(
        {
          provider: "successfactors_site",
          api_region: "global",
          board_url: raw,
          board_identifier: "",
          source_config: undefined,
        },
        true,
      );
      setDetection(raw.trim() ? site : null);
    }
  }
  function changePage(raw: string) {
    setInspecting(false);
    setPageUrl(raw);
    setChoices([]);
    if (explicitProvider && values.provider === "successfactors_site") {
      changeCareerSite(raw);
      return;
    }
    const hit = detectBoard(raw);
    if (
      hit.status === "supported" &&
      (!explicitProvider || hit.config.provider === values.provider)
    )
      accept(hit);
    else if (isCustomProvider(values.provider) && hit.status !== "supported")
      // Any public careers page can front a custom board; the settings stay.
      update({ board_url: raw }, true);
    else {
      update(
        { board_url: raw, board_identifier: "", api_region: "global" },
        true,
      );
      if (hit.status === "supported")
        setError(
          new Error(
            "This URL belongs to " +
              providers[hit.config.provider].label +
              ". Select that provider or change the URL.",
          ),
        );
    }
  }
  const {
    company_id: companyId,
    provider,
    board_identifier: identifier,
  } = values;
  useEffect(() => {
    if (
      !companyId ||
      identifier ||
      provider === "successfactors_site" ||
      detectBoard(pageUrl).status !== "unsupported"
    )
      return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setInspecting(true);
      try {
        const inspected = await companyRequest<{
          boards: Extract<Detection, { status: "supported" }>[];
          format: string;
          jobPosting: boolean;
        }>("/api/admin/ats/discover", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company_id: companyId,
            url: pageUrl,
            provider,
          }),
        });
        if (controller.signal.aborted) return;
        if (inspected.boards.length === 1) {
          const hit = inspected.boards[0];
          setValues((previous) => ({
            ...previous,
            ...hit.config,
            board_url: hit.board_url,
          }));
          setDetection(hit);
        } else if (inspected.boards.length) setChoices(inspected.boards);
        else
          setDetection({
            status: "unsupported",
            message:
              "Inspected " +
              inspected.format +
              (inspected.jobPosting ? " with JobPosting data" : "") +
              ". No " +
              providers[provider].label +
              " board link found. Paste a hosted board URL or use manual setup.",
          });
      } catch (error) {
        if (!controller.signal.aborted) setError(error as Error);
      } finally {
        if (!controller.signal.aborted) setInspecting(false);
      }
    }, 750);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [companyId, provider, pageUrl, identifier]);
  async function test() {
    if (inFlight.current) return;
    setError(null);
    try {
      apiEndpoint(values);
    } catch (error) {
      setError(error as Error);
      return;
    }
    inFlight.current = true;
    setBusy("test");
    try {
      const response = await companyRequest<{
        result: ConnectionResult;
        verification_receipt: string;
      }>("/api/admin/ats/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: values.provider,
          board_identifier: values.board_identifier,
          api_region: values.api_region,
          ...(isCustomProvider(values.provider)
            ? { source_config: values.source_config }
            : {}),
        }),
      });
      setResult(response.result);
      setReceipt(response.verification_receipt);
    } catch (error) {
      setError(error as Error);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    setError(null);
    try {
      const parsed = validateBoard({
        ...values,
        board_name:
          values.board_name.trim() ||
          providers[values.provider].label + " · " + values.board_identifier,
      });
      const { company_id, ...changes } = parsed.data;
      void company_id;
      if (
        board &&
        board.is_enabled &&
        !values.is_enabled &&
        !window.confirm(
          "Disable this ATS board? The configuration and company will be preserved.",
        )
      )
        return;
      inFlight.current = true;
      setBusy("save");
      const updated = await companyRequest<CompanyBoard>(
        `/api/admin/boards${board ? `/${board.id}` : ""}`,
        {
          method: board ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            board
              ? { ...changes, expected_version: board.version }
              : {
                  ...parsed.data,
                  ...(receipt ? { verification_receipt: receipt } : {}),
                },
          ),
        },
      );
      saved.current = true;
      onSaved(updated);
    } catch (error) {
      setError(error as Error);
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[role="alert"]')?.focus(),
      );
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }
  const close = () => {
    if (
      !busy &&
      (!dirty || window.confirm("Discard your unsaved ATS configuration?"))
    )
      onCancel();
  };
  return (
    <form className="ats-board-form" ref={form} onSubmit={save} noValidate>
      <fieldset disabled={!!busy}>
        {company || board ? (
          <p className="ats-company-context">
            Company: <strong>{company?.name ?? board?.company_name}</strong>
          </p>
        ) : (
          <CompanyPicker
            onSelect={(company_id) => {
              setChoices([]);
              update({ company_id, board_identifier: "", board_url: "" }, true);
              setPageUrl("");
              setInspecting(false);
            }}
          />
        )}
        <div className="cmp-form-grid">
          <div className="cmp-field cmp-field-wide">
            <Label htmlFor="board-url">
              {values.provider === "successfactors_site"
                ? "Careers domain"
                : "Career page URL"}
            </Label>
            <Input
              id="board-url"
              type="url"
              value={pageUrl}
              maxLength={2048}
              onChange={(event) => changePage(event.target.value)}
              placeholder={
                values.provider === "successfactors_site"
                  ? "careers.company.com"
                  : "https://job-boards.greenhouse.io/company"
              }
            />
            <div className="cmp-actions">
              {inspecting && !endpoint && (
                <p role="status">Inspecting career page…</p>
              )}
              {choices.map((hit) => (
                <Button
                  key={hit.api_url}
                  variant="outline"
                  type="button"
                  onClick={() => accept(hit)}
                >
                  {hit.config.board_identifier}
                </Button>
              ))}
            </div>
            {detection && (
              <p className="cmp-help" role="status">
                {detection.status === "supported"
                  ? `Detected ${providers[detection.config.provider].label} · ${detection.config.board_identifier} · ${detection.config.api_region}`
                  : detection.message}
              </p>
            )}
          </div>
          <div className="cmp-field">
            <Label htmlFor="board-provider">ATS provider *</Label>
            <SelectField
              id="board-provider"
              value={values.provider}
              onValueChange={(value) => {
                const provider = value as Provider;
                setExplicitProvider(true);
                setChoices([]);
                if (provider === "successfactors_site") {
                  changeCareerSite(pageUrl);
                  return;
                }
                const hit = detectBoard(pageUrl);
                if (
                  hit.status === "supported" &&
                  hit.config.provider === provider
                )
                  accept(hit);
                else
                  update(
                    {
                      provider,
                      api_region: "global",
                      board_url: pageUrl,
                      board_identifier: "",
                      source_config:
                        provider === "json_api"
                          ? cleanJsonApiDraft(jsonDraft)
                          : provider === "html_page"
                            ? cleanHtmlPageDraft(htmlDraft)
                            : undefined,
                    },
                    true,
                  );
              }}
            >
              {Object.values(providers).map((provider) => (
                <SelectOption key={provider.id} value={provider.id}>
                  {provider.label}
                </SelectOption>
              ))}
            </SelectField>
          </div>
          {values.provider === "json_api" && (
            <JsonApiSettings
              key={jsonKey}
              value={jsonDraft}
              onChange={(draft) => {
                setJsonDraft(draft);
                update({ source_config: cleanJsonApiDraft(draft) }, true);
              }}
            />
          )}
          {values.provider === "html_page" && (
            <HtmlPageSettings
              value={htmlDraft}
              onChange={(draft) => {
                setHtmlDraft(draft);
                update({ source_config: cleanHtmlPageDraft(draft) }, true);
              }}
              onUseAts={(boardUrl) => {
                const hit = detectBoard(boardUrl);
                if (hit.status === "supported") {
                  setExplicitProvider(false);
                  setPageUrl(boardUrl);
                  accept(hit);
                }
              }}
            />
          )}
          <Collapsible className="cmp-field-wide" defaultOpen={!!board}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="outline" className="mb-3 gap-2">
                Manual setup and endpoint
                <ExpandIcon />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="cmp-form-grid">
              <div className="cmp-field cmp-field-wide">
                <Label htmlFor="board-name">Board name</Label>
                <Input
                  id="board-name"
                  value={values.board_name}
                  maxLength={200}
                  onChange={(event) =>
                    update({ board_name: event.target.value })
                  }
                />
              </div>
              <div className="cmp-field">
                <Label htmlFor="board-identifier">Board identifier *</Label>
                <Input
                  id="board-identifier"
                  value={values.board_identifier}
                  maxLength={128}
                  required
                  onChange={(event) => {
                    setPageUrl("");
                    setChoices([]);
                    update(
                      { board_identifier: event.target.value, board_url: "" },
                      true,
                    );
                  }}
                />
              </div>
              <div className="cmp-field">
                <Label htmlFor="board-region">API region</Label>
                <SelectField
                  id="board-region"
                  value={values.api_region}
                  onValueChange={(value) => {
                    setPageUrl("");
                    setChoices([]);
                    update(
                      { api_region: value as ApiRegion, board_url: "" },
                      true,
                    );
                  }}
                >
                  {providers[values.provider].regions.map((region) => (
                    <SelectOption key={region} value={region}>
                      {region === "global" ? "Global" : region.toUpperCase()}
                    </SelectOption>
                  ))}
                </SelectField>
              </div>
              <div className="cmp-field">
                <Label className="ats-checkbox">
                  <Checkbox
                    checked={values.is_enabled}
                    onCheckedChange={(checked) =>
                      update({ is_enabled: checked === true })
                    }
                  />
                  Enable this board
                </Label>
                <p className="cmp-help">
                  Enabled status does not imply a verified connection or active
                  synchronization.
                </p>
              </div>
              <div className="cmp-field cmp-field-wide">
                <Label htmlFor="board-endpoint">Generated API endpoint</Label>
                <Input
                  id="board-endpoint"
                  readOnly
                  value={endpoint}
                  placeholder="Provide a valid identifier to generate the endpoint"
                />
                <p className="cmp-help">
                  Imports use the verified provider endpoint.
                </p>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </fieldset>
      {error && (
        <div className="cmp-form-error" role="alert" tabIndex={-1}>
          {error.message}
          {error instanceof ApiError && error.board && (
            <p>
              <Link
                className="adm-text-link"
                to={`/admin/companies/${error.board.company_id}?tab=ats`}
              >
                Review existing board at {error.board.company_name}
              </Link>
            </p>
          )}
        </div>
      )}
      {result && <ConnectionResultPanel result={result} />}
      {board && (
        <p className="cmp-help">
          Changing the provider, region or identifier saves the board as not
          verified. Run a new test on the saved configuration to verify it.
        </p>
      )}
      <div className="ats-form-footer">
        <Button
          type="button"
          variant="outline"
          disabled={!!busy || !endpoint}
          onClick={test}
        >
          {busy === "test" ? "Testing connection…" : "Test Connection"}
        </Button>
        <div className="cmp-actions">
          <Button
            type="button"
            variant="outline"
            disabled={!!busy}
            onClick={close}
            data-action="cancel-board"
          >
            Cancel
          </Button>
          {receipt && !board && (
            <Button
              type="button"
              variant="outline"
              disabled={!!busy}
              onClick={() => {
                setReceipt(undefined);
                setResult(null);
              }}
            >
              Clear test result
            </Button>
          )}
          <Button type="submit" disabled={!!busy}>
            {busy === "save"
              ? "Saving…"
              : board
                ? "Save Changes"
                : result
                  ? "Save ATS Board"
                  : "Save as Not Verified"}
          </Button>
        </div>
      </div>
    </form>
  );
}
export function BoardFormDialog({
  board,
  company,
  onSaved,
  onClose,
}: {
  board?: CompanyBoard;
  company?: { id: string; name: string };
  onSaved: (board: CompanyBoard) => void;
  onClose: () => void;
}) {
  const content = useRef<HTMLDivElement>(null);
  // Escape follows the same dirty/busy checks as the form's Cancel action.
  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        overlayClassName="adm-theme cmp-dialog-overlay"
        ref={content}
        className="adm-theme cmp-dialog ats-form-dialog"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreBoardFocus(board);
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          content.current
            ?.querySelector<HTMLButtonElement>('[data-action="cancel-board"]')
            ?.click();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogTitle>{board ? "Edit ATS board" : "Add ATS Board"}</DialogTitle>
        <DialogDescription>
          Configure an official public job board. No private ATS credentials are
          required.
        </DialogDescription>
        <BoardForm
          board={board}
          company={company}
          onSaved={onSaved}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
export function BoardViewDialog({
  board,
  onClose,
}: {
  board: CompanyBoard;
  onClose: () => void;
}) {
  const facts = [
    ["Stored jobs", board.stored_job_count ?? 0],
    ["Latest import", board.last_ingestion?.status ?? "Never imported"],
    [
      "Import results",
      board.last_ingestion
        ? `${board.last_ingestion.new_jobs} new · ${board.last_ingestion.updated_jobs} updated · ${board.last_ingestion.unchanged_jobs} unchanged`
        : "Unavailable",
    ],
    ["Provider", providers[board.provider].label],
    ["Board identifier", board.board_identifier],
    ["API region", board.api_region],
    ["Enabled", board.is_enabled ? "Yes" : "No"],
    ["Status", boardStatusLabels[board.status] ?? "Not verified"],
    [
      "Latest test",
      board.connection_status === "connected"
        ? "Passed"
        : board.connection_status === "failed"
          ? "Failed"
          : "Not run",
    ],
    [
      "Last test",
      board.last_tested_at
        ? new Date(board.last_tested_at).toLocaleString()
        : "Not tested",
    ],
    [
      "Last successful test",
      board.last_successful_test_at
        ? new Date(board.last_successful_test_at).toLocaleString()
        : "None",
    ],
    [
      board.provider === "lever"
        ? "Jobs returned by last test"
        : "Jobs in last successful test",
      board.last_test_job_count ?? "Unavailable",
    ],
    ["HTTP status", board.last_http_status ?? "Unavailable"],
    [
      "Response time",
      board.last_response_time_ms === null
        ? "Unavailable"
        : `${board.last_response_time_ms} ms`,
    ],
    ["API endpoint", board.api_url],
    ["Error code", board.last_error_code ?? "None"],
    ["Error message", board.last_error_message ?? "None"],
  ];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="adm-theme cmp-dialog-overlay"
        className="adm-theme cmp-dialog ats-view-dialog"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreBoardFocus(board, true);
        }}
      >
        <DialogTitle>{board.board_name}</DialogTitle>
        <DialogDescription>
          {board.company_name} · Configuration and latest connection result.
        </DialogDescription>
        <DialogClose asChild>
          <Button
            variant="ghost"
            type="button"
            className="ats-dialog-close cmp-icon-button"
            aria-label="Close board configuration"
          >
            <CloseIcon />
          </Button>
        </DialogClose>
        <dl className="cmp-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="cmp-help">
          Test counts are returned records, not jobs stored in the platform. An
          inactive company is ineligible for future synchronization.
        </p>
      </DialogContent>
    </Dialog>
  );
}
