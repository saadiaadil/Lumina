"use client";

import { useEffect, useState } from "react";

type Message = {
  role: "user" | "lumi";
  text: string;
};

const STORAGE_KEY = "lumina-lumi-conversation-id";

export default function LumiChat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "lumi",
      text: "Hi! I’m Lumi. Ask me to explain an idea, build a practice question, or help you reflect on this lesson.",
    },
  ]);

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const [conversationId, setConversationId] = useState<
    string | null
  >(null);

  // --------------------------------------------------
  // INITIALIZE CONVERSATION
  // --------------------------------------------------

  useEffect(() => {
    const existingConversationId =
      window.sessionStorage.getItem(STORAGE_KEY);

    if (existingConversationId) {
      setConversationId(existingConversationId);
      return;
    }

    const newConversationId = crypto.randomUUID();

    window.sessionStorage.setItem(
      STORAGE_KEY,
      newConversationId
    );

    setConversationId(newConversationId);
  }, []);

  // --------------------------------------------------
  // SEND MESSAGE
  // --------------------------------------------------

  async function send(text = input) {
    if (!text.trim() || busy) {
      return;
    }

    const message = text.trim();

    // Make sure a conversation ID exists.
    let activeConversationId = conversationId;

    if (!activeConversationId) {
      activeConversationId = crypto.randomUUID();

      window.sessionStorage.setItem(
        STORAGE_KEY,
        activeConversationId
      );

      setConversationId(activeConversationId);
    }

    // Add user's message immediately to UI.
    setMessages((currentMessages) => [
      ...currentMessages,
      {
        role: "user",
        text: message,
      },
    ]);

    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/lumi", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          message,

          conversationId: activeConversationId,

          courseSlug: "brand-storytelling",

          lessonTitle: "Finding your unique angle",
        }),
      });

      const data = await res.json();

      setMessages((currentMessages) => [
        ...currentMessages,
        {
          role: "lumi",

          text: res.ok
            ? data.answer
            : data.error ||
              "Lumi is unavailable right now.",
        },
      ]);
    } catch {
      setMessages((currentMessages) => [
        ...currentMessages,
        {
          role: "lumi",

          text:
            "Unable to reach Lumi right now. Please try again.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="lumi-layout">
      <section className="lumi-context">
        <div
          className="orb"
          style={{
            width: 130,
            height: 130,
          }}
        />

        <div className="eyebrow">
          Current context
        </div>

        <h2 className="display">
          Finding your unique angle
        </h2>

        <p>
          Brand Storytelling · Module 1
        </p>

        <div className="list">
          {[
            "Explain this simply",
            "Create 3 practice questions",
            "Help me find an example",
          ].map((x) => (
            <button
              className="filter-pill"
              onClick={() => send(x)}
              key={x}
              type="button"
            >
              {x} ↗
            </button>
          ))}
        </div>
      </section>

      <section className="lumi-chat">
        <div className="chat-scroll">
          {messages.map((m, i) => (
            <div
              className={`chat-message ${m.role}`}
              key={i}
            >
              <b>
                {m.role === "lumi"
                  ? "✦ Lumi"
                  : "You"}
              </b>

              <p>{m.text}</p>
            </div>
          ))}

          {busy && (
            <div className="chat-message lumi">
              ✦ Thinking…
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="chat-input"
        >
          <input
            value={input}
            onChange={(e) =>
              setInput(e.target.value)
            }
            placeholder="Ask Lumi about your lesson..."
            maxLength={1500}
            disabled={busy}
          />

          <button
            className="btn btn-dark"
            disabled={busy}
            type="submit"
          >
            Send ↑
          </button>
        </form>

        <small>
          AI can make mistakes. Check important course
          information.
        </small>
      </section>
    </div>
  );
}