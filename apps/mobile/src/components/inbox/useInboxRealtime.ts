import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChatTransportAdapter,
  type ChatTransportStatus,
} from "@/src/lib/api/chatTransport";
import { type InboxMessage, vitalClient } from "@/src/lib/api";

interface UseInboxRealtimeOptions {
  readonly token: string | null;
  readonly currentUserId: string | null;
  readonly activeConversationId: string | null;
  readonly onMessageReceived: (conversationId: string, message: InboxMessage) => void;
  readonly onReactionReceived: (
    conversationId: string,
    messageId: string,
    userId: string,
    reaction: string
  ) => void;
  readonly onPollingTick: () => void;
}

const POLL_INTERVAL_MS = 12_000;
const TYPING_TIMEOUT_MS = 4_000;

export function useInboxRealtime(opts: UseInboxRealtimeOptions) {
  const [status, setStatus] = useState<ChatTransportStatus>("connecting");
  const [provider, setProvider] = useState<string>("inhouse_ws");
  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});

  const adapterRef = useRef<ChatTransportAdapter | null>(null);
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const optsRef = useRef(opts);

  useEffect(() => {
    optsRef.current = opts;
  });

  useEffect(() => {
    const adapter = new ChatTransportAdapter(
      {
        getChatConfig: () => vitalClient.getChatConfig(),
        getBaseUrl: () => vitalClient.getBaseUrl(),
      },
      {
        onStatusChange: (nextStatus, nextProvider) => {
          setStatus(nextStatus);
          setProvider(nextProvider);
        },
        onMessage: (convId, message) => {
          optsRef.current.onMessageReceived(convId, message);
        },
        onTyping: (convId, senderId, isTyping) => {
          if (senderId && senderId === optsRef.current.currentUserId) return;
          const prevTimer = typingTimersRef.current[convId];
          if (prevTimer) clearTimeout(prevTimer);
          setTypingByConv((prev) => ({ ...prev, [convId]: isTyping }));
          if (isTyping) {
            typingTimersRef.current[convId] = setTimeout(() => {
              setTypingByConv((prev) => ({ ...prev, [convId]: false }));
            }, TYPING_TIMEOUT_MS);
          }
        },
        onReaction: (convId, messageId, userId, reaction) => {
          optsRef.current.onReactionReceived(convId, messageId, userId, reaction);
        },
      }
    );
    adapterRef.current = adapter;
    void adapter.connect(opts.token);

    return () => {
      adapter.disconnect();
      adapterRef.current = null;
      for (const timer of Object.values(typingTimersRef.current)) {
        clearTimeout(timer);
      }
      typingTimersRef.current = {};
    };
  }, [opts.token]);

  useEffect(() => {
    if (opts.activeConversationId) {
      adapterRef.current?.subscribe(opts.activeConversationId);
    }
  }, [opts.activeConversationId]);

  useEffect(() => {
    if (status !== "polling") return;
    const timer = setInterval(() => {
      optsRef.current.onPollingTick();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [status]);

  const sendTyping = useCallback((convId: string, isTyping: boolean) => {
    adapterRef.current?.sendTyping(convId, isTyping);
  }, []);

  const isPeerTyping = Boolean(
    opts.activeConversationId && typingByConv[opts.activeConversationId]
  );

  return {
    transportStatus: status,
    transportProvider: provider,
    isPeerTyping,
    sendTyping,
  };
}
