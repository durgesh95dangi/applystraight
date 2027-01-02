import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { BackIcon, MailIcon } from "@/components/ui/icons";
import { useAuth } from "@/auth";
import {
  authClient,
  fetchAuthOptions,
  friendlyError,
  type AuthOptions,
} from "@/lib/auth-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PhoneAction } from "@/components/customer/StepShell";
import { capture } from "@/lib/analytics";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FREE_TRIAL_ON, TRIAL_NOTE, TRIAL_TITLE } from "@/shared/paywall";
import {
  onboardingPaths,
  sanitizeCustomerRedirect,
  type OnboardingNext,
} from "@/shared/customer";
import {
  anonymousIdHeader,
  track,
  trackView,
} from "@/lib/onboarding-analytics";
import {
  applyOnboardingDraft,
  draftComplete,
  draftNextStep,
  KEEP_ANSWERS,
  pathAfterDraft,
  readOnboardingDraft,
  saveOnboardingDraft,
} from "@/lib/customer/onboarding-draft";
import { AuthCard } from "./AuthCard";

/**
 * Customer sign-up and sign-in.
 * Sign-up (21 Dec 2026): two buttons only, "Sign up with Google" and "Sign
 * up with email"; email opens the address field, without Google
 * (Durga, 26 Dec 2026; Back shows both again), then a 6-digit code.
 * The email form also asks for the full name (Durga, 2 Jan 2027).
 * Sign-in (/login): email + password, Google, or "Email me a code". Most
 * accounts are made with a code and have no password, so the code must always
 * be a way back in (2 Jan 2027: people were locked out without it).
 * Sign-up comes last: /signup first sends a visitor through the onboarding
 * questions, and their answers are saved to the account once signed in.
 */

const PENDING_KEY = "applystraight.pending-code";
const CODE_LENGTH = 6;
const MAX_TRIES = 5;

type PendingCode = {
  email: string;
  sentAt: number;
  next: string | null;
  /** The code was asked for on /login, so Back and expiry return there. */
  from?: "login";
};

function readPending(): PendingCode | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    const value = raw ? (JSON.parse(raw) as PendingCode) : null;
    return value && typeof value.email === "string" ? value : null;
  } catch {
    return null;
  }
}

