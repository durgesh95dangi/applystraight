import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { authClient, friendlyError } from "../auth-client";
import type { CustomerOnboardingData } from "../../shared/customer";
import { capture, identifyUser, resetAnalytics } from "../analytics";
import { CustomerApiError, customerRequest } from "./api";

export type CustomerSessionStatus =
  "loading" | "guest" | "authenticated" | "restricted" | "error";

type CustomerSessionContextValue = {
  status: CustomerSessionStatus;
  data: CustomerOnboardingData | null;
  error: string;
  refresh: () => Promise<void>;
  setData: (next: CustomerOnboardingData) => void;
  signOut: () => Promise<void>;
};

const CustomerSessionContext =
  createContext<CustomerSessionContextValue | null>(null);

export function CustomerSessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<CustomerSessionStatus>("loading");
  const [data, setData] = useState<CustomerOnboardingData | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const payload = await customerRequest<
        | { authenticated: false }
        | ({ authenticated: true } & CustomerOnboardingData)
      >("/api/customer/session");
      if (!payload.authenticated) {
        setData(null);
        setStatus("guest");
        return;
      }
      setData({
        profile: payload.profile,
        preferences: payload.preferences,
      });
      setStatus("authenticated");
      identifyUser(payload.profile.user_id, {
        role: payload.profile.role,
        onboarding_next: payload.profile.onboarding_next,
        roles_saved: payload.preferences?.roles?.length ?? 0,
      });
      // One "visit" per browser tab session of a signed-in customer: how
      // often and when people come back (password, Google or kept session).
      try {
        if (!sessionStorage.getItem("applystraight.visit")) {
          sessionStorage.setItem("applystraight.visit", "1");
          capture("app_visit", {
            onboarding_next: payload.profile.onboarding_next,
          });
        }
      } catch {
        // No storage: skip the visit event.
      }
    } catch (err) {
      if (err instanceof CustomerApiError) {
        if (err.status === 401) {
          setData(null);
          setStatus("guest");
          return;
        }
        if (err.status === 403) {
          setData(null);
          setError(err.message);
          setStatus("restricted");
          return;
        }
        setError(err.message);
      } else {
        setError(friendlyError(err));
      }
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    await authClient.signOut();
    capture("signed_out");
    resetAnalytics();
    // Dec 14 review: after signing out, go to the home page, not the sign-in
    // page. A full load, so "/" reaches the homepage gate.
    window.location.assign("/");
  }, []);

  return (
    <CustomerSessionContext.Provider
      value={{ status, data, error, refresh, setData, signOut }}
    >
      {children}
    </CustomerSessionContext.Provider>
  );
}

/** Session if rendered inside CustomerSessionProvider, otherwise null. */
export function useOptionalCustomerSession() {
  return useContext(CustomerSessionContext);
}

export function useCustomerSession() {
  const ctx = useContext(CustomerSessionContext);
  if (!ctx) {
    throw new Error(
      "useCustomerSession must be used within CustomerSessionProvider",
    );
  }
  return ctx;
}
