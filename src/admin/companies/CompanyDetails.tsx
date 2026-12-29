import { FeedbackNotice } from "../components/FeedbackNotice";
import { CompanySyncSettings } from "./CompanySyncSettings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState } from "react";
import { StatCard } from "../Dashboard";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import { Button } from "../../components/ui/button";
import type { Company, CompanyDetailsData } from "../../shared/companies";
import { AdminPageHeader, ErrorState, SectionCard } from "../components/Page";
import { HiringTrend } from "../insights/EntityTrend";
import { useCompanyResource } from "./api";
import BoardWorkspace from "../ats/BoardWorkspace";
import StoredJobs, { IngestionHistory } from "../jobs/StoredJobs";
import {
  CompanyLoading,
  CompanyLogo,
  CompanyRowActions,
  CompanyStatusBadge,
  CompanyStatusDialog,
  ExternalCompanyLink,
} from "./components";

function CompanyOverview({ company }: { company: Company }) {
  const facts: [string, React.ReactNode][] = [
    ["Industry", company.industry],
    [
      "Company size",
      company.company_size ? `${company.company_size} employees` : null,
    ],
    [
      "Headquarters",
      [company.headquarters_city, company.headquarters_country]
        .filter(Boolean)
        .join(", "),
    ],
    [
      "Website",
      <ExternalCompanyLink url={company.website_url}>
        {company.website_domain}
      </ExternalCompanyLink>,
    ],
    [
      "Career page",
      company.careers_url && (
        <ExternalCompanyLink url={company.careers_url}>
          Visit career page
        </ExternalCompanyLink>
      ),
    ],
    [
      "LinkedIn",
      company.linkedin_url && (
        <ExternalCompanyLink url={company.linkedin_url}>
          Company page
        </ExternalCompanyLink>
      ),
    ],
    [
      "Logo reference",
      company.logo_url && (
        <ExternalCompanyLink url={company.logo_url}>
          Open logo URL
        </ExternalCompanyLink>
      ),
    ],
    [
      "Created",
      <time dateTime={company.created_at}>
        {new Date(company.created_at).toLocaleString()}
      </time>,
    ],
    [
      "Last updated",
      <time dateTime={company.updated_at}>
        {new Date(company.updated_at).toLocaleString()}
      </time>,
    ],
    ["Company ID", company.id],
    ["Stable slug", company.slug],
  ];
  return (
    <div className="cmp-overview">
      <SectionCard title="Company information">
        <h3 className="cmp-subheading">Description</h3>
        <p className="cmp-prose">
          {company.description || "No description provided."}
        </p>
        <dl className="cmp-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "Not provided"}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
      <SectionCard
        title="Internal administrator notes"
        description="Private to authorized administrators."
      >
        <p className="cmp-prose">
          {company.internal_notes || "No internal notes added."}
        </p>
      </SectionCard>
    </div>
  );
}
const tabs = [
  ["overview", "Overview"],
  ["jobs", "Jobs"],
  ["ats", "ATS Configuration"],
  ["sync", "Synchronization"],
  ["settings", "Settings"],
] as const;
export default function CompanyDetails() {
  const { id } = useParams(),
    [params, setParams] = useSearchParams(),
    location = useLocation(),
    navigate = useNavigate();
  const [returnTo] = useState(() => {
    const target = location.state?.companiesReturnTo;
    return typeof target === "string" &&
      /^\/admin\/companies(?:\?|$)/.test(target)
      ? target
      : "/admin/companies";
  });
  const resource = useCompanyResource<CompanyDetailsData>(
      `/api/admin/companies/${id}`,
    ),
    [selected, setSelected] = useState<Company | null>(null),
    [notice, setNotice] = useState("");
  const tab = tabs.some(([value]) => value === params.get("tab"))
      ? params.get("tab")!
      : "overview",
    company = resource.data;
  if (resource.loading)
    return (
      <>
        <AdminPageHeader
          title="Company details"
          description="Loading your company record."
        />
        <CompanyLoading />
      </>
    );
  if (resource.error)
    return (
      <>
        <AdminPageHeader
          title="Company details"
          description="View company information."
        />
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
        <Link className="adm-text-link" to={returnTo}>
          Back to companies
        </Link>
      </>
    );
  if (!company) return null;
  return (
    <>
      <div className="cmp-details-heading">
        <CompanyLogo name={company.name} />
        <AdminPageHeader
          title={company.name}
          description={company.website_domain}
        >
          <div className="cmp-actions">
            <CompanyStatusBadge status={company.status} />
            <Button asChild variant="outline">
              <Link to={`/admin/companies/${company.id}/edit`}>
                Edit Company
              </Link>
            </Button>
            <CompanyRowActions company={company} onStatus={setSelected} />
          </div>
        </AdminPageHeader>
      </div>
      {(notice || location.state?.notice) && (
        <FeedbackNotice
          onDismiss={() => {
            setNotice("");
            navigate(location.pathname + location.search, {
              replace: true,
              state: { ...location.state, notice: undefined },
            });
          }}
        >
          {notice || location.state.notice}
          {!notice && location.state?.noticeLink && (
            <>
              {" "}
              <Link to={location.state.noticeLink.to}>
                {location.state.noticeLink.label}
              </Link>
            </>
          )}
        </FeedbackNotice>
      )}
      <div className="cmp-details-links">
        <ExternalCompanyLink url={company.website_url}>
          Official website
        </ExternalCompanyLink>
        {company.careers_url && (
          <ExternalCompanyLink url={company.careers_url}>
            Career page
          </ExternalCompanyLink>
        )}
        <Link className="adm-text-link" to={returnTo}>
          Back to companies
        </Link>
      </div>
      <div
        className="adm-stats-grid cmp-company-metrics"
        aria-label="Company scraping metrics"
      >
        <StatCard
          title="Total scraped jobs"
          value={company.metrics.scraped_jobs}
          info="Unique jobs stored from this company's ATS boards, including closed jobs. Manual jobs and repeated imports are excluded."
        />
        <StatCard
          title="New jobs · current 24 hr window"
          value={company.metrics.discovered_24h}
          info="Unique ATS jobs first discovered since 9:00 AM Asia/Kolkata. The count stays fixed until the next daily cutoff; updates and repeated imports do not increase it."
        />
        <StatCard
          title="Successful syncs · last 24 hr"
          value={company.metrics.successful_syncs_24h}
          info="Board synchronization runs completed successfully in the last 24 hours, across this company's ATS boards. Partial, running and cancelled runs are excluded."
        />
        <StatCard
          title="Failed syncs · last 24 hr"
          value={company.metrics.failed_syncs_24h}
          info="Board synchronization runs that ended in failure in the last 24 hours after retries. Pending retries and partial runs are excluded. Counts follow retained synchronization history."
        />
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = new URLSearchParams();
          if (value !== "overview") next.set("tab", value);
          setParams(next);
        }}
      >
        <TabsList className="cmp-tabs" aria-label="Company details">
          {tabs.map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <HiringTrend kind="company" id={company.id} />
          <CompanyOverview company={company} />
        </TabsContent>
        <TabsContent value="jobs">
          <StoredJobs company={company.id} />
        </TabsContent>
        <TabsContent value="ats">
          <BoardWorkspace company={company} />
        </TabsContent>
        <TabsContent value="sync">
          <CompanySyncSettings id={company.id} />
          <div className="cmp-actions">
            <Link
              className="adm-text-link"
              to={"/admin/sync?tab=History&company_id=" + company.id}
            >
              View automatic synchronization history
            </Link>
          </div>
          <IngestionHistory company={company.id} />
        </TabsContent>
        <TabsContent value="settings">
          <SectionCard
            title="Company status"
            description="Preserve the company record and its history."
          >
            <div className="cmp-status-settings">
              <CompanyStatusBadge status={company.status} />
              <p>
                Inactive companies remain in the admin registry and will be
                ineligible for future customer discovery and automatic
                synchronization.
              </p>
              <Button variant="outline" onClick={() => setSelected(company)}>
                {company.status === "active" ? "Deactivate" : "Activate"}{" "}
                company
              </Button>
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>
      <CompanyStatusDialog
        key={selected?.version ?? "closed"}
        company={selected}
        onClose={() => setSelected(null)}
        onSaved={(updated) => {
          setNotice(`${updated.name} is now ${updated.status}.`);
          resource.reload();
        }}
      />
    </>
  );
}
