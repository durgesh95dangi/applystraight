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
import {
  PricingPage,
  PrivacyPage,
  RefundPolicyPage,
  TermsPage,
} from "./LegalPages";
import {
  NameStep,
  OnboardingResume,
  PreferencesStep,
  PasswordStep,
  RoleStep,
} from "./OnboardingFlow";
import { JobDetailsOverlay } from "./JobDetailsOverlay";
import { SavedJobsPage } from "./SavedJobsPage";
import { WelcomePage } from "./WelcomePage";
import {
  draftNextStep,
  MATCHES_PATH,
  readOnboardingDraft,
  WELCOME_PATH,
} from "@/lib/customer/onboarding-draft";
import { MatchesPage } from "./MatchesPage";
import {
  onboardingPaths,
  sanitizeCustomerRedirect,
  type CustomerOnboardingData,
  type OnboardingNext,
} from "../shared/customer";

const STEP_ORDER: OnboardingNext[] = [
  "name",
  "role",
  "password",
  "preferences",
  "done",
];
/** Pages a signed-in person may open before finishing onboarding. */
const ALWAYS_OPEN = ["/privacy", "/terms", "/pricing", "/refund-policy"];

/**
 * Keeps a signed-in person on the onboarding screen that fits their saved
 * step: no skipping ahead, and a finished person never sees onboarding
 * again. Earlier steps stay open so Back works. The step itself lives on
 * the server (profile.onboarding_next); the API also refuses out-of-order
 * steps. Returns where to go, or null to stay.
 */
function onboardingRedirect(
  data: CustomerOnboardingData | null,
  pathname: string,
  search: string,
): string | null {
  if (!data || data.profile.role === "admin") return null;
  const next = data.profile.onboarding_next;
  const params = new URLSearchParams(search);
  // The aha screen comes right after the last question: open once the
  // questions are answered, otherwise back to the question still open.
  if (pathname === MATCHES_PATH) {
    if (next === "done") return null;
    const keep = params.get("next");
    return (
      onboardingPaths[next] + (keep ? `?next=${encodeURIComponent(keep)}` : "")
    );
  }
  if (pathname === "/onboarding" || pathname.startsWith("/onboarding/")) {
    // The last question was just answered (saving it marks onboarding done
    // before the page moves on): the matches screen comes next, not Explore.
    if (next === "done" && pathname === onboardingPaths.preferences) {
      const keep = params.get("next");
      return MATCHES_PATH + (keep ? `?next=${encodeURIComponent(keep)}` : "");
    }
    if (next === "done")
      return sanitizeCustomerRedirect(params.get("next"), "/explore");
    if (pathname === "/onboarding") return null;
    const page = STEP_ORDER.find((s) => onboardingPaths[s] === pathname);
    if (!page || STEP_ORDER.indexOf(page) > STEP_ORDER.indexOf(next)) {
      const keep = params.get("next");
      return (
        onboardingPaths[next] +
        (keep ? `?next=${encodeURIComponent(keep)}` : "")
      );
    }
    return null;
  }
  if (next === "done" || ALWAYS_OPEN.includes(pathname)) return null;
  // Remember where they were going and return there once done.
  return `${onboardingPaths[next]}?next=${encodeURIComponent(pathname + search)}`;
}
import {
  AccountSettingsPage,
  PreferencesEditPage,
  ProfileEditPage,
  ProfileOverviewPage,
} from "./ProfilePages";

/**
 * Signed-out visitors answer the onboarding questions before they sign up.
 * Same rule as onboardingRedirect: no skipping past an unanswered question;
 * earlier screens stay open so Back works. Their step comes from the answers
 * kept in this browser.
 */
function guestOnboardingRedirect(
  pathname: string,
  search: string,
): string | null {
  if (pathname === "/onboarding") return null;
  const next = draftNextStep(readOnboardingDraft());
  const page = STEP_ORDER.find((s) => onboardingPaths[s] === pathname);
  // The password is set after the email code, so it needs an account.
  if (page === "password")
    return next === "done" ? "/signup" : onboardingPaths[next];
  if (
    next !== "done" &&
    (!page || STEP_ORDER.indexOf(page) > STEP_ORDER.indexOf(next))
  ) {
    const keep = new URLSearchParams(search).get("next");
    return (
      onboardingPaths[next] + (keep ? `?next=${encodeURIComponent(keep)}` : "")
    );
  }
  return null;
}

function ProtectedCustomer({
  hideNavigation = false,
  allowGuest = false,
  children,
}: {
  hideNavigation?: boolean;
  /** Onboarding questions: signed-out visitors answer them before sign-up. */
  allowGuest?: boolean;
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

  if (status === "guest" && allowGuest) {
    const redirect = guestOnboardingRedirect(
      location.pathname,
      location.search,
    );
    if (redirect) return <Navigate to={redirect} replace />;
    return (
      <CustomerLayout session={null} hideNavigation={hideNavigation}>
        {children}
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

  const redirect = onboardingRedirect(data, location.pathname, location.search);
  if (redirect) return <Navigate to={redirect} replace />;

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
  const location = useLocation();
  const session = status === "authenticated" ? data : null;
  // The server already sends an administrator away (server/admin-home.ts);
  // this covers links followed inside the app.
  if (session?.profile.role === "admin")
    return <Navigate to="/admin/dashboard" replace />;
  const redirect = onboardingRedirect(
    session,
    location.pathname,
    location.search,
  );
  if (redirect) return <Navigate to={redirect} replace />;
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
          {(
            [
              ["/onboarding", <OnboardingResume />],
              [onboardingPaths.name, <NameStep />],
              [onboardingPaths.role, <RoleStep />],
              [onboardingPaths.password, <PasswordStep />],
              [onboardingPaths.preferences, <PreferencesStep />],
              [MATCHES_PATH, <MatchesPage />],
            ] as const
          ).map(([path, page]) => (
            <Route
              key={path}
              path={path}
              element={
                <ProtectedCustomer hideNavigation allowGuest>
                  {page}
                </ProtectedCustomer>
              }
            />
          ))}
          <Route
            path={WELCOME_PATH}
            element={
              <ProtectedCustomer hideNavigation>
                <WelcomePage />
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
            path="/saved"
            element={
              <ProtectedCustomer>
                <SavedJobsPage />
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
          <Route
            path="/pricing"
            element={
              <PublicOrCustomer>
                <PricingPage />
              </PublicOrCustomer>
            }
          />
          <Route
            path="/refund-policy"
            element={
              <PublicOrCustomer>
                <RefundPolicyPage />
              </PublicOrCustomer>
            }
          />
        </Routes>
      </JobDetailsOverlay>
    </CustomerSessionProvider>
  );
}
