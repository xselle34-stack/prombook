import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import {
  MessageCircle,
  Heart,
  Check,
  X,
  Send,
  ArrowLeft,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { pageHead, timeAgo } from "@/lib/prombook";
import { useConversations, useDmMessages, useRequests, usePeople } from "@/lib/prombook-data";
import { usePromBook } from "@/components/prombook-context";
import { AccountGate } from "@/components/account-gate";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

type SearchParams = { thread?: string };

export const Route = createFileRoute("/messages")({
  component: Messages,
  validateSearch: (s): SearchParams => ({ thread: s["thread"] as string | undefined }),
  head: () =>
    pageHead("Messages", "Chat with your prom matches and classmates."),
});

function Messages() {
  const { user } = usePromBook();
  const { thread: initialThread } = useSearch({ from: "/messages" });
  const [tab, setTab] = useState<"chats" | "requests">("chats");
  const [activeThread, setActiveThread] = useState<string | null>(initialThread ?? null);

  if (!user) return <div className="page-pad"><AccountGate /></div>;

  if (activeThread) {
    return (
      <ChatThread
        requestId={activeThread}
        onBack={() => setActiveThread(null)}
      />
    );
  }

  return (
    <div className="page">
      {/* Tabs */}
      <div className="tab-bar">
        <button
          className={`tab-btn ${tab === "chats" ? "active" : ""}`}
          onClick={() => setTab("chats")}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 5, justifyContent: "center" }}>
            <MessageCircle size={15} /> Chats
          </span>
        </button>
        <button
          className={`tab-btn ${tab === "requests" ? "active" : ""}`}
          onClick={() => setTab("requests")}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 5, justifyContent: "center" }}>
            <Heart size={15} /> Date requests
          </span>
        </button>
      </div>

      {tab === "chats" ? (
        <ConvoList onOpen={setActiveThread} />
      ) : (
        <RequestList />
      )}
    </div>
  );
}

// ── Conversation list ─────────────────────────────────────────────────────────

