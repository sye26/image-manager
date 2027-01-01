import { invoke } from "@tauri-apps/api/core";
import { desktop } from "./library";
import type { CustomAnalysis } from "./CustomAI";
export type FaceSample = {
  vector: number[];
  box: [number, number, number, number];
};
function validFace(sample: FaceSample) {
  return (
    Array.isArray(sample?.vector) &&
    sample.vector.length === 128 &&
    sample.vector.every(Number.isFinite) &&
    Array.isArray(sample.box) &&
    sample.box.length === 4 &&
    sample.box.every(Number.isFinite) &&
    sample.box[2] > 0 &&
    sample.box[3] > 0
  );
}
export type Analysis = {
  custom?: CustomAnalysis;
  faces?: FaceSample[];
  labels: string[];
  qr?: string | null;
  error?: string;
};
export function normalizeResult({
  labels,
  qr,
  error,
  faces,
  custom,
}: Analysis): Analysis {
  const text = typeof qr === "string" && qr.trim() ? qr : null;
  const clean = labels.filter((v) => v !== "二维码");
  if (text) clean.push("二维码");
  return {
    labels: clean,
    custom,
    qr: text,
    error: error || undefined,
    faces: Array.isArray(faces) ? faces.filter(validFace) : undefined,
  };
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
