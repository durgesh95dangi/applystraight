import { useEffect, useState } from "react";
import { useLocation, useOutletContext } from "react-router-dom";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: "admin";
};
type AccessState = {
  user: AdminUser | null;
  verifiedPath: string;
  pending: boolean;
  error: "unavailable" | "denied" | null;
};

export function useAdminAccess() {
  const { pathname } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<AccessState>({
    user: null,
    verifiedPath: "",
    pending: true,
    error: null,
  });
  useEffect(() => {
    const controller = new AbortController();
    let sequence = 0;
    let inFlight = false;
    async function verify() {
      if (inFlight) return;
      inFlight = true;
      const current = ++sequence;
      setState((previous) => ({
        ...previous,
        // Keep an already verified page stable during background revalidation.
        // A new pathname is still gated before its content can be rendered.
        pending: previous.user === null || previous.verifiedPath !== pathname,
        error: null,
      }));
      try {
        const response = await fetch("/api/admin/session", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted || current !== sequence) return;
        if (response.status === 401) {
          setState({
            user: null,
            verifiedPath: "",
            pending: true,
            error: null,
          });
          window.location.replace("/admin/login");
          return;
        }
        if (response.status === 403) {
          setState({
            user: null,
            verifiedPath: "",
            pending: false,
            error: "denied",
          });
          return;
        }
        if (!response.ok) throw new Error("Unavailable");
        const { user } = await response.json();
        if (
          !user ||
          user.role !== "admin" ||
          ![user.id, user.name, user.email].every(
            (value) => typeof value === "string",
          )
        )
          throw new Error("Invalid session response");
        if (!controller.signal.aborted && current === sequence)
          setState({
            user,
            verifiedPath: pathname,
            pending: false,
            error: null,
          });
      } catch {
        if (!controller.signal.aborted && current === sequence)
          setState({
            user: null,
            verifiedPath: "",
            pending: false,
            error: "unavailable",
          });
      } finally {
        inFlight = false;
      }
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void verify();
    };
    void verify();
    window.addEventListener("focus", verify);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      window.removeEventListener("focus", verify);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname, attempt]);
  return {
    ...state,
    pending: state.pending || state.verifiedPath !== pathname,
    retry: () => setAttempt((value) => value + 1),
  };
}

export function useAdminUser() {
  return useOutletContext<AdminUser>();
}
