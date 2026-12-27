import {
  useLayoutEffect,
  useMemo,
  useCallback,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { Photo } from "./library";

export function VirtualGallery({
  compact,
  area,
  photos,
  list,
  size,
  heading,
  render,
}: {
  compact: boolean;
  area: RefObject<HTMLElement | null>;
  photos: Photo[];
  list: boolean;
  size: number;
  heading: (p: Photo) => string;
  render: (p: Photo) => ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = container.current!;
    const update = () => setWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const gap = compact ? 10 : 16;
  const columns = list
    ? 1
    : Math.max(1, Math.floor((width + gap) / (size + gap)));
  const rows = useMemo(() => {
    const rows: { heading: string; items: Photo[] }[] = [];
    let last = "";
    for (const photo of photos) {
      const group = heading(photo);
      if (
        !rows.length ||
        last !== group ||
        rows[rows.length - 1].items.length === columns
      )
        rows.push({ heading: last !== group ? group : "", items: [] });
      rows[rows.length - 1].items.push(photo);
      last = group;
    }
    return rows;
  }, [photos, columns, heading]);
  const getItemKey = useCallback((i: number) => rows[i].items[0].path, [rows]);
  const h = Math.round(size * (list ? 0.48 : 0.86));
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => area.current,
    estimateSize: (i) =>
      h +
      (list ? 16 : 60) +
      gap -
      (compact ? 6 : 0) +
      (rows[i].heading ? (compact ? 33 : 44) : 0),
    getItemKey,
    overscan: 3,
  });
  const layout = useRef({ columns, size, list, compact });
  useLayoutEffect(() => {
    const prev = layout.current;
    if (
      prev.columns !== columns ||
      prev.size !== size ||
      prev.list !== list ||
      prev.compact !== compact
    ) {
      const anchor = virtual.range?.startIndex ?? 0;
      virtual.measure();
      if (area.current?.scrollTop)
        virtual.scrollToIndex(
          Math.min(
            rows.length - 1,
            Math.floor((anchor * prev.columns) / columns),
          ),
          { align: "start" },
        );
      layout.current = { columns, size, list, compact };
    }
  }, [columns, list, size, compact]);
  return (
    <div
      className={"virtual-gallery " + (list ? "rows" : "grid")}
      ref={container}
      style={{
        height: virtual.getTotalSize(),
        display: "block",
        position: "relative",
      }}
    >
      {virtual.getVirtualItems().map((row) => {
        const data = rows[row.index];
        return (
          <div
            key={row.key.toString()}
            ref={virtual.measureElement}
            data-index={row.index}
            className="gallery-row"
            style={{
              gap,
              paddingBottom: gap,
              transform: "translateY(" + row.start + "px)",
              gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))",
              ...{
                "--photo-height": h + "px",
                "--list-width": Math.round(size * 0.72) + "px",
              },
            }}
          >
            {data.heading && <h3>{data.heading}</h3>}
            {data.items.map(render)}
          </div>
        );
      })}
    </div>
  );
}
