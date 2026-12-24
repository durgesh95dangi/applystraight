import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchField } from "@/components/ui/search-field";
import { FilterDrawer } from "../components/FilterDrawer";
import { RecordDetails } from "../components/RecordDetails";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import {
  employmentTypes,
  ruleCategories,
  seniorities,
  type NormalizationBatch,
  type NormalizationConfiguration,
  type NormalizationRule,
  type RuleCategory,
  type RuleSnapshot,
} from "../../shared/normalization";
import { companyRequest, useCompanyResource } from "../companies/api";
import {
  AdminPageHeader,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
} from "../components/Page";
import { StatCard } from "../Dashboard";
import { SlidersHorizontal } from "lucide-react";
import NormalizedPreview from "./NormalizedPreview";
import { useNormalizationReview, saveNormalizationReview } from "./review";
import "./normalization.css";
const base = "/api/admin/normalization";
const send = <T,>(path: string, data: unknown, method = "POST") =>
  companyRequest<T>(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
function RuleEditor({
  snapshot,
  changed,
  section = "all",
  pattern = "",
}: {
  snapshot: RuleSnapshot;
  changed: () => void;
  section?: "all" | "location" | "employment";
  pattern?: string;
}) {
  const [selected, setSelected] = useState<NormalizationRule | null>(null),
    [category, setCategory] = useState<RuleCategory>(
      section === "location"
        ? "city_alias"
        : section === "employment"
          ? "employment"
          : "role",
    ),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const choices =
    section === "location"
      ? ruleCategories.filter((c) =>
          ["city_alias", "country_alias", "region_alias"].includes(c),
        )
      : section === "employment"
        ? ruleCategories.filter((c) =>
            [
              "employment",
              "contract",
              "seniority",
              "workplace",
              "remote_eligibility",
            ].includes(c),
          )
        : ruleCategories;
  const rows = snapshot.rules.filter(
    (rule) =>
      choices.includes(rule.category) &&
      (!filter || rule.category === filter) &&
      (!search ||
        [rule.name, rule.input_pattern]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase())),
  );
  function make(form: HTMLFormElement): NormalizationRule {
    const data = Object.fromEntries(new FormData(form)),
      output: Record<string, unknown> =
        category === "city_alias"
          ? {
              city: String(data.output_value),
              state_or_region: String(data.state_or_region || "") || null,
              country_code: String(data.country_code).toUpperCase(),
            }
          : { value: String(data.output_value) };
    if (category === "remote_eligibility") {
      output.countries = String(data.countries ?? "")
        .split(",")
        .map((v) => v.trim().toUpperCase())
        .filter(Boolean);
      output.regions = String(data.regions ?? "")
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
    }
    if (category === "role" && data.department)
      output.department = String(data.department);
    return {
      id: selected?.id ?? "draft-rule",
      name: String(data.name),
      category,
      match_type: data.match_type as NormalizationRule["match_type"],
      input_pattern: String(data.input_pattern),
      normalized_output: output,
      priority: Number(data.priority),
      is_enabled: data.is_enabled === "true",
      description: String(data.description || "") || null,
    };
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { id, ...rule } = make(event.currentTarget);
      await send(
        `/rules${selected ? "/" + id : ""}`,
        { ...rule, expected_version: snapshot.version },
        selected ? "PATCH" : "POST",
      );
      setMessage("Rule saved. Configuration version advanced.");
      setSelected(null);
      changed();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function testRule(form: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const rule = make(form),
        input = new FormData(form).get("test_input");
      const result = await send<{ matched: boolean }>("/rules/test", {
        rule,
        input,
        expected_version: snapshot.version,
      });
      setMessage(
        result.matched
          ? "Rule matched the sample input."
          : "Rule did not match the sample input.",
      );
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const output = selected?.normalized_output;
  const values =
    category === "role"
      ? snapshot.roles.map((r) => [r.id, r.name])
      : category === "seniority"
        ? seniorities.map((v) => [v, v])
        : category === "employment"
          ? employmentTypes.map((v) => [v, v])
          : category === "contract"
            ? ["permanent", "fixed_term", "independent", "unknown"].map((v) => [
                v,
                v,
              ])
            : category === "workplace"
              ? ["remote", "hybrid", "onsite", "unknown"].map((v) => [v, v])
              : category === "remote_eligibility"
                ? [
                    "worldwide",
                    "country_restricted",
                    "region_restricted",
                    "location_restricted",
                    "unknown",
                  ].map((v) => [v, v])
                : null;
  return (
    <SectionCard title="Normalization rules">
      <div className="adm-list-toolbar">
        <SearchField
          label="Search rules"
          placeholder="Search rules"
          value={search}
          onValueChange={setSearch}
          className="min-w-0 flex-1"
        />
        <FilterDrawer
          title="Filter rules"
          params={new URLSearchParams(filter ? { category: filter } : {})}
          count={filter ? 1 : 0}
          onApply={(form) => setFilter(String(form.get("category") ?? ""))}
        >
          {(values) => (
            <Label>
              Filter rule category
              <SelectField
                aria-label="Filter rule category"
                name="category"
                defaultValue={values.get("category") ?? ""}
              >
                <SelectOption value="">All categories</SelectOption>
                {choices.map((c) => (
                  <SelectOption key={c}>{c}</SelectOption>
                ))}
              </SelectField>
            </Label>
          )}
        </FilterDrawer>
      </div>
      <p>
        {rows.length} matching rules. Showing up to 100; refine search for
        others. Higher priority wins; ambiguous equal-priority outputs are left
        unresolved.
      </p>
      <div className="norm-config-list cmp-table-scroll">
        <Table containerClassName="contents" className="cmp-table">
          <TableHeader>
            <TableRow>
              {[
                "Rule",
                "Category",
                "Match type",
                "Priority",
                "Status",
                "Action",
              ].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, 100).map((rule) => (
              <TableRow key={rule.id}>
                <TableCell>{rule.name}</TableCell>
                <TableCell>{rule.category}</TableCell>
                <TableCell>{rule.match_type}</TableCell>
                <TableCell>{rule.priority}</TableCell>
                <TableCell>
                  {rule.is_enabled ? "Enabled" : "Disabled"}
                </TableCell>
                <TableCell>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={"Edit rule " + rule.name}
                    onClick={() => {
                      setSelected(rule);
                      setCategory(rule.category);
                      setMessage("");
                    }}
                  >
                    Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <h3>{selected ? "Edit rule" : "Create normalization rule"}</h3>
      <form
        className="norm-form"
        key={(selected?.id ?? "new") + category}
        onSubmit={save}
      >
        <Label>
          Rule name
          <Input
            name="name"
            required
            maxLength={160}
            defaultValue={selected?.name ?? ""}
          />
        </Label>
        <Label>
          Rule category
          <SelectField
            name="category"
            aria-label="Rule category"
            value={category}
            onValueChange={(value) => {
              setCategory(value as RuleCategory);
              setSelected(null);
            }}
          >
            {choices.map((c) => (
              <SelectOption key={c}>{c}</SelectOption>
            ))}
          </SelectField>
        </Label>
        <Label>
          Match type
          <SelectField
            name="match_type"
            aria-label="Match type"
            defaultValue={selected?.match_type ?? "phrase"}
          >
            {["exact", "phrase", "word", "regex"].map((v) => (
              <SelectOption key={v}>{v}</SelectOption>
            ))}
          </SelectField>
        </Label>
        <Label>
          Input pattern
          <Input
            name="input_pattern"
            required
            maxLength={200}
            defaultValue={selected?.input_pattern ?? pattern}
          />
        </Label>
        <Label>
          Normalized output
          {values ? (
            <SelectField
              name="output_value"
              aria-label="Normalized output"
              defaultValue={String(output?.value ?? values[0][0])}
            >
              {values.map(([value, label]) => (
                <SelectOption key={value} value={value}>
                  {label}
                </SelectOption>
              ))}
            </SelectField>
          ) : (
            <Input
              name="output_value"
              required
              maxLength={160}
              defaultValue={String(output?.value ?? output?.city ?? "")}
            />
          )}
        </Label>
        {category === "city_alias" && (
          <>
            <Label>
              State or region
              <Input
                name="state_or_region"
                maxLength={120}
                defaultValue={String(output?.state_or_region ?? "")}
              />
            </Label>
            <Label>
              ISO country code
              <Input
                name="country_code"
                required
                maxLength={2}
                defaultValue={String(output?.country_code ?? "")}
              />
            </Label>
          </>
        )}
        {category === "remote_eligibility" && (
          <>
            <Label>
              Eligible country codes, comma separated
              <Input
                name="countries"
                defaultValue={((output?.countries as string[]) ?? []).join(
                  ", ",
                )}
              />
            </Label>
            <Label>
              Eligible regions, comma separated
              <Input
                name="regions"
                defaultValue={((output?.regions as string[]) ?? []).join(", ")}
              />
            </Label>
          </>
        )}
        {category === "role" && (
          <Label>
            Supporting department (optional)
            <Input
              name="department"
              maxLength={160}
              defaultValue={String(output?.department ?? "")}
            />
          </Label>
        )}
        <Label>
          Priority
          <Input
            name="priority"
            type="number"
            min={0}
            max={10000}
            required
            defaultValue={selected?.priority ?? 200}
          />
        </Label>
        <Label>
          Rule status
          <SelectField
            name="is_enabled"
            aria-label="Rule status"
            defaultValue={String(selected?.is_enabled ?? true)}
          >
            <SelectOption value="true">Enabled</SelectOption>
            <SelectOption value="false">Disabled</SelectOption>
          </SelectField>
        </Label>
        <Label>
          Description
          <Input
            name="description"
            maxLength={2000}
            defaultValue={selected?.description ?? ""}
          />
        </Label>
        <Label className="norm-wide">
          Test input
          <Input name="test_input" maxLength={4000} defaultValue={pattern} />
        </Label>
        <p className="norm-wide">
          Regex rules use restricted RE2 syntax. No lookarounds, backreferences,
          nested repetitions or code execution. Role aliases are role rules;
          they remain editable here.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={(event) => void testRule(event.currentTarget.form!)}
        >
          Test rule
        </Button>
        <Button disabled={busy}>{busy ? "Working…" : "Save rule"}</Button>
        {selected && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setSelected(null)}
          >
            Cancel edit
          </Button>
        )}
      </form>
      {message && (
        <p className="norm-status" role="status">
          {message}
        </p>
      )}
    </SectionCard>
  );
}
function Playground() {
  const [result, setResult] = useState<NormalizationBatch | null>(null),
    [original, setOriginal] = useState<unknown>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const input = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const next = await send<NormalizationBatch>("/playground", { input });
      setOriginal(input);
      setResult(next);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard title="Normalization Playground">
      <p>
        Test the real engine. Samples have no production source identity and are
        never saved as jobs.
      </p>
      <form className="norm-form" onSubmit={run}>
        {[
          ["Original job title", "title"],
          ["Raw location", "location_raw"],
          ["Department", "department"],
          ["Employment type", "employment_type_raw"],
          ["Workplace type", "workplace_type_raw"],
          ["Salary information", "salary_raw"],
          ["Source publication timestamp", "source_published_at"],
          ["Source update timestamp", "source_updated_at"],
          ["Source job URL", "source_job_url"],
          ["Application URL", "apply_url"],
        ].map(([label, name]) => (
          <Label key={name}>
            {label}
            <Input
              name={name}
              required={name === "title"}
              maxLength={name === "title" ? 400 : 2048}
            />
          </Label>
        ))}
        <Label className="norm-wide">
          Job description
          <Textarea name="description_html" maxLength={60000} />
        </Label>
        <Button disabled={busy}>
          {busy ? "Normalizing…" : "Run Normalization"}
        </Button>
      </form>
      {message && <p role="alert">{message}</p>}
      {result && (
        <>
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="h-auto justify-start px-0 text-left whitespace-normal"
              >
                Original playground input
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <pre className="norm-source">
                {JSON.stringify(original, null, 2)}
              </pre>
            </CollapsibleContent>
          </Collapsible>
          <NormalizedPreview
            key={result.jobs[0].normalized_at}
            batch={result}
          />
        </>
      )}
    </SectionCard>
  );
}
export default function NormalizationPage() {
  const [params, setParams] = useSearchParams(),
    resource = useCompanyResource<NormalizationConfiguration>(
      base + "/configuration",
    ),
    review = useNormalizationReview(),
    [reviewMessage, setReviewMessage] = useState(""),
    [reviewBusy, setReviewBusy] = useState(false),
    [notice, setNotice] = useState("");
  const refresh = () => {
    setNotice("Configuration saved with a new version.");
    resource.reload();
  };
  const tabs = [
      ["overview", "Overview"],
      ["location", "Location Rules"],
      ["employment", "Employment and Workplace Rules"],
      ["rules", "Rule Management"],
      ["playground", "Normalization Playground"],
      ["review", "Unclassified Review"],
    ],
    tab = tabs.some(([key]) => key === params.get("tab"))
      ? params.get("tab")!
      : "overview";
  async function rerun() {
    if (!review.previewId) return;
    setReviewBusy(true);
    setReviewMessage("");
    try {
      saveNormalizationReview(
        await send<NormalizationBatch>("/extractions/" + review.previewId, {}),
        review.previewId,
      );
    } catch (error) {
      setReviewMessage((error as Error).message);
    } finally {
      setReviewBusy(false);
    }
  }
  return (
    <>
      <AdminPageHeader
        title="Normalization"
        description="Consistent job data from deterministic, versioned rules. Original source values remain intact."
      />
      <Tabs value={tab} onValueChange={(value) => setParams({ tab: value })}>
        <TabsList
          variant="line"
          className="norm-tabs"
          aria-label="Normalization workspaces"
        >
          {tabs.map(([key, label]) => (
            <TabsTrigger
              value={key}
              key={key}
              id={"norm-tab-" + key}
              aria-controls="norm-panel"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {notice && (
          <p className="norm-status" role="status">
            {notice}
          </p>
        )}
        {resource.loading ? (
          <LoadingSkeleton />
        ) : resource.error ? (
          <ErrorState
            title="Normalization configuration unavailable"
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : (
          resource.data && (
            <TabsContent
              value={tab}
              id="norm-panel"
              aria-labelledby={"norm-tab-" + tab}
            >
              {tab === "overview" && (
                <>
                  <SectionCard title="Roles and categories">
                    <p>
                      A job’s role and category come from Job Intelligence. Add,
                      edit or merge roles there; Normalization handles titles,
                      locations, employment, workplace and pay.
                    </p>
                    <Button asChild variant="outline">
                      <Link to="/admin/intelligence/roles">
                        Open roles in Job Intelligence
                      </Link>
                    </Button>
                  </SectionCard>
                  <div className="adm-stats-grid">
                    {[
                      [
                        "Current normalization version",
                        resource.data.snapshot.version,
                      ],
                      ["Total rules", resource.data.statistics.total_rules],
                    ].map(([title, value]) => (
                      <StatCard
                        key={title}
                        title={String(title)}
                        value={Number(value)}
                        icon={SlidersHorizontal}
                        supporting="Live configuration"
                      />
                    ))}
                  </div>
                  <div className="adm-detail-disclosure">
                    <RecordDetails
                      title="Normalization configuration statistics"
                      data={resource.data.statistics}
                    />
                  </div>
                  <SectionCard title="Configuration version history">
                    <p>
                      Engine {resource.data.snapshot.engine_version}. Every
                      saved configuration change creates an immutable snapshot
                      atomically.
                    </p>
                    <ul>
                      {resource.data.versions.map((version) => (
                        <li key={version.version}>
                          Version {version.version} ·{" "}
                          {new Date(version.created_at).toLocaleString()}
                        </li>
                      ))}
                    </ul>
                  </SectionCard>
                </>
              )}
              {tab === "location" && (
                <>
                  <SectionCard title="Geographic dictionary">
                    <p>
                      ISO country names/codes: i18n-iso-countries 7.14.0, MIT.
                      Cities: curated local CC0 dictionary v1. Ambiguous places
                      stay unresolved; no external geocoding or
                      company-headquarters fallback.
                    </p>
                  </SectionCard>
                  <RuleEditor
                    key="location"
                    snapshot={resource.data.snapshot}
                    section="location"
                    changed={refresh}
                  />
                </>
              )}
              {tab === "employment" && (
                <RuleEditor
                  key="employment"
                  snapshot={resource.data.snapshot}
                  section="employment"
                  changed={refresh}
                />
              )}
              {tab === "rules" && (
                <RuleEditor
                  snapshot={resource.data.snapshot}
                  changed={refresh}
                  pattern={params.get("pattern") ?? ""}
                />
              )}
              {tab === "playground" && <Playground />}
              {tab === "review" && (
                <SectionCard title="Temporary unclassified job review">
                  <p>
                    Review the latest normalized extraction in this tab. Create
                    or edit a rule, test it, then rerun using the new version.
                    Reviews expire with the original extraction; no permanent
                    job override is created.
                  </p>
                  {review.batch && review.previewId ? (
                    <>
                      <Button
                        disabled={reviewBusy}
                        onClick={() => void rerun()}
                      >
                        {reviewBusy ? "Normalizing…" : "Rerun normalization"}
                      </Button>
                      {reviewMessage && <p role="alert">{reviewMessage}</p>}
                      <NormalizedPreview
                        key={review.batch.version + review.batch.duration_ms}
                        batch={review.batch}
                        reviewOnly
                      />
                    </>
                  ) : (
                    <p>
                      No current normalized extraction.{" "}
                      <Link className="adm-text-link" to="/admin/integrations">
                        Open Fetch Methods
                      </Link>
                      , fetch a verified Greenhouse board and choose Normalize
                      Jobs.
                    </p>
                  )}
                </SectionCard>
              )}
            </TabsContent>
          )
        )}
      </Tabs>
    </>
  );
}
