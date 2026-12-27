import { tr, language } from "./i18n";
import { palette, type ColorName } from "./colors";
import {
  Check,
  Palette,
  CalendarDays,
  Scaling,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { day, type Photo } from "./library";

export const defaults = {
  size: "",
  width: "",
  height: "",
  minEdge: "",
  maxEdge: "",
  date: "",
  status: "",
  colors: [] as ColorName[],
};
type Filters = typeof defaults;
const ranges = [
  { name: "小图", min: 0, max: 1024, text: "长边 < 1024 px" },
  { name: "中图", min: 1024, max: 2048, text: "长边 1024–2047 px" },
  { name: "大图", min: 2048, max: Infinity, text: "长边 ≥ 2048 px" },
];
export function matches(p: Photo, f: Filters) {
  if (f.colors.length && (!p.dominant || !f.colors.includes(p.dominant.name)))
    return false;
  if (f.date && !day(p).startsWith(f.date)) return false;
  if (!f.size) return true;
  if (f.size === "自定义")
    return (
      (!f.width || p.width === Number(f.width)) &&
      (!f.height || p.height === Number(f.height))
    );
  const edge = Math.max(p.width, p.height);
  if (f.size === "长边范围")
    return (
      (!f.minEdge || edge >= Number(f.minEdge)) &&
      (!f.maxEdge || edge <= Number(f.maxEdge))
    );
  return ranges.some((r) => r.name === f.size && edge >= r.min && edge < r.max);
}
export function FilterBar({
  value,
  onChange,
  photos,
  reset,
}: {
  value: Filters;
  onChange: (next: Filters) => void;
  photos: Photo[];
  reset: () => void;
}) {
  const [year = "", month = "", date = ""] = value.date.split("-");
  const edgeRange = value.size === "长边范围";
  const reversed =
    edgeRange &&
    !!value.maxEdge &&
    Number(value.minEdge) > Number(value.maxEdge);
  const fields = edgeRange
    ? ([
        ["minEdge", "最小长边", "最小"],
        ["maxEdge", "最大长边", "最大"],
      ] as const)
    : ([
        ["width", "宽度", "宽"],
        ["height", "高度", "高"],
      ] as const);
  const dates = new Set(photos.map(day));
  if (value.date) dates.add(value.date);
  function choices(prefix: string, len: number) {
    return [
      ...new Set(
        [...dates]
          .filter((d) => d.startsWith(prefix) && d.length >= len)
          .map((d) => d.slice(prefix.length, len)),
      ),
    ].sort();
  }
  const choose = (date: string) => onChange({ ...value, date });
  return (
    <div className="filter-bar">
      <label className={value.status ? "status-selected" : ""}>
        <Sparkles /> {tr("AI 状态")}
        <select
          aria-label={tr("AI 分析状态")}
          value={value.status}
          onChange={(e) => onChange({ ...value, status: e.target.value })}
        >
          <option value="">{tr("全部状态")}</option>
          <option value="已分析">{tr("已分析")}</option>
          <option value="未分析">{tr("未分析")}</option>
          <option value="分析失败">{tr("分析失败")}</option>
        </select>
      </label>
      <label>
        <Scaling />
        {tr("尺寸")}
        <select
          aria-label={tr("尺寸")}
          value={value.size}
          onChange={(e) =>
            onChange({
              ...value,
              size: e.target.value,
              width: "",
              height: "",
              minEdge: "",
              maxEdge: "",
            })
          }
        >
          <option value="">{tr("全部尺寸")}</option>
          {ranges.map((r) => (
            <option key={r.name} value={r.name}>
              {tr(r.name)} · {tr(r.text)}
            </option>
          ))}
          <option value="长边范围">{tr("自定义长边范围")}</option>
          <option value="自定义">{tr("自定义分辨率")}</option>
        </select>
      </label>
      {(edgeRange || value.size === "自定义") && (
        <div className="resolution">
          {fields.map(([dim, label, hint], i) => (
            <label key={dim}>
              {i === 1 && (edgeRange ? "–" : "×")}
              <input
                aria-label={tr(label)}
                aria-invalid={reversed}
                aria-describedby={reversed ? "edge-error" : undefined}
                inputMode="numeric"
                placeholder={tr(hint)}
                maxLength={6}
                value={value[dim]}
                onChange={(e) => {
                  if (/^(?:[1-9]\d*)?$/.test(e.target.value))
                    onChange({ ...value, [dim]: e.target.value });
                }}
              />
            </label>
          ))}{" "}
          px
          {reversed && (
            <span id="edge-error" role="alert">
              {tr("最小值不能大于最大值")}
            </span>
          )}
        </div>
      )}
      <div
        className="date-parts"
        title={tr("优先使用拍摄日期，缺失时按修改日期")}
      >
        <CalendarDays />
        {tr("日期")}
        <select
          aria-label={tr("年份")}
          value={year}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{tr("全部年份")}</option>
          {choices("", 4)
            .reverse()
            .map((y) => (
              <option key={y} value={y}>
                {y}
                {tr("年")}
              </option>
            ))}
        </select>
        <select
          aria-label={tr("月份")}
          disabled={!year}
          value={month}
          onChange={(e) =>
            choose(e.target.value ? year + "-" + e.target.value : year)
          }
        >
          <option value="">{tr("全部月份")}</option>
          {choices(year + "-", 7).map((m) => (
            <option key={m} value={m}>
              {m}
              {tr("月")}
            </option>
          ))}
        </select>
        <select
          aria-label={tr("日")}
          disabled={!month}
          value={date}
          onChange={(e) =>
            choose([year, month, e.target.value].filter(Boolean).join("-"))
          }
        >
          <option value="">{tr("全部日期")}</option>
          {choices(year + "-" + month + "-", 10).map((d) => (
            <option key={d} value={d}>
              {d}
              {language() === "en" ? "" : "日"}
            </option>
          ))}
        </select>
      </div>
      <div className="color-filter" role="group" aria-label={tr("主色调")}>
        <Palette aria-hidden="true" />
        {tr("主色调")}
        <button
          className="any-color"
          aria-pressed={!value.colors.length}
          onClick={() => onChange({ ...value, colors: [] })}
        >
          {tr("全部颜色")}
        </button>
        {(Object.keys(palette) as ColorName[]).map((name) => {
          const selected = value.colors.includes(name);
          return (
            <button
              key={name}
              className={
                "color-option" +
                (["白色", "黄色", "透明"].includes(name) ? " light" : "")
              }
              aria-pressed={selected}
              title={tr(name)}
              aria-label={tr(name)}
              onClick={() =>
                onChange({
                  ...value,
                  colors: selected
                    ? value.colors.filter((v) => v !== name)
                    : [...value.colors, name],
                })
              }
            >
              <i
                className="color-dot"
                style={{ background: palette[name] || undefined }}
              >
                {selected && <Check />}
              </i>
            </button>
          );
        })}
        {!!value.colors.length && (
          <small
            className="color-summary"
            title={value.colors.map(tr).join(" · ")}
          >
            {value.colors.map(tr).join(" · ")}
          </small>
        )}
        <button className="reset-filters" onClick={reset}>
          <RotateCcw />
          {tr("重置筛选")}
        </button>
      </div>
    </div>
  );
}
