import {
  Languages,
  PanelsTopLeft,
  LayoutGrid,
  Images,
  Layers,
  Palette,
  Sparkles,
  Database,
  RefreshCw,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { desktop } from "./library";
import { ThemeSetting } from "./Maintenance";
import {
  useLanguagePreference,
  setLanguage,
  tr,
  type LanguagePreference,
} from "./i18n";

export const thresholds = [85, 90, 95, 98];
const pages = [
  { id: "appearance", label: "外观与浏览", icon: Palette },
  { id: "ai", label: "AI 与相似检测", icon: Sparkles },
  { id: "storage", label: "缓存与备份", icon: Database },
  { id: "updates", label: "软件更新", icon: RefreshCw },
] as const;

export function SettingsPanel({
  list,
  size,
  threshold,
  setList,
  setSize,
  setThreshold,
  compact,
  setCompact,
  model,
  maintenance,
}: {
  model: ReactNode;
  maintenance: (section: "storage" | "updates" | undefined) => ReactNode;
  compact: boolean;
  setCompact: (enabled: boolean) => void;
  list: boolean;
  size: number;
  threshold: number;
  setList: (list: boolean) => void;
  setSize: (size: number) => void;
  setThreshold: (threshold: number) => void;
}) {
  const preference = useLanguagePreference();
  const [page, setPage] = useState<(typeof pages)[number]["id"]>("appearance");
  const content = useRef<HTMLDivElement>(null);
  const availablePages = desktop ? pages : pages.slice(0, 2);
  function selectPage(id: (typeof pages)[number]["id"]) {
    setPage(id);
    if (content.current) content.current.scrollTop = 0;
  }
  return (
    <div className="settings-layout">
      <div
        className="settings-nav"
        role="tablist"
        aria-label={tr("设置分类")}
        aria-orientation="vertical"
      >
        {availablePages.map(({ id, label, icon: Icon }, index) => (
          <button
            key={id}
            id={"settings-tab-" + id}
            role="tab"
            aria-selected={page === id}
            aria-controls="settings-panel"
            tabIndex={page === id ? 0 : -1}
            onClick={() => selectPage(id)}
            onKeyDown={(event) => {
              const count = availablePages.length;
              let next: number;
              switch (event.key) {
                case "ArrowUp":
                  next = (index + count - 1) % count;
                  break;
                case "ArrowDown":
                  next = (index + 1) % count;
                  break;
                case "Home":
                  next = 0;
                  break;
                case "End":
                  next = count - 1;
                  break;
                default:
                  return;
              }
              event.preventDefault();
              const target = availablePages[next].id;
              selectPage(target);
              event.currentTarget.parentElement
                ?.querySelector<HTMLButtonElement>("#settings-tab-" + target)
                ?.focus();
            }}
          >
            <Icon size={16} aria-hidden="true" />
            {tr(label)}
          </button>
        ))}
      </div>
      <div
        className="preferences settings-content"
        ref={content}
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={"settings-tab-" + page}
        tabIndex={0}
      >
        <section aria-label={tr("外观与浏览")} hidden={page !== "appearance"}>
          <label>
            <Languages />
            {tr("界面语言")}
            <select
              value={preference}
              onChange={(e) =>
                setLanguage(e.target.value as LanguagePreference)
              }
            >
              <option value="system">{tr("跟随系统")}</option>
              <option value="zh-CN">简体中文</option>
              <option value="en">English</option>
            </select>
          </label>
          <ThemeSetting />
          <label>
            <LayoutGrid />
            {tr("图片视图")}
            <select
              value={list ? "list" : "grid"}
              onChange={(e) => setList(e.target.value === "list")}
            >
              <option value="grid">{tr("网格视图")}</option>
              <option value="list">{tr("列表视图")}</option>
            </select>
          </label>
          <label>
            <Images />
            {tr("缩略图大小")}
            <input
              type="range"
              min="144"
              max="320"
              step="8"
              value={size}
              onChange={(e) => setSize(+e.target.value)}
            />
            <output>{size} px</output>
          </label>
          <label>
            <PanelsTopLeft />
            {tr("界面布局")}
            <select
              value={compact ? "compact" : "standard"}
              onChange={(e) => setCompact(e.target.value === "compact")}
            >
              <option value="compact">{tr("紧凑")}</option>
              <option value="standard">{tr("标准")}</option>
            </select>
          </label>
        </section>
        <section aria-label={tr("AI 与相似检测")} hidden={page !== "ai"}>
          <label>
            <Layers />
            {tr("相似度阈值")}
            <select
              value={threshold}
              onChange={(e) => setThreshold(+e.target.value)}
            >
              {thresholds.map((t) => (
                <option key={t} value={t}>
                  {t}%
                </option>
              ))}
            </select>
          </label>
          <p>{tr("相似度阈值将在下次检测时生效。")}</p>
          {model}
        </section>
        {maintenance(
          page === "storage" || page === "updates" ? page : undefined,
        )}
      </div>
    </div>
  );
}
