import { parseApiErrorResponse } from "@/src/lib/api/errors";
import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  CoachCommitPreviewResponse,
  CoachHistoryResponse,
  CoachMemoryItem,
  CoachMessageV2Response,
  CoachPreferencesResponse,
  CoachPreferencesUpdateInput,
  CoachProactiveInsightsResponse,
  CoachStreamCardsPayload,
  CoachStreamHandlers,
  CoachStreamOptions,
  CoachToolTrace,
  CoachUndoPreviewResponse,
  CoachVoiceTurnResponse,
  VitaLanguage,
  VitaTone,
} from "@/src/lib/api/socialPlatformPhase5Types";

type AskCoachFn = (message: string, sessionId?: string) => Promise<CoachMessageV2Response>;

function decodeChunk(chunk: Uint8Array, decoder: TextDecoder | null): string {
  if (decoder) return decoder.decode(chunk, { stream: true });
  return Array.from(chunk, (b) => String.fromCharCode(b)).join("");
}

function dispatchSseBlock(
  block: string,
  handlers: CoachStreamHandlers,
  captureDone: (doneRes: CoachMessageV2Response) => void
): void {
  let eventName = "message";
  const dataLines: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) eventName = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(dataLines.join("\n"));
  } catch {
    return;
  }
  if (!parsed || typeof parsed !== "object") return;
  if (eventName === "tool_status") handlers.onToolStatus?.(parsed as CoachToolTrace);
  else if (eventName === "token") {
    const text = (parsed as { readonly text?: unknown }).text;
    if (typeof text === "string") handlers.onToken?.(text);
  } else if (eventName === "cards") handlers.onCards?.(parsed as CoachStreamCardsPayload);
  else if (eventName === "done") {
    const doneRes = parsed as CoachMessageV2Response;
    captureDone(doneRes);
    handlers.onDone?.(doneRes);
  }
}

async function readSseBody(
  body: ReadableStream<Uint8Array>,
  handlers: CoachStreamHandlers
): Promise<CoachMessageV2Response | null> {
  const reader = body.getReader();
  const decoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;
  let buffer = "";
  let doneResult: CoachMessageV2Response | null = null;
  const capture = (res: CoachMessageV2Response) => {
    doneResult = res;
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (value) {
        buffer += decodeChunk(value, decoder).replace(/\r\n/g, "\n");
        let sep = buffer.indexOf("\n\n");
        while (sep !== -1) {
          const block = buffer.slice(0, sep).trim();
          buffer = buffer.slice(sep + 2);
          if (block) dispatchSseBlock(block, handlers, capture);
          sep = buffer.indexOf("\n\n");
        }
      }
      if (done) break;
    }
    if (decoder) buffer += decoder.decode().replace(/\r\n/g, "\n");
    for (const block of buffer.trim().split("\n\n")) {
      if (block.trim()) dispatchSseBlock(block.trim(), handlers, capture);
    }
  } finally {
    reader.releaseLock?.();
  }
  return doneResult;
}

async function emitFallback(
  runAskCoach: AskCoachFn,
  message: string,
  handlers: CoachStreamHandlers,
  sessionId?: string
): Promise<CoachMessageV2Response> {
  const res = await runAskCoach(message, sessionId);
  for (const trace of res.tool_traces ?? []) handlers.onToolStatus?.(trace);
  if (res.reply) handlers.onToken?.(res.reply);
  handlers.onCards?.({
    rich_cards: res.rich_cards ?? [],
    citations: res.citations ?? [],
    action_preview: res.action_preview ?? null,
    pending_action: res.pending_action ?? null,
    safety_escalation: res.safety_escalation ?? null,
  });
  handlers.onDone?.(res);
  return res;
}

export function createSocialPlatformPhase5Methods(transport: VitalHttpTransport) {
  const askCoach: AskCoachFn = (message, sessionId) =>
    transport.request<CoachMessageV2Response>("/coach/message", {
      method: "POST",
      body: JSON.stringify(sessionId ? { message, session_id: sessionId } : { message }),
    });

  return {
    askCoach,

    async streamCoachMessage(
      this: { readonly askCoach?: AskCoachFn } | void,
      message: string,
      handlers: CoachStreamHandlers,
      opts?: CoachStreamOptions
    ): Promise<CoachMessageV2Response> {
      const boundAsk = this && typeof this.askCoach === "function" ? this.askCoach.bind(this) : askCoach;
      const token = transport.getToken();
      const res = await fetch(`${transport.getBaseUrl()}/coach/message/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(opts?.sessionId ? { message, session_id: opts.sessionId } : { message }),
        signal: opts?.signal,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw parseApiErrorResponse(res.status, errText, res.headers?.get?.("X-Request-Id") ?? null);
      }
      if (!res.body || typeof res.body.getReader !== "function") {
        return emitFallback(boundAsk, message, handlers, opts?.sessionId);
      }
      const streamed = await readSseBody(res.body, handlers);
      return streamed ?? emitFallback(boundAsk, message, handlers, opts?.sessionId);
    },

    getCoachHistory(limit = 50, sessionId?: string) {
      const qs = new URLSearchParams({ limit: String(limit) });
      if (sessionId) qs.set("session_id", sessionId);
      return transport.request<CoachHistoryResponse>(`/coach/history?${qs.toString()}`);
    },

    updateCoachPreferences(payload: CoachPreferencesUpdateInput) {
      return transport.request<CoachPreferencesResponse>("/coach/preferences", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    getProactiveInsights() {
      return transport.request<CoachProactiveInsightsResponse>("/coach/insights");
    },

    executeCoachAction(action_type: string, payload: Record<string, unknown>) {
      return transport.request<{ executed: boolean; action_type: string; result: Record<string, unknown> }>(
        "/coach/actions/execute",
        { method: "POST", body: JSON.stringify({ action_type, payload }) }
      );
    },

    getCoachMemories() {
      return transport.request<{ items: CoachMemoryItem[] }>("/coach/memories");
    },

    addCoachMemory(key: string, value: string) {
      return transport.request<CoachMemoryItem>("/coach/memories", {
        method: "POST",
        body: JSON.stringify({ memory_key: key, memory_value: value }),
      });
    },

    updateCoachMemory(id: string, value: string) {
      return transport.request<CoachMemoryItem>(`/coach/memories/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ memory_value: value }),
      });
    },

    deleteCoachMemory(id: string) {
      return transport.request<void>(`/coach/memories/${encodeURIComponent(id)}`, { method: "DELETE" });
    },

    commitCoachPreview(previewId: string, idempotencyKey?: string) {
      return transport.request<CoachCommitPreviewResponse>(
        `/coach/previews/${encodeURIComponent(previewId)}/commit`,
        { method: "POST", ...(idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : {}) }
      );
    },

    undoCoachPreview(previewId: string) {
      return transport.request<CoachUndoPreviewResponse>(
        `/coach/previews/${encodeURIComponent(previewId)}/undo`,
        { method: "POST" }
      );
    },

    sendCoachVoiceTurn(transcript: string, language?: VitaLanguage, tone?: VitaTone) {
      return transport.request<CoachVoiceTurnResponse>("/coach/voice-turn", {
        method: "POST",
        body: JSON.stringify({
          transcript,
          ...(language ? { language } : {}),
          ...(tone ? { tone } : {}),
        }),
      });
    },
  };
}