function ConvoList({ onOpen }: { onOpen: (id: string) => void }) {
  const { data: convos, isLoading } = useConversations();

  if (isLoading) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted-foreground)", fontSize: 13 }}>
        Loading…
      </div>
    );
  }

  if (!convos?.length) {
    return (
      <div className="empty-state">
        <MessageCircle size={36} />
        <h3>No chats yet.</h3>
        <p>Accept a date request to unlock a private chat.</p>
      </div>
    );
  }

  return (
    <>
      {convos.map((c) => (
        <button
          key={c.id}
          className="convo-item"
          onClick={() => onOpen(c.id)}
          style={{ width: "100%", textAlign: "left", background: "none", border: "none", cursor: "pointer" }}
        >
          <div className="avatar-sm">
            {c.other_avatar ? (
              <img src={c.other_avatar} alt="" />
            ) : (
              <UserRound size={16} color="var(--muted-foreground)" />
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{c.other_name}</div>
            <div
              style={{
                fontSize: 13,
                color: "var(--muted-foreground)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {c.last_body}
            </div>
          </div>
          <div style={{ fontSize: 11, color: "var(--muted-foreground)", flexShrink: 0 }}>
            {timeAgo(c.last_at)}
          </div>
          {c.unread && <div className="convo-unread" />}
        </button>
      ))}
    </>
  );
}

// ── Date request list ─────────────────────────────────────────────────────────

function RequestList() {
  const { user } = usePromBook();
  const { data: requests, isError } = useRequests();
  const { data: people } = usePeople();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  async function reply(id: string, status: "accepted" | "declined") {
    setBusy(id);
    const { error } = await supabase.from("date_requests").update({ status }).eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success(status === "accepted" ? "It's a match! 🎉" : "Request declined.");
      await qc.invalidateQueries({ queryKey: ["requests"] });
      await qc.invalidateQueries({ queryKey: ["conversations"] });
    }
    setBusy(null);
  }

  const pending = requests?.filter((r) => r.status === "pending") ?? [];

  if (isError) {
    return (
      <div style={{ padding: "16px", color: "var(--destructive)", fontSize: 13 }}>
        Could not load requests. Please refresh.
      </div>
    );
  }

  if (!pending.length) {
    return (
      <div className="empty-state">
        <Heart size={36} />
        <h3>No pending requests.</h3>
        <p>Discover people and send a date request to get matched.</p>
      </div>
    );
  }

  return (
    <>
      {pending.map((r) => {
        const other = r.sender_id === user?.id ? r.recipient_id : r.sender_id;
        const person = people?.find((p) => p.id === other);
        const isIncoming = r.recipient_id === user?.id;
        return (
          <div
            key={r.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "14px 16px",
              borderBottom: "1px solid var(--border)",
            }}
          >
            <div className="avatar-sm">
              {person?.avatar_url ? (
                <img src={person.avatar_url} alt="" />
              ) : (
                <UserRound size={16} color="var(--muted-foreground)" />
              )}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                {person?.display_name ?? "Student"}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
                {isIncoming ? "Wants to go to prom with you" : "Your request is pending"}
              </div>
            </div>
            {isIncoming && (
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  disabled={busy === r.id}
                  onClick={() => void reply(r.id, "accepted")}
                  style={{
                    width: 36, height: 36, borderRadius: "50%",
                    background: "var(--primary)", color: "var(--primary-foreground)",
                    border: "none", display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  <Check size={16} />
                </button>
                <button
                  disabled={busy === r.id}
                  onClick={() => void reply(r.id, "declined")}
                  style={{
                    width: 36, height: 36, borderRadius: "50%",
                    background: "var(--secondary)",
                    border: "none", display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

// ── Chat thread ───────────────────────────────────────────────────────────────

function ChatThread({ requestId, onBack }: { requestId: string; onBack: () => void }) {
  const { user } = usePromBook();
  const { data: messages } = useDmMessages(requestId);
  const { data: requests } = useRequests();
  const { data: people } = usePeople();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Find the other person
  const req = requests?.find((r) => r.id === requestId);
  const otherId = req ? (req.sender_id === user?.id ? req.recipient_id : req.sender_id) : null;
  const other = people?.find((p) => p.id === otherId);

  // Real-time subscription
  useEffect(() => {
    if (!requestId) return;
    let timer: ReturnType<typeof setTimeout>;
    const channel = supabase
      .channel(`dm-${requestId}-${Math.random()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `request_id=eq.${requestId}`,
        },
        () => {
          clearTimeout(timer);
          timer = setTimeout(
            () => void qc.invalidateQueries({ queryKey: ["dm-messages", requestId] }),
            150,
          );
        },
      )
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [requestId, qc]);

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    if (!user || !body.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("messages").insert({
      request_id: requestId,
      sender_id: user.id,
      body: body.trim(),
    });
    if (error) toast.error(error.message);
    else {
      setBody("");
      await qc.invalidateQueries({ queryKey: ["dm-messages", requestId] });
      await qc.invalidateQueries({ queryKey: ["conversations"] });
    }
    setBusy(false);
  }

  return (
    <div className="chat-screen">
      {/* Header */}
      <div className="chat-header">
        <button
          onClick={onBack}
          style={{ background: "none", border: "none", padding: "4px 8px 4px 0", display: "flex", alignItems: "center", color: "var(--primary)", cursor: "pointer" }}
        >
          <ArrowLeft size={20} />
        </button>
        <div className="avatar-sm">
          {other?.avatar_url ? (
            <img src={other.avatar_url} alt="" />
          ) : (
            <UserRound size={16} color="var(--muted-foreground)" />
          )}
        </div>
        <div>
          <div style={{ fontWeight: 600, fontSize: 15 }}>{other?.display_name ?? "Chat"}</div>
          <div style={{ fontSize: 11, color: "var(--muted-foreground)" }}>{other?.grade ?? ""}</div>
        </div>
      </div>

      {/* Messages */}
      <div className="chat-messages">
        {!messages?.length && (
          <div style={{ textAlign: "center", color: "var(--muted-foreground)", fontSize: 13, marginTop: 32 }}>
            Break the ice. Say hello 👋
          </div>
        )}
        {messages?.map((m) => {
          const mine = m.sender_id === user?.id;
          return (
            <div key={m.id} style={{ display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start" }}>
              <div className={`bubble ${mine ? "me" : "them"}`}>{m.body}</div>
              <span className="bubble-time">
                {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="chat-input-row">
        <input
          placeholder="Say something nice…"
          value={body}
          maxLength={1000}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          aria-label="Message"
        />
        <button
          className="send-pill"
          onClick={() => void send()}
          disabled={busy || !body.trim()}
          aria-label="Send"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
