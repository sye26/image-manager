import { tr } from "./i18n";
import { useState, useEffect, useRef } from "react";
import { X, Columns2 } from "lucide-react";
import { bytes, url, type Photo } from "./library";
import type { Match } from "./Jobs";
import { AICompare, type VisionConfig } from "./CustomAI";

export function rankPhotos(
  a: Photo,
  b: Photo,
  favorite: (p: Photo) => boolean,
) {
  return (
    Number(favorite(b)) - Number(favorite(a)) ||
    b.width * b.height - a.width * a.height ||
    b.size - a.size ||
    a.path.localeCompare(b.path)
  );
}
export function cleanupGroups(
  photos: Photo[],
  similar: boolean,
  matches: Record<string, Match>,
  favorite: (p: Photo) => boolean,
  keepers: Record<string, string>,
) {
  const buckets = new Map<string, Photo[]>(),
    seen = new Set<string>();
  const ordered = similar
    ? photos
        .filter((p) => matches[p.hash])
        .sort((a, b) => rankPhotos(a, b, favorite))
    : photos;
  for (const p of ordered) {
    if (similar && (!matches[p.hash] || seen.has(p.hash))) continue;
    seen.add(p.hash);
    const key = similar ? matches[p.hash].group : p.hash;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(p);
  }
  const byPath = new Map<
    string,
    { group: string; keeper: Photo; items: Photo[] }
  >();
  const items: Photo[] = [];
  for (const [group, files] of buckets) {
    if (files.length < 2) continue;
    files.sort((a, b) => rankPhotos(a, b, favorite));
    const keeper = files.find((p) => p.path === keepers[group]) || files[0];
    for (const file of files)
      byPath.set(file.path, { group, keeper, items: files });
    items.push(...files);
  }
  return { items, byPath };
}
export function Compare({
  custom,
  items,
  selected,
  keep,
  onKeep,
  close,
}: {
  custom?: VisionConfig;
  items: Photo[];
  selected: string;
  keep: Photo;
  onKeep: (p: Photo) => void;
  close: () => void;
}) {
  const [other, setOther] = useState(
    items.find((p) => p.path === selected && p !== keep) ??
      items.find((p) => p !== keep)!,
  );
  const [zoom, Z] = useState(1);
  const [center, C] = useState("50% 50%");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="compare modal"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
    >
      <button className="close" onClick={close} title={tr("关闭对比")}>
        <X />
      </button>
      <h2>
        <Columns2 /> {tr("图片对比")}
      </h2>
      <label>
        {tr("同步放大")} {zoom.toFixed(1)}×{" "}
        <input
          type="range"
          aria-label={tr("同步放大")}
          min={1}
          max={5}
          step={0.25}
          value={zoom}
          onChange={(e) => Z(+e.target.value)}
        />
      </label>
      <div className="pair">
        {[keep, other].map((p, i) => (
          <section key={p.path}>
            <div
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                C(
                  (100 * (e.clientX - r.left)) / r.width +
                    "% " +
                    (100 * (e.clientY - r.top)) / r.height +
                    "%",
                );
              }}
            >
              <img
                src={url(p)}
                style={{
                  transform: "scale(" + zoom + ")",
                  transformOrigin: center,
                }}
              />
            </div>
            <strong>
              {p.width} × {p.height} · {bytes(p.size)}
            </strong>
            <p>{p.path}</p>
            {i === 0 ? (
              <b>{tr("保留此图")}</b>
            ) : (
              <button
                onClick={() => {
                  setOther(keep);
                  onKeep(other);
                }}
              >
                {tr("改为保留这张")}
              </button>
            )}
          </section>
        ))}
      </div>
      {custom && (
        <AICompare
          key={JSON.stringify([keep.path, keep.hash, other.path, other.hash])}
          config={custom}
          left={keep}
          right={other}
        />
      )}
      {items.length > 2 && (
        <label>
          {tr("选择对比图片")}
          <select
            aria-label={tr("选择对比图片")}
            value={other.path}
            onChange={(e) =>
              setOther(items.find((p) => p.path === e.target.value)!)
            }
          >
            {items
              .filter((p) => p !== keep)
              .map((p) => (
                <option value={p.path} key={p.path}>
                  {p.path}
                </option>
              ))}
          </select>
        </label>
      )}
    </dialog>
  );
}
