import { useCallback, useState } from "react";
import type { InboxPersonItem } from "@/src/components/inbox/NewConversationSheet";
import { useInboxRealtime } from "@/src/components/inbox/useInboxRealtime";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type InboxConversation,
  type InboxMessage,
  type MessageRequestAction,
  vitalClient,
} from "@/src/lib/api";

export type InboxFilterTab = "primary" | "requests";

export function useInboxState(token: string | null, userId: string | null) {
  const toast = useOptionalToast();
  const [inboxTab, setInboxTab] = useState<InboxFilterTab>("primary");
  const [conversations, setConversations] = useState<InboxConversation[]>([]);
  const [activeConv, setActiveConv] = useState<InboxConversation | null>(null);
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [people, setPeople] = useState<InboxPersonItem[]>([]);

  const loadConversations = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await vitalClient.getConversations();
      setConversations(res.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Inbox conversations.");
    }
  }, []);

  const openThread = useCallback(async (conv: InboxConversation) => {
    setErrorMsg(null);
    setActiveConv(conv);
    try {
      const res = await vitalClient.getMessages(conv.id);
      setMessages(res.items);
    } catch (err) {
      setMessages([]);
      setErrorMsg(err instanceof Error ? err.message : "Could not load messages.");
    }
  }, []);

  const realtime = useInboxRealtime({
    token,
    currentUserId: userId,
    activeConversationId: activeConv?.id ?? null,
    onMessageReceived: (convId, liveMsg) => {
      if (activeConv?.id === convId) {
        setMessages((prev) => (prev.some((m) => m.id === liveMsg.id) ? prev : [...prev, liveMsg]));
      }
      void loadConversations();
    },
    onReactionReceived: (convId, msgId, reactorId, reaction) => {
      if (activeConv?.id !== convId) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId) return m;
          const others = (m.reactions ?? []).filter((r) => r.user_id !== reactorId);
          return { ...m, reactions: [...others, { user_id: reactorId, reaction }] };
        })
      );
    },
    onPollingTick: () => {
      void loadConversations();
      if (activeConv) void openThread(activeConv);
    },
  });

  async function openNewChatSheet(): Promise<void> {
    setSheetError(null);
    setShowNewChat(true);
    try {
      const res = await vitalClient.discoverUsers("");
      setPeople(res.items);
    } catch (err) {
      setPeople([]);
      setSheetError(err instanceof Error ? err.message : "Could not load athletes.");
    }
  }

  async function sendTextMessage(): Promise<void> {
    if (!activeConv || !draft.trim() || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await vitalClient.sendMessage(activeConv.id, { message_type: "text", content: draft.trim() });
      setDraft("");
      realtime.sendTyping(activeConv.id, false);
      await Promise.all([openThread(activeConv), loadConversations()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function shareCard(kind: "shared_workout" | "shared_meal" | "shared_challenge", text: string) {
    if (!activeConv || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await vitalClient.sendMessage(activeConv.id, {
        message_type: kind,
        content: text,
        attachment: { kind },
      });
      await Promise.all([openThread(activeConv), loadConversations()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not share card.");
    } finally {
      setSending(false);
    }
  }

  async function respondRequest(convId: string, action: MessageRequestAction): Promise<void> {
    setErrorMsg(null);
    try {
      await vitalClient.respondConversationRequest(convId, action);
      if (action === "decline" || action === "block") setActiveConv(null);
      else if (activeConv?.id === convId) {
        setActiveConv({ ...activeConv, status: "accepted", participant_status: "accepted" });
      }
      await loadConversations();
      toast?.showToast({
        tone: "info",
        message:
          action === "accept"
            ? "Request accepted."
            : action === "block"
              ? "User blocked."
              : "Request declined.",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update message request.");
    }
  }

  async function toggleMute(conv: InboxConversation): Promise<void> {
    setErrorMsg(null);
    try {
      const res = await vitalClient.muteConversation(conv.id, !conv.is_muted);
      if (activeConv?.id === conv.id) setActiveConv({ ...activeConv, is_muted: res.is_muted });
      await loadConversations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update mute state.");
    }
  }

  async function reactToMessage(messageId: string, reaction: string): Promise<void> {
    try {
      await vitalClient.reactInboxMessage(messageId, reaction);
      if (activeConv) await openThread(activeConv);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not react to message.");
    }
  }

  async function startPersonChat(person: InboxPersonItem): Promise<void> {
    setSheetError(null);
    try {
      const conv = await vitalClient.startConversation([person.user_id]);
      setShowNewChat(false);
      await openThread({
        id: conv.id,
        title: person.display_name,
        is_group: false,
        status: "accepted",
        participant_status: "accepted",
        last_message: null,
        last_message_type: null,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not start conversation.");
    }
  }

  return {
    inboxTab,
    setInboxTab,
    conversations,
    activeConv,
    setActiveConv,
    messages,
    draft,
    setDraft,
    sending,
    errorMsg,
    sheetError,
    showNewChat,
    setShowNewChat,
    people,
    realtime,
    loadConversations,
    openThread,
    openNewChatSheet,
    sendTextMessage,
    shareCard,
    respondRequest,
    toggleMute,
    reactToMessage,
    startPersonChat,
  };
}
