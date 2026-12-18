import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ExternalLink, Loader2, Play, RotateCcw, Square, TriangleAlert } from "lucide-react";
import { getPreviewStatus, startPreview, stopPreview } from "../features/terminal.js";

// A React + Vite project has a package.json with vite in its (dev)dependencies
const isViteProject = (tree) => {
  const root = tree?.find((node) => !node.parentId) || tree?.[0];
  const pkg = root?.children?.find((node) => node.type == "file" && node.name == "package.json");
  if (!pkg) return false;
  try {
    const json = JSON.parse(pkg.content || "{}");
    return Boolean(json.dependencies?.vite || json.devDependencies?.vite);
  } catch {
    return false;
  }
};

function PreviewHeader({ dot, label, children }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between bg-[#111113] px-4">
      <div className="flex items-center gap-2">
        <div className={`h-2 w-2 rounded-full ${dot}`} />
        <span className="text-xs text-zinc-300">{label}</span>
        <div className="ml-2 flex items-center gap-0.5">{children}</div>
      </div>
    </div>
  );
}

function HeaderButton({ icon: Icon, title, onClick }) {
  return (
    <motion.button
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      title={title}
      className="rounded-md p-1 text-zinc-500 transition-colors hover:bg-white/10 hover:text-white"
    >
      <Icon size={13} />
    </motion.button>
  );
}

// ---------- plain HTML + CSS + JS: built in the browser ----------

function StaticPreview({ tree }) {
  const srcDoc = useMemo(() => {
    let html = "";
    let css = "";
    let js = "";

    const walk = (items = []) => {
      for (const item of items) {
        if (item.type == "file") {
          if (item.name == "index.html") html = item.content || "";
          if (item.name.endsWith(".css")) css += `\n${item.content || ""}`;
          if (item.name.endsWith(".js")) js = item.content || "";
        }

        if (item.children?.length) {
          walk(item.children);
        }
      }
    };

    walk(tree);

    if (!html) {
      return `
			<!DOCTYPE html>
			<html>
				<body style="
    			margin:0;
    			background:#0a0a0c;
    			color:#999;
    			font-family:Arial,sans-serif;
    			display:flex;
    			align-items:center;
    			justify-content:center;
    			height:100vh;
				">
    			<div style="text-align:center;">
        		<h3 style="margin:0 0 6px;">No index.html found</h3>
        		<p style="margin:0;font-size:13px;color:#666;">Create an HTML project to see the preview.</p>
    			</div>
				</body>
			</html>
			`;
    }

    if (css.trim()) {
      html = html.includes("</head>")
        ? html.replace("</head>", `<style>${css}</style></head>`)
        : `<style>${css}</style>${html}`;
    }

    if (js.trim()) {
      const script = `<script>\n${js}\n</script>`;
      html = html.includes("</body>") ? html.replace("</body>", `${script}</body>`) : html + script;
    }

    return html;
  }, [tree]);

  return (
    <div className="flex h-full w-full flex-col bg-white">
      <PreviewHeader dot="bg-emerald-400" label="Preview" />

      <div className="min-h-0 flex-1 bg-white">
        <iframe
          title="Project Preview"
          srcDoc={srcDoc}
          sandbox="allow-scripts allow-forms allow-modals"
          className="h-full w-full border-0"
        />
      </div>
    </div>
  );
}

// ---------- React + Vite: runs in the project's container ----------

// Both the normal and the fullscreen preview can mount at once; start only once
const starting = new Map();

const startOnce = (projectId) => {
  if (!starting.has(projectId)) {
    starting.set(
      projectId,
      startPreview(projectId).finally(() => starting.delete(projectId)),
    );
  }
  return starting.get(projectId);
};

const STATUS = {
  checking: { dot: "bg-zinc-500 animate-pulse", label: "Checking preview" },
  starting: { dot: "bg-amber-400 animate-pulse", label: "Starting dev server" },
  running: { dot: "bg-emerald-400", label: "Preview · React + Vite" },
  failed: { dot: "bg-red-400", label: "Preview failed" },
  stopped: { dot: "bg-zinc-600", label: "Preview stopped" },
};

