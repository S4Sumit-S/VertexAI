import { motion, AnimatePresence } from "motion/react";
import React, { useEffect, useRef, useState } from "react";
import { getFileIcon } from "../utils/customizeIcon.js";
import { Check, Circle, Loader2, Save, X } from "lucide-react";
import { updateFile } from "../features/file.js";
import CodeEditor from "@monaco-editor/react";

function Editor({ activeTab, setActiveTab, openTabs, setOpenTabs, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [code, setCode] = useState("");
  const saveRef = useRef(null);

  useEffect(() => {
    setCode(activeTab?.content);
  }, [activeTab]);

  const handleCloseTab = (e, tabId) => {
    e.stopPropagation();
    const result = openTabs.filter((tab) => tab._id != tabId);
    setOpenTabs(result);
    if (activeTab._id == tabId) {
      setActiveTab(result.length ? result[result.length - 1] : null);
    }
  };

  const save = async () => {
    if (!activeTab || saving) {
      return;
    }

    try {
      setSaving(true);
      const saved = await updateFile({
        name: activeTab?.name,
        content: code,
        id: activeTab?._id,
      });
      if (!saved) {
        throw new Error("Save failed");
      }
      setActiveTab({ ...activeTab, content: code });
      setOpenTabs((tabs) =>
        tabs.map((tab) =>
          tab._id == activeTab._id ? { ...tab, content: code } : tab,
        ),
      );
      setSaving(false);
      setJustSaved(true);
      onSaved?.();

      setTimeout(() => {
        setJustSaved(false);
      }, 1500);
    } catch (error) {
      setSaving(false);
      console.log(error);
    }
  };

  // Ctrl+S calls the latest save()
  useEffect(() => {
    saveRef.current = save;
  });

  if (!activeTab) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[#0a0a0c] text-zinc-600">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]">
          <Circle size={22} className="text-zinc-700" />
        </div>

        <div className="flex flex-col items-center gap-1">
          <span className="text-sm font-medium text-zinc-400">
            No file open
          </span>
          <span className="text-xs text-zinc-600">
            Select a file from Explorer to start editing
          </span>
        </div>
      </div>
    );
  }

  const ActiveIcon = getFileIcon(activeTab?.name).icon;
  const activeColor = getFileIcon(activeTab?.name).color;

  return (
    <div className="flex flex-1 flex-col bg-[#0a0a0c]">
      <div className="flex h-10 shrink-0 items-center overflow-hidden overflow-x-auto border-b border-white/[0.06] bg-[#111113]/90">
        <AnimatePresence initial={false}>
          {openTabs?.map((tab) => {
            const active = activeTab?._id == tab._id;
            const { icon: Icon, color } = getFileIcon(tab?.name);

            return (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.15 }}
                onClick={() => setActiveTab(tab)}
                className={`group relative flex h-full cursor-pointer items-center gap-2 whitespace-nowrap border-r border-white/[0.05] px-3.5 transition-colors ${active ? "bg-[#0a0a0c] text-white" : "text-zinc-500 hover:bg-white/[0.02] hover:text-zinc-300"}`}
              >
                <Icon className={`${color}`} size={14} />
                <span className="text-[13px]">{tab?.name}</span>

                <button
                  className="rounded p-0.5 text-zinc-500 opacity-0 hover:bg-white/10 hover:text-white group-hover:opacity-100"
                  onClick={(e) => handleCloseTab(e, tab._id)}
                >
                  <X size={13} />
                </button>

                {active && (
                  <motion.div
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-sky-400 to-violet-400"
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <div className="flex h-10 shrink-0 items-center gap-4 border-b border-white/[0.06] px-4">
        <div className="flex items-center gap-2 text-zinc-400">
          <ActiveIcon size={14} className={`${activeColor}`} />
          <span className="text-[13px]">{activeTab?.name}</span>
        </div>

        <motion.div
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-gradient-to-b from-sky-500 to-sky-600 px-3 py-1.5 text-xs font-medium text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-colors hover:from-sky-400 hover:to-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <AnimatePresence initial={false} mode="wait">
            {saving ? (
              <motion.span
                key="saving"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2"
              >
                <Loader2 size={13} className="animate-spin" /> Saving
              </motion.span>
            ) : justSaved ? (
              <motion.span
                key="saved"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2"
              >
                <Check size={13} /> Saved
              </motion.span>
            ) : (
              <motion.span
                key="save"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2"
              >
                <Save size={13} />
                Save
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      <div className="min-h-0 flex-1">
        <CodeEditor
          height="100%"
          theme="vs-dark"
          language={activeTab?.language || "plaintext"}
          value={code}
          onChange={(value) => setCode(value || "")}
          onMount={(editor, monaco) => {
            // Ctrl+S / Cmd+S saves (saveRef always points at the latest save)
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current?.());
          }}
          options={{
            fontSize: 14,
            automaticLayout: true,
            minimap: { enabled: false },
            wordWrap: "on",
            scrollBeyondLastLine: false,
            padding: { top: 12 },
          }}
        />
      </div>
    </div>
  );
}

export default Editor;
