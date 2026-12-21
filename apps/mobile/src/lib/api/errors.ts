export interface ProblemFieldError {
  readonly field: string;
  readonly message: string;
  readonly code: string;
}

export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance?: string;
  readonly request_id?: string;
  readonly errors?: readonly ProblemFieldError[];
}

export interface VitalApiErrorOptions {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly type?: string;
  readonly requestId?: string;
  readonly errors?: readonly ProblemFieldError[];
  readonly isNetworkError?: boolean;
  readonly isTimeout?: boolean;
}

export class VitalApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly type: string;
  readonly requestId?: string;
  readonly errors?: readonly ProblemFieldError[];
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;

  constructor(options: VitalApiErrorOptions) {
    super(options.detail || options.title || `HTTP ${options.status}`);
    this.name = "VitalApiError";
    this.status = options.status;
    this.title = options.title;
    this.detail = options.detail;
    this.type = options.type ?? "about:blank";
    this.requestId = options.requestId;
    this.errors = options.errors;
    this.isNetworkError = options.isNetworkError ?? false;
    this.isTimeout = options.isTimeout ?? false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseFieldErrors(raw: unknown): readonly ProblemFieldError[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list: ProblemFieldError[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const field = typeof item.field === "string" ? item.field : "body";
    const message = typeof item.message === "string" ? item.message : "Invalid value";
    const code = typeof item.code === "string" ? item.code : "validation_error";
    list.push({ field, message, code });
  }
  return list.length > 0 ? list : undefined;
}

export function parseApiErrorResponse(
  status: number,
  rawBody: string,
  headerRequestId?: string | null
): VitalApiError {
  const fallbackTitle = `Request failed (${status})`;
  let title = fallbackTitle;
  let detail = rawBody.trim() || fallbackTitle;
  let type = "about:blank";
  let requestId = headerRequestId ?? undefined;
  let fieldErrors: readonly ProblemFieldError[] | undefined;

  if (rawBody.trim().startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (isRecord(parsed)) {
        if (typeof parsed.title === "string" && parsed.title.trim()) {
          title = parsed.title.trim();
        }
        if (typeof parsed.type === "string" && parsed.type.trim()) {
          type = parsed.type.trim();
        }
        if (typeof parsed.request_id === "string" && parsed.request_id.trim()) {
          requestId = parsed.request_id.trim();
        }
        if (typeof parsed.detail === "string" && parsed.detail.trim()) {
          detail = parsed.detail.trim();
        } else if (Array.isArray(parsed.detail) && parsed.detail.length > 0) {
          const first = parsed.detail[0];
          if (isRecord(first) && typeof first.msg === "string") {
            detail = first.msg;
          }
        }
        fieldErrors = parseFieldErrors(parsed.errors);
      }
    } catch {
      // Preserve raw text detail when body is not valid JSON
    }
  }

  return new VitalApiError({
    status,
    title,
    detail,
    type,
    requestId,
    errors: fieldErrors,
  });
}

export function isVitalApiError(error: unknown): error is VitalApiError {
  return error instanceof VitalApiError;
}

export function isNetworkApiError(error: unknown): boolean {
  if (error instanceof VitalApiError) {
    return error.isNetworkError || error.isTimeout;
  }
  if (error instanceof TypeError) {
    return true;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("network request failed") ||
      msg.includes("failed to fetch") ||
      msg.includes("network error") ||
      msg.includes("timed out") ||
      msg.includes("aborted")
    );
  }
  return false;
}
