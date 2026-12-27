import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { Download, RefreshCw } from "lucide-react";
import { version } from "../src-tauri/tauri.conf.json";
import { bytes, desktop } from "./library";
import { tr } from "./i18n";

type Release = { version: string; notes: string; installed: boolean };

export function useUpdates(
  flush: () => Promise<void>,
  wait: (text: string) => void,
) {
  const [auto, setAuto] = useState(
    () => localStorage.getItem("check-updates") === "on",
  );
  const [release, setRelease] = useState<Release | null>();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);
  async function check() {
    setChecking(true);
    setError("");
    setRelease(undefined);
    try {
      setRelease(await invoke<Release | null>("check_update"));
    } catch {
      setError("检查失败，请检查网络后重试。");
    } finally {
      setChecking(false);
    }
  }
  useEffect(() => {
    if (desktop && auto && !started.current) void check();
    started.current = true;
  }, []);
  async function install(next: Release) {
    let stop: UnlistenFn | undefined;
    const downloading = tr("正在下载安装包…");
    wait(downloading);
    setError("");
    try {
      await flush();
      stop = await listen<[number, number | null]>(
        "update-progress",
        ({ payload: [received, total] }) => {
          wait(
            total === 0
              ? tr("正在安装，即将重启…")
              : downloading +
                  " " +
                  (total
                    ? Math.floor((100 * received) / total) + "%"
                    : bytes(received)),
          );
        },
      );
      await invoke("install_update", { version: next.version });
    } catch {
      setError("更新失败，请重新检查更新或前往发布页下载。");
    } finally {
      stop?.();
      wait("");
    }
  }
  return {
    available: release?.version,
    panel: (locked: boolean) =>
      desktop && (
        <div className="update-panel">
          <div className="update-row">
            <RefreshCw size={16} />
            ImageManager v{version}
            <button disabled={checking} onClick={check}>
              {tr(checking ? "正在检查更新…" : "检查更新")}
            </button>
          </div>
          <label>
            {tr("启动时检查更新")}
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                setAuto(e.target.checked);
                localStorage.setItem(
                  "check-updates",
                  e.target.checked ? "on" : "off",
                );
              }}
            />
          </label>
          <small>{tr("通过 GitHub 检查正式版，不发送图库信息。")}</small>
          <div role="status">
            {release === null && <p>{tr("已是最新正式版")}</p>}
            {release && (
              <p>
                <strong>
                  {tr("发现新版本")} v{release.version}
                </strong>
                {release.notes && (
                  <span className="update-notes">{release.notes}</span>
                )}
                {tr(
                  !release.installed
                    ? "免安装版请下载 ZIP 并解压到新目录。"
                    : locked
                      ? "请先等待当前任务完成。"
                      : "安装完成后将自动重启，请先保存工作。",
                )}
              </p>
            )}
            {error && <p>{tr(error)}</p>}
          </div>
          {release?.installed && (
            <button
              className="primary"
              disabled={locked}
              onClick={() => install(release)}
            >
              <Download />
              {tr("下载并安装")}
            </button>
          )}
          {(error || release) && (
            <button
              onClick={() =>
                invoke("open_releases").catch(() =>
                  setError("无法打开发布页。"),
                )
              }
            >
              {tr("打开下载页")}
            </button>
          )}
        </div>
      ),
  };
}
