import { tr } from "./i18n";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  ZoomIn,
  ZoomOut,
  Scan,
  Trash2,
} from "lucide-react";
import { url, type Photo } from "./library";
type Pose = { z: number; x: number; y: number };
const reset: Pose = { z: 1, x: 0, y: 0 };
export function Viewer({
  photo,
  selected,
  toggle,
  index,
  count,
  move,
  remove,
  disabled,
}: {
  photo: Photo;
  selected: boolean;
  toggle: () => void;
  index: number;
  count: number;
  move: (n: number) => void;
  remove: () => void;
  disabled: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(!!document.fullscreenElement);
  const [pose, set] = useState(reset);
  const [fit, setFit] = useState(1);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  useEffect(() => {
    const node = box.current!;
    const resize = () => {
      setFit(
        Math.min(
          node.clientWidth / photo.width,
          node.clientHeight / photo.height,
        ),
      );
      set(reset);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    const changed = () =>
      setFull(document.fullscreenElement === node.parentElement);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      observer.disconnect();
      document.removeEventListener("fullscreenchange", changed);
    };
  }, [photo]);
  function clamp(v: Pose) {
    const node = box.current!;
    const dx = Math.max(0, (photo.width * fit * v.z - node.clientWidth) / 2);
    const dy = Math.max(0, (photo.height * fit * v.z - node.clientHeight) / 2);
    return {
      z: v.z,
      x: Math.min(dx, Math.max(-dx, v.x)),
      y: Math.min(dy, Math.max(-dy, v.y)),
    };
  }
  function zoom(target: number, x = 0, y = 0) {
    const z = Math.max(
      Math.min(0.1, 1 / fit),
      Math.min(Math.max(16, 1 / fit), target),
    );
    set(
      clamp({
        z,
        x: x + ((pose.x - x) * z) / pose.z,
        y: y + ((pose.y - y) * z) / pose.z,
      }),
    );
  }
  async function fullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await box.current!.parentElement!.requestFullscreen();
  }
  return (
    <div className="viewer" ref={box}>
      <div
        className="image-stage"
        style={{ cursor: pose.z > 1 ? "grab" : "zoom-in" }}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          zoom(
            pose.z * Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.002),
            e.clientX - r.left - r.width / 2,
            e.clientY - r.top - r.height / 2,
          );
        }}
        onDoubleClick={() => (pose.z === 1 ? zoom(1 / fit) : set(reset))}
        onPointerDown={(e) => {
          if (e.button !== 0 || pose.z <= 1) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            x: e.clientX - pose.x,
            y: e.clientY - pose.y,
            id: e.pointerId,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d && d.id === e.pointerId)
            set(clamp({ ...pose, x: e.clientX - d.x, y: e.clientY - d.y }));
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <img
          src={url(photo)}
          alt={photo.name}
          draggable={false}
          style={{
            transform:
              "translate(" +
              pose.x +
              "px," +
              pose.y +
              "px) scale(" +
              pose.z +
              ")",
          }}
        />
      </div>
      <button
        title={tr("上一张（←）")}
        aria-label={tr("上一张")}
        disabled={index <= 0}
        onClick={() => move(-1)}
      >
        <ChevronLeft />
      </button>
      <button
        title={tr("下一张（→）")}
        aria-label={tr("下一张")}
        disabled={index >= count - 1}
        onClick={() => move(1)}
      >
        <ChevronRight />
      </button>
      <span aria-live="polite">
        {index + 1} / {count}
      </span>
      <label className="viewer-select" title={tr("空格键切换选中状态")}>
        <input type="checkbox" checked={selected} onChange={toggle} />
        {tr("选择图片")}
      </label>
      <div className="zoom-tools">
        <button title={tr("缩小")} onClick={() => zoom(pose.z / 1.25)}>
          <ZoomOut />
        </button>
        <button title={tr("原始尺寸")} onClick={() => zoom(1 / fit)}>
          {Math.round(pose.z * fit * 100)}%
        </button>
        <button title={tr("放大")} onClick={() => zoom(pose.z * 1.25)}>
          <ZoomIn />
        </button>
        <button title={tr("适应窗口")} onClick={() => set(reset)}>
          <Scan />
        </button>
        <button
          title={full ? tr("退出全屏") : tr("全屏查看")}
          onClick={fullscreen}
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
        {full && (
          <button title={tr("删除图片")} disabled={disabled} onClick={remove}>
            <Trash2 />
          </button>
        )}
      </div>
    </div>
  );
}
