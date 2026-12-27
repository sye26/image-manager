import { useEffect, useMemo, useState } from "react";
import { tr, photoCount } from "./i18n";
import { url, type Photo } from "./library";
import type { Analysis, FaceSample } from "./analysisStore";
import type { PersonGroup } from "./people.worker";

export function usePeople(
  enabled: boolean,
  busy: boolean,
  photos: Photo[],
  saved: Record<string, Analysis>,
) {
  const [groups, setGroups] = useState<PersonGroup[]>([]);
  const [selected, select] = useState("");
  const [status, setStatus] = useState("");
  const images = useMemo(() => {
    const map = new Map<string, Photo[]>();
    if (enabled)
      for (const p of photos) {
        if (!saved[p.hash]?.faces?.length) continue;
        const entries = map.get(p.hash);
        if (entries) entries.push(p);
        else map.set(p.hash, [p]);
      }
    return map;
  }, [enabled, photos, saved]);
  useEffect(() => {
    if (!enabled) {
      select("");
      setGroups((previous) => (previous.length ? [] : previous));
      setStatus("");
      return;
    }
    if (busy) {
      setStatus("分析结束后更新人物分组");
      return;
    }
    if (!images.size) {
      setGroups([]);
      select("");
      setStatus("暂无人物分组，请先分析图片或补充新分类。");
      return;
    }
    const worker = new Worker(new URL("./people.worker.ts", import.meta.url), {
      type: "module",
    });
    setStatus("正在整理人物…");
    worker.onmessage = ({ data }: MessageEvent<PersonGroup[]>) => {
      setGroups(data);
      select((id) => (data.some((g) => g.id === id) ? id : ""));
      setStatus("");
      worker.terminate();
    };
    worker.onerror = () => {
      setStatus("人物分组失败");
      worker.terminate();
    };
    const samples = new Map<string, FaceSample[]>();
    for (const hash of images.keys()) samples.set(hash, saved[hash].faces!);
    worker.postMessage(samples);
    return () => worker.terminate();
  }, [enabled, busy, images, saved]);
  const matches = useMemo(() => {
    if (!enabled) return undefined;
    const current = groups.find((g) => g.id === selected);
    return new Set(current ? current.hashes : images.keys());
  }, [enabled, selected, groups, images]);
  return { matches, selected, select, images, groups, status };
}
export function PeopleBar({
  people,
}: {
  people: ReturnType<typeof usePeople>;
}) {
  const { groups, select, selected, images, status } = people;
  return (
    <div className="people-bar">
      {status ? (
        <span role="status">{tr(status)}</span>
      ) : (
        <>
          <button aria-pressed={!selected} onClick={() => select("")}>
            {tr("全部人物")}
          </button>
          {groups.map(({ hashes, id, box }, i) => {
            const p = images.get(hashes[0])?.[0];
            if (!p) return null;
            const [x, y, w, h] = box;
            const scale = 40 / (Math.max(w * p.width, h * p.height) * 1.4);
            const n = hashes.reduce(
              (sum, hash) => sum + (images.get(hash)?.length || 0),
              0,
            );
            return (
              <button
                key={id}
                aria-pressed={selected === id}
                onClick={() => select(id)}
              >
                <span className="face-preview">
                  <img
                    loading="lazy"
                    alt=""
                    src={url(p, true)}
                    style={{
                      width: p.width * scale,
                      height: p.height * scale,
                      left: 20 - (x + w / 2) * p.width * scale,
                      top: 20 - (y + h / 2) * p.height * scale,
                    }}
                  />
                </span>
                <span>
                  {tr("人物组")} {i + 1}
                  <small>{photoCount(n)}</small>
                </span>
              </button>
            );
          })}
          <small>{tr("根据人脸相似度自动分组，结果可能有误。")}</small>
        </>
      )}
    </div>
  );
}
