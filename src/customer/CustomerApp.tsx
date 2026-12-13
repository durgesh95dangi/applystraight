import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { CustomerLayout } from "@/components/customer/CustomerNavigation";
import { ErrorState, LoadingSkeleton } from "@/components/customer/Feedback";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import {
  CustomerSessionProvider,
  useCustomerSession,
} from "@/lib/customer/session";
import {
  CompaniesDirectoryPage,
  CompanyProfilePage,
  ExplorePage,
  JobDetailPage,
} from "./FoundationPages";
import { PrivacyPage, TermsPage } from "./LegalPages";
import OnboardingPage from "./OnboardingPage";
import { JobDetailsOverlay } from "./JobDetailsOverlay";
import {
  AccountSettingsPage,
  PreferencesEditPage,
  ProfileEditPage,
  ProfileOverviewPage,
} from "./ProfilePages";

function ProtectedCustomer({
  hideNavigation = false,
  children,
}: {
  hideNavigation?: boolean;
  children: ReactNode;
}) {
  const location = useLocation();
  const { status, data, error, refresh, signOut } = useCustomerSession();

  if (status === "loading") {
    return (
      <CustomerLayout session={null} hideNavigation={hideNavigation}>
        <CustomerPageContainer>
          <LoadingSkeleton rows={3} />
        </CustomerPageContainer>
      </CustomerLayout>
    );
  }

  if (status === "guest") {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  if (status === "restricted" || status === "error") {
    return (
      <CustomerLayout session={null} hideNavigation>
        <CustomerPageContainer>
          <ErrorState
            title={
              status === "restricted"
                ? "Account access restricted"
                : "Could not load your account"
            }
            description={error || "Please try again."}
            onRetry={() => void refresh()}
          />
        </CustomerPageContainer>
      </CustomerLayout>
    );
  }

  if (data?.profile.role === "admin") {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <CustomerLayout
      session={data}
      onSignOut={signOut}
      hideNavigation={hideNavigation}
    >
      {children}
    </CustomerLayout>
  );
}

function PublicOrCustomer({ children }: { children: ReactNode }) {
  const { status, data, signOut } = useCustomerSession();
  const session = status === "authenticated" ? data : null;
  return (
    <CustomerLayout session={session} onSignOut={session ? signOut : undefined}>
      {children}
    </CustomerLayout>
  );
}

function JobsRedirect() {
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: "/explore", search, hash }} />;
}

export default function CustomerApp() {
  return (
    <CustomerSessionProvider>
      <JobDetailsOverlay>
        <Routes>
          <Route
            path="/onboarding"
            element={
              <ProtectedCustomer hideNavigation>
                <OnboardingPage />
              </ProtectedCustomer>
            }
          />
          <Route path="/home" element={<JobsRedirect />} />
          <Route
            path="/profile"
            element={
              <ProtectedCustomer>
                <ProfileOverviewPage />
              </ProtectedCustomer>
            }
          />
          <Route
            path="/profile/edit"
            element={
              <ProtectedCustomer>
                <ProfileEditPage />
              </ProtectedCustomer>
            }
          />
          <Route
            path="/profile/preferences"
            element={
              <ProtectedCustomer>
                <PreferencesEditPage />
              </ProtectedCustomer>
            }
          />
          <Route
            path="/profile/settings"
            element={
              <ProtectedCustomer>
                <AccountSettingsPage />
              </ProtectedCustomer>
            }
          />
          <Route
            path="/explore"
            element={
              <PublicOrCustomer>
                <ExplorePage />
              </PublicOrCustomer>
            }
          />
          <Route
            path="/jobs/:slug"
            element={
              <PublicOrCustomer>
                <JobDetailPage />
              </PublicOrCustomer>
            }
          />
          <Route
            path="/companies"
            element={
              <PublicOrCustomer>
                <CompaniesDirectoryPage />
              </PublicOrCustomer>
            }
          />
          <Route
            path="/companies/:slug"
            element={
              <PublicOrCustomer>
                <CompanyProfilePage />
              </PublicOrCustomer>
            }
          />
          <Route
            path="/privacy"
            element={
              <PublicOrCustomer>
                <PrivacyPage />
              </PublicOrCustomer>
            }
          />
          <Route
            path="/terms"
            element={
              <PublicOrCustomer>
                <TermsPage />
              </PublicOrCustomer>
            }
          />
        </Routes>
      </JobDetailsOverlay>
    </CustomerSessionProvider>
  );
}
