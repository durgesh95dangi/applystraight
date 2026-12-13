import { Link } from "react-router-dom";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Input } from "@/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { Search, RotateCw } from "lucide-react";
import { Button } from "../../components/ui/button";
import {
  employmentTypes,
  seniorities,
  type NormalizationConfiguration,
} from "../../shared/normalization";
import { atsProviderIds, type BoardList } from "../../shared/ats";
import { useCompanyResource } from "../companies/api";
import { ActiveFilters, FilterDrawer } from "../components/FilterDrawer";
import { CompanyChoice } from "./JobControls";

const enumFilters: [string, string, readonly string[]][] = [
  ["provider", "Provider", [...atsProviderIds, "manual"]],
  ["source_status", "Source status", ["active", "closed", "unknown"]],
  ["visibility_status", "Visibility", ["draft", "published", "hidden"]],
  [
    "workplace_type",
    "Workplace type",
    ["remote", "hybrid", "onsite", "unknown"],
  ],
  ["employment_type", "Employment type", employmentTypes],
  ["seniority", "Seniority", seniorities],
  [
    "remote_eligibility",
    "Remote eligibility",
    [
      "worldwide",
      "country_restricted",
      "region_restricted",
      "location_restricted",
      "unknown",
    ],
  ],
  [
    "normalization_status",
    "Normalization status",
    ["normalized", "needs_review", "invalid"],
  ],
  ["quality", "Data quality", ["needs_review", "blocking", "low", "clear"]],
  [
    "duplicate_status",
    "Duplicate review",
    ["pending", "confirmed", "dismissed", "suppressed"],
  ],
  ["has_overrides", "Administrator overrides", ["true", "false"]],
  [
    "missing",
    "Missing information",
    [
      "role",
      "location",
      "application_url",
      "description",
      "salary",
      "publication_date",
    ],
  ],
];
const textFields = [
  ["department", "Department"],
  ["country", "Country code"],
  ["region", "State or region"],
  ["city", "City"],
];
const dates = [
  ["source_published", "Source publication"],
  ["discovered", "First discovered"],
  ["last_seen", "Last seen"],
  ["source_updated", "Source updated"],
  ["published", "Platform publication"],
];
const labels: Record<string, string> = {
  company_id: "Company",
  board_id: "ATS board",
  category: "Job category",
  role: "Normalized role",
  discovered_within: "Discovered",
  ...Object.fromEntries(enumFilters.map(([key, label]) => [key, label])),
  ...Object.fromEntries(textFields),
  ...Object.fromEntries(
    dates.flatMap(([key, label]) =>
      ["from", "to"].map((suffix) => [
        key + "_" + suffix,
        label + " " + suffix,
      ]),
    ),
  ),
};

