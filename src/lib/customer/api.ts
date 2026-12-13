export class CustomerApiError extends Error {
  status: number;
  code?: string;
  fields?: Record<string, string>;
  constructor(
    status: number,
    message: string,
    code?: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export async function customerRequest<T>(
  input: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(input, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
  });
  const text = await response.text();
  let body: Record<string, unknown> | null = null;
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    throw new CustomerApiError(
      response.status,
      typeof body?.error === "string"
        ? body.error
        : "We could not complete this request. Please try again.",
      typeof body?.code === "string" ? body.code : undefined,
      body?.fields && typeof body.fields === "object"
        ? (body.fields as Record<string, string>)
        : undefined,
    );
  }
  return body as T;
}
