"use client";

import { useState, useEffect, useRef } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// --- Types -------------------------------------------------------------------

interface Entry {
  Date: string;
  "Task Title": string;
  "Start Time": string;
  "End Time": string;
  Description: string;
}

interface Message {
  role:         "user" | "bot";
  text:         string;
  entry?:       Entry;
  needsConfirm?: boolean;
  sessionId?:   string;
}

// --- API helper --------------------------------------------------------------

async function apiFetch(path: string, body: object) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// --- Entry preview card ------------------------------------------------------

function EntryCard({
  entry,
  needsConfirm,
  sessionId,
  onConfirm,
  onCancel,
}: {
  entry: Entry;
  needsConfirm?: boolean;
  sessionId?: string;
  onConfirm?: (sessionId: string) => void;
  onCancel?: (sessionId: string) => void;
}) {
  return (
    <div className="mt-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2">
      <div className="grid grid-cols-[64px_1fr] gap-x-2 gap-y-1 text-slate-700">
        <span className="text-slate-400">Title</span>
        <span className="font-medium">{entry["Task Title"]}</span>
        <span className="text-slate-400">Date</span>
        <span>{entry.Date}</span>
        <span className="text-slate-400">Time</span>
        <span>{entry["Start Time"]} — {entry["End Time"]}</span>
        {entry.Description && (
          <>
            <span className="text-slate-400">Note</span>
            <span>{entry.Description}</span>
          </>
        )}
      </div>

      {needsConfirm && sessionId && (
        <div className="flex gap-2 pt-1">
          <button
            onClick={() => onConfirm?.(sessionId)}
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-1.5 text-xs font-medium transition-colors"
          >
            Save
          </button>
          <button
            onClick={() => onCancel?.(sessionId)}
            className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg py-1.5 text-xs font-medium transition-colors"
          >
            Cancel
          </button>
        </div>
      )}

      {!needsConfirm && entry["Task Title"] && (
        <p className="text-green-600 font-medium text-xs">Saved</p>
      )}
    </div>
  );
}

// --- Typing indicator --------------------------------------------------------

function TypingDots() {
  return (
    <div className="flex justify-start">
      <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3">
        <div className="flex gap-1 items-center h-3">
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// --- Main app ----------------------------------------------------------------

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    { role: "bot", text: "Hi! Tell me what you worked on today." },
  ]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [input, setInput]         = useState("");
  const [loading, setLoading]     = useState(false);
  const bottomRef                 = useRef<HTMLDivElement>(null);
  const textareaRef               = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleResponse = (data: {
    status: string;
    reply: string;
    session_id?: string;
    entry?: Entry;
  }) => {
    if (data.status === "confirm") {
      setSessionId(data.session_id ?? null);
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: data.reply,
          entry: data.entry,
          needsConfirm: true,
          sessionId: data.session_id,
        },
      ]);

    } else if (data.status === "saved") {
      setSessionId(null);
      // Mark any pending confirm card as done
      setMessages((prev) => [
        ...prev.map((m) => ({ ...m, needsConfirm: false })),
        { role: "bot", text: "Saved!", entry: data.entry },
      ]);

    } else if (data.status === "cancelled") {
      setSessionId(null);
      setMessages((prev) => [
        ...prev.map((m) => ({ ...m, needsConfirm: false })),
        { role: "bot", text: data.reply },
      ]);

    } else if (data.status === "needs_info") {
      setSessionId(data.session_id ?? null);
      setMessages((prev) => [...prev, { role: "bot", text: data.reply }]);

    } else {
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: data.reply || "Something went wrong." },
      ]);
    }
  };

  const send = async (message: string, sid?: string | null) => {
    if (!message || loading) return;
    setLoading(true);
    try {
      const data = await apiFetch("/chat", {
        message,
        session_id: sid ?? sessionId,
      });
      handleResponse(data);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: "Could not reach the server. Make sure it is running." },
      ]);
    } finally {
      setLoading(false);
      textareaRef.current?.focus();
    }
  };

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text }]);
    send(text);
  };

  const handleConfirm = (sid: string) => {
    setMessages((prev) => prev.map((m) => ({ ...m, needsConfirm: false })));
    send("__confirm__", sid);
  };

  const handleCancel = (sid: string) => {
    setMessages((prev) => prev.map((m) => ({ ...m, needsConfirm: false })));
    send("__cancel__", sid);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col max-w-lg mx-auto">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3">
        <h1 className="text-sm font-semibold text-slate-800">Work Logger</h1>
        <p className="text-xs text-slate-400">Tell me what you worked on</p>
      </header>

      {/* Messages */}
      <main className="flex-1 overflow-y-auto px-4 py-4 pb-28 space-y-3">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div className="max-w-[82%]">
              <div
                className={`text-sm px-4 py-2.5 rounded-2xl ${
                  msg.role === "user"
                    ? "bg-blue-600 text-white rounded-br-sm"
                    : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                }`}
              >
                {msg.text}
              </div>
              {msg.entry && (
                <EntryCard
                  entry={msg.entry}
                  needsConfirm={msg.needsConfirm}
                  sessionId={msg.sessionId}
                  onConfirm={handleConfirm}
                  onCancel={handleCancel}
                />
              )}
            </div>
          </div>
        ))}
        {loading && <TypingDots />}
        <div ref={bottomRef} />
      </main>

      {/* Input bar */}
      <footer className="fixed bottom-0 left-0 right-0 max-w-lg mx-auto bg-white border-t border-slate-200 px-4 py-3">
        <div className="flex gap-2 items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Tell me what you worked on..."
            rows={1}
            className="flex-1 border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="shrink-0 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl px-4 py-2.5 text-sm font-medium transition-colors"
          >
            Send
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-1.5 text-center">
          Enter to send · Shift+Enter for new line
        </p>
      </footer>
    </div>
  );
}
