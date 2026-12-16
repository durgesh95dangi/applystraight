import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import type { FormEvent, ReactNode } from "react";
import { Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import type { CompanyList } from "../../shared/companies";
import { providers } from "../../shared/ats";
import { ActiveFilters, FilterDrawer } from "../components/FilterDrawer";
const labels: Record<string, string> = {
  status: "Status",
  industry: "Industry",
  country: "Country",
  careers: "Career page",
  provider: "ATS provider",
  grade: "Scan grade",
};
export default function CompanyFilters({
  data,
  params,
  onChange,
  actions,
}: {
  actions?: ReactNode;
  data?: CompanyList;
  params: URLSearchParams;
  onChange: (next: URLSearchParams) => void;
}) {
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value.trim()) next.set(key, value.trim());
    else next.delete(key);
    next.delete("page");
    onChange(next);
  };
  const items = Object.entries(labels).flatMap(([key, label]) =>
    params.get(key)
      ? [
          {
            key,
            label,
            value:
              key === "careers"
                ? params.get(key) === "yes"
                  ? "Available"
                  : "Not provided"
                : key === "provider"
                  ? (providers[params.get(key) as keyof typeof providers]
                      ?.label ?? params.get(key)!)
                  : params.get(key)!,
          },
        ]
      : [],
  );
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update("q", String(new FormData(event.currentTarget).get("q") ?? ""));
  }
  return (
    <>
      <div className="adm-list-toolbar">
        <form
          id="company-search-form"
          className="adm-list-search"
          role="search"
          onSubmit={search}
          key={params.get("q") ?? ""}
        >
          <div>
            <Label className="adm-sr-only" htmlFor="company-search">
              Search companies
            </Label>
            <Search size={17} aria-hidden="true" />
            <Input
              id="company-search"
              name="q"
              type="search"
              maxLength={200}
              placeholder="Search companies, domains or industries…"
              defaultValue={params.get("q") ?? ""}
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        <div className="adm-table-actions flex flex-wrap items-center gap-3">
          <Label className="adm-list-sort">
            Sort by
            <SelectField
              name="sort"
              aria-label="Sort companies"
              value={params.get("sort") ?? "jobs_total_desc"}
              onValueChange={(value) => update("sort", value)}
            >
              <SelectOption value="jobs_total_desc">Most jobs</SelectOption>
              <SelectOption value="jobs_total_asc">Fewest jobs</SelectOption>
              <SelectOption value="jobs_24h_desc">
                Most new jobs (24h)
              </SelectOption>
              <SelectOption value="jobs_24h_asc">
                Fewest new jobs (24h)
              </SelectOption>
              <SelectOption value="score_desc">
                Highest posting score
              </SelectOption>
              <SelectOption value="updated">Recently updated</SelectOption>
              <SelectOption value="added">Recently added</SelectOption>
              <SelectOption value="name">Company name A to Z</SelectOption>
              <SelectOption value="name_desc">Company name Z to A</SelectOption>
            </SelectField>
          </Label>
          <Label className="adm-list-sort">
            Show
            <SelectField
              name="page_size"
              aria-label="Companies per page"
              value={params.get("page_size") ?? "25"}
              onValueChange={(value) => update("page_size", value)}
            >
              {["25", "50", "100"].map((size) => (
                <SelectOption key={size} value={size}>
                  {size} per page
                </SelectOption>
              ))}
            </SelectField>
          </Label>
          <FilterDrawer
            title="Filter companies"
            params={params}
            count={items.length}
            onApply={(form) => {
              const next = new URLSearchParams(params);
              for (const key of Object.keys(labels)) {
                const value = String(form.get(key) ?? "").trim();
                if (value) next.set(key, value);
                else next.delete(key);
              }
              next.delete("page");
              onChange(next);
            }}
          >
            {(values) => (
              <>
                <fieldset className="adm-filter-section">
                  <legend>ATS integration</legend>
                  <Label>
                    ATS provider
                    <SelectField
                      aria-label="ATS provider"
                      name="provider"
                      defaultValue={values.get("provider") ?? ""}
                    >
                      <SelectOption value="">Any provider</SelectOption>
                      {Object.values(providers).map((provider) => (
                        <SelectOption key={provider.id} value={provider.id}>
                          {provider.label}
                        </SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                </fieldset>
                <fieldset className="adm-filter-section">
                  <legend>Company details</legend>
                  <Label>
                    Status
                    <SelectField
                      aria-label="Status"
                      name="status"
                      defaultValue={values.get("status") ?? ""}
                    >
                      <SelectOption value="">All statuses</SelectOption>
                      <SelectOption value="active">Active</SelectOption>
                      <SelectOption value="inactive">Inactive</SelectOption>
                    </SelectField>
                  </Label>
                  <Label>
                    Industry
                    <SelectField
                      aria-label="Industry"
                      name="industry"
                      defaultValue={values.get("industry") ?? ""}
                    >
                      <SelectOption value="">All industries</SelectOption>
                      {values.get("industry") &&
                        !data?.industries.includes(values.get("industry")!) && (
                          <SelectOption value={values.get("industry")!}>
                            {values.get("industry")}
                          </SelectOption>
                        )}
                      {data?.industries.map((v) => (
                        <SelectOption key={v} value={v}>
                          {v}
                        </SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                  <Label>
                    Country
                    <SelectField
                      aria-label="Country"
                      name="country"
                      defaultValue={values.get("country") ?? ""}
                    >
                      <SelectOption value="">All countries</SelectOption>
                      {values.get("country") &&
                        !data?.countries.includes(values.get("country")!) && (
                          <SelectOption value={values.get("country")!}>
                            {values.get("country")}
                          </SelectOption>
                        )}
                      {data?.countries.map((v) => (
                        <SelectOption key={v} value={v}>
                          {v}
                        </SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                </fieldset>
                <fieldset className="adm-filter-section">
                  <legend>Scanning</legend>
                  <Label>
                    Scan grade
                    <SelectField
                      aria-label="Scan grade"
                      name="grade"
                      defaultValue={values.get("grade") ?? ""}
                    >
                      <SelectOption value="">Any grade</SelectOption>
                      <SelectOption value="A">A: busiest</SelectOption>
                      <SelectOption value="B">B</SelectOption>
                      <SelectOption value="C">C</SelectOption>
                      <SelectOption value="D">D: daily scan only</SelectOption>
                    </SelectField>
                  </Label>
                </fieldset>
                <fieldset className="adm-filter-section">
                  <legend>Career page</legend>
                  <Label>
                    Career page availability
                    <SelectField
                      aria-label="Career page availability"
                      name="careers"
                      defaultValue={values.get("careers") ?? ""}
                    >
                      <SelectOption value="">Any availability</SelectOption>
                      <SelectOption value="yes">Available</SelectOption>
                      <SelectOption value="no">Not provided</SelectOption>
                    </SelectField>
                  </Label>
                </fieldset>
              </>
            )}
          </FilterDrawer>
          {actions}
        </div>
      </div>
      <ActiveFilters
        items={[
          ...(params.get("q")
            ? [{ key: "q", label: "Search", value: params.get("q")! }]
            : []),
          ...items,
        ]}
        onRemove={(key) => update(key, "")}
        onClear={() => {
          const next = new URLSearchParams(params);
          for (const key of [...Object.keys(labels), "q", "page"])
            next.delete(key);
          onChange(next);
        }}
      />
    </>
  );
}
