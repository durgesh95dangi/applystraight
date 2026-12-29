import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DataTable } from "../components/DataTable";
import { AdminPageHeader, SectionCard, StatusBadge } from "../components/Page";
import { methodStatus, providers, type Provider } from "../../shared/ats";
import {
  extractionMethods,
  type ExtractionMethod,
} from "../../shared/extraction-methods";
import type { CompanyDashboard } from "../../shared/companies";
import { useCompanyResource } from "../companies/api";
import "./ats.css";
import { AtsTabs } from "./AtsTabs";

const methods = Object.values(extractionMethods).sort(
  (a, b) =>
    Number(b.status === "documented") - Number(a.status === "documented") ||
    a.label.localeCompare(b.label),
);

function MethodTable({
  selected,
  onSelect,
}: {
  selected: Provider;
  onSelect: (provider: Provider) => void;
}) {
  // Same counts as the dashboard: verified boards, companies and the last 24 hours.
  const boards = useCompanyResource<CompanyDashboard>("/api/admin/dashboard")
    .data?.boards;
  const n = (value?: number) => (value ?? 0).toLocaleString();
  const status = (provider: Provider) =>
    boards
      ? methodStatus(boards.providers[provider], boards.activity?.[provider])
      : null;
  return (
    <DataTable
      label="Extraction methods"
      caption="Extraction methods and how each one runs every 24 hours"
      rows={methods}
      rowKey={(method) => method.provider}
      rowProps={(method) => ({
        "data-state": method.provider === selected ? "selected" : undefined,
      })}
      columns={[
        {
          id: "method",
          header: "Method",
          width: "auto",
          minWidth: 200,
          cell: (method) => (
            <Button
              variant="link"
              className="h-auto px-0"
              onClick={() => onSelect(method.provider)}
            >
              {method.label}
            </Button>
          ),
        },
        {
          id: "source",
          header: "Source",
          kind: "text",
          wrap: "wrap",
          cell: (method) =>
            method.provider === "json_api"
              ? "Any open JSON API"
              : method.provider === "html_page"
                ? "Any HTML careers page"
                : method.kind === "public_ats_api"
                  ? "Public ATS API"
                  : "Employer-specific API",
        },
        {
          id: "posting",
          header: "Posting date",
          kind: "identifier",
          width: 180,
          cell: (method) =>
            method.postingDate.field ??
            (method.postingDate.trusted ? "Provided" : "Not verified"),
        },
        {
          id: "run",
          header: "24-hour run",
          kind: "longText",
          width: 240,
          cell: (method) => method.incremental.strategy,
        },
        {
          id: "use",
          header: "In use",
          kind: "longText",
          width: 260,
          cell: (method) => {
            const state = status(method.provider);
            const activity = boards?.activity?.[method.provider];
            return state ? (
              <>
                <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
                <br />
                {n(activity?.companies)} companies
                {activity?.boards
                  ? ` · 24h: ${n(activity.ok_24h)} ok · ${n(activity.partial_24h + activity.failed_24h)} failed · ${n(activity.not_fetched_24h)} not fetched`
                  : ""}
              </>
            ) : (
              "…"
            );
          },
        },
        {
          id: "sheet",
          header: "Sheet",
          kind: "status",
          wrap: "nowrap",
          cell: (method) => (
            <StatusBadge
              tone={method.status === "documented" ? "success" : "neutral"}
            >
              {method.status === "documented" ? "Documented" : "Adapter only"}
            </StatusBadge>
          ),
        },
      ]}
    />
  );
}

function MethodDetails({ method }: { method: ExtractionMethod }) {
  const facts: [string, string][] = [
    ["Identifier", method.setup.identifier],
    ["Pagination", method.pagination],
    [
      "Posting date",
      (method.postingDate.field ? method.postingDate.field + ". " : "") +
        method.postingDate.note,
    ],
    ["Updated field", method.updatedField ?? "Not used"],
    [
      "Date filter at source",
      method.incremental.serverSideDateFilter
        ? "Yes"
        : "No, filtering happens after the list is read",
    ],
  ];
  return (
    <>
      <SectionCard
        title={method.label + " method"}
        description={method.summary}
        action={
          <Button variant="outline" asChild>
            <Link to="/admin/integrations">Add a {method.label} board</Link>
          </Button>
        }
      >
        <dl className="cmp-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          {method.officialDocs && (
            <div>
              <dt>Provider documentation</dt>
              <dd>
                <a
                  className="adm-text-link"
                  href={method.officialDocs}
                  target="_blank"
                  rel="noreferrer"
                >
                  {method.officialDocs}
                </a>
              </dd>
            </div>
          )}
        </dl>
      </SectionCard>
      <SectionCard
        title="What to paste when adding a company"
        description="In Fetch Methods, choose this method and paste any of these. The board is detected, tested and saved."
      >
        <ul className="cmp-facts list-disc pl-10">
          {method.setup.accepts.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        {method.setup.examples.length > 0 && (
          <dl className="cmp-facts">
            {method.setup.examples.map((example) => (
              <div key={example.input}>
                <dt className="wrap-anywhere">{example.input}</dt>
                <dd>Board token: {example.identifier}</dd>
              </div>
            ))}
          </dl>
        )}
      </SectionCard>
      {method.endpoints.length > 0 && (
        <SectionCard title="Endpoints">
          <dl className="cmp-facts">
            {method.endpoints.map((endpoint) => (
              <div key={endpoint.name}>
                <dt>{endpoint.name}</dt>
                <dd>
                  <code className="wrap-anywhere">
                    {endpoint.method} {endpoint.url}
                  </code>
                  <p className="cmp-help">{endpoint.note}</p>
                </dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      )}
      <SectionCard title="How a run works" description={method.recipe.last24h}>
        <dl className="cmp-facts">
          {(
            [
              ["List", method.recipe.list],
              ["Job ID", method.recipe.identity],
              ["New job", method.recipe.newness],
              ["Posting date", method.recipe.date],
              ["Job details", method.recipe.details],
              ["Stops", method.recipe.stop],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
      <SectionCard
        title="Every 24 hours"
        description={"Strategy: " + method.incremental.strategy}
      >
        <ol className="cmp-facts list-decimal pl-10">
          {method.incremental.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </SectionCard>
      {method.fields.length > 0 && (
        <SectionCard title="Field mapping">
          <dl className="cmp-facts">
            {method.fields.map((field) => (
              <div key={field.source}>
                <dt>
                  <code>{field.source}</code>
                </dt>
                <dd>
                  {field.target}
                  {field.note && <p className="cmp-help">{field.note}</p>}
                </dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      )}
      {method.limits.length > 0 && (
        <SectionCard title="Limits">
          <ul className="cmp-facts list-disc pl-10">
            {method.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  );
}

export default function MethodsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("method");
  const selected: Provider =
    requested && Object.hasOwn(providers, requested)
      ? (requested as Provider)
      : "greenhouse";
  return (
    <div className="ats-workspace">
      <AdminPageHeader
        title="Fetch Methods"
        description="How each method reads job data: endpoints, data, posting dates and the 24-hour run. Pick a method, then add a company's board under Boards."
      />
      <AtsTabs active="methods" />
      <SectionCard title="Methods">
        <MethodTable
          selected={selected}
          onSelect={(provider) => setParams({ method: provider })}
        />
      </SectionCard>
      <MethodDetails method={extractionMethods[selected]} />
    </div>
  );
}
