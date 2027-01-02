import {
  AuditLogIcon,
  CompanyIcon,
  DashboardIcon,
  FetchMethodsIcon,
  type Icon,
  InsightsIcon,
  IntelligenceIcon,
  JobIcon,
  MonitoringIcon,
  NormalizationIcon,
  SettingsIcon,
  SyncIcon,
  UsersIcon,
} from "@/components/ui/icons";

export type AdminNavigationItem = {
  path: string;
  title: string;
  description: string;
  icon: Icon;
  planned: string[];
};

export const adminNavigation: {
  label: string;
  items: AdminNavigationItem[];
}[] = [
  {
    label: "Overview",
    items: [
      {
        path: "/admin/dashboard",
        title: "Dashboard",
        description:
          "Monitor companies, job listings, integrations and platform activity.",
        icon: DashboardIcon,
        planned: [],
      },
      {
        path: "/admin/insights",
        title: "Insights",
        description:
          "See which roles have the most jobs, which companies are hiring most, and hiring trends by week, month or year.",
        icon: InsightsIcon,
        planned: [],
      },
    ],
  },
  {
    label: "Management",
    items: [
      {
        path: "/admin/companies",
        title: "Companies",
        description: "Manage the companies behind your job discovery pipeline.",
        icon: CompanyIcon,
        planned: [
          "Company directory and profiles",
          "Career pages and ATS boards",
          "CSV imports",
        ],
      },
      {
        path: "/admin/jobs",
        title: "Jobs",
        description: "Manage imported and manually added job listings.",
        icon: JobIcon,
        planned: [
          "Imported and manual listings",
          "Publishing and job lifecycle",
          "Duplicate management",
        ],
      },
    ],
  },
  {
    label: "Data & Integrations",
    items: [
      {
        path: "/admin/integrations",
        title: "Fetch Methods",
        description:
          "Every legal way we fetch job data: ATS APIs, career-page scraping and more. Connect company boards here.",
        icon: FetchMethodsIcon,
        planned: [
          "ATS APIs (Greenhouse, Lever, Ashby and more)",
          "Career-page scraping and other methods",
          "Board configuration and connection testing",
        ],
      },

      {
        path: "/admin/sync",
        title: "Synchronization",
        description:
          "Coordinate job discovery and keep company listings up to date.",
        icon: SyncIcon,
        planned: [
          "Manual and scheduled synchronization",
          "Background task status",
          "Synchronization history",
        ],
      },
      {
        path: "/admin/normalization",
        title: "Normalization",
        description: "Keep job information consistent across every source.",
        icon: NormalizationIcon,
        planned: [
          "Job titles and role mapping",
          "Locations and workplace types",
          "Employment types and data quality",
        ],
      },
      {
        path: "/admin/intelligence",
        title: "Job Intelligence",
        description:
          "Give every job a clear role so job seekers find the right jobs.",
        icon: IntelligenceIcon,
        planned: [],
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        path: "/admin/users",
        title: "Users",
        description: "Manage customer accounts and authorized administrators.",
        icon: UsersIcon,
        planned: [
          "Customer account directory",
          "Account status",
          "Authorized administrator management",
        ],
      },
      {
        path: "/admin/monitoring",
        title: "Monitoring",
        description:
          "Monitor system health, providers, queue, freshness, quality and operational alerts.",
        icon: MonitoringIcon,
        planned: [],
      },
      {
        path: "/admin/audit-logs",
        title: "Audit Logs",
        description: "Review administrative activity and security events.",
        icon: AuditLogIcon,
        planned: [
          "Security event viewer",
          "Administrative activity",
          "Event filters",
        ],
      },
      {
        path: "/admin/settings",
        title: "Settings",
        description:
          "Manage platform settings, import limits, monitoring and your account.",
        icon: SettingsIcon,
        planned: [
          "Platform configuration",
          "Synchronization preferences",
          "Security settings",
        ],
      },
    ],
  },
];

const intelligenceSectionTitles: Record<string, string> = {
  overview: "Start here",
  categories: "Categories",
  families: "Role families",
  roles: "Roles",
  skills: "Skills",
  rules: "Matching rules",
  review: "Jobs to check",
  unmatched: "Titles without a role",
  "role-jobs": "Jobs by role",
  "ai-roles": "AI roles",
  flagged: "Marked not relevant",
  tester: "Test a title",
  transfer: "Import and export",
};

export const adminPages = adminNavigation.flatMap((group) => group.items);
export function getAdminPage(pathname: string) {
  const path = pathname.replace(/\/$/, "");
  const intelligence = adminPages.find(
    (page) => page.path === "/admin/intelligence",
  );
  if (intelligence) {
    const detail = /^\/admin\/intelligence\/(roles|skills)\/[^/]+$/.exec(path);
    if (detail)
      return {
        ...intelligence,
        title: detail[1] === "roles" ? "Role Details" : "Skill Details",
      };
    if (path.startsWith("/admin/intelligence/")) {
      const section = path.slice("/admin/intelligence/".length);
      if (intelligenceSectionTitles[section])
        return {
          ...intelligence,
          title: intelligenceSectionTitles[section],
        };
    }
  }
  // How each method works is a tab of Fetch Methods, not its own menu item.
  const integrations = adminPages.find(
    (page) => page.path === "/admin/integrations",
  );
  if (integrations && path === "/admin/methods")
    return { ...integrations, title: "How each method works" };
  if (integrations && path === "/admin/integrations/add")
    return { ...integrations, title: "Add companies" };
  const jobs = adminPages.find((page) => page.path === "/admin/jobs");
  if (jobs && path.startsWith("/admin/jobs/"))
    return {
      ...jobs,
      title:
        path === "/admin/jobs/new"
          ? "Create Manual Job"
          : path === "/admin/jobs/duplicates"
            ? "Duplicate Review"
            : path === "/admin/jobs/reports"
              ? "Customer Job Reports"
              : path === "/admin/jobs/review"
                ? "Data Quality Review"
                : path.endsWith("/edit")
                  ? "Edit Job"
                  : "Job Details",
    };
  const company = adminPages.find((page) => page.path === "/admin/companies");
  if (company && path.startsWith("/admin/companies/"))
    return {
      ...company,
      title:
        path === "/admin/companies/new"
          ? "Add company"
          : path === "/admin/companies/import"
            ? "Import companies"
            : path === "/admin/companies/import/history"
              ? "Company import history"
              : path.startsWith("/admin/companies/import/")
                ? "Company import details"
                : path.endsWith("/edit")
                  ? "Edit company"
                  : "Company details",
    };
  return adminPages.find((page) => page.path === path);
}
