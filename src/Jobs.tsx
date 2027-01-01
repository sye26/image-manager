import { photoCount, language, tr, errorText } from "./i18n";
import { useEffect, useState, useRef } from "react";
import { Pause, Play, RotateCcw, Square, X, ListChecks } from "lucide-react";
import { url, type Photo } from "./library";
import type { Analysis } from "./analysisStore";
import {
  confirmVision,
  customVision,
  type VisionConfig,
  type VisionResult,
} from "./CustomAI";
export type Match = { group: string; score: number };
type Response = Analysis & Match & { fatal?: boolean; vision?: VisionResult };
type State = "运行中" | "已暂停" | "已停止" | "已完成" | "有失败";
type Spec = {
  kind: "ai" | "similar";
  items: Photo[];
  force?: boolean;
  custom?: VisionConfig;
  threshold?: number;
  skipped?: number;
  duplicates?: number;
};
type Job = Spec & {
  state: State;
  processed: number;
  errors: { photo: Photo; message: string }[];
  reason?: string;
};
type Running = {
  worker?: Worker;
  job: Job;
  pending: boolean;
  receive: (data: Response) => Promise<void>;
};
type Checkpoint = { hashes: string[]; force: boolean };
const key = "unfinished-ai";
function checkpoint(): Checkpoint | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");
    return data?.hashes?.length
      ? {
          ...data,
          hashes: data.hashes.slice(
            Number(localStorage.getItem(key + "-offset")) || 0,
          ),
        }
      : undefined;
  } catch {
    return undefined;
  }
}
export function useJobs(
  notify: (s: string) => void,
  save: (
    photo: Photo,
    response: Response,
    custom?: VisionConfig,
  ) => Promise<void>,
  similarDone: (matches: Record<string, Match>, threshold: number) => void,
) {
  const current = useRef(new Map<Spec["kind"], Running>());
  const [jobs, setJobs] = useState<Job[]>([]);
  const [unfinished, setUnfinished] = useState(checkpoint);
  const [open, show] = useState(false);
  const active = (kind: Spec["kind"]) =>
    jobs.find((j) => j.kind === kind && ["运行中", "已暂停"].includes(j.state));
  useEffect(
    () => () => {
      for (const r of current.current.values()) r.worker?.terminate();
    },
    [],
  );
  function clearCheckpoint() {
    localStorage.removeItem(key);
    localStorage.removeItem(key + "-offset");
    setUnfinished(undefined);
  }
  function publish(job: Job) {
    const snapshot = { ...job, errors: [...job.errors] };
    setJobs((old) => [snapshot, ...old.filter((j) => j.kind !== job.kind)]);
  }
  function dispatch(r: Running) {
    const j = r.job,
      p = j.items[j.processed];
    if (r.pending || j.state !== "运行中" || !p) return;
    r.pending = true;
    if (j.custom) {
      const config = j.custom;
      void customVision(config, [p]).then(
        (vision) => r.receive({ labels: [], group: "", score: 0, vision }),
        (error) =>
          r.receive({
            labels: [],
            group: "",
            score: 0,
            error: errorText(error),
          }),
      );
      return;
    }
    r.worker?.postMessage(
      j.kind === "ai"
        ? url(p)
        : {
            src: url(p, true),
            hash: p.hash,
            threshold: j.threshold,
            aspect: p.width / p.height,
          },
    );
  }
  function pause(kind: Spec["kind"]) {
    const r = current.current.get(kind);
    if (!r) return;
    r.job.state = r.job.state === "已暂停" ? "运行中" : "已暂停";
    publish(r.job);
    dispatch(r);
  }
  function finish(r: Running, state: State, message: string) {
    const j = r.job;
    r.worker?.terminate();
    current.current.delete(j.kind);
    if (j.kind === "ai" && !j.custom) clearCheckpoint();
    j.state = state;
    publish(j);
    notify(message);
  }
  function stop(kind: Spec["kind"]) {
    const r = current.current.get(kind);
    if (r)
      finish(
        r,
        "已停止",
        tr("已停止，完成") +
          " " +
          photoCount(r.job.processed - r.job.errors.length, "张"),
      );
  }
  function start(spec: Spec) {
    const { kind, items, threshold = 95, skipped = 0, duplicates = 0 } = spec;
    if (current.current.has(kind) || !items.length) return;
    const worker = spec.custom
      ? undefined
      : kind === "ai"
        ? new Worker(new URL("./analysis.worker.ts", import.meta.url), {
            type: "module",
          })
        : new Worker(new URL("./similarity.worker.ts", import.meta.url), {
            type: "module",
          });
    const j: Job = { ...spec, processed: 0, errors: [], state: "运行中" };
    const r: Running = { worker, job: j, pending: false, receive };
    current.current.set(kind, r);
    publish(j);
    let last = performance.now();
    const matches: Record<string, Match> = {};
    if (kind === "ai" && !spec.custom) {
      clearCheckpoint();
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            hashes: items.map((p) => p.hash),
            force: !!spec.force,
          }),
        );
      } catch {
        notify(tr("任务过大，无法保存恢复进度"));
      }
    }
    function fail(reason: string) {
      if (current.current.get(kind) !== r) return;
      j.reason = reason;
      finish(r, "有失败", reason);
    }
    if (worker) {
      worker.onerror = (e) => fail(tr("后台任务异常") + " " + e.message);
      worker.onmessage = ({ data }: MessageEvent<Response>) =>
        void receive(data);
    }
    async function receive(data: Response) {
      if (current.current.get(kind) !== r) return;
      const p = items[j.processed];
      if (kind === "ai") {
        try {
          await save(p, data, spec.custom);
        } catch (e) {
          fail(tr("分析结果保存失败") + " " + String(e));
          return;
        }
        if (current.current.get(kind) !== r) return;
        if (data.fatal) {
          fail(tr("本地模型加载失败") + " " + errorText(data.error));
          return;
        }
        try {
          if (!spec.custom)
            localStorage.setItem(key + "-offset", String(j.processed + 1));
        } catch {}
      } else if (!data.error)
        matches[p.hash] = { group: data.group, score: data.score };
      if (data.error) j.errors.push({ photo: p, message: data.error });
      j.processed++;
      r.pending = false;
      if (j.processed === items.length) {
        if (kind === "similar") similarDone(matches, threshold);
        const failed = j.errors.length;
        finish(
          r,
          failed ? "有失败" : "已完成",
          tr("完成") +
            " " +
            photoCount(items.length - failed, "张") +
            (skipped
              ? tr("，跳过已分析") + " " + photoCount(skipped, "张")
              : "") +
            (duplicates
              ? tr("，合并重复图片") + " " + photoCount(duplicates, "张")
              : "") +
            (failed
              ? tr("，失败") +
                " " +
                photoCount(failed) +
                (language() === "en" ? ". " : "。") +
                errorText(j.errors[failed - 1].message)
              : ""),
        );
      } else {
        if (j.state === "已暂停" || performance.now() - last > 150) {
          publish(j);
          last = performance.now();
        }
        dispatch(r);
      }
    }
    dispatch(r);
  }
  function resume(available: Photo[]) {
    if (!unfinished) return;
    const byHash = new Map(available.map((p) => [p.hash, p]));
    const items = unfinished.hashes
      .map((h) => byHash.get(h))
      .filter((p): p is Photo => !!p);
    if (!items.length) return notify(tr("未找到待恢复的图片，请检查图库"));
    start({ kind: "ai", items, force: unfinished.force });
  }
  function retry(j: Job, available: Photo[]) {
    const pending = new Set([
      ...j.errors.map((e) => e.photo.hash),
      ...j.items.slice(j.processed).map((p) => p.hash),
    ]);
    const byHash = new Map(available.map((p) => [p.hash, p]));
    const items = j.items
      .filter((p) => j.kind === "similar" || pending.has(p.hash))
      .map((p) => byHash.get(p.hash))
      .filter((p): p is Photo => !!p);
    if (!items.length) return notify(tr("待处理的图片已不在图库中"));
    if (j.custom && !confirmVision(j.custom, items.length)) return;
    start({
      kind: j.kind,
      items,
      threshold: j.threshold,
      force: j.force,
      custom: j.custom,
    });
  }
  return {
    jobs,
    open,
    show,
    pause,
    stop,
    active,
    start,
    retry,
    unfinished,
    clearCheckpoint,
    resume,
  };
}
export function TaskPanel({
  manager,
  photos,
  scan,
}: {
  manager: ReturnType<typeof useJobs>;
  photos: Photo[];
  scan: string;
}) {
  const {
    jobs,
    show,
    pause,
    stop,
    unfinished,
    clearCheckpoint,
    resume,
    retry,
  } = manager;
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = modal.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="tasks modal"
      ref={modal}
      onCancel={() => show(false)}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button className="close" onClick={() => show(false)}>
        <X />
      </button>
      <h2>{tr("后台任务")}</h2>
      {scan && <p>{scan}</p>}
      {unfinished && (
        <section>
          <strong>
            {tr("上次中断的 AI 分析 · 剩余")}{" "}
            {photoCount(unfinished.hashes.length)}
          </strong>
          <p>{tr("继续处理当前图库中仍存在的图片。")}</p>
          <button disabled={!!scan} onClick={() => resume(photos)}>
            {tr("继续上次任务")}
          </button>{" "}
          <button onClick={clearCheckpoint}>{tr("放弃进度")}</button>
        </section>
      )}
      {!jobs.length && !unfinished && !scan && (
        <div className="task-empty">
          <ListChecks />
          <p>{tr("暂无任务，启动 AI 分析或相似检测后可在这里管理。")}</p>
        </div>
      )}
      {jobs.map((j) => {
        const running = j.state === "运行中" || j.state === "已暂停";
        return (
          <section key={j.kind}>
            <strong>
              {j.custom
                ? tr("自定义 AI 分析") + " · " + j.custom.model
                : j.kind === "ai"
                  ? tr("AI 分析")
                  : tr("相似图片检测")}{" "}
              · {tr(j.state)}
            </strong>
            <progress value={j.processed} max={j.items.length} />
            <p>
              {tr("已处理")} {j.processed} / {j.items.length}　{tr("成功")}{" "}
              {j.processed - j.errors.length}　{tr("失败")} {j.errors.length}
            </p>
            {j.reason && <p>{j.reason}</p>}
            {running ? (
              <>
                <button onClick={() => pause(j.kind)}>
                  {j.state === "已暂停" ? (
                    <>
                      <Play />
                      {tr("继续")}
                    </>
                  ) : (
                    <>
                      <Pause />
                      {tr("暂停")}
                    </>
                  )}
                </button>{" "}
                <button onClick={() => stop(j.kind)}>
                  <Square />
                  {tr("停止")}
                </button>
              </>
            ) : j.processed < j.items.length || j.errors.length ? (
              <button disabled={!!scan} onClick={() => retry(j, photos)}>
                <RotateCcw />
                {j.kind === "similar"
                  ? tr("重新检测")
                  : j.processed < j.items.length
                    ? tr("继续剩余任务")
                    : tr("重试失败项")}
              </button>
            ) : null}
            {j.errors.length > 0 && (
              <details>
                <summary>{tr("失败记录")}</summary>
                {j.errors.map((e) => (
                  <p key={e.photo.path}>
                    {e.photo.path}
                    <br />
                    {errorText(e.message)}
                  </p>
                ))}
              </details>
            )}
          </section>
        );
      })}
    </dialog>
  );
}
