import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { sanitizeCustomerRedirect } from "@/shared/customer";
import { AuthCard } from "./AuthCard";
import { PasswordInput } from "./PasswordInput";

/**
 * From Settings, for accounts with no password yet (older email-code
 * accounts; new ones set it during onboarding, PasswordStep). "Not now"
 * goes back to `next`. With a password, the person can also sign in at
 * /login/password instead of waiting for a code.
 */

const MIN_LENGTH = 12;

/** True when the signed-in account has no password yet. */
export async function needsPassword(): Promise<boolean> {
  try {
    const response = await fetch("/api/customer/password", {
      credentials: "same-origin",
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { has_password?: boolean };
    return body.has_password === false;
  } catch {
    return false;
  }
}

export function SetPassword() {
  const [params] = useSearchParams();
  const next = sanitizeCustomerRedirect(params.get("next"), "/explore");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);

  // Someone who already has a password (or is signed out) has nothing to do here.
  useEffect(() => {
    let active = true;
    void fetch("/api/customer/password", { credentials: "same-origin" })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 401) {
          window.location.replace(
            `/login?next=${encodeURIComponent("/set-password")}`,
          );
          return;
        }
        const body = (await response.json().catch(() => null)) as {
          has_password?: boolean;
        } | null;
        if (body?.has_password) window.location.replace(next);
        else setChecking(false);
      })
      .catch(() => active && setChecking(false));
    return () => {
      active = false;
    };
  }, [next]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    setError("");
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== data.get("confirm")) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/customer/password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        code?: string;
      } | null;
      if (!response.ok && body?.code !== "PASSWORD_ALREADY_SET")
        throw new Error(
          body?.error ?? "We could not save your password. Please try again.",
        );
      window.location.replace(next);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "We could not connect. Check your connection and try again."
          : (err as Error).message,
      );
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Set a password"
      subtitle="Next time, sign in with your email and password instead of waiting for a code. You can still use a code whenever you like."
      showSubtitle
      footer={
        <div className="auth-links">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={busy}
            onClick={() => window.location.replace(next)}
          >
            Not now
          </Button>
        </div>
      }
    >
      {error && (
        <Alert
          variant="destructive"
          className="notice notice-error"
          role="alert"
        >
          <AlertDescription className="block text-inherit">
            {error}
          </AlertDescription>
        </Alert>
      )}
      <form onSubmit={submit} noValidate>
        <PasswordInput
          label="New password"
          name="password"
          autoComplete="new-password"
          required
          minLength={MIN_LENGTH}
          maxLength={128}
          autoFocus
          disabled={busy || checking}
          aria-describedby="set-password-hint"
        />
        <p className="field-hint" id="set-password-hint">
          Use at least {MIN_LENGTH} characters. A long, unique passphrase works
          well.
        </p>
        <PasswordInput
          label="Confirm password"
          name="confirm"
          autoComplete="new-password"
          required
          maxLength={128}
          disabled={busy || checking}
        />
        <Button type="submit" disabled={busy || checking}>
          {busy ? "Saving…" : "Save password"}
          <ArrowRight size={17} />
        </Button>
      </form>
    </AuthCard>
  );
}
