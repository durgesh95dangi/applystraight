# Information architecture and actual routes

Routes below come from explicit React Router JSX. Parameterized patterns stand for records/sections, not independent fabricated pages. Root App path dispatch selects AdminApp and CustomerApp before the remaining catch-all. Navigation metadata's historical planned arrays are not evidence that implemented modules are placeholders.

| Route | Access/layout | Router / element | Primary data and behavior |
| --- | --- | --- | --- |
| /admin/login | Public or public/customer adaptive layout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<AdminLogin />} | Shared administrator API and role-gated view |
| /admin | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<Navigate to="/admin/dashboard" replace />} | Shared administrator API and role-gated view |
| /admin/dashboard | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<Dashboard />} | Shared administrator API and role-gated view |
| /admin/intelligence | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<IntelligencePage />} | Shared administrator API and role-gated view |
| /admin/intelligence/:section | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<IntelligencePage />} | Shared administrator API and role-gated view |
| /admin/intelligence/:section/:id | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<IntelligencePage />} | Shared administrator API and role-gated view |
| /admin/monitoring | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<MonitoringPage />} | Shared administrator API and role-gated view |
| /admin/users | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<UsersPage />} | Shared administrator API and role-gated view |
| /admin/audit-logs | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<AuditLogsPage />} | Shared administrator API and role-gated view |
| /admin/companies/import | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<CompanyImportPage />} | Shared administrator API and role-gated view |
| /admin/companies/import/history | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<CompanyImportPage />} | Shared administrator API and role-gated view |
| /admin/companies/import/:id | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<CompanyImportPage />} | Shared administrator API and role-gated view |
| /admin/sync | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<SynchronizationPage />} | Shared administrator API and role-gated view |
| /admin/jobs | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<StoredJobs />} | Shared administrator API and role-gated view |
| /admin/jobs/new | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<JobForm />} | Shared administrator API and role-gated view |
| /admin/jobs/duplicates | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<DuplicateReview />} | Shared administrator API and role-gated view |
| /admin/jobs/reports | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<JobReports />} | Shared administrator API and role-gated view |
| /admin/jobs/review | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<JobList review />} | Shared administrator API and role-gated view |
| /admin/jobs/:id/edit | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<JobForm />} | Shared administrator API and role-gated view |
| /admin/jobs/:id | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<JobDetails />} | Shared administrator API and role-gated view |
| /admin/normalization | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<NormalizationPage />} | Shared administrator API and role-gated view |
| /admin/integrations (Fetch Methods menu) | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<BoardWorkspace />} | Shared administrator API and role-gated view |
| /admin/companies | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<CompanyList />} | Shared administrator API and role-gated view |
| /admin/companies/new | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<CompanyFormPage />} | Shared administrator API and role-gated view |
| /admin/companies/:id | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<CompanyDetails />} | Shared administrator API and role-gated view |
| /admin/companies/:id/edit | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<CompanyFormPage />} | Shared administrator API and role-gated view |
| /admin/settings | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<AdministrationSettings />} | Shared administrator API and role-gated view |
| /admin/* | Verified live administrator; AdminLayout | [src/admin/AdminApp.tsx](../src/admin/AdminApp.tsx) · {<NotFound />} | Shared administrator API and role-gated view |
| /design-system | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {             <Suspense               fallback={                 <Skeleton                   className="m-6 h-32 w-full"                   aria-label="Loading design system"                 />               }             >               <DesignSystem />             </Suspense>           } | See page module and auth/session state |
| / | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {<Landing />} | See page module and auth/session state |
| /login | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {             <AuthForm key="customer-sign-in" mode="sign-in" customerFlow />           } | See page module and auth/session state |
| /signup | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {             <AuthForm key="customer-sign-up" mode="sign-up" customerFlow />           } | See page module and auth/session state |
| /forgot-password | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {             <AuthForm               key="customer-forgot"               mode="forgot-password"               customerFlow             />           } | See page module and auth/session state |
| /reset-password | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {<PasswordUpdate recovery customerFlow />} | See page module and auth/session state |
| /auth/callback | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {<Callback />} | See page module and auth/session state |
| /auth/reset-password | Public or public/customer adaptive layout | [src/App.tsx](../src/App.tsx) · {<PasswordUpdate recovery />} | See page module and auth/session state |
| /account | Verified account; ProtectedCustomer or legacy Account | [src/App.tsx](../src/App.tsx) · {             <Protected>               <Account />             </Protected>           } | See page module and auth/session state |
| /account/change-password | Verified account; ProtectedCustomer or legacy Account | [src/App.tsx](../src/App.tsx) · {<PasswordUpdate />} | See page module and auth/session state |
| /onboarding | Verified account; ProtectedCustomer or legacy Account | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <ProtectedCustomer hideNavigation>                 <OnboardingPage />               </ProtectedCustomer>             } | Own customer state through /api/customer |
| /home | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <CustomerHomePage />               </PublicOrCustomer>             } | See page module and auth/session state |
| /saved | Verified account; ProtectedCustomer or legacy Account | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <ProtectedCustomer>                 <SavedJobsPage />               </ProtectedCustomer>             } | Own customer state through /api/customer |
| /profile | Verified account; ProtectedCustomer or legacy Account | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <ProtectedCustomer>                 <ProfileOverviewPage />               </ProtectedCustomer>             } | Own customer state through /api/customer |
| /profile/edit | Verified account; ProtectedCustomer or legacy Account | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <ProtectedCustomer>                 <ProfileEditPage />               </ProtectedCustomer>             } | Own customer state through /api/customer |
| /profile/preferences | Verified account; ProtectedCustomer or legacy Account | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <ProtectedCustomer>                 <PreferencesEditPage />               </ProtectedCustomer>             } | Own customer state through /api/customer |
| /profile/settings | Verified account; ProtectedCustomer or legacy Account | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <ProtectedCustomer>                 <AccountSettingsPage />               </ProtectedCustomer>             } | Own customer state through /api/customer |
| /explore | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <ExplorePage />               </PublicOrCustomer>             } | Eligible public discovery projection |
| /jobs/:slug | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer hideMobileBottomNav>                 <JobDetailPage />               </PublicOrCustomer>             } | Eligible public discovery projection |
| /companies | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <CompaniesDirectoryPage />               </PublicOrCustomer>             } | Eligible public discovery projection |
| /companies/:slug | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <CompanyProfilePage />               </PublicOrCustomer>             } | Eligible public discovery projection |
| /privacy | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <PrivacyPage />               </PublicOrCustomer>             } | See page module and auth/session state |
| /terms | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <TermsPage />               </PublicOrCustomer>             } | See page module and auth/session state |
| /pricing | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <PricingPage />               </PublicOrCustomer>             } | See page module and auth/session state |
| /refund-policy | Public or public/customer adaptive layout | [src/customer/CustomerApp.tsx](../src/customer/CustomerApp.tsx) · {               <PublicOrCustomer>                 <RefundPolicyPage />               </PublicOrCustomer>             } | See page module and auth/session state |

## Job Intelligence sections

The /admin/intelligence workspace contains Overview, Job Categories, Role Families, Job Roles, Skills Library, Classification Rules, Classification Review, Classification Tester, and Import and Export. They resolve through :section and share a tabbed workspace. Role/skill :id detail routes contain aliases, associations, related roles, rules, jobs and history; these are not separate sidebar pages. Inspect the current intelligenceTabs and content selection in IntelligencePage.tsx when changing navigation.

## State and data conventions

Administrator lists use LoadingSkeleton, EmptyState and ErrorState; protected loading must not flash restricted content. Customer views use the customer Feedback components and own session provider. Filter URL state is preserved by the relevant page; forms use executable shared validators. Unknown paths return a deliberate not-found state. The API catalog gives operation/query dependencies and the codebase pages give exact imported components.

Explicit routes: 51; wildcard fallbacks are not counted as screens. The role, about, guide, comparison and blog pages are server-rendered, not React ([Public pages](SEO-PUBLIC-PAGES.md)). Operational /robots.txt, /llms.txt, /sitemap.xml and /sitemaps/* are server document routes, listed in [SEO/deployment](21-DEPLOYMENT-INFRASTRUCTURE.md), not React screens.


```mermaid
flowchart TB
 entry["BrowserRouter in main.tsx"]:::ui --> app["App path dispatch"]:::ui
 app --> public["Landing and auth cards"]:::ui
 app --> admin["AdminApp"]:::ui
 app --> customer["CustomerApp"]:::ui
 admin --> al["AdminLayout - session gate"]:::service
 customer --> publicOr["PublicOrCustomer layout"]:::service
 customer --> protected["ProtectedCustomer"]:::service
 protected --> login["Guest redirect to login"]:::error
 protected --> restricted["Restricted or error recovery"]:::error
 protected --> layout["CustomerLayout"]:::ui
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```

Jobs opens one searchable feed at /explore. The default feed places up to eight personalized matches first and deduplicates cards by job ID. /home redirects to the feed and preserves search parameters. Profile is under Account. Text inputs, textareas and select fields use the shared white field surface.
