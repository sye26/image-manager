import {
  Languages,
  PanelsTopLeft,
  LayoutGrid,
  Images,
  Layers,
} from "lucide-react";
import {
  useLanguagePreference,
  setLanguage,
  tr,
  type LanguagePreference,
} from "./i18n";

export const thresholds = [85, 90, 95, 98];
export function SettingsPanel({
  list,
  size,
  threshold,
  setList,
  setSize,
  setThreshold,
  compact,
  setCompact,
  children,
}: {
  children: React.ReactNode;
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
  return (
    <div className="preferences">
      <label>
        <Languages />
        {tr("界面语言")}
        <select
          value={preference}
          onChange={(e) => setLanguage(e.target.value as LanguagePreference)}
        >
          <option value="system">{tr("跟随系统")}</option>
          <option value="zh-CN">简体中文</option>
          <option value="en">English</option>
        </select>
      </label>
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
      {children}
      <p>{tr("设置自动保存在本机。相似度阈值将在下次检测时生效。")}</p>
    </div>
  );
}
