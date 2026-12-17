"use client";

import { Bot, EyeOff, LoaderCircle, MessageCircle, Send, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { sendAssistantMessage, type AssistantMessage, type AuthUser } from "@/lib/auth";

type ChatLine = AssistantMessage;

const openingMessage: ChatLine = {
  role: "assistant",
  content: "Welcome to Bhoomi Setu. I can guide you through common workspace tasks and features. What would you like help with?",
};

const suggestedQuestions = [
  "How do I add a land parcel?",
  "What can I do in this workspace?",
  "How does account verification work?",
];

export default function AssistantChat({
  user,
  authLoading,
  hidden,
  onHide,
}: {
  user: AuthUser | null;
  authLoading: boolean;
  hidden: boolean;
  onHide: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatLine[]>([openingMessage]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function sendMessage(content: string) {
    const text = content.trim();
    if (!text || sending || !user) return;

    const nextMessages = [...messages, { role: "user", content: text } satisfies ChatLine];
    const history = nextMessages.slice(1).slice(-12);
    if (history[0]?.role === "assistant") history.shift();

    setMessages(nextMessages);
    setDraft("");
    setError("");
    setSending(true);
    try {
      const reply = await sendAssistantMessage(history);
      setMessages((current) => [...current, { role: "assistant", content: reply }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reach the assistant. Please try again.");
      inputRef.current?.focus();
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(draft);
  }

  if (hidden) return null;

  return (
    <div className="assistant-chat">
      {open && (
        <section aria-labelledby="assistant-chat-title" aria-modal="false" className="assistant-panel" id="assistant-chat-panel" role="dialog">
          <header className="assistant-header">
            <span className="assistant-avatar"><Bot aria-hidden="true" size={18} /></span>
            <span className="assistant-heading">
              <strong id="assistant-chat-title">Bhoomi assistant</strong>
              <small><span className="assistant-online-dot" /> Workspace guidance</small>
            </span>
            <button aria-label="Hide assistant" className="icon-button assistant-hide" onClick={onHide} title="Hide assistant" type="button">
              <EyeOff size={16} />
            </button>
            <button aria-label="Close assistant" className="icon-button assistant-close" onClick={() => setOpen(false)} type="button">
              <X size={17} />
            </button>
          </header>

          <div aria-live="polite" className="assistant-messages" role="log">
            {messages.map((message, index) => (
              <div className={`assistant-message assistant-message-${message.role}`} key={`${index}-${message.role}`}>
                {message.role === "assistant" && <span className="assistant-message-icon"><Sparkles aria-hidden="true" size={13} /></span>}
                <p>{message.content}</p>
              </div>
            ))}
            {sending && (
              <div aria-label="Assistant is responding" className="assistant-message assistant-message-assistant assistant-typing">
                <span className="assistant-message-icon"><Sparkles aria-hidden="true" size={13} /></span>
                <p><LoaderCircle aria-hidden="true" className="assistant-spinner" size={15} /> Thinking…</p>
              </div>
            )}
          </div>

          {!user && !authLoading ? (
            <div className="assistant-signin">
              <p>Sign in to chat with the Bhoomi Setu assistant.</p>
              <Link className="button button-primary" href="/login">Sign in</Link>
            </div>
          ) : (
            <>
              {messages.length === 1 && (
                <div aria-label="Suggested questions" className="assistant-suggestions">
                  {suggestedQuestions.map((question) => (
                    <button disabled={sending || authLoading} key={question} onClick={() => void sendMessage(question)} type="button">
                      {question}
                    </button>
                  ))}
                </div>
              )}
              {error && <p className="assistant-error" role="alert">{error}</p>}
              <form className="assistant-form" onSubmit={handleSubmit}>
                <input
                  autoComplete="off"
                  disabled={!user || authLoading || sending}
                  maxLength={3_000}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={authLoading ? "Restoring your session…" : "Ask about your workspace…"}
                  ref={inputRef}
                  value={draft}
                />
                <button aria-label="Send message" disabled={!draft.trim() || !user || authLoading || sending} type="submit">
                  {sending ? <LoaderCircle aria-hidden="true" className="assistant-spinner" size={17} /> : <Send aria-hidden="true" size={17} />}
                </button>
              </form>
              <p className="assistant-disclaimer">Built-in guidance; no live-record access. Verify legal and case-specific details with official sources.</p>
            </>
          )}
        </section>
      )}

      <button
        aria-controls="assistant-chat-panel"
        aria-expanded={open}
        aria-label={open ? "Close Bhoomi assistant" : "Open Bhoomi assistant"}
        className={`assistant-launcher ${open ? "assistant-launcher-open" : ""}`}
        onClick={() => setOpen((isOpen) => !isOpen)}
        title={open ? "Close Bhoomi assistant" : "Ask Bhoomi"}
        type="button"
      >
        {open ? <X aria-hidden="true" size={20} /> : <><MessageCircle aria-hidden="true" size={19} /><span>Ask Bhoomi</span></>}
      </button>
    </div>
  );
}
