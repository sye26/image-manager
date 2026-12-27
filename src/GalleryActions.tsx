import { useEffect, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr, errorText } from "./i18n";
import { desktop, url, type Photo } from "./library";
import {
  Copy,
  FolderOpen,
  FilePenLine,
  Trash2,
  Sparkles,
  Clipboard,
  Heart,
  Eye,
} from "lucide-react";

async function copyImage(p: Photo) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url(p);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error("PNG")))),
  );
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
export type Menu = { x: number; y: number; p: Photo };
export function PhotoMenu({
  menu,
  close,
  open,
  starred,
  favorite,
  remove,
  analyze,
  rename,
  locked,
  canAnalyze,
  say,
}: {
  menu: Menu;
  close: () => void;
  open: () => void;
  starred: boolean;
  favorite: () => void;
  remove: () => void;
  analyze: () => void;
  rename: () => void;
  locked: boolean;
  canAnalyze: boolean;
  say: (s: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dismiss = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("blur", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("blur", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [close]);
  const { p, x, y } = menu;
  async function copy(image: boolean) {
    try {
      if (image) await copyImage(p);
      else await navigator.clipboard.writeText(p.path);
      say(tr("已复制"));
    } catch (e) {
      say(errorText(e));
    }
  }
  return (
    <div
      ref={ref}
      role="menu"
      className="photo-menu"
      onClick={close}
      style={{
        left: Math.max(4, Math.min(x, innerWidth - 238)),
        top: Math.max(4, Math.min(y, innerHeight - 355)),
      }}
    >
      <button onClick={open}>
        <Eye />
        {tr("查看图片")}
      </button>
      {desktop && (
        <button
          onClick={() =>
            invoke("picture_action", { source: p.path, hash: p.hash }).catch(
              (e) => say(errorText(e)),
            )
          }
        >
          <FolderOpen />
          {tr("打开所在目录")}
        </button>
      )}
      <button onClick={() => copy(false)}>
        <Clipboard />
        {tr("复制路径")}
      </button>
      <button onClick={() => copy(true)}>
        <Copy />
        {tr("复制图片")}
      </button>
      <button onClick={favorite}>
        <Heart />
        {tr(starred ? "取消收藏" : "收藏")}
      </button>
      {desktop && (
        <button disabled={locked} onClick={rename}>
          <FilePenLine />
          {tr("重命名")}
        </button>
      )}
      <button disabled={!canAnalyze} onClick={analyze}>
        <Sparkles />
        {tr("强制重新分析")}
      </button>
      <button disabled={locked} className="danger" onClick={remove}>
        <Trash2 />
        {tr("删除图片")}
      </button>
    </div>
  );
}
export function Rename({ photo, done }: { photo: Photo; done: () => void }) {
  const [name, setName] = useState(
    photo.name.slice(0, photo.name.lastIndexOf(".")),
  );
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="rename"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        try {
          await invoke("picture_action", {
            source: photo.path,
            hash: photo.hash,
            stem: name,
          });
          done();
        } catch (e) {
          setMessage(errorText(e));
          setPending(false);
        }
      }}
    >
      <label>
        <input
          autoFocus
          required
          aria-label={tr("文件名称")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {photo.name.slice(photo.name.lastIndexOf("."))}
      </label>
      <button disabled={pending || !name.trim()} className="primary">
        {tr("重命名")}
      </button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
export function codeHost(text: string) {
  try {
    const u = new URL(text);
    if (["http:", "https:"].includes(u.protocol)) return u.hostname;
  } catch {
    /* plain QR text */
  }
  return "";
}
export function CodeCard({ text }: { text: string }) {
  const [copied, setCopied] = useState("");
  return (
    <div className="code-card" onClick={(e) => e.stopPropagation()}>
      <small>{codeHost(text) || tr("文本")}</small>
      <pre>{text}</pre>
      <button
        title={tr("复制内容")}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied("已复制");
          } catch {
            setCopied("请手动复制");
          }
        }}
      >
        <Copy />
        {tr(copied || "复制内容")}
      </button>
    </div>
  );
}