function writePending(value: PendingCode | null) {
  try {
    if (value) sessionStorage.setItem(PENDING_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Private mode without storage: the verify screen falls back to sign-up.
  }
}

/** After a sign-in, the server says which screen comes next. */
async function destinationAfterSignIn(next: string | null): Promise<string> {
  // Answers given before sign-up are saved to the new account first.
  try {
    const saved = await applyOnboardingDraft();
    if (saved) {
      const path = pathAfterDraft(saved, next);
      // A new account is offered a password once; "Skip for now" goes on.
      return saved.profile.onboarding_next === "done"
        ? `/set-password?new=1&next=${encodeURIComponent(path)}`
        : path;
    }
  } catch {
    // Kept in the browser; the onboarding screens ask for what is missing.
  }
  try {
    const response = await fetch("/api/customer/session", {
      credentials: "same-origin",
    });
    const body = (await response.json()) as {
      authenticated?: boolean;
      profile?: { role?: string; onboarding_next?: OnboardingNext };
    };
    if (body.profile?.role === "admin") return "/admin/dashboard";
    const step = body.profile?.onboarding_next ?? "done";
    if (step === "done") return sanitizeCustomerRedirect(next, "/explore");
    const path = onboardingPaths[step];
    return next ? `${path}?next=${encodeURIComponent(next)}` : path;
  } catch {
    return "/onboarding";
  }
}

function Notice({ error, children }: { error?: boolean; children: string }) {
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

export function EmailCodeSignUp({ mode }: { mode: "sign-up" | "sign-in" }) {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get("next");
  const [options, setOptions] = useState<AuthOptions | null>(null);
  const [email, setEmail] = useState(() => readPending()?.email ?? "");
  const [password, setPassword] = useState("");
  const [name, setName] = useState(() => readOnboardingDraft()?.name ?? "");
  const [busy, setBusy] = useState<"email" | "code" | "google" | null>(null);
  // Wrong password: the account may never have had one.
  const [suggestCode, setSuggestCode] = useState(false);
  const [error, setError] = useState("");
  const notice =
    params.get("updated") === "1" || params.get("reset") === "1"
      ? "Your password was updated. Sign in with your new password."
      : "";

  useEffect(() => {
    void fetchAuthOptions().then(setOptions);
  }, []);
  // Sign-up comes after the matches screen, with two ways in: Google or email.
  const answered = mode === "sign-up" && draftComplete();
  // "Sign up with email" opens the email field (already open when a code
  // was just sent, or when Google sign-in is not set up).
  const [emailOpen, setEmailOpen] = useState(
    () =>
      mode === "sign-in" ||
      (params.get("google") !== "failed" && Boolean(readPending()?.email)),
  );
  const showEmailForm = emailOpen || (options !== null && !options.google);
  // Email was chosen: only the email step shows.
  const emailChosen = mode === "sign-up" && emailOpen;
  useEffect(() => {
    if (loading || session?.user.emailVerified) return;
    // Not yet shown: a visitor with questions left is sent to them first.
    if (mode === "sign-up" && !session && !draftComplete()) return;
    trackView("signup_viewed", {
      source: next?.startsWith("/jobs/") ? "job_link" : "direct",
      page: mode === "sign-up" ? "signup" : "login",
    });
  }, [loading, session, next, mode]);

  if (!loading && session?.user.emailVerified && !busy)
    return (
      <Navigate
        to={
          next ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding"
        }
        replace
      />
    );

  // New visitors answer the onboarding questions first; email comes last.
  if (mode === "sign-up" && !loading && !session && !busy && !draftComplete()) {
    const path = onboardingPaths[draftNextStep(readOnboardingDraft())];
    return (
      <Navigate
        to={next ? `${path}?next=${encodeURIComponent(next)}` : path}
        replace
      />
    );
  }

  async function signInWithPassword(clean: string) {
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setBusy("email");
    try {
      const { error } = await authClient.signIn.email({
        email: clean,
        password,
      });
      if (error) throw error;
      capture("signed_in", { method: "password" });
      window.location.replace(await destinationAfterSignIn(next));
    } catch (err) {
      setError(friendlyError(err));
      setSuggestCode(true);
      setBusy(null);
    }
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitEmail(mode === "sign-in" ? "password" : "code");
  }

  async function submitEmail(way: "password" | "code") {
    const clean = email.trim().toLowerCase();
    const fullName = name.replace(/\s+/g, " ").trim();
    setError("");
    setSuggestCode(false);
    if (mode === "sign-up" && !fullName) {
      setError("Enter your full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Enter a valid email address, like name@example.com.");
      return;
    }
    if (way === "password") {
      await signInWithPassword(clean);
      return;
    }
    setBusy(mode === "sign-in" ? "code" : "email");
    if (mode === "sign-up") {
      // Saved to the account with the other answers once they are signed in.
      saveOnboardingDraft({ name: fullName });
      track("signup_method_chosen", { method: "email" });
    }
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email: clean,
        type: "sign-in",
        fetchOptions: { headers: anonymousIdHeader() },
      });
      if (error) throw error;
      writePending({
        email: clean,
        sentAt: Date.now(),
        next,
        ...(mode === "sign-in" ? { from: "login" as const } : {}),
      });
      navigate(next ? `/verify?next=${encodeURIComponent(next)}` : "/verify");
    } catch (err) {
      setError(friendlyError(err));
      setBusy(null);
    }
  }

  async function continueWithGoogle() {
    setError("");
    setBusy("google");
    track("signup_method_chosen", { method: "google" });
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        // The onboarding resolver sends them to the right screen.
        callbackURL: next
          ? `/onboarding?next=${encodeURIComponent(next)}`
          : "/onboarding",
        errorCallbackURL:
          (mode === "sign-in" ? "/login" : "/signup") +
          "?google=failed" +
          (next ? `&next=${encodeURIComponent(next)}` : ""),
      });
      if (error) throw error;
    } catch (err) {
      setError(friendlyError(err));
      setBusy(null);
    }
  }

  const otherRoute =
    (mode === "sign-up" ? "/login" : "/signup") +
    (next ? `?next=${encodeURIComponent(next)}` : "");

  return (
    <AuthCard
      title={
        mode === "sign-in"
          ? "Welcome back"
          : FREE_TRIAL_ON
            ? TRIAL_TITLE
            : answered
              ? "Sign up to see your jobs"
              : "Create your account"
      }
      subtitle={
        mode === "sign-in"
          ? "Sign in to see your jobs."
          : (FREE_TRIAL_ON ? `${TRIAL_NOTE}. ` : "") +
            (emailChosen
              ? "Your answers are saved."
              : "Your answers are saved. Pick how you want to sign up.")
      }
      showSubtitle
      back={
        emailChosen && options?.google ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy !== null}
            onClick={() => {
              setError("");
              setEmailOpen(false);
            }}
          >
            <BackIcon />
            Back
          </Button>
        ) : undefined
      }
      footer={
        <div className="auth-links">
          {answered && (
            <p>
              <Link
                to={
                  onboardingPaths.role +
                  (next ? `?next=${encodeURIComponent(next)}` : "")
                }
                state={KEEP_ANSWERS}
              >
                Change my answers
              </Link>
            </p>
          )}
          <p>
            {mode === "sign-up"
              ? "Already have an account? "
              : "New to ApplyStraight? "}
            <Link to={otherRoute}>
              {mode === "sign-up" ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      }
    >
      {params.get("google") === "failed" && !error && (
        <Notice error>Google sign-in didn’t finish. Please try again.</Notice>
      )}
      {notice && !error && <Notice>{notice}</Notice>}
      {error && (
        <Notice error>
          {suggestCode
            ? `${error} Signed up with an email code? Use “Email me a code” below.`
            : error}
        </Notice>
      )}
      {options?.google && !emailChosen && (
        <>
          <GoogleButton
            loading={busy === "google"}
            disabled={busy !== null}
            onClick={() => void continueWithGoogle()}
            label={
              mode === "sign-up"
                ? "Sign up with Google"
                : "Continue with Google"
            }
          />
          {mode === "sign-in" && (
            <div
              className="flex items-center gap-3 py-2 text-xs text-muted-foreground"
              aria-hidden="true"
            >
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
          )}
        </>
      )}
      {/* Sign-up: two options only (21 Dec 2026). The email field
          takes their place. */}
      {mode === "sign-up" && !showEmailForm && (
        <Button
          type="button"
          variant="outline"
          disabled={busy !== null}
          onClick={() => setEmailOpen(true)}
          className="mt-3 h-12 w-full gap-2.5 text-base"
        >
          <MailIcon />
          Sign up with email
        </Button>
      )}
      {showEmailForm && (
        <form
          onSubmit={submitForm}
          noValidate
          className={
            mode === "sign-up"
              ? "animate-in duration-panel-close fade-in"
              : undefined
          }
        >
          {mode === "sign-up" && (
            <Label>
              Full name
              <Input
                name="name"
                autoComplete="name"
                autoFocus
                required
                maxLength={60}
                placeholder="e.g. Priya Sharma"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={(Boolean(error) && !name.trim()) || undefined}
              />
            </Label>
          )}
          <Label>
            Email address
            <Input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus={mode === "sign-in"}
              required
              maxLength={254}
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(error) || undefined}
            />
          </Label>
          {mode === "sign-in" && (
            <>
              <PasswordInput
                label="Password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(error) || undefined}
              />
              <Link
                className="forgot-link"
                to={
                  "/forgot-password" +
                  (next ? `?next=${encodeURIComponent(next)}` : "")
                }
              >
                Forgot password?
              </Link>
            </>
          )}
          <PhoneAction>
            <Button type="submit" disabled={busy !== null}>
              {mode === "sign-in"
                ? busy === "email"
                  ? "Signing in…"
                  : "Sign in"
                : busy === "email"
                  ? "Sending code…"
                  : "Send code"}
            </Button>
          </PhoneAction>
          {mode === "sign-in" && (
            <div className="space-y-2 pt-1 text-center">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full gap-2"
                disabled={busy !== null}
                onClick={() => void submitEmail("code")}
              >
                <MailIcon />
                {busy === "code" ? "Sending code…" : "Email me a code"}
              </Button>
              <p className="text-sm text-muted-foreground">
                No password? Type your email and we’ll send you a 6-digit code.
              </p>
            </div>
          )}
        </form>
      )}
      {mode === "sign-up" && (
        // .field-hint pulls itself up (negative margin) to sit under a form
        // field; under the sign-up buttons it needs room, or it overlaps.
        <div className="pt-9">
          <p className="field-hint">
            {showEmailForm &&
              "We’ll email you a 6-digit code to confirm your address. "}
            By continuing, you agree to our{" "}
            <Link className="text-link" to="/terms">
              Terms
            </Link>{" "}
            and{" "}
            <Link className="text-link" to="/privacy">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      )}
    </AuthCard>
  );
}

