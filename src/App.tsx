import { BrandMark } from "@/components/ui/brand-mark";
import { Skeleton } from "./components/ui/skeleton";
import {
  lazy,
  Suspense,
  useEffect,
  useState,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { SuccessIcon } from "@/components/ui/icons";
import { useAuth } from "./auth";
import { authClient, friendlyError, signedInHome } from "./lib/auth-client";
import { useCustomerDocumentMeta } from "./lib/customer/seo";
import { sanitizeCustomerRedirect } from "./shared/customer";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { Card } from "./components/ui/card";
import { Alert, AlertDescription } from "./components/ui/alert";
import { AuthCard as AuthLayout } from "./components/auth/AuthCard";
import { PasswordInput } from "./components/auth/PasswordInput";
import { cn } from "@/lib/utils";
import { EmailCodeSignUp, VerifyCode } from "./components/auth/EmailCodeAuth";
import { SetPassword } from "./components/auth/SetPassword";

const AdminApp = lazy(() => import("./admin/AdminApp"));
const loadCustomerApp = () => import("./customer/CustomerApp");
const LazyCustomerApp = lazy(loadCustomerApp);
let ReadyCustomerApp: ComponentType | null = null;

/**
 * Loads the customer app before the first render, so a page the server
 * already sent as HTML is replaced by the same page and not by a skeleton.
 */
export async function preloadCustomerApp() {
  ReadyCustomerApp = (await loadCustomerApp()).default;
}
const DesignSystem = lazy(() => import("./DesignSystem"));

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="ApplyStraight home">
      <span className="brand-icon">
        <BrandMark className="size-6" strokeWidth={2.4} />
      </span>
      ApplyStraight
    </Link>
  );
}

function Header() {
  const { session } = useAuth();
  return (
    <header className="header">
      <Brand />
      <nav aria-label="Main navigation">
        <Link className="nav-about" to="/explore">
          Explore jobs
        </Link>
        <Link className="nav-about" to="/companies">
          Companies
        </Link>
        <Link
          className="nav-signin"
          to={session ? signedInHome(session.user) : "/login"}
        >
          {session ? "Dashboard" : "Sign in"}
        </Link>
        <Button asChild>
          <Link
            className="button button-small"
            to={session ? signedInHome(session.user) : "/signup"}
          >
            {session ? "Open workspace" : "Get started"}
          </Link>
        </Button>
      </nav>
    </header>
  );
}

/**
 * "/" is decided by the server (server/home-gate.ts): signed-in visitors are
 * redirected to /explore, guests get the ApplyStraight homepage. In-app links
 * to "/" never reach the server, so force a real page load. If this page was
 * itself a full load of "/" (no gate in front, e.g. vite preview), go to
 * /explore instead of looping.
 */
function RootEntry() {
  useEffect(() => {
    const entry = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    const loadedHere = entry ? new URL(entry.name).pathname === "/" : true;
    window.location.replace(loadedHere ? "/explore" : "/");
  }, []);
  return null;
}

function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <Alert
      variant={error ? "destructive" : "default"}
      className={`notice ${error ? "notice-error" : ""}`}
      role={error ? "alert" : "status"}
    >
      <AlertDescription className="block text-inherit">
        {children}
      </AlertDescription>
    </Alert>
  );
}

function PasswordFields({
  label = "Password",
  confirm = false,
  current = false,
}: {
  label?: string;
  confirm?: boolean;
  current?: boolean;
}) {
  return (
    <>
      <PasswordInput
        label={label}
        name="password"
        autoComplete={current ? "current-password" : "new-password"}
        minLength={current ? 1 : 12}
        maxLength={128}
        required
        aria-describedby={current ? undefined : "password-hint"}
      />
      {!current && (
        <p className="field-hint" id="password-hint">
          Use at least 12 characters. A long, unique passphrase works well.
        </p>
      )}
      {confirm && (
        <PasswordInput
          label="Confirm password"
          name="confirm"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
        />
      )}
    </>
  );
}

function LoginPasswordRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/login${search}`} replace />;
}

function AuthForm({
  mode,
  customerFlow = false,
  adminFlow = false,
}: {
  mode: "sign-in" | "sign-up" | "forgot-password" | "resend";
  customerFlow?: boolean;
  adminFlow?: boolean;
}) {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(
    params.get("updated") === "1" || params.get("reset") === "1"
      ? "Your password was updated. Sign in with your new password."
      : params.get("verified") === "1"
        ? "Email verified. Sign in to see your jobs."
        : "",
  );
  const copy = {
    "sign-in": [
      "Sign in to ApplyStraight",
      "Welcome back. Continue to your workspace.",
      "Sign in",
    ],
    "sign-up": [
      "Create your ApplyStraight account",
      "Set up your profile to personalize job discovery.",
      "Create account",
    ],
    "forgot-password": [
      "Let’s get you back in.",
      "We’ll email you a link to reset your password.",
      "Send reset link",
    ],
    resend: [
      "One more hello.",
      "Request a fresh email verification link.",
      "Resend verification",
    ],
  }[mode];
  async function resolveCustomerDestination(userRole?: string | null) {
    if (userRole === "admin") return "/admin/dashboard";
    if (!customerFlow) return signedInHome({ role: userRole });
    // Sign-in always lands on the jobs page (or a safe `next`), never on
    // profile setup; unfinished setup is offered from the jobs page instead.
    return sanitizeCustomerRedirect(params.get("next"), "/explore");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password") ?? "");
    setError("");
    setMessage("");
    setBusy(true);
    let navigating = false;
    try {
      if (mode === "sign-up") {
        if (password !== data.get("confirm")) {
          setError("The passwords do not match.");
          return;
        }
        const { error } = await authClient.signUp.email({
          name: String(data.get("name")).trim(),
          email,
          password,
        });
        if (error) throw error;
        setMessage(
          "If this address can be registered, check your inbox for a verification link. Open it before signing in.",
        );
      } else if (mode === "sign-in") {
        const { data: signedIn, error } = await authClient.signIn.email({
          email,
          password,
        });
        if (error) throw error;
        navigating = true;
        const destination = await resolveCustomerDestination(
          signedIn?.user?.role,
        );
        window.location.replace(destination);
      } else if (mode === "forgot-password") {
        const { error } = await authClient.requestPasswordReset({
          email,
          redirectTo: customerFlow ? "/reset-password" : "/auth/reset-password",
        });
        if (error) throw error;
        setMessage(
          "If an account exists for that email, you’ll receive a password reset link. Please check your inbox.",
        );
      } else {
        const { error } = await authClient.sendVerificationEmail({ email });
        if (error) throw error;
        setMessage(
          "If this address has an unverified account, a new verification link is on its way. Please check your inbox.",
        );
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      if (!navigating) setBusy(false);
    }
  }
  if (
    !busy &&
    !loading &&
    session?.user.emailVerified &&
    (mode === "sign-in" || mode === "sign-up")
  )
    return (
      <Navigate
        to={
          customerFlow
            ? sanitizeCustomerRedirect(params.get("next"), "/explore")
            : signedInHome(session.user)
        }
        replace
      />
    );
  const rawNext = params.get("next");
  const nextSuffix = rawNext ? `?next=${encodeURIComponent(rawNext)}` : "";
  const signInRoute = (customerFlow ? "/login" : "/auth/sign-in") + nextSuffix;
  const signUpRoute = (customerFlow ? "/signup" : "/auth/sign-up") + nextSuffix;
  const forgotRoute = customerFlow
    ? "/forgot-password"
    : "/auth/forgot-password";
  return (
    <AuthLayout
      title={copy[0]}
      subtitle={copy[1]}
      footer={
        <div className="auth-links">
          {adminFlow ? (
            <Link to="/admin/login">Back to sign in</Link>
          ) : mode === "sign-in" ? (
            <p>
              Don’t have an account? <Link to={signUpRoute}>Sign up</Link>
            </p>
          ) : (
            <p>
              Already have an account? <Link to={signInRoute}>Sign in</Link>
            </p>
          )}
        </div>
      }
    >
      {message && (
        <Notice>
          {message}
          {mode !== "sign-in" &&
            import.meta.env.DEV &&
            import.meta.env.VITE_LOCAL_INBOX && (
              <>
                {" "}
                <a
                  className="text-link"
                  href={import.meta.env.VITE_LOCAL_INBOX}
                >
                  Open local test inbox
                </a>
              </>
            )}
        </Notice>
      )}
      {error && <Notice error>{error}</Notice>}
      <form onSubmit={submit}>
        {mode === "sign-up" && (
          <Label>
            Name
            <Input
              name="name"
              type="text"
              autoComplete="name"
              maxLength={100}
              required
            />
          </Label>
        )}
        <Label>
          Email address
          <Input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="you@example.com"
          />
        </Label>
        {(mode === "sign-in" || mode === "sign-up") && (
          <PasswordFields
            current={mode === "sign-in"}
            confirm={mode === "sign-up"}
          />
        )}
        {mode === "sign-in" && (
          <Link className="forgot-link" to={forgotRoute}>
            Forgot your password?
          </Link>
        )}
        {mode === "sign-up" && (
          <p className="field-hint">
            By creating an account, you agree to our{" "}
            <Link className="text-link" to="/terms">
              Terms
            </Link>{" "}
            and{" "}
            <Link className="text-link" to="/privacy">
              Privacy Policy
            </Link>
            .
          </p>
        )}
        <Button disabled={busy} type="submit">
          {busy ? "One moment…" : copy[2]}
        </Button>
      </form>
      {(mode === "sign-in" || mode === "sign-up") && (
        <p className="auth-card-secondary">
          Waiting for your verification email?{" "}
          <Link to="/auth/resend">Resend verification</Link>
        </p>
      )}
    </AuthLayout>
  );
}

function useEmailToken() {
  const location = useLocation();
  const rawToken =
    new URLSearchParams(location.hash.slice(1)).get("token") ||
    new URLSearchParams(location.search).get("token");
  const [entry, setEntry] = useState<{
    key: string;
    token: string | null;
  }>(() => ({
    key: location.key,
    token: rawToken,
  }));

  useEffect(() => {
    if (rawToken) {
      setEntry({ key: location.key, token: rawToken });
      window.history.replaceState(window.history.state, "", location.pathname);
    } else if (entry.key !== location.key) {
      setEntry({ key: location.key, token: null });
    }
  }, [location.key, location.pathname, rawToken, entry.key]);

  if (rawToken) return rawToken;
  return entry.key === location.key ? entry.token : null;
}

function Callback() {
  const token = useEmailToken();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function complete() {
    if (!token || busy) return;
    setBusy(true);
    try {
      const { error } = await authClient.verifyEmail({ query: { token } });
      if (error) throw error;
      // Link verification belongs to the password pages (operators and
      // admins); customers verify with a code at /verify instead.
      navigate("/auth/sign-in?verified=1", { replace: true });
    } catch {
      setError(
        "This verification link is invalid or expired. Please request a new link.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthLayout
      title="Verify your email."
      subtitle="Confirm your address to finish signing up."
    >
      {error || !token ? (
        <>
          <Notice error>
            {error || "Open a valid verification link to continue."}
          </Notice>
          <Link to="/auth/resend">Request a new link</Link>
        </>
      ) : (
        <Button
          className="button full-width"
          onClick={complete}
          disabled={busy}
        >
          {busy ? "Confirming…" : "Verify email and continue"}
        </Button>
      )}
    </AuthLayout>
  );
}

function Protected({
  children,
  pending = false,
}: {
  children: ReactNode;
  pending?: boolean;
}) {
  const { session, loading } = useAuth();
  if (loading || (pending && !session))
    return (
      <main className="loading" role="status">
        Opening your space…
      </main>
    );
  if (!session?.user.emailVerified)
    return <Navigate to="/auth/sign-in" replace />;
  return children;
}

function PasswordUpdate({
  recovery = false,
  customerFlow = false,
  adminFlow = false,
}: {
  recovery?: boolean;
  customerFlow?: boolean;
  adminFlow?: boolean;
}) {
  const token = useEmailToken();
  const [searchParams] = useSearchParams();
  const rawNext = searchParams.get("next");
  const safeNext =
    rawNext === "/profile/settings" || rawNext === "/account" ? rawNext : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));
    setError("");
    if (password !== data.get("confirm")) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    let finished = false;
    try {
      const result = recovery
        ? await authClient.resetPassword({
            newPassword: password,
            token: token!,
          })
        : await authClient.changePassword({
            currentPassword: String(data.get("current")),
            newPassword: password,
            revokeOtherSessions: true,
          });
      if (result.error) throw result.error;
      const { error } = await authClient.signOut();
      if (error) {
        setError("Password updated. Use Sign out before signing in again.");
        return;
      }
      finished = true;
      // Customers sign in at /login (email + password); operators and
      // admins use the older password page.
      window.location.replace(
        adminFlow
          ? "/admin/login?updated=1"
          : customerFlow
            ? "/login?updated=1"
            : "/auth/sign-in?updated=1",
      );
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      if (!finished) setBusy(false);
    }
  }
  const form = (
    <AuthLayout
      title={
        recovery ? "A new password. A fresh start." : "Keep your account yours."
      }
      subtitle={
        recovery
          ? "Choose a new password, then sign in again."
          : "Confirm your current password to choose a new one."
      }
    >
      {recovery && !token ? (
        <>
          <Notice error>
            Open the link in your password reset email to continue.
          </Notice>
          <Button asChild>
            <Link
              className="button"
              to={customerFlow ? "/forgot-password" : "/auth/forgot-password"}
            >
              Request a reset link
            </Link>
          </Button>
        </>
      ) : (
        <>
          {error && <Notice error>{error}</Notice>}
          <form onSubmit={submit}>
            {!recovery && (
              <Label>
                Current password
                <Input
                  name="current"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Label>
            )}
            <PasswordFields label="New password" confirm />
            <Button className="button full-width" disabled={busy} type="submit">
              {busy ? "Updating…" : "Update password"}
            </Button>
          </form>
          <p className="field-hint">
            You’ll sign in again after updating your password.
          </p>
        </>
      )}
      <div className="auth-links">
        <Link
          to={
            recovery
              ? adminFlow
                ? "/admin/login"
                : customerFlow
                  ? "/login"
                  : "/auth/sign-in"
              : (safeNext ?? "/account")
          }
        >
          {recovery ? "Back to sign in" : "Back to your account"}
        </Link>
      </div>
    </AuthLayout>
  );
  return recovery ? form : <Protected pending={busy}>{form}</Protected>;
}

/**
 * /forgot: an administrator's forgotten password, both asking for the email
 * and, from the link in it, choosing the new password. No page links here.
 */
function AdminForgot() {
  const { hash } = useLocation();
  const linked = hash.startsWith("#token=");
  const [fromEmail, setFromEmail] = useState(linked);
  // The token leaves the address once read; stay on the password form.
  if (linked && !fromEmail) setFromEmail(true);
  return fromEmail ? (
    <PasswordUpdate recovery adminFlow />
  ) : (
    <AuthForm mode="forgot-password" adminFlow />
  );
}

function Account() {
  const { session } = useAuth();
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<{ created_at: string } | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setProfile(null);
    setProfileError(false);
    void fetch("/api/profile", { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Profile unavailable");
        const profile = await response.json();
        if (active) setProfile(profile);
      })
      .catch(() => {
        if (active) setProfileError(true);
      });
    return () => {
      active = false;
    };
  }, [session?.user.id]);
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const { error } = await authClient.signOut();
      if (error) throw error;
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }
  if (session?.user.role === "admin")
    return <Navigate to="/admin/dashboard" replace />;
  return (
    <main className="account-main">
      <div className="account-heading">
        <div>
          <span className="eyebrow">
            <span className="status-dot" /> YOUR PRIVATE SPACE
          </span>
          <h1>
            Welcome to your next chapter<span>.</span>
          </h1>
          <p>You’re in. This little corner of ApplyStraight is yours.</p>
        </div>
        <div className="account-avatar">
          {session?.user.email?.slice(0, 1).toUpperCase()}
        </div>
      </div>
      <div className="account-grid">
        <Card className="account-card gap-0 shadow-none">
          <div className="card-heading">
            <h2>Your account</h2>
            <span className="verified">
              <SuccessIcon size="sm" /> Verified
            </span>
          </div>
          <dl>
            <div>
              <dt>Email address</dt>
              <dd>{session?.user.email}</dd>
            </div>
            <div>
              <dt>Account status</dt>
              <dd>
                <span className="status-dot" /> Email confirmed
              </dd>
            </div>
            <div>
              <dt>Member since</dt>
              <dd>
                {profile ? (
                  new Date(profile.created_at).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })
                ) : profileError ? (
                  "Unavailable"
                ) : (
                  <Skeleton className="h-5 w-32" aria-label="Loading account" />
                )}
              </dd>
            </div>
          </dl>
          {profileError && (
            <Notice error>
              We couldn’t load your account record. Check that the database
              migration has been applied, then refresh.
            </Notice>
          )}
          <div className="account-card-actions">
            <Link className="text-link" to="/account/change-password">
              Change password
            </Link>
            <Button variant="outline" disabled={busy} onClick={signOut}>
              {busy ? "Signing out…" : "Sign out"}
            </Button>
          </div>
          {error && <Notice error>{error}</Notice>}
        </Card>
        <Card className="next-card gap-0 shadow-none">
          <span className="eyebrow">ROOM TO GROW</span>
          <h2>
            A beginning,
            <br />
            with possibility.
          </h2>
          <p>
            Your account is ready. This is the foundation; more of ApplyStraight
            can grow from here.
          </p>
          <span className="foundation-badge">
            <SuccessIcon /> First step, complete.
          </span>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link to="/home">Open Customer Home</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/onboarding">Configure job preferences</Link>
            </Button>
          </div>
        </Card>
      </div>
    </main>
  );
}

/** Tab titles of the account screens; the customer app sets its own. */
const ACCOUNT_TITLES: Record<string, string> = {
  "/login": "Sign in",
  "/signup": "Create your account",
  "/verify": "Check your email",
  "/set-password": "Set a password",
  "/forgot-password": "Reset your password",
  "/forgot": "Reset your password",
  "/reset-password": "Choose a new password",
  "/account": "Your account",
  "/account/change-password": "Change your password",
};

const customerAppPrefixes = [
  "/onboarding",
  "/home",
  "/explore",
  "/jobs",
  "/companies",
  "/profile",
  "/privacy",
  "/terms",
  "/pricing",
  "/refund-policy",
  "/welcome",
];

export default function App() {
  const { pathname } = useLocation();
  const CustomerApp = ReadyCustomerApp ?? LazyCustomerApp;
  const accountTitle = ACCOUNT_TITLES[pathname];
  useCustomerDocumentMeta({
    enabled: Boolean(accountTitle),
    title: accountTitle ?? "",
    description:
      "ApplyStraight shows tech and design jobs from company careers pages, newest first.",
    noindex: true,
  });
  const isAuthPage =
    pathname.startsWith("/auth/") ||
    pathname === "/login" ||
    // Dec 14 review: these showed the older app header above the shared
    // sign-in card; now they look like /login.
    pathname === "/login/password" ||
    pathname === "/set-password" ||
    pathname === "/signup" ||
    pathname === "/verify" ||
    pathname === "/forgot-password" ||
    pathname === "/forgot" ||
    pathname === "/reset-password" ||
    pathname === "/account/change-password";
  if (pathname === "/admin" || pathname.startsWith("/admin/"))
    return (
      <Suspense
        fallback={
          <main className="loading" role="status">
            <span className="sr-only">Opening administration…</span>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="mt-4 h-32 w-full" />
          </main>
        }
      >
        <AdminApp />
      </Suspense>
    );
  if (
    customerAppPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
    )
  ) {
    return (
      <Suspense
        fallback={
          <main className="loading" role="status">
            <span className="sr-only">Opening ApplyStraight…</span>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="mt-4 h-32 w-full" />
          </main>
        }
      >
        <CustomerApp />
      </Suspense>
    );
  }
  return (
    <div
      className={cn(
        "app",
        isAuthPage && "app-auth",
        // Sign-up is the last part of the quiz, so it has the same look.
        /^\/(signup|verify)\/?$/.test(pathname) && "public-site public-flow",
      )}
    >
      {!isAuthPage && <Header />}
      <Routes>
        <Route
          path="/design-system"
          element={
            <Suspense
              fallback={
                <Skeleton
                  className="m-6 h-32 w-full"
                  aria-label="Loading design system"
                />
              }
            >
              <DesignSystem />
            </Suspense>
          }
        />
        <Route path="/" element={<RootEntry />} />
        {/* Customers sign up with an emailed code and sign in with their
            password (or Google). */}
        <Route
          path="/login"
          element={<EmailCodeSignUp key="customer-sign-in" mode="sign-in" />}
        />
        <Route
          path="/signup"
          element={<EmailCodeSignUp key="customer-sign-up" mode="sign-up" />}
        />
        <Route path="/verify" element={<VerifyCode />} />
        {/* Optional password, offered after a code sign-in. */}
        <Route path="/set-password" element={<SetPassword />} />
        {/* /login itself is the password sign-in now; old links land there. */}
        <Route path="/login/password" element={<LoginPasswordRedirect />} />
        <Route
          path="/forgot-password"
          element={
            <AuthForm
              key="customer-forgot"
              mode="forgot-password"
              customerFlow
            />
          }
        />
        <Route
          path="/reset-password"
          element={<PasswordUpdate recovery customerFlow />}
        />
        {(["sign-in", "sign-up", "forgot-password", "resend"] as const).map(
          (mode) => (
            <Route
              key={mode}
              path={`/auth/${mode}`}
              element={<AuthForm key={mode} mode={mode} />}
            />
          ),
        )}
        <Route path="/forgot" element={<AdminForgot />} />
        <Route path="/auth/callback" element={<Callback />} />
        <Route
          path="/auth/reset-password"
          element={<PasswordUpdate recovery />}
        />
        <Route
          path="/account"
          element={
            <Protected>
              <Account />
            </Protected>
          }
        />
        <Route path="/account/change-password" element={<PasswordUpdate />} />
        <Route
          path="*"
          element={
            <main className="not-found">
              <span className="eyebrow">A LITTLE OFF THE PATH</span>
              <h1>This page isn’t here.</h1>
              <p>Let’s get you back to a fresh start.</p>
              <Button asChild>
                <Link className="button" to="/">
                  Back to home
                </Link>
              </Button>
            </main>
          }
        />
      </Routes>
    </div>
  );
}
