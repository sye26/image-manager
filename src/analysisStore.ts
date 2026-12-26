import { invoke } from "@tauri-apps/api/core";
import { desktop } from "./library";
export type Analysis = { labels: string[]; qr?: string | null; error?: string };
export function normalizeResult({ labels, qr, error }: Analysis): Analysis {
  const text = typeof qr === "string" && qr.trim() ? qr : null;
  const clean = labels.filter((v) => v !== "二维码");
  if (text) clean.push("二维码");
  return { labels: clean, qr: text, error: error || undefined };
}
const prefix = "analysis:v1:";
export async function restoreAnalysis() {
  const saved: Record<string, Analysis> = desktop
    ? await invoke("load_analysis")
    : {};
  if (!desktop) {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        saved[key.slice(prefix.length)] = JSON.parse(
          localStorage.getItem(key)!,
        );
      } catch {
        continue;
      }
    }
  }
  const results: Record<string, Analysis> = {};
  for (const [key, value] of Object.entries(saved)) {
    if (Array.isArray(value?.labels)) results[key] = normalizeResult(value);
  }
  return results;
}
export async function saveAnalysis(hash: string, result: Analysis) {
  if (desktop) await invoke("save_analysis", { hash, result });
  else localStorage.setItem(prefix + hash, JSON.stringify(result));
}