type VerifyState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "wrong"; triesLeft: number }
  | { kind: "expired" }
  | { kind: "locked" }
  | { kind: "error"; message: string };

export function VerifyCode() {
  const [params] = useSearchParams();
  const pending = readPending();
  const [options, setOptions] = useState<AuthOptions | null>(null);
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: CODE_LENGTH }, () => ""),
  );
  const [state, setState] = useState<VerifyState>({ kind: "idle" });
  const [wrongTries, setWrongTries] = useState(0);
  const [sentAt, setSentAt] = useState(pending?.sentAt ?? 0);
  const [now, setNow] = useState(() => Date.now());
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    void fetchAuthOptions().then(setOptions);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  // After a wrong code the boxes are cleared and re-enabled; start again at
  // the first one. This runs after the render that re-enables them.
  useEffect(() => {
    if (state.kind === "wrong" || state.kind === "error")
      boxes.current[0]?.focus();
  }, [state]);

  const resendSeconds = options?.code_resend_seconds ?? 60;
  const codeMinutes = options?.code_minutes ?? 10;
  const next = params.get("next") ?? pending?.next ?? null;
  const from = pending?.from;
  // Back to the page the code was asked for on. Without one (an old link, a
  // new tab) that is /login: sign-up would start the questions again.
  const askAgain =
    (pending && from !== "login" ? "/signup" : "/login") +
    (next ? `?next=${encodeURIComponent(next)}` : "");

  // A code is only valid for a few minutes; an old or missing one goes back.
  if (!pending || Date.now() - pending.sentAt > codeMinutes * 60_000 + 60_000)
    return <Navigate to={askAgain} replace />;
  const email = pending.email;
  const waitLeft = Math.max(
    0,
    Math.ceil((sentAt + resendSeconds * 1000 - now) / 1000),
  );

  async function submit(code: string) {
    if (code.length !== CODE_LENGTH || state.kind === "checking") return;
    setState({ kind: "checking" });
    setResent(false);
    try {
      const { error } = await authClient.signIn.emailOtp({ email, otp: code });
      if (error) throw error;
      writePending(null);
      if (from === "login") capture("signed_in", { method: "code" });
      track("code_verified", {
        attempts: wrongTries + 1,
        seconds_since_sent: Math.max(
          0,
          Math.round((Date.now() - sentAt) / 1000),
        ),
      });
      window.location.replace(await destinationAfterSignIn(next));
    } catch (err) {
      const code = (err as { code?: string }).code;
      const status = (err as { status?: number }).status;
      track("code_failed", {
        reason:
          code === "OTP_EXPIRED"
            ? "expired"
            : code === "TOO_MANY_ATTEMPTS"
              ? "too_many_attempts"
              : status === 429
                ? "rate_limited"
                : "invalid_code",
      });
      setDigits(Array.from({ length: CODE_LENGTH }, () => ""));
      if (code === "INVALID_OTP") {
        const used = wrongTries + 1;
        setWrongTries(used);
        setState(
          used >= MAX_TRIES
            ? { kind: "locked" }
            : { kind: "wrong", triesLeft: MAX_TRIES - used },
        );
      } else if (code === "OTP_EXPIRED") {
        setState({ kind: "expired" });
      } else if (code === "TOO_MANY_ATTEMPTS") {
        setState({ kind: "locked" });
      } else {
        setState({ kind: "error", message: friendlyError(err) });
      }
    }
  }

  function setDigit(index: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (clean.length > 1) {
      fill(clean, index);
      return;
    }
    const nextDigits = [...digits];
    nextDigits[index] = clean;
    setDigits(nextDigits);
    if (clean && index < CODE_LENGTH - 1) boxes.current[index + 1]?.focus();
    const code = nextDigits.join("");
    if (code.length === CODE_LENGTH) void submit(code);
  }

  /** A pasted or autofilled code fills every box and submits. */
  function fill(value: string, from = 0) {
    const clean = value.replace(/\D/g, "").slice(0, CODE_LENGTH - from);
    if (!clean) return;
    const nextDigits = [...digits];
    for (let i = 0; i < clean.length; i++) nextDigits[from + i] = clean[i];
    setDigits(nextDigits);
    const last = Math.min(from + clean.length, CODE_LENGTH - 1);
    boxes.current[last]?.focus();
    const code = nextDigits.join("");
    if (code.length === CODE_LENGTH) void submit(code);
  }

  function onKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      boxes.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      boxes.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      boxes.current[index + 1]?.focus();
    }
  }

  async function resend() {
    setResending(true);
    setResent(false);
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
        fetchOptions: { headers: anonymousIdHeader() },
      });
      if (error) throw error;
      const at = Date.now();
      writePending({ email, sentAt: at, next, ...(from ? { from } : {}) });
      setSentAt(at);
      setWrongTries(0);
      setState({ kind: "idle" });
      setResent(true);
      setDigits(Array.from({ length: CODE_LENGTH }, () => ""));
      boxes.current[0]?.focus();
    } catch (err) {
      setState({ kind: "error", message: friendlyError(err) });
    } finally {
      setResending(false);
    }
  }

  const blocked = state.kind === "expired" || state.kind === "locked";

  return (
    <AuthCard
      title="Check your email"
      subtitle="Enter the 6-digit code below."
      footer={
        <div className="auth-links">
          <p>
            Wrong address? <Link to={askAgain}>Change email</Link>
          </p>
        </div>
      }
    >
      <p className="text-center text-sm text-muted-foreground">
        We sent a 6-digit code to{" "}
        <strong
          className="font-semibold break-all text-foreground"
          data-private
        >
          {email}
        </strong>
        . It works for {codeMinutes} minutes. Can’t see it? Check your spam
        folder.
      </p>
      {state.kind === "wrong" && (
        <Notice error>
          {`That code didn’t work. ${state.triesLeft} ${state.triesLeft === 1 ? "try" : "tries"} left.`}
        </Notice>
      )}
      {state.kind === "expired" && (
        <Notice error>This code expired. Request a new code below.</Notice>
      )}
      {state.kind === "locked" && (
        <Notice error>Too many tries. Request a new code below.</Notice>
      )}
      {state.kind === "error" && <Notice error>{state.message}</Notice>}
      {resent && state.kind === "idle" && (
        <Notice>{`A new code is on its way to ${email}.`}</Notice>
      )}
      <fieldset
        className="flex justify-center gap-2"
        disabled={state.kind === "checking" || blocked}
      >
        <legend className="sr-only">6-digit code</legend>
        {digits.map((digit, index) => (
          <Input
            key={index}
            ref={(element) => {
              boxes.current[index] = element;
            }}
            aria-label={`Digit ${index + 1} of ${CODE_LENGTH}`}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            autoFocus={index === 0}
            maxLength={index === 0 ? CODE_LENGTH : 1}
            value={digit}
            onChange={(event) => setDigit(index, event.target.value)}
            onKeyDown={(event) => onKeyDown(index, event)}
            onPaste={(event: ClipboardEvent<HTMLInputElement>) => {
              event.preventDefault();
              fill(event.clipboardData.getData("text"), index);
            }}
            onFocus={(event) => event.target.select()}
            aria-invalid={state.kind === "wrong" || undefined}
            className="h-12 w-full max-w-11 min-w-0 px-0 text-center text-lg font-semibold tabular-nums"
          />
        ))}
      </fieldset>
      {state.kind === "checking" && (
        <p className="text-center text-sm text-muted-foreground" role="status">
          Checking your code…
        </p>
      )}
      <div className="text-center text-sm">
        {waitLeft > 0 && !blocked ? (
          <span className="text-muted-foreground" aria-live="polite">
            Resend code in {waitLeft}s
          </span>
        ) : (
          <Button
            type="button"
            variant={blocked ? "default" : "link"}
            className={blocked ? "min-h-11 w-full" : undefined}
            loading={resending}
            disabled={waitLeft > 0}
            onClick={() => void resend()}
          >
            {blocked ? "Send a new code" : "Resend code"}
          </Button>
        )}
        {blocked && waitLeft > 0 && (
          <p className="mt-2 text-muted-foreground">
            You can ask for a new code in {waitLeft}s.
          </p>
        )}
      </div>
    </AuthCard>
  );
}