function VitePreview({ projectId }) {
  const [status, setStatus] = useState("checking");
  const [url, setUrl] = useState(null);
  const [log, setLog] = useState("");
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const statusRef = useRef("checking");

  const apply = (data) => {
    if (!data) return;
    statusRef.current = data.status;
    setStatus(data.status);
    if (data.url) setUrl(data.url);
    if (typeof data.log === "string") setLog(data.log);
    if (data.message) setMessage(data.message);
  };

  const start = async () => {
    setMessage("");
    apply({ status: "starting", log: "" });
    const data = await startOnce(projectId);
    apply(data);
  };

  const stop = async () => {
    apply({ status: "stopped" });
    await stopPreview(projectId);
  };

  // First look: reuse a running preview, otherwise start one
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const current = await getPreviewStatus(projectId);
      if (cancelled) return;
      if (current?.status == "running" || current?.status == "starting") {
        apply(current);
      } else {
        await start();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Keep checking: quickly while starting, slowly once it runs (to notice crashes)
  useEffect(() => {
    if (status != "starting" && status != "running") return;

    const timer = setInterval(
      async () => {
        const data = await getPreviewStatus(projectId);
        // ignore a reply that arrives after the user pressed Stop
        if (data && statusRef.current != "stopped") apply(data);
      },
      status == "starting" ? 1500 : 5000,
    );

    return () => clearInterval(timer);
  }, [status, projectId]);

  const { dot, label } = STATUS[status] || STATUS.checking;

  return (
    <div className="flex h-full w-full flex-col bg-[#0a0a0c]">
      <PreviewHeader dot={dot} label={label}>
        {status == "running" && (
          <>
            <HeaderButton icon={RotateCcw} title="Reload" onClick={() => setReloadKey((k) => k + 1)} />
            <HeaderButton icon={ExternalLink} title="Open in new tab" onClick={() => window.open(url, "_blank", "noopener")} />
          </>
        )}
        {(status == "running" || status == "starting") && (
          <HeaderButton icon={Square} title="Stop dev server" onClick={stop} />
        )}
      </PreviewHeader>

      <div className="relative min-h-0 flex-1">
        {status == "running" && url ? (
          <iframe
            key={reloadKey}
            title="Project Preview"
            src={url}
            // A different origin (its own port), so allow-same-origin can't reach the IDE
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={status}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]">
                {status == "failed" ? (
                  <TriangleAlert size={22} className="text-red-400" />
                ) : status == "stopped" ? (
                  <Play size={22} className="text-zinc-600" />
                ) : (
                  <Loader2 size={22} className="animate-spin text-sky-400" />
                )}
              </div>

              <div className="flex flex-col items-center gap-1">
                <span className="text-sm font-medium text-zinc-300">
                  {status == "failed"
                    ? "The dev server didn't start"
                    : status == "stopped"
                      ? "The dev server is stopped"
                      : status == "checking"
                        ? "Checking the preview..."
                        : "Installing packages and starting Vite..."}
                </span>
                <span className="max-w-sm text-xs text-zinc-600">
                  {message ||
                    (status == "starting"
                      ? "The first start can take a minute while npm installs dependencies."
                      : status == "failed"
                        ? "Check the output below, fix the code, then try again."
                        : status == "stopped"
                          ? "Start it again to see your React app."
                          : "")}
                </span>
              </div>

              {(status == "failed" || status == "stopped") && (
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={start}
                  className="flex items-center gap-2 rounded-lg bg-gradient-to-b from-sky-500 to-sky-600 px-3 py-1.5 text-xs font-medium text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-colors hover:from-sky-400 hover:to-sky-500"
                >
                  {status == "failed" ? <RotateCcw size={13} /> : <Play size={13} />}
                  {status == "failed" ? "Try again" : "Start preview"}
                </motion.button>
              )}

              {log && (status == "starting" || status == "failed") && (
                <pre className="max-h-48 w-full max-w-2xl overflow-auto rounded-lg border border-white/[0.06] bg-[#111113] p-3 text-left font-mono text-[11px] leading-relaxed text-zinc-400">
                  {log}
                </pre>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}

function Preview({ tree, projectId }) {
  const vite = useMemo(() => isViteProject(tree), [tree]);

  if (vite && projectId) {
    return <VitePreview projectId={projectId} />;
  }

  return <StaticPreview tree={tree} />;
}

export default Preview;
