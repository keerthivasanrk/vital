import type { ChatConfigResponse, MessageItem } from "@/src/lib/api/socialPlatformPhase6Types";

export type ChatTransportStatus = "connecting" | "connected" | "polling" | "closed";

export interface ChatTransportHandlers {
  readonly onStatusChange?: (status: ChatTransportStatus, provider: string) => void;
  readonly onMessage?: (conversationId: string, message: MessageItem) => void;
  readonly onTyping?: (conversationId: string, userId: string, isTyping: boolean) => void;
  readonly onReaction?: (
    conversationId: string,
    messageId: string,
    userId: string,
    reaction: string
  ) => void;
}

export interface ChatConfigProvider {
  readonly getChatConfig: () => Promise<ChatConfigResponse>;
  readonly getBaseUrl: () => string;
}

interface WsFrame {
  readonly type?: string;
  readonly conversation_id?: string;
  readonly message?: MessageItem;
  readonly user_id?: string;
  readonly is_typing?: boolean;
  readonly message_id?: string;
  readonly reaction?: string;
}

export function buildChatWsUrl(baseUrl: string, wsPath: string, token: string): string {
  const origin = baseUrl.replace(/\/api\/v1\/?$/, "").replace(/\/+$/, "");
  const wsOrigin = origin.startsWith("https://")
    ? `wss://${origin.slice("https://".length)}`
    : origin.startsWith("http://")
      ? `ws://${origin.slice("http://".length)}`
      : origin;
  const normalizedPath = wsPath.startsWith("/") ? wsPath : `/${wsPath}`;
  return `${wsOrigin}${normalizedPath}?token=${encodeURIComponent(token)}`;
}

export class ChatTransportAdapter {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private activeProvider = "inhouse_ws";
  private attempts = 0;
  private subscribedConversations = new Set<string>();

  constructor(
    private readonly client: ChatConfigProvider,
    private readonly handlers: ChatTransportHandlers
  ) {}

  async connect(token: string | null): Promise<void> {
    this.disposed = false;
    if (!token || typeof WebSocket === "undefined") {
      this.handlers.onStatusChange?.("polling", this.activeProvider);
      return;
    }

    this.handlers.onStatusChange?.("connecting", this.activeProvider);
    let config: ChatConfigResponse | null = null;
    try {
      config = await this.client.getChatConfig();
    } catch {
      config = {
        provider: "inhouse_ws",
        ws_path: "/ws/chat",
        stream_sdk_enabled: false,
        stream_api_key: null,
        stream_user_token: null,
      };
    }

    if (this.disposed) return;

    // Expo Go runs JS-only WebSockets without native Stream SDK modules; degrade cleanly to /ws/chat.
    this.activeProvider =
      config.provider === "stream_chat" || config.stream_sdk_enabled
        ? "inhouse_ws_fallback"
        : config.provider || "inhouse_ws";

    const wsPath = config.ws_path || "/ws/chat";
    const url = buildChatWsUrl(this.client.getBaseUrl(), wsPath, token);
    this.openSocket(url, token);
  }

  private openSocket(url: string, token: string): void {
    this.cleanupSocketOnly();
    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.disposed) return;
        this.attempts = 0;
        this.handlers.onStatusChange?.("connected", this.activeProvider);
        for (const convId of this.subscribedConversations) {
          this.sendFrame({ type: "subscribe", conversation_id: convId });
        }
      };

      socket.onmessage = (event) => {
        if (this.disposed || typeof event.data !== "string") return;
        this.handleRawFrame(event.data);
      };

      socket.onerror = () => {
        if (this.disposed) return;
        this.handlers.onStatusChange?.("polling", this.activeProvider);
      };

      socket.onclose = () => {
        if (this.disposed) return;
        this.handlers.onStatusChange?.("polling", this.activeProvider);
        this.scheduleReconnect(token);
      };
    } catch {
      this.handlers.onStatusChange?.("polling", this.activeProvider);
    }
  }

  private handleRawFrame(raw: string): void {
    let parsed: WsFrame;
    try {
      parsed = JSON.parse(raw) as WsFrame;
    } catch {
      return;
    }
    const kind = (parsed.type || "").toLowerCase();
    const convId = parsed.conversation_id || "";
    if (kind === "chat.message" && convId && parsed.message) {
      this.handlers.onMessage?.(convId, parsed.message);
    } else if (kind === "chat.typing" && convId && parsed.user_id) {
      this.handlers.onTyping?.(convId, parsed.user_id, Boolean(parsed.is_typing));
    } else if (
      kind === "chat.reaction" &&
      convId &&
      parsed.message_id &&
      parsed.user_id &&
      parsed.reaction
    ) {
      this.handlers.onReaction?.(convId, parsed.message_id, parsed.user_id, parsed.reaction);
    }
  }

  private scheduleReconnect(token: string): void {
    if (this.disposed || this.attempts >= 3) return;
    const delayMs = Math.min(8000, 1500 * 2 ** this.attempts);
    this.attempts += 1;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (!this.disposed) {
        void this.connect(token);
      }
    }, delayMs);
  }

  private sendFrame(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // Ignore transient send errors when socket is closing
    }
  }

  subscribe(conversationId: string): void {
    if (!conversationId) return;
    this.subscribedConversations.add(conversationId);
    this.sendFrame({ type: "subscribe", conversation_id: conversationId });
  }

  sendTyping(conversationId: string, isTyping: boolean): void {
    if (!conversationId) return;
    this.sendFrame({ type: "typing", conversation_id: conversationId, is_typing: isTyping });
  }

  private cleanupSocketOnly(): void {
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore close failures in test/runtime mocks
      }
      this.ws = null;
    }
  }

  disconnect(): void {
    this.disposed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocketOnly();
    this.handlers.onStatusChange?.("closed", this.activeProvider);
  }
}
