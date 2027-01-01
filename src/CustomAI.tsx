import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { errorText, language, photoCount, tr } from "./i18n";
import type { Photo } from "./library";

export type VisionConfig = { baseUrl: string; model: string; apiKey: string };
export type VisionResult = { description: string; labels: string[] };
export type CustomAnalysis = Pick<VisionConfig, "baseUrl" | "model"> & {
  result: VisionResult;
};

const storageKey = "custom-vision";
export function loadVisionConfig(): VisionConfig {
  try {
    const { baseUrl = "", model = "" } = JSON.parse(
      localStorage.getItem(storageKey) || "{}",
    );
    return { baseUrl, model, apiKey: "" };
  } catch {
    return { baseUrl: "", model: "", apiKey: "" };
  }
}

export function confirmVision(config: VisionConfig, count: number) {
  return window.confirm(
    tr("将向以下服务发送用于分析的缩小图片：") +
      "\n" +
      config.baseUrl +
      "\n" +
      config.model +
      " · " +
      photoCount(count),
  );
}

export async function customVision(config: VisionConfig, images: Photo[]) {
  try {
    return await invoke<VisionResult>("custom_vision", {
      config,
      images: images.map(({ path, hash }) => ({ path, hash })),
      language: language(),
    });
  } catch (error) {
    throw errorText(error);
  }
}

export function CustomAISettings({
  config,
  onSave,
  locked,
}: {
  config: VisionConfig;
  onSave: (config: VisionConfig) => void;
  locked: boolean;
}) {
  const [draft, setDraft] = useState(config);
  const [message, setMessage] = useState("");
  const [testing, setTesting] = useState(false);
  function readDraft(allowEmpty: boolean): VisionConfig | undefined {
    const model = draft.model.trim();
    const baseUrl = draft.baseUrl.trim().replace(/\/+$/, "");
    if (!allowEmpty || baseUrl || model || draft.apiKey.trim()) {
      try {
        const address = new URL(baseUrl);
        const loopback = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/.test(
          address.hostname,
        );
        if (
          !model ||
          (address.protocol !== "https:" &&
            !(address.protocol === "http:" && loopback)) ||
          address.username ||
          address.password ||
          address.search ||
          address.hash
        )
          throw new Error();
      } catch {
        setMessage(
          tr(
            "请输入模型名和有效的 Base URL，例如 https://example.com/v1 或 http://localhost:11434/v1。",
          ),
        );
        return;
      }
    }
    return { baseUrl, model, apiKey: draft.apiKey.trim() };
  }
  async function testConnection() {
    const next = readDraft(false);
    if (!next) return;
    setTesting(true);
    setMessage("");
    try {
      await invoke("test_custom_vision", { config: next });
      setMessage(
        tr("模型已返回测试图片的分析结果。请保存设置后分析图库图片。"),
      );
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setTesting(false);
    }
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const next = readDraft(true);
    if (!next) return;
    const { baseUrl, model } = next;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ baseUrl, model }));
    } catch {
      setMessage(tr("无法保存自定义模型设置。"));
      return;
    }
    setDraft(next);
    onSave(next);
    setMessage(
      tr(baseUrl ? "已保存自定义模型设置。" : "已清除自定义模型设置。"),
    );
  }
  return (
    <form className="custom-ai-settings" onSubmit={submit}>
      <h3>{tr("自定义 AI 模型")}</h3>
      <p>
        {tr("使用支持图片输入的 OpenAI 兼容模型。API Key 仅在本次运行中保留。")}
      </p>
      <label>
        Base URL
        <input
          value={draft.baseUrl}
          placeholder="https://api.openai.com/v1"
          onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
        />
      </label>
      <label>
        {tr("模型名")}
        <input
          value={draft.model}
          onChange={(e) => setDraft({ ...draft, model: e.target.value })}
        />
      </label>
      <label>
        {tr("API Key（可选）")}
        <input
          type="password"
          autoComplete="off"
          value={draft.apiKey}
          onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
        />
      </label>
      <div className="custom-ai-actions">
        <button disabled={locked || testing}>{tr("保存自定义模型")}</button>
        <button type="button" disabled={testing} onClick={testConnection}>
          {tr(testing ? "正在测试连接…" : "测试连接")}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

export function AICompare({
  config,
  left,
  right,
}: {
  config: VisionConfig;
  left: Photo;
  right: Photo;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  async function compare() {
    if (!confirmVision(config, 2)) return;
    setPending(true);
    setResult("");
    setError("");
    try {
      setResult((await customVision(config, [left, right])).description);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="custom-ai-result">
      <button disabled={pending} onClick={compare}>
        {tr(pending ? "AI 对比中…" : "AI 对比")}
      </button>
      {result && <p role="status">{result}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