function BoardChoice({
  company,
  value,
  onChange,
}: {
  company?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const resource = useCompanyResource<BoardList>(
    "/api/admin/boards?page_size=100" +
      (company ? "&company_id=" + company : ""),
  );
  return (
    <Label>
      ATS board
      <SelectField
        aria-label="ATS board"
        name="board_id"
        value={value}
        onValueChange={(value) => onChange(value)}
      >
        <SelectOption value="">All boards</SelectOption>
        {value && !resource.data?.items.some((b) => b.id === value) && (
          <SelectOption value={value}>Selected board</SelectOption>
        )}
        {resource.data?.items.map((b) => (
          <SelectOption key={b.id} value={b.id}>
            {b.company_name} · {b.board_name}
          </SelectOption>
        ))}
      </SelectField>
      <small>Select a company to narrow the available boards.</small>
    </Label>
  );
}
function Fields({
  values,
  company,
  review,
  config,
}: {
  values: URLSearchParams;
  company?: string;
  review: boolean;
  config?: NormalizationConfiguration;
}) {
  const [selectedCompany, setSelectedCompany] = useState(
    company ?? values.get("company_id") ?? "",
  );
  const [selectedBoard, setSelectedBoard] = useState(
    values.get("board_id") ?? "",
  );
  const select = (key: string, label: string, choices: readonly string[]) => (
    <Label key={key}>
      {label}
      <SelectField
        aria-label={label}
        name={key}
        defaultValue={values.get(key) ?? ""}
      >
        <SelectOption value="">All</SelectOption>
        {choices.map((value) => (
          <SelectOption key={value} value={value}>
            {value.replaceAll("_", " ")}
          </SelectOption>
        ))}
      </SelectField>
    </Label>
  );
  return (
    <>
      <fieldset className="adm-filter-section">
        <legend>Company and source</legend>
        {!company && (
          <CompanyChoice
            value={selectedCompany}
            onChange={(id) => {
              setSelectedCompany(id);
              setSelectedBoard("");
            }}
          />
        )}
        <BoardChoice
          company={selectedCompany}
          value={selectedBoard}
          onChange={setSelectedBoard}
        />
        {enumFilters.slice(0, 3).map((args) => select(...args))}
      </fieldset>
      <fieldset className="adm-filter-section">
        <legend>Role and employment</legend>
        <Label>
          Job category
          <SelectField
            aria-label="Job category"
            name="category"
            defaultValue={values.get("category") ?? ""}
          >
            <SelectOption value="">All categories</SelectOption>
            {config?.snapshot.categories.map((c) => (
              <SelectOption key={c.id} value={c.id}>
                {c.name}
              </SelectOption>
            ))}
          </SelectField>
        </Label>
        <Label>
          Normalized role
          <SelectField
            aria-label="Normalized role"
            name="role"
            defaultValue={values.get("role") ?? ""}
          >
            <SelectOption value="">All roles</SelectOption>
            {config?.snapshot.roles.map((r) => (
              <SelectOption key={r.id} value={r.id}>
                {r.name}
              </SelectOption>
            ))}
          </SelectField>
        </Label>
        {enumFilters.slice(3, 7).map((args) => select(...args))}
        <Label>
          Department
          <Input
            name="department"
            maxLength={150}
            defaultValue={values.get("department") ?? ""}
          />
        </Label>
      </fieldset>
      <fieldset className="adm-filter-section">
        <legend>Location</legend>
        {textFields.slice(1).map(([key, label]) => (
          <Label key={key}>
            {label}
            <Input
              name={key}
              maxLength={150}
              defaultValue={values.get(key) ?? ""}
            />
          </Label>
        ))}
      </fieldset>
      <fieldset className="adm-filter-section">
        <legend>Quality and review</legend>
        {enumFilters
          .slice(7)
          .filter(([key]) => !review || key !== "quality")
          .map((args) => select(...args))}
      </fieldset>
      <fieldset className="adm-filter-section">
        <legend>Dates</legend>
        {dates.map(([key, label]) => (
          <div key={key} className="adm-date-pair">
            {["from", "to"].map((suffix) => (
              <Label key={suffix}>
                {label} {suffix}
                <Input
                  type="date"
                  name={key + "_" + suffix}
                  defaultValue={values.get(key + "_" + suffix) ?? ""}
                />
              </Label>
            ))}
          </div>
        ))}
      </fieldset>
    </>
  );
}
export default function JobFilters({
  params,
  company,
  review = false,
  onChange,
  onRefresh,
}: {
  params: URLSearchParams;
  company?: string;
  review?: boolean;
  onChange: (next: URLSearchParams) => void;
  onRefresh: () => void;
}) {
  const [search, setSearch] = useState(params.get("q") ?? ""),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const config = useCompanyResource<NormalizationConfiguration>(
    "/api/admin/normalization/configuration",
  );
  const searchKey = params.get("q") ?? "";
  useEffect(() => {
    setSearch(searchKey);
    if (timer.current) clearTimeout(timer.current);
  }, [searchKey]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function apply(next: URLSearchParams) {
    if (timer.current) clearTimeout(timer.current);
    next.delete("page");
    onChange(next);
  }
  function queryChange(value: string) {
    setSearch(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (value.trim()) next.set("q", value.trim());
      else next.delete("q");
      next.delete("page");
      onChange(next);
    }, 350);
  }
  const activeKeys = Object.keys(labels).filter(
    (key) =>
      params.has(key) &&
      !(company && key === "company_id") &&
      !(review && key === "quality"),
  );
  function display(key: string, value: string) {
    if (key === "company_id") return "Selected company";
    if (key === "board_id") return "Selected board";
    if (key === "discovered_within") return "Last 24 hours";
    if (key === "category")
      return (
        config.data?.snapshot.categories.find((c) => c.id === value)?.name ??
        value
      );
    if (key === "role")
      return (
        config.data?.snapshot.roles.find((r) => r.id === value)?.name ?? value
      );
    return value.replaceAll("_", " ");
  }
  const chips = [
    ...(params.get("q")
      ? [{ key: "q", label: "Search", value: params.get("q")! }]
      : []),
    ...activeKeys.map((key) => ({
      key,
      label: labels[key],
      value: display(key, params.get(key)!),
    })),
  ];
  return (
    <>
      <div className="adm-list-toolbar">
        <form
          id={"job-search-form-" + (company ?? "all")}
          className="adm-list-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const next = new URLSearchParams(params);
            if (search.trim()) next.set("q", search.trim());
            else next.delete("q");
            apply(next);
          }}
        >
          <div>
            <Label
              className="adm-sr-only"
              htmlFor={"job-search-" + (company ?? "all")}
            >
              Search title or company
            </Label>
            <Search size={17} aria-hidden="true" />
            <Input
              id={"job-search-" + (company ?? "all")}
              type="search"
              maxLength={200}
              value={search}
              onChange={(e) => queryChange(e.target.value)}
              placeholder="Search jobs, roles, companies or locations…"
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        <div className="adm-table-actions flex flex-wrap items-center gap-3">
          <Label className="adm-list-sort">
            Sort
            <SelectField
              aria-label="Sort"
              value={params.get("sort") ?? "discovered"}
              onValueChange={(value) => {
                const next = new URLSearchParams(params);
                next.set("sort", value);
                apply(next);
              }}
            >
              {Object.entries({
                discovered: "Recently discovered",
                oldest: "Oldest discovered",
                source_published: "Source publication",
                source_updated: "Source update",
                last_seen: "Last seen",
                title: "Job title",
                company: "Company",
                quality: "Data quality score",
              }).map(([key, label]) => (
                <SelectOption key={key} value={key}>
                  {label}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
          <FilterDrawer
            title="Filter jobs"
            params={params}
            count={activeKeys.length}
            onApply={(form) => {
              const next = new URLSearchParams(params);
              for (const key of Object.keys(labels)) next.delete(key);
              for (const [key, value] of form)
                if (typeof value === "string" && value.trim())
                  next.set(key, value.trim());
              if (search.trim()) next.set("q", search.trim());
              else next.delete("q");
              apply(next);
            }}
          >
            {(values) => (
              <Fields
                values={values}
                company={company}
                review={review}
                config={config.data}
              />
            )}
          </FilterDrawer>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 shrink-0"
            onClick={onRefresh}
            aria-label="Refresh jobs"
          >
            <RotateCw size={16} aria-hidden="true" />
          </Button>
          <Button asChild>
            <Link
              to={"/admin/jobs/new" + (company ? "?company_id=" + company : "")}
            >
              Add Manual Job
            </Link>
          </Button>
        </div>
      </div>
      <ActiveFilters
        items={chips}
        onRemove={(key) => {
          const next = new URLSearchParams(params);
          next.delete(key);
          if (key === "q") setSearch("");
          if (key === "company_id") next.delete("board_id");
          apply(next);
        }}
        onClear={() => {
          const next = new URLSearchParams(params);
          for (const key of [...Object.keys(labels), "q"]) next.delete(key);
          setSearch("");
          apply(next);
        }}
      />
    </>
  );
}
