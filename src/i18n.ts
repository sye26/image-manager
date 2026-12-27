import { useSyncExternalStore } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import messages from "./en.json";

export type Language = "zh-CN" | "en";
export type LanguagePreference = Language | "system";
const saved = localStorage.getItem("language");
let preference: LanguagePreference =
  saved === "en" || saved === "zh-CN" ? saved : "system";
const browserLanguage = (): Language =>
  /^zh(?:-|$)/i.test(navigator.language) ? "zh-CN" : "en";
let system = browserLanguage();
let current: Language = preference === "system" ? system : preference;
const listeners = new Set<() => void>();
export function language() {
  return current;
}
function applyLanguage() {
  current = preference === "system" ? system : preference;
  document.documentElement.lang = current;
  listeners.forEach((fn) => fn());
}
export async function refreshSystemLanguage() {
  let detected = browserLanguage();
  if (isTauri()) {
    try {
      const native = await invoke<Language>("system_language");
      if (native === "zh-CN" || native === "en") detected = native;
    } catch {
      // Fall back to the WebView language if Windows detection fails.
    }
  }
  system = detected;
  applyLanguage();
}
window.addEventListener("languagechange", refreshSystemLanguage);
window.addEventListener("focus", () => {
  if (preference === "system" && isTauri()) void refreshSystemLanguage();
});
export function setLanguage(value: LanguagePreference) {
  preference = value;
  applyLanguage();
  localStorage.setItem("language", value);
  if (value === "system") void refreshSystemLanguage();
}
export function useLanguagePreference() {
  return useSyncExternalStore(subscribe, () => preference);
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useLanguage() {
  return useSyncExternalStore(subscribe, language);
}
export function english(key: string) {
  return Object.hasOwn(messages, key)
    ? messages[key as keyof typeof messages]
    : key;
}
export function tr(key: string) {
  return current === "en" ? english(key) : key;
}
export function photoCount(count: number, unit = "张") {
  return (
    count + " " + (current === "en" ? (count === 1 ? "photo" : "photos") : unit)
  );
}

// Native and worker errors may include additional OS details.
const errors: Record<string, string> = {
  请拖入本地文件夹: "Drop a local folder.",
  这些文件夹已在图库中: "These folders are already in the library.",
  无效的输出文件名: "Invalid output file name.",
  请选择目录: "Choose a folder.",
  图片未入库: "Photo is not in the library.",
  "图片索引已变化，请重新扫描": "The photo index has changed. Please rescan.",
  "文件已更改或不可用，已取消删除":
    "File changed or unavailable. Deletion canceled.",
  删除操作中断: "Deletion interrupted.",
  "删除已取消或未全部完成，已刷新图库。":
    "Deletion was canceled or incomplete. Library refreshed. ",
  无效的图片标识: "Invalid photo identifier.",
  图片读取失败: "Failed to read photo",
  缩略图读取失败: "Failed to read thumbnail",
};
const nativeErrors: Record<string, string> = {
  "Library requires a newer ImageManager":
    "请升级 ImageManager 后再打开此图库。",
  "Invalid ImageManager backup": "无效的 ImageManager 备份文件。",
  "Choose a .json file": "请选择 .json 文件。",
  "No pending backup": "请先选择要恢复的备份。",
  "Unknown cache operation": "不支持的缓存操作。",
  "Unexpected linked cache directory": "缓存目录指向其他位置，已停止清理。",
  "Offline folder": "有文件夹不可用，请重新连接后再清理。",
  "File already exists": "文件已存在，请换一个名称。",
};
export function errorText(message: unknown) {
  const text = String(message);
  if (current !== "en") return nativeErrors[text] ?? text;
  for (const [key, value] of Object.entries(errors)) {
    if (text.startsWith(key) || text.startsWith("Error: " + key))
      return text.replace(key, value);
  }
  return text;
}
