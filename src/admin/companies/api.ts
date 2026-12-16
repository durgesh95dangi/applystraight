import { useEffect, useRef, useState } from "react";
import type { Company, FieldErrors } from "../../shared/companies";

export class ApiError extends Error {
  status: number;
  code?: string;
  fields?: FieldErrors;
  company?: Pick<Company, "id" | "name" | "website_domain">;
  board?: { id: string; company_id: string; company_name: string };
  constructor(
    status: number,
    body: {
      error?: string;
      code?: string;
      fields?: FieldErrors;
      company?: ApiError["company"];
      board?: ApiError["board"];
    },
  ) {
    super(body.error || "We couldn’t complete this request. Please try again.");
    this.status = status;
    this.code = body.code;
    this.fields = body.fields;
    this.company = body.company;
    this.board = body.board;
  }
}
export async function companyRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
    });
  } catch {
    throw new ApiError(0, { error: "Check your connection and try again." });
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) window.location.replace("/admin/login");
    if (response.status === 403) window.location.reload();
    throw new ApiError(
      response.status,
      response.status >= 500
        ? {
            error: "Services are temporarily unavailable. Please try again.",
          }
        : body,
    );
  }
  return body as T;
}
export function useCompanyResource<T>(
  path: string,
  options: { refreshMs?: number; keepPreviousData?: boolean } = {},
) {
  const { refreshMs, keepPreviousData } = options;
  // Live search lists: keep the last results on screen while the next ones
  // load, instead of flashing a loading state on every pause in typing.
  const lastData = useRef<T | undefined>(undefined);
  const [revision, setRevision] = useState(0);
  // Optional quiet refresh: re-fetch in the background and swap the data in
  // without showing the loading state, only while the tab is visible.
  useEffect(() => {
    if (!refreshMs) return;
    let controller: AbortController | undefined;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      companyRequest<T>(path, { signal })
        .then((data) => {
          if (!signal.aborted)
            setState((current) =>
              current.path === path && !current.loading
                ? { path, data, loading: false }
                : current,
            );
        })
        .catch(() => undefined);
    }, refreshMs);
    return () => {
      clearInterval(timer);
      controller?.abort();
    };
  }, [path, refreshMs]);
  const [state, setState] = useState<{
    path: string;
    data?: T;
    error?: ApiError;
    loading: boolean;
  }>({ path, loading: true });
  useEffect(() => {
    const controller = new AbortController();
    setState({ path, loading: true });
    companyRequest<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ path, data, loading: false });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({ path, error, loading: false });
      });
    return () => controller.abort();
  }, [path, revision]);
  const current =
    state.path === path
      ? state
      : { loading: true, data: undefined, error: undefined };
  if (current.data !== undefined) lastData.current = current.data;
  if (keepPreviousData && current.loading && lastData.current !== undefined)
    return {
      loading: false,
      refreshing: true,
      data: lastData.current,
      error: undefined,
      reload: () => setRevision((value) => value + 1),
    };
  return {
    ...current,
    refreshing: false,
    reload: () => setRevision((value) => value + 1),
  };
}
export function saveCompany(data: unknown, company?: Company) {
  return companyRequest<Company>(
    `/api/admin/companies${company ? `/${company.id}` : ""}`,
    {
      method: company ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    },
  );
}
