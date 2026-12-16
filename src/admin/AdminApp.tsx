import { useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import AdminLogin from "./AdminLogin";
import AdminLayout from "./AdminLayout";
import Dashboard from "./Dashboard";
import {
  AdministrationSettings,
  UsersPage,
  AuditLogsPage,
  MonitoringPage,
} from "./AdministrationPages";
import CompanyImportPage from "./imports/CompanyImportPage";
import SynchronizationPage from "./SynchronizationPage";
import CompanyList from "./companies/CompanyList";
import CompanyFormPage from "./companies/CompanyForm";
import CompanyDetails from "./companies/CompanyDetails";
import BoardWorkspace from "./ats/BoardWorkspace";
import MethodsPage from "./ats/MethodsPage";
import AddCompaniesPage from "./ats/AddCompaniesPage";
import NormalizationPage from "./normalization/NormalizationPage";
import IntelligencePage from "./intelligence/IntelligencePage";
import InsightsPage from "./insights/InsightsPage";
import StoredJobs from "./jobs/StoredJobs";
import JobForm from "./jobs/JobForm";
import JobDetails from "./jobs/JobDetails";
import DuplicateReview from "./jobs/DuplicateReview";
import JobReports from "./jobs/JobReports";
import JobList from "./jobs/JobList";
import "./companies/companies.css";
import { adminPages, getAdminPage } from "./navigation";
import {
  AdminPageHeader,
  AdminPagePlaceholder,
  EmptyState,
  SectionCard,
} from "./components/Page";
import "./admin.css";
import "./desktop.css";

function NotFound() {
  return (
    <>
      <AdminPageHeader
        title="Page not found"
        description="This administrative workspace does not exist."
      />
      <SectionCard title="Find your workspace">
        <EmptyState
          title="Let’s get you back on track"
          description="Choose a workspace from the sidebar or return to the dashboard."
        >
          <Link className="adm-text-link" to="/admin/dashboard">
            Return to dashboard
          </Link>
        </EmptyState>
      </SectionCard>
    </>
  );
}

export default function AdminApp() {
  const { pathname } = useLocation();
  useEffect(() => {
    const previous = document.title;
    document.title = `${getAdminPage(pathname)?.title ?? (pathname.replace(/\/$/, "") === "/admin/login" ? "Sign in" : "Page not found")} | ApplyStraight Admin`;
    return () => {
      document.title = previous;
    };
  }, [pathname]);
  return (
    <Routes>
      <Route caseSensitive path="/admin/login" element={<AdminLogin />} />
      <Route element={<AdminLayout />}>
        <Route
          caseSensitive
          path="/admin"
          element={<Navigate to="/admin/dashboard" replace />}
        />
        <Route caseSensitive path="/admin/dashboard" element={<Dashboard />} />
        <Route
          caseSensitive
          path="/admin/insights"
          element={<InsightsPage />}
        />
        <Route caseSensitive path="/admin/methods" element={<MethodsPage />} />
        <Route
          caseSensitive
          path="/admin/intelligence"
          element={<IntelligencePage />}
        />
        <Route
          caseSensitive
          path="/admin/intelligence/:section"
          element={<IntelligencePage />}
        />
        <Route
          caseSensitive
          path="/admin/intelligence/:section/:id"
          element={<IntelligencePage />}
        />
        <Route
          caseSensitive
          path="/admin/monitoring"
          element={<MonitoringPage />}
        />
        <Route caseSensitive path="/admin/users" element={<UsersPage />} />
        <Route
          caseSensitive
          path="/admin/audit-logs"
          element={<AuditLogsPage />}
        />
        <Route
          caseSensitive
          path="/admin/companies/import"
          element={<CompanyImportPage />}
        />
        <Route
          caseSensitive
          path="/admin/companies/import/history"
          element={<CompanyImportPage />}
        />
        <Route
          caseSensitive
          path="/admin/companies/import/:id"
          element={<CompanyImportPage />}
        />
        <Route
          caseSensitive
          path="/admin/sync"
          element={<SynchronizationPage />}
        />
        <Route caseSensitive path="/admin/jobs" element={<StoredJobs />} />
        <Route caseSensitive path="/admin/jobs/new" element={<JobForm />} />
        <Route
          caseSensitive
          path="/admin/jobs/duplicates"
          element={<DuplicateReview />}
        />
        <Route
          caseSensitive
          path="/admin/jobs/reports"
          element={<JobReports />}
        />
        <Route
          caseSensitive
          path="/admin/jobs/review"
          element={<JobList review />}
        />
        <Route
          caseSensitive
          path="/admin/jobs/:id/edit"
          element={<JobForm />}
        />
        <Route caseSensitive path="/admin/jobs/:id" element={<JobDetails />} />
        <Route
          caseSensitive
          path="/admin/normalization"
          element={<NormalizationPage />}
        />
        <Route
          caseSensitive
          path="/admin/integrations"
          element={<BoardWorkspace />}
        />
        <Route
          caseSensitive
          path="/admin/integrations/add"
          element={<AddCompaniesPage />}
        />
        <Route
          caseSensitive
          path="/admin/companies"
          element={<CompanyList />}
        />
        <Route
          caseSensitive
          path="/admin/companies/new"
          element={<CompanyFormPage />}
        />
        <Route
          caseSensitive
          path="/admin/companies/:id"
          element={<CompanyDetails />}
        />
        <Route
          caseSensitive
          path="/admin/companies/:id/edit"
          element={<CompanyFormPage />}
        />
        <Route
          caseSensitive
          path="/admin/settings"
          element={<AdministrationSettings />}
        />
        {adminPages
          .filter((page) => !page.path.startsWith("/admin/intelligence"))
          .filter(
            (page) =>
              ![
                "/admin/dashboard",
                "/admin/insights",
                "/admin/sync",
                "/admin/settings",
                "/admin/companies",
                "/admin/integrations",
                "/admin/methods",
                "/admin/normalization",
                "/admin/jobs",
                "/admin/monitoring",
                "/admin/users",
                "/admin/audit-logs",
              ].includes(page.path),
          )
          .map((page) => (
            <Route
              caseSensitive
              key={page.path}
              path={page.path}
              element={<AdminPagePlaceholder page={page} />}
            />
          ))}
        <Route path="/admin/*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
