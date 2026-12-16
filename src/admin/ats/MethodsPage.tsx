import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader, SectionCard, StatusBadge } from "../components/Page";
import { providers, type Provider } from "../../shared/ats";
import {
  extractionMethods,
  type ExtractionMethod,
} from "../../shared/extraction-methods";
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
  return (
    <div
      className="cmp-table-scroll"
      role="region"
      aria-label="Extraction methods"
      tabIndex={0}
    >
      <Table containerClassName="contents" className="cmp-table">
        <TableCaption className="adm-sr-only">
          Extraction methods and how each one runs every 24 hours
        </TableCaption>
        <TableHeader>
          <TableRow>
            {["Method", "Source", "Posting date", "24-hour run", "Sheet"].map(
              (title) => (
                <TableHead key={title} scope="col">
                  {title}
                </TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {methods.map((method) => (
            <TableRow
              key={method.provider}
              data-state={method.provider === selected ? "selected" : undefined}
            >
              <TableCell>
                <Button
                  variant="link"
                  className="h-auto px-0"
                  onClick={() => onSelect(method.provider)}
                >
                  {method.label}
                </Button>
              </TableCell>
              <TableCell>
                {method.kind === "public_ats_api"
                  ? "Public ATS API"
                  : "Employer-specific API"}
              </TableCell>
              <TableCell>
                {method.postingDate.field ??
                  (method.postingDate.trusted ? "Provided" : "Not verified")}
              </TableCell>
              <TableCell>{method.incremental.strategy}</TableCell>
              <TableCell>
                <StatusBadge
                  tone={method.status === "documented" ? "success" : "neutral"}
                >
                  {method.status === "documented"
                    ? "Documented"
                    : "Adapter only"}
                </StatusBadge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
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
