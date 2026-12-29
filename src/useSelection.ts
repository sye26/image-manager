import { useRef, useState } from "react";
import type { Photo } from "./library";

export function useSelection(
  results: Photo[],
  selected: string[],
  select: (keys: string[]) => void,
) {
  const anchor = useRef("");
  const [box, setBox] = useState<DOMRect>();
  const drag = useRef<
    | { x: number; y: number; active: boolean; add: boolean; ids: string[] }
    | undefined
  >(undefined);
  const blockClick = useRef(false);
  function toggle(p: Photo) {
    anchor.current = p.path;
    select(
      selected.includes(p.path)
        ? selected.filter((path) => path !== p.path)
        : [...selected, p.path],
    );
  }
  function choose(p: Photo, e: React.MouseEvent) {
    const a = results.findIndex((v) => v.path === anchor.current);
    if (e.shiftKey && a >= 0) {
      const b = results.indexOf(p);
      const range = results
        .slice(Math.min(a, b), Math.max(a, b) + 1)
        .map((v) => v.path);
      select(
        e.ctrlKey || e.metaKey ? [...new Set([...selected, ...range])] : range,
      );
    } else {
      toggle(p);
    }
  }
  const events = {
    onDragStart: (e: React.DragEvent) => {
      if ((e.target as Element).closest(".photo")) e.preventDefault();
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      blockClick.current = false;
      if (
        e.button !== 0 ||
        e.pointerType !== "mouse" ||
        (e.target as Element).closest(
          "button,input,select,pre,.parent-path,.code-card",
        ) ||
        e.clientX >=
          e.currentTarget.getBoundingClientRect().left +
            e.currentTarget.clientWidth
      )
        return;
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        add: e.ctrlKey || e.metaKey,
        active: false,
        ids: [],
      };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || !(e.buttons & 1)) return;
      const w = Math.abs(e.clientX - d.x),
        h = Math.abs(e.clientY - d.y);
      if (!d.active && w + h < 7) return;
      if (!d.active) {
        d.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const r = new DOMRect(
        Math.min(d.x, e.clientX),
        Math.min(d.y, e.clientY),
        w,
        h,
      );
      setBox(r);
      d.ids = [];
      for (const node of e.currentTarget.querySelectorAll<HTMLElement>(
        ".photo[data-path]",
      )) {
        const a = node.getBoundingClientRect();
        if (
          r.right >= a.left &&
          r.left <= a.right &&
          r.bottom >= a.top &&
          r.top <= a.bottom
        )
          d.ids.push(node.dataset.path!);
      }
    },
    onPointerUp: () => {
      const d = drag.current;
      drag.current = undefined;
      if (!d?.active) return;
      blockClick.current = true;
      setBox(undefined);
      anchor.current = d.ids.at(-1) || "";
      select(d.add ? [...new Set([...selected, ...d.ids])] : d.ids);
    },
    onPointerCancel: () => {
      drag.current = undefined;
      setBox(undefined);
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (blockClick.current) {
        e.stopPropagation();
        blockClick.current = false;
      }
    },
  };
  return { events, choose, toggle, box, anchor };
}
