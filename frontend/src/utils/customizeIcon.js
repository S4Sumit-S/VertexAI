import {
  FileText,
  ImageIcon,
  KeyRound,
  Lock,
  Package,
  Settings2,
} from "lucide-react";
import { IoLogoReact } from "react-icons/io5";
import { BsJavascript } from "react-icons/bs";
import { BsTypescript } from "react-icons/bs";
import { BsFiletypeJson } from "react-icons/bs";
import { BsCss } from "react-icons/bs";
import { FaHtml5 } from "react-icons/fa";
import { SiPython } from "react-icons/si";
import { BiSolidFilePng } from "react-icons/bi";
import { BiSolidFileJpg } from "react-icons/bi";
import { SiJpeg } from "react-icons/si";
import { BiSolidFileTxt } from "react-icons/bi";

export const getFolderColor = (name) => {
  const key = name.toLowerCase();

  const map = {
    src: "text-sky-400",
    public: "text-emerald-400",
    images: "text-pink-400",
    img: "text-pink-400",
    assets: "text-pink-400",
    css: "text-violet-400",
    styles: "text-violet-400",
    js: "text-yellow-400",
    scripts: "text-yellow-400",
    components: "text-sky-400",
    pages: "text-sky-400",
    utils: "text-amber-400",
    hooks: "text-teal-400",
    node_modules: "text-zinc-600",
    dist: "text-zinc-500",
    build: "text-zinc-500",
  };

  return map[key] || "text-sky-400";
};

export const getFileIcon = (name = "") => {
  const lower = name?.toLowerCase();
  const extension = lower?.split(".").pop();

  const knowsName = {
    "package.json": { icon: Package, color: "text-emerald-400" },
    "package-lock.json": { icon: Lock, color: "text-zinc-500" },
    ".env": { icon: KeyRound, color: "text-lime-400" },
  };

  if (knowsName[lower]) {
    return knowsName[lower];
  }

  const map = {
    js: { icon: BsJavascript, color: "text-yellow-400" },
    mjs: { icon: BsJavascript, color: "text-yellow-400" },
    cjs: { icon: BsJavascript, color: "text-yellow-400" },
    jsx: { icon: IoLogoReact, color: "text-sky-400" },
    ts: { icon: BsTypescript, color: "text-blue-400" },
    tsx: { icon: BsTypescript, color: "text-blue-600" },
    json: { icon: BsFiletypeJson, color: "text-amber-400" },
    css: { icon: BsCss, color: "text-violet-400" },
    html: { icon: FaHtml5, color: "text-orange-400" },
    py: { icon: SiPython, color: "text-emerald-400" },
    yml: { icon: Settings2, color: "text-rose-400" },
    png: { icon: ImageIcon, color: "text-pink-400" },
    jpg: { icon: ImageIcon, color: "text-pink-400" },
    jpeg: { icon: ImageIcon, color: "text-pink-400" },
    txt: { icon: FileText, color: "text-zinc-400" },
  };

  return map[extension] || { icon: BiSolidFileTxt, color: "text-zinc-400" };
};
