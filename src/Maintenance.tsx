import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { desktop, bytes } from "./library";
import { tr, errorText } from "./i18n";
import type { Removal } from "./ConfirmRemoval";
import {
  Plus,
  Minus,
  ChevronDown,
  Palette,
  FolderSync,
  Database,
  ArchiveRestore,
  Download,
} from "lucide-react";

const media = window.matchMedia("(prefers-color-scheme: dark)");
function theme() {
  const choice = localStorage.getItem("theme") || "system";
  document.documentElement.dataset.theme =
    choice === "system" ? (media.matches ? "dark" : "light") : choice;
}
theme();
media.addEventListener("change", theme);
const kinds = {
  thumbnails: "缩略图",
  index: "扫描索引",
  analysis: "分析记录",
  orphaned: "失效缓存",
};
type Kind = keyof typeof kinds;
type Stats = Record<Kind | "legacy", number>;
type Preview = {
  roots: string[];
  marks: number;
  analysis: number;
  conflicts: number;
};
export function Maintenance({
  updates,
  watching,
  changeWatch,
  locked,
  incomplete,
  ask,
  flush,
  cleared,
}: {
  updates: (locked: boolean) => React.ReactNode;
  watching: boolean;
  changeWatch: (v: boolean) => void;
  locked: boolean;
  incomplete: boolean;
  ask: (request: Removal) => void;
  flush: () => Promise<void>;
  cleared: (kind: Kind) => void;
}) {
  const [mode, setMode] = useState(localStorage.getItem("theme") || "system");
  const [stats, setStats] = useState<Stats>();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const disabled = locked || pending;
  const stat = () =>
    invoke<Stats>("library_cache", { action: "stats" }).then(setStats);
  useEffect(() => {
    if (desktop && !locked) void stat().catch((e) => setMessage(errorText(e)));
  }, [locked]);
  async function run(fn: () => Promise<void>) {
    setPending(true);
    setMessage("");
    try {
      await flush();
      await fn();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setPending(false);
    }
  }
  const hints = {
    analysis: "清除分析结果、人脸特征和二维码原文，保留手动标签。",
    index: "下次扫描会重建索引。原图和标记不受影响。",
    thumbnails: "下次扫描会重新生成缩略图。",
    orphaned: "清除当前图库以外的缩略图和分析结果，包括已移出目录的记录。",
  };
  return (
    <>
      <label>
        <Palette />
        {tr("主题")}
        <select
          value={mode}
          onChange={(e) => {
            const v = e.target.value;
            setMode(v);
            localStorage.setItem("theme", v);
            theme();
          }}
        >
          <option value="system">{tr("跟随系统")}</option>
          <option value="light">{tr("浅色")}</option>
          <option value="dark">{tr("深色")}</option>
        </select>
      </label>
      {updates(disabled)}
      {desktop && (
        <>
          <label>
            <FolderSync />
            {tr("监听文件夹变化")}
            <input
              type="checkbox"
              checked={watching}
              onChange={(e) => changeWatch(e.target.checked)}
            />
          </label>
          <details className="storage">
            <summary>
              <Database />
              {tr("缓存与备份")}
              <Plus className="expand-storage" />
              <Minus className="collapse-storage" />
            </summary>
            <details className="cache" open>
              <summary>
                {tr("缓存")}
                <ChevronDown />
              </summary>
              <p>
                {tr(
                  "占用为估算值，失效缓存与其他分类有重叠。清理不会删除原图。",
                )}
              </p>
              {(Object.keys(kinds) as Kind[]).map((k) => {
                const n = stats
                  ? stats[k] + (k === "analysis" ? stats.legacy : 0)
                  : 0;
                return (
                  <div className="usage" key={k}>
                    <span>{tr(kinds[k])}</span>
                    <small>{stats ? bytes(n) : "…"}</small>
                    <button
                      disabled={
                        disabled || !n || (k === "orphaned" && incomplete)
                      }
                      onClick={() =>
                        ask({
                          title: tr("清理") + " · " + tr(kinds[k]),
                          description: tr(hints[k]),
                          paths: [bytes(n)],
                          action: tr("确认清理"),
                          confirm: () =>
                            void run(async () => {
                              await invoke("library_cache", { action: k });
                              cleared(k);
                              await stat();
                              setMessage(tr("缓存已清理"));
                            }),
                        })
                      }
                    >
                      {tr("清理")}
                    </button>
                  </div>
                );
              })}
              {incomplete && (
                <p>{tr("请先完成无跳过项的扫描，再清理失效缓存。")}</p>
              )}
            </details>
            <p>
              {tr(
                "备份含目录、标记、分析和二维码原文，不含原图。请保存到新的私密文件。",
              )}
            </p>
            <div className="backup-actions">
              <button
                disabled={disabled}
                onClick={() =>
                  run(async () => {
                    if (await invoke("export_backup"))
                      setMessage(tr("备份已保存"));
                  })
                }
              >
                <Download />
                {tr("导出备份")}
              </button>
              <button
                disabled={disabled}
                onClick={() =>
                  run(async () => {
                    setPreview(undefined);
                    setPreview(await invoke<Preview>("preview_backup"));
                  })
                }
              >
                <ArchiveRestore />
                {tr("导入备份")}
              </button>
            </div>
            {preview && (
              <section className="restore">
                <strong>{tr("恢复预览")}</strong>
                <p>
                  {tr("标记")} {preview.marks} · {tr("分析记录")}{" "}
                  {preview.analysis} · {tr("冲突")} {preview.conflicts}
                </p>
                <p>
                  {tr(
                    "保留当前记录，合并下列目录并重新加载。仅导入可信的备份。",
                  )}
                </p>
                <pre>{preview.roots.join("\n")}</pre>
                <button
                  disabled={disabled}
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      await invoke("restore_backup");
                      location.reload();
                    })
                  }
                >
                  {tr("确认合并")}
                </button>
                <button onClick={() => setPreview(undefined)}>
                  {tr("取消")}
                </button>
              </section>
            )}
            {locked && <p>{tr("请等待扫描或后台任务完成。")}</p>}
            {message && <p role="status">{message}</p>}
          </details>
        </>
      )}
    </>
  );
}
