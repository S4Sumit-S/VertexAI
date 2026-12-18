import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Eraser, RotateCcw, TerminalSquare, X } from "lucide-react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { getTerminalSocketUrl } from "../features/terminal.js";

const DIM = "\x1b[90m";
const RED = "\x1b[31m";
const RESET = "\x1b[0m";

const STATUS = {
  connecting: { label: "Connecting", dot: "bg-amber-400 animate-pulse" },
  connected: { label: "Connected", dot: "bg-emerald-400" },
  disconnected: { label: "Disconnected", dot: "bg-zinc-600" },
};

function BottomPanel({ projectId, onClose }) {
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const fitRef = useRef(null);
  const socketRef = useRef(null);

  const [status, setStatus] = useState("connecting");
  const [connectKey, setConnectKey] = useState(0);

  const send = (message) => {
    const ws = socketRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  };

  // Create the terminal once
  useEffect(() => {
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Consolas, monospace",
      lineHeight: 1.25,
      scrollback: 5000,
      theme: {
        background: "#111113",
        foreground: "#d4d4d8",
        cursor: "#38bdf8",
        cursorAccent: "#111113",
        selectionBackground: "rgba(56, 189, 248, 0.25)",
        black: "#18181b",
        brightBlack: "#52525b",
        blue: "#38bdf8",
        brightBlue: "#7dd3fc",
        magenta: "#a78bfa",
        brightMagenta: "#c4b5fd",
        green: "#34d399",
        brightGreen: "#6ee7b7",
        red: "#f87171",
        brightRed: "#fca5a5",
        yellow: "#fbbf24",
        brightYellow: "#fcd34d",
        cyan: "#22d3ee",
        brightCyan: "#67e8f9",
        white: "#d4d4d8",
        brightWhite: "#fafafa",
      },
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(containerRef.current);

    termRef.current = term;
    fitRef.current = fit;

    const onData = term.onData((data) => send({ type: "input", data }));
    const onResize = term.onResize(({ cols, rows }) => send({ type: "resize", cols, rows }));

    // Refit whenever the panel changes size (open animation, window resize, ...)
    const observer = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        // the panel is hidden or mid-animation: the next resize will fit it
      }
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      onData.dispose();
      onResize.dispose();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, []);

  // Connect (again on Reconnect)
  useEffect(() => {
    const term = termRef.current;
    if (!term || !projectId) return;

    setStatus("connecting");
    const ws = new WebSocket(getTerminalSocketUrl(projectId));
    socketRef.current = ws;

    ws.onopen = () => {
      setStatus("connected");
      try {
        fitRef.current?.fit();
      } catch {
        // fitted again by the resize observer
      }
      send({ type: "resize", cols: term.cols, rows: term.rows });
      term.focus();
    };

    ws.onmessage = (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }

      if (message.type === "output") {
        term.write(message.data);
      } else if (message.type === "status") {
        term.writeln(`${DIM}${message.message}${RESET}`);
      } else if (message.type === "error") {
        term.writeln(`${RED}${message.message}${RESET}`);
      } else if (message.type === "exit") {
        term.writeln(`\r\n${DIM}Shell exited.${RESET}`);
      }
    };

    ws.onclose = () => {
      if (socketRef.current !== ws) return;
      socketRef.current = null;
      setStatus("disconnected");
      term.writeln(`\r\n${DIM}Disconnected. Click Reconnect to start a new shell.${RESET}`);
    };

    return () => {
      ws.onclose = null;
      ws.close();
      if (socketRef.current === ws) {
        socketRef.current = null;
      }
    };
  }, [projectId, connectKey]);

  const { label, dot } = STATUS[status];

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 256, opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      onAnimationComplete={() => {
        try {
          fitRef.current?.fit();
        } catch {
          // fitted again by the resize observer
        }
      }}
      className="flex shrink-0 flex-col overflow-hidden border-t border-white/[0.06] bg-[#111113]"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] px-3">
        <div className="flex items-center gap-1">
          <h2 className="relative flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold tracking-wide transition-colors text-white">
            <TerminalSquare size={14} className="relative" />{" "}
            <span className="relative uppercase">Terminal</span>
          </h2>

          <div className="flex items-center gap-1.5 px-1 text-[11px] text-zinc-500" title={label}>
            <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
            <span className="hidden sm:inline">{label}</span>
          </div>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            onClick={() => termRef.current?.clear()}
            title="Clear"
            className="rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white"
          >
            <Eraser size={14} />
          </button>

          <motion.button
            whileHover={{ rotate: -60 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.2 }}
            onClick={() => setConnectKey((key) => key + 1)}
            title="Reconnect"
            className="rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white"
          >
            <RotateCcw size={14} />
          </motion.button>

          <button
            onClick={onClose}
            title="Close panel"
            className="rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        onClick={() => termRef.current?.focus()}
        className="min-h-0 flex-1 px-3 py-2 [&_.xterm-viewport::-webkit-scrollbar]:w-1.5 [&_.xterm-viewport::-webkit-scrollbar-thumb]:rounded-full [&_.xterm-viewport::-webkit-scrollbar-thumb]:bg-white/[0.08]"
      />
    </motion.div>
  );
}

export default BottomPanel;
