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
  readonly instance: string;
  readonly request_id?: string;
  readonly errors?: readonly ProblemFieldError[];
}

export class VitalAdminApiError extends Error {
  override readonly name = "VitalAdminApiError";

  constructor(
    readonly status: number,
    readonly title: string,
    readonly detail: string,
    readonly type: string = "about:blank",
    readonly requestId?: string,
    readonly errors?: readonly ProblemFieldError[]
  ) {
    super(requestId ? `${title} (${status}): ${detail} [req ${requestId}]` : `${title} (${status}): ${detail}`);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseFieldErrors(raw: unknown): readonly ProblemFieldError[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const items: ProblemFieldError[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }
    const field = typeof entry.field === "string" ? entry.field : "body";
    const message = typeof entry.message === "string" ? entry.message : "Invalid value";
    const code = typeof entry.code === "string" ? entry.code : "validation_error";
    items.push({ field, message, code });
  }
  return items.length > 0 ? items : undefined;
}

export function parseProblemDetails(raw: unknown, fallbackStatus: number): ProblemDetails {
  if (!isRecord(raw)) {
    return {
      type: "about:blank",
      title: `HTTP ${fallbackStatus}`,
      status: fallbackStatus,
      detail: typeof raw === "string" && raw.trim() ? raw.trim() : `Request failed with status ${fallbackStatus}.`,
      instance: "",
    };
  }

  const status = typeof raw.status === "number" ? raw.status : fallbackStatus;
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title : `HTTP ${status}`;
  const rawDetail =
    typeof raw.detail === "string" && raw.detail.trim()
      ? raw.detail
      : typeof raw.message === "string" && raw.message.trim()
        ? raw.message
        : `Request failed with status ${status}.`;
  const type = typeof raw.type === "string" && raw.type.trim() ? raw.type : "about:blank";
  const instance = typeof raw.instance === "string" ? raw.instance : "";
  const requestId = typeof raw.request_id === "string" && raw.request_id.trim() ? raw.request_id : undefined;
  const errors = parseFieldErrors(raw.errors);

  return {
    type,
    title,
    status,
    detail: rawDetail,
    instance,
    ...(requestId ? { request_id: requestId } : {}),
    ...(errors ? { errors } : {}),
  };
}

export function toVitalAdminApiError(rawError: unknown, status: number, fallbackMessage?: string): VitalAdminApiError {
  const parsed = parseProblemDetails(rawError ?? fallbackMessage, status);
  return new VitalAdminApiError(
    parsed.status,
    parsed.title,
    parsed.detail,
    parsed.type,
    parsed.request_id,
    parsed.errors
  );
}
