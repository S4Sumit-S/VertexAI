import { Send, Sparkles, Loader2 } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";

const FILE_EVENTS = ["file_created", "file_updated", "file_deleted", "folder_created"];

const TOOL_LABELS = {
  get_tree: "Reading project structure",
  get_file: "Reading file",
  create_folder: "Creating folder",
  create_file: "Creating file",
  update_file: "Updating file",
  delete_file: "Deleting file",
};

// Parses one SSE block ("event: x\ndata: {...}") into { type, data }
const parseEvent = (eventText) => {
  let type = "message";
  let dataText = "";

  // FIX: split into lines. Looping over the string itself went character by character.
  for (const line of eventText.split("\n")) {
    if (line.startsWith("event:")) {
      type = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataText += line.slice(5).trim();
    }
  }

  if (!dataText) return null;

  try {
    return { type, data: JSON.parse(dataText) };
  } catch {
    return { type, data: { content: dataText } };
  }
};

function AiChat({ projectId, reloadTree }) {
  const [messages, setMessages] = useState([]); // { role: "user" | "assistant" | "tool" | "error", content }
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const addMessage = (role, content) => setMessages((prev) => [...prev, { role, content }]);

  const handleEvent = ({ type, data }) => {
    if (type === "tool_start") {
      const label = TOOL_LABELS[data.tool] || data.tool;
      const target = data.args?.fileName || data.args?.folderName || "";
      addMessage("tool", target ? `${label}: ${target}` : label);
    } else if (FILE_EVENTS.includes(type)) {
      reloadTree?.(); // a file changed, so refresh the Explorer
    } else if (type === "message" && data.content) {
      addMessage("assistant", data.content);
    } else if (type === "error") {
      addMessage("error", data.message || "AI request failed");
    }
  };

  const handleChat = async () => {
    const text = message.trim();
    if (!text || loading) return;

    // Only real user/assistant turns go to the backend as history
    const history = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map(({ role, content }) => ({ role, content }));

    addMessage("user", text);
    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(`${import.meta.env.VITE_SERVER_URL}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        credentials: "include",
        body: JSON.stringify({ projectId, message: text, history }),
      });

      if (!response.ok) {
        let msg = "AI request failed";
        try {
          const data = await response.json();
          msg = data?.message || msg;
        } catch {}
        throw new Error(msg);
      }

      if (!response.body) {
        throw new Error("AI streaming is not supported");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          // normalise \r\n so the "\n\n" split also works through proxies
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";

          for (const eventText of events) {
            if (!eventText.trim()) continue;
            const event = parseEvent(eventText);
            if (event) handleEvent(event);
          }
        }
      } finally {
        reader.releaseLock();
      }
    } catch (error) {
      console.log(error);
      addMessage("error", error.message || "AI request failed");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    // Enter sends, Shift+Enter adds a new line
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleChat();
    }
  };

  const bubbleClass = {
    user: "ml-auto bg-sky-500/15 text-zinc-100",
    assistant: "bg-white/[0.04] text-zinc-200",
    tool: "text-[11px] text-zinc-500",
    error: "bg-red-500/10 text-red-400",
  };

  return (
    <div className="flex w-80 shrink-0 flex-col border-l border-white/[0.06] bg-[#111113]/90 backdrop-blur-xl">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-white/[0.06] px-3">
        <span className="text-xs font-semibold tracking-wider text-zinc-300">VertexAI Chat</span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="mt-10 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]">
              <Sparkles size={22} className="text-zinc-600" />
            </div>
            <p className="text-sm font-medium text-zinc-400">What do you want to build?</p>
            <p className="mt-1.5 text-xs text-zinc-600">Ask me to create or modify files.</p>
          </div>
        )}

        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[90%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-[13px] ${bubbleClass[m.role]}`}
          >
            {m.content}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 px-3 text-[12px] text-zinc-500">
            <Loader2 size={12} className="animate-spin" /> Working...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-white/[0.06] p-3">
        <div className="flex items-end gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 transition-colors focus-within:border-sky-400/40">
          <textarea
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            value={message}
            placeholder="Ask AI to build something..."
            rows={2}
            className="flex-1 resize-none bg-transparent text-[13px] text-zinc-200 outline-none placeholder:text-zinc-600"
          />
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            disabled={loading || !message.trim()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-b from-sky-500 to-sky-600 text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-opacity hover:from-sky-400 hover:to-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
            onClick={handleChat}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          </motion.button>
        </div>
      </div>
    </div>
  );
}

export default AiChat;
