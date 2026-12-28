import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authClient, friendlyError } from "../lib/auth-client";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { AuthCard } from "../components/auth/AuthCard";
import { PasswordInput } from "../components/auth/PasswordInput";
import { Alert, AlertDescription } from "../components/ui/alert";

function ErrorNotice({ message }: { message: string }) {
  return (
    <Alert variant="destructive" className="notice notice-error">
      <AlertDescription className="text-inherit">{message}</AlertDescription>
    </Alert>
  );
}

export default function AdminLogin() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const updated = useSearchParams()[0].get("updated") === "1";
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/admin/session", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => {
        if (response.ok) window.location.replace("/admin/dashboard");
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const result = await authClient.signIn.email({
        email: String(data.get("email")).trim(),
        password: String(data.get("password")),
      });
      if (result.error) throw result.error;
      const response = await fetch("/api/admin/session", { cache: "no-store" });
      if (response.status === 403) {
        const signedOut = await authClient.signOut();
        if (signedOut.error) throw signedOut.error;
        setError("This account does not have administrator access.");
        return;
      }
      if (!response.ok) throw { status: response.status };
      window.location.replace("/admin/dashboard");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard
      admin
      title="Admin sign in"
      subtitle="Sign in with your authorized ApplyStraight account."
      footer={
        <div className="auth-links">
          <Link to="/">Back to ApplyStraight</Link>
        </div>
      }
    >
      {updated && !error && (
        <Alert className="notice" role="status">
          <AlertDescription className="block text-inherit">
            Your password was updated. Sign in with your new password.
          </AlertDescription>
        </Alert>
      )}
      {error && <ErrorNotice message={error} />}
      {error.includes("administrator access") && (
        <Link className="text-sm underline" to="/auth/sign-in">
          Sign in to standard account
        </Link>
      )}
      <form onSubmit={submit}>
        <Label>
          Email address
          <Input
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
          />
        </Label>
        <PasswordInput
          label="Password"
          name="password"
          autoComplete="current-password"
          maxLength={128}
          required
        />
        <Button type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in to admin"}
        </Button>
      </form>
    </AuthCard>
  );
}
