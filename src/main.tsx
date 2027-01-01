import { confirmVision, CustomAISettings, loadVisionConfig } from "./CustomAI";
import { PeopleBar, usePeople } from "./People";
import { useMarks, relocate, initialMarks, type Marks } from "./markStore";
import { useUpdates } from "./Updates";
import { Maintenance } from "./Maintenance";
import { useSelection } from "./useSelection";
import {
  PhotoMenu,
  CodeCard,
  codeHost,
  Rename,
  type Menu,
} from "./GalleryActions";
import { QrCode } from "lucide-react";
import { version } from "../src-tauri/tauri.conf.json";
import { SettingsPanel, thresholds } from "./Settings";
import { Languages, Settings } from "lucide-react";
import {
  photoCount,
  tr,
  english,
  errorText,
  refreshSystemLanguage,
  useLanguage,
  setLanguage,
  language,
} from "./i18n";
import { useJobs, TaskPanel, type Match } from "./Jobs";
import { cleanupGroups, Compare, rankPhotos } from "./Cleanup";
import { ListChecks, Layers, Columns2 } from "lucide-react";
import { Viewer } from "./Viewer";
import { VirtualGallery } from "./VirtualGallery";
import { useState, useRef, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  Images,
  Heart,
  Copy,
  ScanFace,
  Folder,
  FolderPlus,
  Plus,
  Search,
  RefreshCw,
  LayoutGrid,
  List,
  Check,
  Download,
  SlidersHorizontal,
  X,
  EyeOff,
  Sparkles,
  Trash2,
  Tag,
  HardDrive,
  ChevronDown,
  CheckSquare,
  ArrowDownWideNarrow,
  CalendarDays,
  FileSpreadsheet,
  LoaderCircle,
  Info,
  ImageOff,
} from "lucide-react";
import {
  type Photo,
  type Mark,
  desktop,
  browserPhoto,
  droppedFiles,
  url,
  bytes,
  day,
  ext,
  output,
  initial,
  report,
} from "./library";
import "./style.css";
import { FilterBar, defaults, matches } from "./Filters";
import { QrContent } from "./QrContent";
import {
  normalizeResult,
  restoreAnalysis,
  saveAnalysis,
  type Analysis,
} from "./analysisStore";
import { ConfirmRemoval, type Removal } from "./ConfirmRemoval";
const parentDir = (p: Photo) =>
  p.path
    .slice(0, p.path.length - p.name.length)
    .replace(/([^:])[\\/]$/, "$1") || p.root;
const tabs = [
  "全部图片",
  "我的收藏",
  "重复图片",
  "AI 分类",
  "已隐藏",
  "相似图片",
  "二维码中心",
];
const icons = [Images, Heart, Copy, ScanFace, EyeOff, Layers, QrCode];
const tail = (s: string) => s.split(/[\\/]/).filter(Boolean).pop() || s;
const unique = (a: string[]) => Array.from(new Set(a)).sort();
const id = (p: Photo) => p.path + "|" + p.hash;
const dateGroups = [
  { value: "day", label: "按年月日", length: 10 },
  { value: "month", label: "按年月", length: 7 },
  { value: "year", label: "按年", length: 4 },
  { value: "none", label: "不分组", length: 0 },
];
function App({ initialData }: { initialData: Marks }) {
  const locale = useLanguage();
  const [visionConfig, setVisionConfig] = useState(loadVisionConfig);
  const custom =
    desktop && visionConfig.baseUrl && visionConfig.model
      ? visionConfig
      : undefined;
  const [saved, setSaved] = useState<Record<string, Analysis>>({});
  const [historyStatus, setHistoryStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [analysisOptions, showOptions] = useState(false);
  const [removal, askRemoval] = useState<Removal>();
  function loadHistory() {
    setHistoryStatus("loading");
    restoreAnalysis()
      .then((data) => {
        setSaved((prev) => ({ ...data, ...prev }));
        setHistoryStatus("ready");
      })
      .catch((e) => {
        setHistoryStatus("error");
        say(tr("读取分析记录失败，请点击重试。") + errorText(e));
      });
  }
  useEffect(loadHistory, []);
  const sequence = useRef<Photo[]>([]);
  const preserveScroll = useRef(false);
  const [similar, setSimilar] = useState<{
    matches: Record<string, Match>;
    threshold: number;
  }>(() =>
    JSON.parse(
      localStorage.getItem("similar-groups") || '{"matches":{},"threshold":95}',
    ),
  );
  const [threshold, updateThreshold] = useState(
    () => Number(localStorage.getItem("threshold")) || similar.threshold,
  );
  const [keepers, keep] = useState<Record<string, string>>({});
  const [compare, setCompare] = useState<string>("");
  const [dragging, drag] = useState(false);
  const [progress, showProgress] = useState("");
  const [queued, queueDrop] = useState(false);
  const scanning = useRef(false);
  const [criteria, setCriteria] = useState(defaults);
  const [expanded, expand] = useState(true);
  const [groupFaces, groupByFace] = useState(false);
  function reset() {
    groupByFace(false);
    setDomain("");
    setCriteria(defaults);
    F("");
    Q("");
  }
  const [photos, setPhotos] = useState<Photo[]>([]),
    [roots, setRoots] = useState<string[]>([]);
  const [view, setView] = useState(tabs[0]),
    [query, Q] = useState(""),
    [filter, F] = useState(""),
    [sort, S] = useState("日期降序"),
    [list, updateList] = useState(
      () => localStorage.getItem("layout") === "list",
    );
  const [dateGroup, setDateGroup] = useState(() => {
    const stored = localStorage.getItem("date-grouping");
    return dateGroups.find((g) => g.value === stored) ?? dateGroups[0];
  });
  function L(next: boolean) {
    updateList(next);
    localStorage.setItem("layout", next ? "list" : "grid");
  }
  function setThreshold(next: number) {
    updateThreshold(next);
    localStorage.setItem("threshold", String(next));
  }
  function resize(next: number) {
    setSize(next);
    localStorage.setItem("thumb-size", String(next));
  }
  const [selected, select] = useState<string[]>([]),
    [detail, D] = useState<Photo>(),
    [dialog, B] = useState(""),
    [opt, O] = useState(initial),
    [tag, T] = useState("");
  const [busy, wait] = useState(""),
    [msg, say] = useState(""),
    [size, setSize] = useState(
      () => Number(localStorage.getItem("thumb-size")) || 184,
    ),
    [cancel, stop] = useState(false);
  const { marks, setMarks, flush } = useMarks(initialData, (e) =>
    say(tr("标记保存失败") + " " + errorText(e)),
  );
  const updates = useUpdates(flush, wait);
  const [watching, setWatch] = useState(
    () => localStorage.getItem("watch-folders") !== "off",
  );
  const [incomplete, setIncomplete] = useState(true);
  const [dirty, setDirty] = useState(false);
  const silentScan = useRef(false);
  const [menu, setMenu] = useState<Menu>();
  const [renaming, setRenaming] = useState<Photo>();
  const [domain, setDomain] = useState("");
  const isQR = view === tabs[6];
  const rootKey = JSON.stringify(roots);
  useEffect(() => {
    if (!desktop) return;
    let timer: ReturnType<typeof setTimeout>;
    let ended = false;
    let cleanup: (() => void)[] = [];
    async function start() {
      const change = await listen("library-change", () => {
        if (!watching || ended) return;
        clearTimeout(timer);
        timer = setTimeout(() => setDirty(true), 650);
      });
      if (ended) return change();
      cleanup.push(change);
      const error = await listen<string>("watch-error", (e) =>
        say(tr("无法监听部分目录") + " " + e.payload),
      );
      if (ended) return error();
      cleanup.push(error);
      const failures = await invoke<string[]>("watch_folders", {
        enabled: watching,
      });
      if (!ended && failures.length)
        say(tr("无法监听部分目录") + " " + failures.join(", "));
    }
    void start().catch((e) => say(errorText(e)));
    return () => {
      ended = true;
      clearTimeout(timer);
      cleanup.forEach((f) => f());
    };
  }, [rootKey, watching]);
  useEffect(() => {
    if (
      dirty &&
      watching &&
      !busy &&
      !progress &&
      !removal &&
      !dialog &&
      !detail &&
      !compare &&
      !menu &&
      !scanning.current
    ) {
      setDirty(false);
      void scan(false, undefined, undefined, false, true);
    }
  }, [dirty, watching, busy, progress, removal, dialog, detail, compare, menu]);

  const search = useRef<HTMLInputElement>(null),
    picker = useRef<HTMLInputElement>(null),
    area = useRef<HTMLElement>(null),
    abort = useRef(false);
  function localMark(p: Photo): Mark {
    const m = marks[id(p)] || {};
    if (saved[p.hash]) return { ...m, ai: saved[p.hash].labels };
    // Legacy tags did not carry the decoded payload.
    return m.ai?.includes("二维码")
      ? { ...m, ai: m.ai.filter((v) => v !== "二维码") }
      : m;
  }
  function mark(p: Photo): Mark {
    const m = localMark(p);
    const result = saved[p.hash]?.custom?.result;
    return result
      ? { ...m, ai: unique([...(m.ai || []), ...result.labels]) }
      : m;
  }
  function localAnalysisStatus(p: Photo) {
    const record = saved[p.hash];
    if (record?.error) return "分析失败";
    if (record?.labels.length) return "已分析";
    const legacy = marks[id(p)]?.ai;
    // A legacy QR tag needs a new scan because its text was never saved.
    return legacy?.length && !legacy.includes("二维码") ? "已分析" : "未分析";
  }
  function analysisStatus(p: Photo) {
    const local = localAnalysisStatus(p);
    return local === "未分析" && saved[p.hash]?.custom ? "已分析" : local;
  }
  function update(items: Photo[], change: (m: Mark) => Mark) {
    setMarks((prev) => {
      const next = { ...prev };
      for (const p of items) next[id(p)] = change(prev[id(p)] || {});
      return next;
    });
  }

  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => say(""), 6000);
      return () => clearTimeout(timer);
    }
  }, [msg]);
  function go(v: string) {
    setView(v);
    reset();
    select([]);
    D(undefined);
    B("");
  }
  useEffect(() => {
    area.current?.scrollTo(0, 0);
    select([]);
  }, [view, query, filter, sort, criteria, domain]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) {
        D(undefined);
        B("");
        if (!detail) select([]);
      }
      if (e.ctrlKey && e.key === "k") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [detail]);
  useEffect(() => {
    let disposed = false;
    const cleanup: UnlistenFn[] = [];
    async function start() {
      try {
        const dragListener = await listen<string>(
          "folder-drag",
          ({ payload }) => {
            drag(payload === "enter");
            if (payload === "drop") queueDrop(true);
          },
        );
        if (disposed) return dragListener();
        cleanup.push(dragListener);
        const progressListener = await listen<[number, number, Photo[]]>(
          "scan-progress",
          ({ payload: [count, total, batch] }) => {
            if (!scanning.current || silentScan.current) return;
            showProgress(tr("正在扫描") + " " + count + " / " + total);
            setPhotos((prev) => prev.concat(batch));
          },
        );
        if (disposed) return progressListener();
        cleanup.push(progressListener);
      } catch (e) {
        say(tr("无法监听拖放事件") + " " + errorText(e));
      }
      if (!disposed) void scan();
    }
    if (desktop) void start();
    return () => {
      disposed = true;
      cleanup.forEach((fn) => fn());
    };
  }, []);
  useEffect(() => {
    if (queued && !removal && !busy && !progress && !scanning.current) {
      queueDrop(false);
      void scan(false, undefined, undefined, true);
    }
  }, [queued, busy, progress, removal]);
  async function scan(
    add = false,
    remove?: string,
    notice?: string,
    dropped = false,
    silent = false,
  ) {
    if (!desktop) {
      picker.current?.click();
      return;
    }
    if (scanning.current) return;
    scanning.current = true;
    silentScan.current = silent;
    showProgress(add ? tr("正在选择文件夹") : tr("正在读取本地图库"));
    try {
      const paths = await invoke<string[]>("folders", {
        add,
        remove,
        dropped,
        language: language(),
      });
      setRoots(paths);
      if (add || remove || dropped) go(tabs[0]);
      if (!silent) {
        select([]);
        setPhotos([]);
      }
      showProgress(tr("正在查找图片"));
      await flush();
      const [all, n, moves = []] = await invoke<
        [Photo[], number, [string, string][]]
      >("scan", { silent });
      if (moves.length) setMarks((old) => relocate(old, moves));
      setIncomplete(n > 0);
      setPhotos(all);
      if (silent) {
        const live = new Set(all.map((p) => p.path));
        select((old) => old.filter((key) => live.has(key)));
      }
      if (notice) say(notice);
      else if (!silent && paths.length)
        say(
          tr("已扫描") +
            " " +
            photoCount(all.length, "张图片") +
            (n ? tr("，跳过") + " " + n + " " + tr("个无法读取的项目") : ""),
        );
      return all;
    } catch (e) {
      say(errorText(e));
    } finally {
      scanning.current = false;
      showProgress("");
      if (notice) wait("");
    }
  }
  async function dropWeb(e: React.DragEvent) {
    e.preventDefault();
    drag(false);
    if (desktop || busy) return;
    wait(tr("正在读取文件夹"));
    try {
      const files = await droppedFiles(e.dataTransfer.items);
      if (files.length) await importWeb(files);
      else say(tr("请拖入包含图片的文件夹"));
    } catch {
      say(tr("无法读取文件夹，请使用添加文件夹按钮"));
    } finally {
      wait("");
    }
  }
  async function importWeb(files: File[]) {
    wait(tr("正在读取图片"));
    const all = new Map(photos.map((p) => [p.path, p]));
    let n = 0;
    for (const f of files.filter((f) =>
      /\.(jpe?g|png|gif|webp|bmp)$/i.test(f.name),
    )) {
      try {
        const p = await browserPhoto(f);
        const previous = all.get(p.path);
        if (previous) URL.revokeObjectURL(previous.thumb);
        all.set(p.path, p);
      } catch {
        n++;
      }
    }
    const arr = [...all.values()];
    setPhotos(arr);
    setRoots(unique(arr.map((p) => p.root)));
    go(tabs[0]);
    wait("");
    if (n) say(tr("跳过") + " " + photoCount(n, "张图片"));
  }
  const [compact, setCompact] = useState(
    () =>
      (localStorage.getItem("interface-density") ??
        localStorage.getItem("sidebar-density")) !== "standard",
  );
  const visible = useMemo(
    () => photos.filter((p) => !marks[id(p)]?.hidden),
    [photos, marks],
  );
  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const photo of visible)
      counts.set(photo.root, (counts.get(photo.root) ?? 0) + 1);
    return counts;
  }, [visible]);
  const isFavorite = (p: Photo) => !!marks[id(p)]?.favorite;
  const { freq, similarRows, exactRows } = useMemo(() => {
    const freq = new Map<string, number>();
    for (const p of visible) freq.set(p.hash, (freq.get(p.hash) || 0) + 1);
    const similarRows = cleanupGroups(
      visible,
      true,
      similar.matches,
      isFavorite,
      keepers,
    );
    const exactRows = cleanupGroups(
      visible.filter((p) => freq.get(p.hash)! > 1),
      false,
      {},
      isFavorite,
      keepers,
    );
    return { freq, similarRows, exactRows };
  }, [visible, marks, similar, keepers]);
  const isSimilar = view === tabs[5],
    cleaning = isSimilar || view === tabs[2];
  const clean = isSimilar ? similarRows : exactRows;
  const comparison = clean.byPath.get(compare);
  const manager = useJobs(
    say,
    async (p, data, provider) => {
      const previous = saved[p.hash];
      if (provider) {
        if (!data.vision) return;
        const result: Analysis = {
          ...previous,
          labels: previous?.labels || localMark(p).ai || [],
          custom: {
            baseUrl: provider.baseUrl,
            model: provider.model,
            result: data.vision,
          },
        };
        await saveAnalysis(p.hash, result);
        setSaved((prev) => ({ ...prev, [p.hash]: result }));
        return;
      }
      const result = data.error
        ? {
            ...saved[p.hash],
            labels: localMark(p).ai || [],
            qr: saved[p.hash]?.qr,
            error: data.error,
          }
        : normalizeResult({ ...data, custom: previous?.custom });
      await saveAnalysis(p.hash, result);
      setSaved((prev) => ({ ...prev, [p.hash]: result }));
    },
    (matches, threshold) => {
      const next = { matches, threshold };
      setSimilar(next);
      keep({});
      select([]);
      try {
        localStorage.setItem("similar-groups", JSON.stringify(next));
      } catch {
        say(tr("相似检测结果仅本次可用"));
      }
    },
  );
  const analysis = manager.active("ai");
  const customJob = manager.jobs.find((job) => job.custom);
  const detailCustomError =
    detail &&
    customJob?.errors.find(({ photo }) => photo.hash === detail.hash)?.message;
  const detection = manager.active("similar");
  const people = usePeople(
    groupFaces && view === tabs[3],
    !!analysis,
    visible,
    saved,
  );
  useEffect(() => {
    select([]);
    area.current?.scrollTo(0, 0);
  }, [groupFaces, people.selected]);
  function detect() {
    const byHash = new Map<string, Photo>();
    for (const p of [...visible].sort((a, b) => rankPhotos(a, b, isFavorite)))
      if (!byHash.has(p.hash)) byHash.set(p.hash, p);
    if (byHash.size < 2) return say(tr("至少需要两张文件内容不同的图片"));
    manager.start({ kind: "similar", items: [...byHash.values()], threshold });
  }
  const { groups, base, results, labels } = useMemo(() => {
    const groups = [
      visible,
      visible.filter((p) => mark(p).favorite),
      visible.filter((p) => freq.get(p.hash)! > 1),
      visible.filter((p) => mark(p).ai?.length || saved[p.hash]?.custom),
      photos.filter((p) => mark(p).hidden),
      similarRows.items,
      visible.filter((p) => saved[p.hash]?.qr?.trim()),
    ];
    const base =
      view === tabs[3] && criteria.status
        ? visible
        : groups[tabs.indexOf(view)] || visible.filter((p) => p.root === view);
    const filterLabels = (p: Photo) => {
      const m = mark(p);
      return view === tabs[3]
        ? m.ai || []
        : [...(m.tags || []), ...(m.ai || [])];
    };
    const labels = unique(base.flatMap(filterLabels));
    const results = base
      .filter(
        (p) =>
          (!criteria.status || analysisStatus(p) === criteria.status) &&
          (!people.matches || people.matches.has(p.hash)) &&
          matches(p, criteria) &&
          (!isQR || !domain || codeHost(saved[p.hash]?.qr || "") === domain) &&
          [
            p.name,
            p.path,
            p.camera,
            isQR ? saved[p.hash]?.qr : "",
            day(p),
            ...(mark(p).tags || []),
            ...(mark(p).ai || []),
            ...(mark(p).ai || []).map(english),
            saved[p.hash]?.custom?.result.description,
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()) &&
          (!filter || ext(p) === filter || filterLabels(p).includes(filter)),
      )
      .sort((a, b) =>
        cleaning
          ? clean.byPath
              .get(a.path)!
              .group.localeCompare(clean.byPath.get(b.path)!.group) ||
            (isSimilar ? rankPhotos(a, b, isFavorite) : 0)
          : sort === "文件名称"
            ? a.name.localeCompare(b.name, locale, { numeric: true })
            : sort === "文件大小"
              ? b.size - a.size
              : (day(b).localeCompare(day(a)) || b.modified - a.modified) *
                (sort === "日期升序" ? -1 : 1),
      );
    return { groups, base, results, labels };
  }, [
    photos,
    visible,
    freq,
    marks,
    saved,
    view,
    clean,
    similarRows,
    people.matches,
    criteria,
    filter,
    query,
    domain,
    isQR,
    locale,
    sort,
  ]);
  const aiLabels = useMemo(
    () => new Set(base.flatMap((p) => mark(p).ai || [])),
    [base, marks, saved],
  );
  const chosen = new Set(selected),
    targets = results.filter((p) => chosen.has(p.path));
  const choice = useSelection(results, selected, select);
  const domains = useMemo(
    () =>
      unique(groups[6].map((p) => codeHost(saved[p.hash].qr!)).filter(Boolean)),
    [groups, saved],
  );
  function preview(p: Photo) {
    T("");
    preserveScroll.current = false;
    sequence.current = results;
    D(p);
  }
  function cleared(kind: string) {
    if (kind === "thumbnails" || kind === "orphaned") {
      if (kind === "thumbnails")
        setPhotos((list) => list.map((p) => ({ ...p, thumb: p.path })));
      localStorage.removeItem("similar-groups");
      keep({});
      setSimilar({ matches: {}, threshold });
    }
    if (kind === "index") void scan();
    if (kind === "analysis" || kind === "orphaned") {
      const active = new Set(photos.map((p) => p.hash));
      setSaved((records) =>
        kind === "analysis"
          ? {}
          : Object.fromEntries(
              Object.entries(records).filter(([hash]) => active.has(hash)),
            ),
      );
      if (kind === "analysis") {
        setMarks((prev) =>
          Object.fromEntries(
            Object.entries(prev).map(([key, m]) => [
              key,
              { ...m, ai: undefined },
            ]),
          ),
        );
        manager.clearCheckpoint();
        groupByFace(false);
      }
      setDomain("");
      F("");
    }
  }
  const favorite = (p: Photo) =>
    update([p], (m) => ({ ...m, favorite: !m.favorite }));
  const position = detail ? sequence.current.indexOf(detail) : -1;
  function move(offset: number) {
    const next = sequence.current[position + offset];
    if (next) {
      T("");
      preserveScroll.current = false;
      D(next);
    }
  }
  useEffect(() => {
    if (!detail || dialog || busy || removal) return;
    function navigate(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing ||
        (e.target instanceof HTMLElement &&
          e.target.closest(
            'input:not([type="checkbox"]),textarea,select,[contenteditable]',
          ))
      )
        return;
      if (e.key === " " && !e.shiftKey && detail) {
        e.preventDefault();
        if (!e.repeat) choice.toggle(detail);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        move(e.key === "ArrowLeft" ? -1 : 1);
      }
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [detail, dialog, busy, position, removal, selected]);
  function reviewPhotos(deleting: Photo[]) {
    const paths = new Set(deleting.map((p) => p.path));
    const groups = new Set<Photo[]>();
    if (cleaning) {
      for (const p of deleting) {
        const group = clean.byPath.get(p.path);
        if (group) groups.add(group.items);
      }
    }
    const whole = [...groups].filter((items) =>
      items.every((p) => paths.has(p.path)),
    ).length;
    askRemoval({
      title: tr("删除图片"),
      warning: whole
        ? tr(
            "已选中 {count} 个完整分组，确认后这些组将不保留任何图片。",
          ).replace("{count}", String(whole))
        : undefined,
      paths: [...paths],
      description: tr(
        desktop
          ? "将 {count} 张原图移到 Windows 回收站。如果系统提示永久删除，可取消操作以保留原图。"
          : "仅从浏览器预览中移除 {count} 张图片，磁盘原图会保留。",
      ).replace(
        "{count}",
        locale === "en" ? photoCount(deleting.length) : String(deleting.length),
      ),
      action: desktop ? tr("移到回收站") : tr("确认移出预览"),
      confirm: () => removePhotos(deleting),
    });
  }
  function reviewFolder(folder: string) {
    askRemoval({
      title: tr("移出图库"),
      description: tr("只移除文件夹索引，磁盘上的图片会保留。"),
      paths: [folder],
      action: tr("确认移出"),
      confirm: () => {
        if (desktop) void scan(false, folder);
        else {
          setRoots((prev) => prev.filter((r) => r !== folder));
          setPhotos((prev) => prev.filter((p) => p.root !== folder));
          go(tabs[0]);
        }
      },
    });
  }
  async function removePhotos(deleting: Photo[]) {
    const items = Object.fromEntries(deleting.map((p) => [p.path, p.hash]));
    B("");
    let remaining: Photo[] | undefined;
    if (!desktop) {
      remaining = photos.filter((p) => items[p.path] !== p.hash);
      setPhotos(remaining);
      select((old) =>
        detail ? old.filter((path) => !Object.hasOwn(items, path)) : [],
      );
      say(tr("已从预览移除，磁盘原图已保留"));
    } else {
      wait(tr("正在核对并移到回收站"));
      let error = "";
      try {
        await invoke("recycle", { items });
      } catch (e) {
        error = errorText(e);
      }
      remaining = await scan(
        false,
        undefined,
        error ||
          tr("已完成删除操作，共") +
            " " +
            photoCount(deleting.length, "张图片"),
        false,
        true,
      );
      if (!detail) select([]);
    }
    if (detail && remaining) {
      preserveScroll.current = true;
      const available = cleaning
        ? cleanupGroups(
            remaining.filter((p) => !marks[id(p)]?.hidden),
            isSimilar,
            similar.matches,
            isFavorite,
            keepers,
          ).items
        : remaining;
      const byId = new Map(available.map((p) => [id(p), p]));
      const old = sequence.current;
      sequence.current = old
        .map((p) => byId.get(id(p)))
        .filter((p): p is Photo => !!p);
      const next = [...old.slice(position), ...old.slice(0, position).reverse()]
        .map((p) => byId.get(id(p)))
        .find(Boolean);
      T("");
      D(next);
    }
  }
  const filtersApplied = !!(
    criteria.date ||
    criteria.size ||
    criteria.status ||
    criteria.colors.length
  );
  const entireAIView =
    view === tabs[3] &&
    (!groupFaces || !people.images.size) &&
    !query.trim() &&
    !filter &&
    !filtersApplied;
  const analyzeItems = targets.length
    ? targets
    : entireAIView || isQR
      ? visible
      : results;
  const analysisDisabled =
    !!analysis ||
    !!progress ||
    !analyzeItems.length ||
    historyStatus === "loading";
  function planAnalysis(force: boolean, upgrade = false) {
    const seen = new Set<string>();
    const items = analyzeItems.filter((p) => {
      if (seen.has(p.hash)) return false;
      seen.add(p.hash);
      if (upgrade)
        return localAnalysisStatus(p) === "已分析" && !saved[p.hash]?.faces;
      return force || localAnalysisStatus(p) !== "已分析";
    });
    return {
      items,
      skipped: upgrade ? 0 : seen.size - items.length,
      duplicates: analyzeItems.length - seen.size,
    };
  }
  function startAnalysis(force = false, upgrade = false) {
    showOptions(false);
    if (analysisDisabled) return;
    if (historyStatus === "error") return loadHistory();
    const plan = planAnalysis(force, upgrade);
    if (!plan.items.length)
      return say(tr("当前范围内的图片均已分析，无需重复处理"));
    manager.start({ kind: "ai", force, ...plan });
  }
  function startCustom(items: Photo[]) {
    if (!custom || analysis || progress || historyStatus !== "ready") return;
    const uniqueItems = [...new Map(items.map((p) => [p.hash, p])).values()];
    if (!uniqueItems.length || !confirmVision(custom, uniqueItems.length))
      return;
    showOptions(false);
    manager.start({
      kind: "ai",
      items: uniqueItems,
      custom,
      duplicates: items.length - uniqueItems.length,
    });
  }
  async function run(mode: string) {
    const items = targets.length ? targets : results;
    if (!items.length) return say(tr("请先添加图片"));
    B("");
    wait(tr("准备中"));
    abort.current = false;
    stop(false);
    try {
      if (desktop && !(await invoke("destination", { language: language() })))
        return;
      if (mode === "报告") {
        await report(items, mark);
        say(tr("已导出 CSV 报告"));
        return;
      }
      let failed = 0,
        done = 0,
        error = "";
      for (const [i, p] of items.entries()) {
        if (abort.current) break;
        wait(tr("正在导出") + " " + (i + 1) + " / " + items.length);
        try {
          await output(p, i, mode === "批量处理" ? opt : initial);
          done++;
        } catch (e) {
          failed++;
          error = errorText(e);
        }
      }
      say(
        (abort.current ? tr("已停止，") : "") +
          tr("完成") +
          " " +
          photoCount(done, "张") +
          (failed
            ? tr("，失败") +
              " " +
              photoCount(failed) +
              (language() === "en" ? ". " : "。") +
              error
            : ""),
      );
    } catch (e) {
      say(errorText(e));
    } finally {
      wait("");
    }
  }
  function tags(items: Photo[]) {
    const add = tag.split(/[,，\s]+/).filter(Boolean);
    if (add.length)
      update(items, (m) => ({
        ...m,
        tags: unique([...(m.tags || []), ...add]),
      }));
    T("");
    B("");
  }
  const tagging = (items: Photo[]) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        tags(items);
      }}
    >
      <input
        placeholder={tr("输入标签，用空格分隔")}
        value={tag}
        onChange={(e) => T(e.target.value)}
      />
      <button type="submit">
        <Plus />
        {tr("添加")}
      </button>
    </form>
  );
  const add = (
    <button
      className="primary"
      disabled={!!progress}
      onClick={() => scan(true)}
    >
      <FolderPlus />
      {tr("添加文件夹")}
    </button>
  );
  const grouping = !cleaning && sort.startsWith("日期") ? dateGroup : undefined;
  const empty = !roots.length;
  return (
    <div
      className={compact ? "app compact" : "app"}
      onDragOver={(e) => {
        e.preventDefault();
        if (!desktop && e.dataTransfer.types.includes("Files")) drag(true);
      }}
      onDragLeave={(e) => {
        if (
          !desktop &&
          !e.currentTarget.contains(e.relatedTarget as Node | null)
        )
          drag(false);
      }}
      onDrop={dropWeb}
    >
      <input
        hidden
        type="file"
        multiple
        {...{ webkitdirectory: "" }}
        ref={picker}
        onChange={(e) => {
          void importWeb(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      <aside>
        <div className="logo">
          <img src="/logo.svg" alt="" />
          <div>
            ImageManager
            <span className="app-version">v{version}</span>
          </div>
        </div>
        <section>
          <h4>{tr("图片库")}</h4>
          {tabs.map((t, i) => {
            const Icon = icons[i];
            return i === 4 && !groups[i].length ? null : (
              <button
                key={t}
                className={view === t ? "active" : ""}
                onClick={() => go(t)}
              >
                <Icon />
                {tr(t)}
                <small>{groups[i].length}</small>
              </button>
            );
          })}
          <button onClick={() => manager.show(true)}>
            <ListChecks />
            {tr("后台任务")}
            <small>
              {manager.unfinished
                ? tr("可恢复")
                : manager.jobs.filter((j) => manager.active(j.kind)).length}
            </small>
          </button>
        </section>
        <section className="folders">
          <h4>
            {tr("文件夹")}
            <button
              disabled={!!progress}
              title={tr("添加文件夹")}
              onClick={() => scan(true)}
            >
              <Plus />
            </button>
          </h4>
          {roots.length > 0 && (
            <small className="drag-tip">{tr("拖入文件夹即可添加")}</small>
          )}
          {roots.map((r) => (
            <div className="folder" key={r}>
              <button
                title={r}
                className={view === r ? "active" : ""}
                onClick={() => go(r)}
              >
                <Folder />
                <span>{tail(r)}</span>
                <small>{folderCounts.get(r) ?? 0}</small>
              </button>
              <button
                disabled={!!progress}
                title={tr("移出图库")}
                onClick={() => reviewFolder(r)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {empty && (
            <button
              disabled={!!progress}
              className="dashed"
              onClick={() => scan(true)}
            >
              <Plus />
              {tr("添加文件夹")}
            </button>
          )}
        </section>
        <button className="settings-link" onClick={() => B("设置中心")}>
          <Settings />
          {tr("设置中心")}
          {updates.available && (
            <span className="update-badge">v{updates.available}</span>
          )}
        </button>
        <footer>
          <HardDrive />
          <div>
            {tr("本地图库")}
            <small>
              {photoCount(visible.length, "张图片")} ·{" "}
              {bytes(visible.reduce((n, p) => n + p.size, 0))}
            </small>
          </div>
          <button title={tr("关于图库")} onClick={() => B("关于")}>
            <Info />
          </button>
        </footer>
      </aside>
      <main>
        <header>
          <label className="search">
            <Search />
            <input
              placeholder={
                isQR
                  ? tr("搜索二维码内容或文件名…")
                  : tr("搜索图片、标签或相机…")
              }
              ref={search}
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            {query ? (
              <button onClick={() => Q("")}>
                <X />
              </button>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </label>
          <div className="grow" />
          <button
            disabled={!!progress}
            title={tr("重新扫描")}
            onClick={() => scan()}
          >
            <RefreshCw />
          </button>
          <button
            className="language-toggle"
            title={locale === "en" ? "切换到简体中文" : "Switch to English"}
            onClick={() => {
              say("");
              setLanguage(locale === "en" ? "zh-CN" : "en");
            }}
          >
            <Languages />
            {locale === "en" ? "简体中文" : "English"}
          </button>
          <div
            className="analysis-controls"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                showOptions(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                showOptions(false);
              }
            }}
          >
            <button
              onClick={() => startAnalysis()}
              disabled={analysisDisabled}
              title={tr("只分析新增和未分析的图片")}
            >
              <Sparkles />
              {historyStatus === "error" ? tr("重试读取记录") : tr("AI 分析")}
            </button>
            <button
              aria-label={tr("分析选项")}
              title={tr("分析选项")}
              aria-expanded={analysisOptions}
              disabled={analysisDisabled || historyStatus !== "ready"}
              onClick={() => showOptions(!analysisOptions)}
            >
              <ChevronDown />
            </button>
            {analysisOptions && !analysisDisabled && (
              <div className="analysis-options">
                <small>
                  {targets.length
                    ? tr("已选择")
                    : entireAIView
                      ? tr("可见图库")
                      : tr("当前结果")}{" "}
                  · {photoCount(analyzeItems.length)}
                </small>
                <button onClick={() => startAnalysis()}>
                  <Sparkles />
                  {tr("仅分析未分析的图片")}
                  <small>{tr("默认")}</small>
                </button>
                {analyzeItems.some(
                  (p) =>
                    localAnalysisStatus(p) === "已分析" &&
                    !saved[p.hash]?.faces,
                ) && (
                  <button onClick={() => startAnalysis(false, true)}>
                    <ScanFace />
                    {tr("补充新分类")}
                  </button>
                )}
                <button onClick={() => startAnalysis(true)}>
                  <RefreshCw />
                  {tr("强制重新分析")}
                </button>
                {custom && (
                  <button onClick={() => startCustom(analyzeItems)}>
                    <Sparkles />
                    {tr("自定义 AI 分析")}
                  </button>
                )}
                <small>{tr("人脸特征仅保存在本机，不随备份导出。")}</small>
              </div>
            )}
          </div>
          {add}
        </header>
        {[analysis, detection].map(
          (job) =>
            job && (
              <div key={job.kind} className="analysis-bar" role="status">
                <Sparkles />
                {job.kind === "ai"
                  ? job.force
                    ? tr("强制重新分析")
                    : tr("后台分析")
                  : tr("相似检测")}{" "}
                {job.processed} / {job.items.length}
                <progress value={job.processed} max={job.items.length} />
                {!!job.skipped && (
                  <span>
                    {tr("已跳过")} {photoCount(job.skipped)}
                  </span>
                )}
                {!!job.errors.length && (
                  <span>
                    {tr("失败")} {photoCount(job.errors.length)}
                  </span>
                )}
                <button onClick={() => manager.pause(job.kind)}>
                  {job.state === "已暂停" ? tr("继续") : tr("暂停")}
                </button>
                <button onClick={() => manager.stop(job.kind)}>
                  {job.kind === "ai" ? tr("停止分析") : tr("停止检测")}
                </button>
              </div>
            ),
        )}
        {progress && !silentScan.current && (
          <div className="scan-bar" role="status">
            <LoaderCircle />
            {progress}
            {queued && " " + tr("· 新文件夹已排队")}
          </div>
        )}
        <article>
          <div className="title">
            <h1>{tabs.includes(view) ? tr(view) : tail(view)}</h1>
            <b>{results.length}</b>
            <div className="grow" />
            <button
              disabled={!results.length}
              onClick={() => {
                O(initial);
                B("批量处理");
              }}
            >
              <SlidersHorizontal />
              {tr("批量处理")}
            </button>
            <button disabled={!results.length} onClick={() => B("导出")}>
              <Download />
              {tr("导出")}
              <ChevronDown size={14} />
            </button>
          </div>
          {cleaning && (
            <div className="cleanup-bar">
              {isSimilar && (
                <>
                  <label>
                    {tr("相似度 ≥")}{" "}
                    <select
                      disabled={!!detection}
                      value={threshold}
                      aria-label={tr("相似度阈值")}
                      onChange={(e) => setThreshold(+e.target.value)}
                    >
                      {thresholds.map((t) => (
                        <option key={t} value={t}>
                          {t}%
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="primary"
                    disabled={!!progress || !!detection || !visible.length}
                    onClick={detect}
                  >
                    {tr("检测相似图片")}
                  </button>
                </>
              )}
              <small>
                {isSimilar
                  ? tr("上次阈值") + " " + similar.threshold + "% · "
                  : ""}
                {tr("优先保留收藏、分辨率高的图片")}
              </small>
              {targets.length > 0 && (
                <strong>
                  {tr("预计释放")}{" "}
                  {bytes(targets.reduce((sum, p) => sum + p.size, 0))}
                </strong>
              )}
            </div>
          )}
          <div className="tools">
            {isQR && (
              <select
                aria-label={tr("全部域名")}
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
              >
                <option value="">{tr("全部域名")}</option>
                {unique([...domains, ...(domain ? [domain] : [])]).map(
                  (host) => (
                    <option key={host}>{host}</option>
                  ),
                )}
              </select>
            )}
            <button
              title={tr("全选")}
              aria-description={tr("按住 Shift 连选，Ctrl 多选，拖动框选")}
              disabled={!results.length}
              onClick={() =>
                select(
                  targets.length === results.length
                    ? []
                    : results.map((p) => p.path),
                )
              }
            >
              <CheckSquare />
              {targets.length ? tr("已选") + " " + targets.length : tr("全选")}
            </button>
            {targets.length ? (
              <>
                <button
                  onClick={() => {
                    T("");
                    B("添加标签");
                  }}
                >
                  <Tag />
                  {tr("标签")}
                </button>
                <button
                  onClick={() => {
                    update(targets, (m) => ({ ...m, hidden: !m.hidden }));
                    select([]);
                  }}
                >
                  <EyeOff />
                  {view === tabs[4] ? tr("恢复") : tr("隐藏")}
                </button>
                <button
                  onClick={() =>
                    select(
                      results
                        .filter((p) => !chosen.has(p.path))
                        .map((p) => p.path),
                    )
                  }
                >
                  {tr("反选")}
                </button>
                <button onClick={() => select([])}>{tr("取消选择")}</button>
                <button
                  disabled={!!progress}
                  className="danger"
                  onClick={() => reviewPhotos(targets)}
                >
                  <Trash2 />
                  {tr("删除")}
                </button>
              </>
            ) : (
              <>
                <i />
                <label>
                  <select
                    aria-label={tr("筛选")}
                    value={filter}
                    onChange={(e) => F(e.target.value)}
                  >
                    <option value="">{tr("全部类型")}</option>
                    {unique(base.map(ext)).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                    {labels.length > 0 && (
                      <optgroup label={tr("标签和分析")}>
                        {labels.map((v) => (
                          <option key={v} value={v}>
                            {aiLabels.has(v) ? tr(v) : v}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <ChevronDown />
                </label>
                <button
                  className={filtersApplied ? "applied" : ""}
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  <SlidersHorizontal />
                  {tr("更多筛选")}
                  {filtersApplied && " " + tr("· 已筛选")}
                  <ChevronDown />
                </button>
                {cleaning && (
                  <button
                    onClick={() => {
                      const choice = results.filter(
                        (p) =>
                          !isFavorite(p) &&
                          clean.byPath.get(p.path)?.keeper.path !== p.path,
                      );
                      if (!choice.length)
                        say(tr("没有可自动选中的副本，收藏和保留项已排除"));
                      select(choice.map((p) => p.path));
                    }}
                  >
                    {tr("每组保留一张，选中其余")}
                  </button>
                )}
              </>
            )}
            <div className="grow" />
            {grouping && (
              <label title={tr("日期分组")}>
                <CalendarDays />
                <select
                  aria-label={tr("日期分组")}
                  value={grouping.value}
                  onChange={(e) => {
                    const group = dateGroups[e.target.selectedIndex];
                    setDateGroup(group);
                    localStorage.setItem("date-grouping", group.value);
                    area.current?.scrollTo(0, 0);
                  }}
                >
                  {dateGroups.map((g) => (
                    <option key={g.value} value={g.value}>
                      {tr(g.label)}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            )}
            {!cleaning && (
              <label>
                <ArrowDownWideNarrow />
                <select
                  aria-label={tr("排序")}
                  value={sort}
                  onChange={(e) => S(e.target.value)}
                >
                  {["日期降序", "日期升序", "文件名称", "文件大小"].map((s) => (
                    <option key={s} value={s}>
                      {tr(s)}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            )}
            <label className="thumb-size" title={tr("缩略图大小")}>
              <Images />
              <input
                aria-label={tr("缩略图大小")}
                type="range"
                min="144"
                max="320"
                step="8"
                value={size}
                onChange={(e) => {
                  resize(+e.target.value);
                }}
              />
            </label>
            <div className="switch">
              <button
                title={tr("网格视图")}
                className={!list ? "on" : ""}
                onClick={() => L(false)}
              >
                <LayoutGrid />
              </button>
              <button
                title={tr("列表视图")}
                className={list ? "on" : ""}
                onClick={() => L(true)}
              >
                <List />
              </button>
            </div>
          </div>
          {expanded && (
            <FilterBar
              photos={base}
              value={criteria}
              onChange={setCriteria}
              reset={reset}
            />
          )}
        </article>
        {view === tabs[3] && labels.length > 0 && (
          <div className="chips">
            <button
              className={"people-toggle" + (groupFaces ? " active" : "")}
              aria-pressed={groupFaces}
              onClick={() => {
                groupByFace(!groupFaces);
                F("");
              }}
            >
              <ScanFace />
              {tr("人物分组")}
            </button>
            {labels.map((t) => (
              <button
                className={filter === t ? "active" : ""}
                key={t}
                onClick={() => F(filter === t ? "" : t)}
              >
                {tr(t)}
              </button>
            ))}
          </div>
        )}
        {view === tabs[3] && groupFaces && <PeopleBar people={people} />}
        <section ref={area} className="content" {...choice.events}>
          {!results.length ? (
            <div className="empty">
              {isQR && !base.length && !empty ? (
                <>
                  <QrCode />
                  <h2>{tr("未找到已解码的二维码")}</h2>
                  <button
                    className="primary"
                    disabled={analysisDisabled}
                    onClick={() => startAnalysis()}
                  >
                    {tr("运行 AI 分析以读取二维码内容")}
                  </button>
                </>
              ) : isSimilar && !base.length && !empty ? (
                <>
                  <Layers />
                  <h2>
                    {detection
                      ? tr("正在比对图片")
                      : Object.keys(similar.matches).length
                        ? tr("当前没有相似组")
                        : tr("检测相似图片")}
                  </h2>
                  <p>
                    {tr(
                      "点击上方按钮检测可见图库。完全相同的副本请在「重复图片」中查看。",
                    )}
                  </p>
                </>
              ) : empty ? (
                <>
                  <img src="/welcome.svg" />
                  <h2>{tr("添加第一个图片文件夹")}</h2>
                  <p>
                    {tr("将一个或多个文件夹拖入窗口，或点击下方按钮")}
                    <br />
                    {tr("图片保留在原位置，所有分析都在本地完成")}
                  </p>
                  {add}
                  <small>{tr("支持 JPG、PNG、WEBP、GIF 和 BMP")}</small>
                </>
              ) : (
                <>
                  <ImageOff size={44} />
                  <h2>
                    {progress
                      ? tr("正在读取图片")
                      : base.length
                        ? tr("没有符合条件的图片")
                        : view === tabs[3]
                          ? tr("暂无分析结果")
                          : tr("这里还没有图片")}
                  </h2>
                  {base.length ? (
                    <button onClick={reset}>{tr("重置全部筛选")}</button>
                  ) : view === tabs[3] ? (
                    <button
                      className="primary"
                      disabled={analysisDisabled}
                      onClick={() => startAnalysis()}
                    >
                      {tr("分析图库")}
                    </button>
                  ) : (
                    <p>
                      {query || filter
                        ? tr("试试其他关键词或筛选条件")
                        : tr("添加图片或重新扫描文件夹")}
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <VirtualGallery
              key={grouping?.value ?? (cleaning ? "cleanup" : "none")}
              compact={compact}
              list={list}
              size={size}
              area={area}
              photos={results}
              activePath={detail?.path}
              preserveScroll={preserveScroll.current}
              heading={(q) =>
                cleaning
                  ? (isSimilar ? tr("相似组") + " " : tr("重复组") + " ") +
                    clean.byPath.get(q.path)!.group.slice(0, 8) +
                    " · " +
                    clean.byPath.get(q.path)!.items.length +
                    " " +
                    tr("张")
                  : grouping?.length
                    ? day(q).slice(0, grouping.length)
                    : ""
              }
              render={(p) => {
                const marks = mark(p);
                const ai = marks.ai || [];
                const group = cleaning ? clean.byPath.get(p.path) : undefined;
                const failure = saved[p.hash]?.error;
                const failureBadge = failure && (
                  <span className="failure-badge" title={errorText(failure)}>
                    {tr("分析失败")}
                  </span>
                );
                const aiLabels = ai.length > 0 && (
                  <div
                    className="ai-labels"
                    role="group"
                    aria-label={
                      failure ? tr("上次识别标签") : tr("AI 识别标签")
                    }
                  >
                    {ai.map((label) => (
                      <span key={label} title={tr(label)}>
                        {tr(label)}
                      </span>
                    ))}
                  </div>
                );
                return (
                  <div className="item" key={p.path}>
                    <div
                      className={
                        "photo " + (chosen.has(p.path) ? "selected" : "")
                      }
                      tabIndex={-1}
                      data-path={p.path}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setMenu({ x: e.clientX, y: e.clientY, p });
                      }}
                      onClick={(e) => choice.choose(p, e)}
                    >
                      <div className="thumbnail">
                        <img
                          loading="lazy"
                          draggable={false}
                          src={url(p, true)}
                          alt={p.name}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (e.ctrlKey || e.metaKey || e.shiftKey)
                              choice.choose(p, e);
                            else preview(p);
                          }}
                        />
                        {!list && failureBadge}
                        {!list && aiLabels}
                      </div>
                      <button
                        title={tr("选择")}
                        className="tick"
                        onClick={(e) => {
                          e.stopPropagation();
                          choice.choose(p, e);
                        }}
                      >
                        {chosen.has(p.path) && <Check />}
                      </button>
                      <div className="caption">
                        <span title={p.path}>{p.name}</span>
                        <small>
                          {p.dominant && (
                            <i
                              className="color-dot"
                              role="img"
                              title={tr(p.dominant.name) + " " + p.dominant.hex}
                              aria-label={
                                tr("主色调") + " " + tr(p.dominant.name)
                              }
                              style={{
                                background: p.dominant.hex || undefined,
                              }}
                            />
                          )}
                          {p.width} × {p.height} · {bytes(p.size)}
                          {list && " · " + day(p)}
                        </small>
                        {list &&
                        (failure || ai.length > 0 || marks.tags?.length) ? (
                          <div className="caption-labels">
                            {failureBadge}
                            {aiLabels}
                            {!!marks.tags?.length && (
                              <div
                                className="manual-labels"
                                role="group"
                                aria-label={tr("标签")}
                              >
                                {marks.tags.map((tag) => (
                                  <span key={tag} title={tag}>
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : null}
                        {group && (
                          <div
                            className="suggest"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {group.keeper.path === p.path ? (
                              <strong>
                                {keepers[group.group] === p.path
                                  ? tr("已指定保留")
                                  : tr("推荐保留")}
                              </strong>
                            ) : (
                              <button
                                onClick={() => {
                                  keep((prev) => ({
                                    ...prev,
                                    [group.group]: p.path,
                                  }));
                                  select([]);
                                }}
                              >
                                {tr("设为保留")}
                              </button>
                            )}
                            {isSimilar && (
                              <small title={tr("相对检测基准图的视觉相似度")}>
                                {p.hash === group.group
                                  ? tr("基准图")
                                  : similar.matches[p.hash].score + "%"}
                              </small>
                            )}
                            <button
                              title={tr("图片对比")}
                              onClick={() => setCompare(p.path)}
                            >
                              <Columns2 />
                              {tr("对比")}
                            </button>
                          </div>
                        )}
                        {cleaning && (
                          <div
                            className="parent-path"
                            title={parentDir(p)}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Folder />
                            {parentDir(p)}
                          </div>
                        )}
                      </div>
                      {isQR && <CodeCard text={saved[p.hash].qr!} />}
                      <button
                        title={tr("收藏")}
                        className={"heart " + (mark(p).favorite ? "red" : "")}
                        onClick={(e) => {
                          e.stopPropagation();
                          favorite(p);
                        }}
                      >
                        <Heart
                          fill={mark(p).favorite ? "currentColor" : "none"}
                        />
                      </button>
                    </div>
                  </div>
                );
              }}
            />
          )}
        </section>
      </main>
      {choice.box && (
        <div
          className="selection-box"
          style={{
            top: choice.box.top,
            left: choice.box.left,
            width: choice.box.width,
            height: choice.box.height,
          }}
        />
      )}
      {menu && (
        <PhotoMenu
          menu={menu}
          close={() => setMenu(undefined)}
          open={() => preview(menu.p)}
          starred={!!mark(menu.p).favorite}
          favorite={() => favorite(menu.p)}
          remove={() => reviewPhotos([menu.p])}
          analyze={() =>
            manager.start({ kind: "ai", force: true, items: [menu.p] })
          }
          rename={() => {
            setRenaming(menu.p);
            B("重命名");
          }}
          locked={!!progress}
          canAnalyze={!analysis && !progress && historyStatus === "ready"}
          say={say}
        />
      )}
      {manager.open && (
        <TaskPanel manager={manager} photos={visible} scan={progress} />
      )}
      {comparison && (
        <Compare
          custom={custom}
          selected={compare}
          items={comparison.items}
          keep={comparison.keeper}
          onKeep={(p) => {
            keep((prev) => ({ ...prev, [comparison.group]: p.path }));
            select([]);
          }}
          close={() => setCompare("")}
        />
      )}
      {detail && (
        <div className="shade" onClick={() => D(undefined)}>
          <div className="preview" onClick={(e) => e.stopPropagation()}>
            <Viewer
              key={"viewer" + id(detail)}
              photo={detail}
              selected={chosen.has(detail.path)}
              toggle={() => choice.toggle(detail)}
              index={position}
              count={sequence.current.length}
              move={move}
              disabled={!!progress}
              remove={() => reviewPhotos([detail])}
            />
            <div className="meta" key={id(detail)}>
              <button className="close" onClick={() => D(undefined)}>
                <X />
              </button>
              <h3>{tr("图片信息")}</h3>
              <div className="detail-actions">
                <button onClick={() => favorite(detail)}>
                  <Heart />
                  {mark(detail).favorite ? tr("取消收藏") : tr("收藏")}
                </button>
                <button
                  disabled={!!progress}
                  className="danger"
                  onClick={() => reviewPhotos([detail])}
                >
                  <Trash2 />
                  {tr("删除")}
                </button>
              </div>
              <strong>{detail.name}</strong>
              <p>{detail.path}</p>
              <p>
                {detail.width} × {detail.height} · {bytes(detail.size)} ·{" "}
                {ext(detail)}
              </p>
              <p>
                {detail.date
                  ? tr("拍摄于") + " " + detail.date
                  : tr("修改于") + " " + day(detail)}
              </p>
              <p>
                {[detail.camera, detail.lens, detail.exposure]
                  .filter(Boolean)
                  .join(" / ") || tr("无相机信息")}
              </p>
              {detail.dominant && (
                <p className="detail-color">
                  {tr("主色调")}{" "}
                  <i
                    className="color-dot"
                    style={{ background: detail.dominant.hex || undefined }}
                  />
                  {tr(detail.dominant.name)} <code>{detail.dominant.hex}</code>
                </p>
              )}
              <h3>{tr("本地分析")}</h3>
              {saved[detail.hash]?.error && (
                <p className="analysis-error">
                  {tr("分析失败 ·")} {errorText(saved[detail.hash].error)}
                </p>
              )}
              {localMark(detail).ai?.length ? (
                <p>
                  {saved[detail.hash]?.error && tr("上次结果 ·") + " "}
                  {localMark(detail).ai?.map(tr).join(" · ")}
                </p>
              ) : (
                !saved[detail.hash]?.error && <p>{tr("尚未分析")}</p>
              )}
              {saved[detail.hash]?.qr && (
                <QrContent key={id(detail)} text={saved[detail.hash].qr!} />
              )}
              {(custom || saved[detail.hash]?.custom) && (
                <section className="custom-ai-result">
                  <h3>{tr("自定义 AI 分析")}</h3>
                  {custom && (
                    <button
                      disabled={
                        !!analysis || !!progress || historyStatus !== "ready"
                      }
                      onClick={() => startCustom([detail])}
                    >
                      <Sparkles />
                      {tr("使用自定义模型分析")}
                    </button>
                  )}
                  {detailCustomError && (
                    <p className="analysis-error" role="alert">
                      {detailCustomError}
                    </p>
                  )}
                  {saved[detail.hash]?.custom && (
                    <>
                      <p>{saved[detail.hash].custom?.model}</p>
                      <p>{saved[detail.hash].custom?.result.description}</p>
                      <p>
                        {saved[detail.hash].custom?.result.labels.join(" · ")}
                      </p>
                    </>
                  )}
                </section>
              )}
              <h3>{tr("标签")}</h3>
              <div className="chips">
                {mark(detail).tags?.map((t) => (
                  <button
                    key={t}
                    title={tr("删除标签") + " " + t}
                    onClick={() =>
                      askRemoval({
                        title: tr("删除标签"),
                        description: tr("只从当前图片移除这个标签。"),
                        paths: [t],
                        action: tr("确认删除标签"),
                        confirm: () =>
                          update([detail], (m) => ({
                            ...m,
                            tags: m.tags?.filter((v) => v !== t),
                          })),
                      })
                    }
                  >
                    {t}
                    <X />
                  </button>
                ))}
              </div>
              {tagging([detail])}
            </div>
          </div>
        </div>
      )}
      {removal && (
        <ConfirmRemoval
          request={removal}
          cancel={() => askRemoval(undefined)}
        />
      )}
      {dialog && (
        <div className="shade" onClick={() => B("")}>
          <div
            className={dialog === "设置中心" ? "modal settings-modal" : "modal"}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close"
              aria-label={tr("关闭")}
              onClick={() => B("")}
            >
              <X />
            </button>
            <h2>{tr(dialog)}</h2>
            {dialog === "重命名" && renaming ? (
              <Rename
                photo={renaming}
                done={() => {
                  B("");
                  void scan();
                }}
              />
            ) : dialog === "设置中心" ? (
              <SettingsPanel
                compact={compact}
                setCompact={(enabled) => {
                  setCompact(enabled);
                  localStorage.setItem(
                    "interface-density",
                    enabled ? "compact" : "standard",
                  );
                }}
                list={list}
                size={size}
                threshold={threshold}
                setList={L}
                setSize={resize}
                setThreshold={setThreshold}
                model={
                  desktop && (
                    <CustomAISettings
                      config={visionConfig}
                      onSave={setVisionConfig}
                      locked={!!analysis}
                    />
                  )
                }
                maintenance={(section) => (
                  <Maintenance
                    section={section}
                    updates={(locked) =>
                      updates.panel(locked || scanning.current || !!busy)
                    }
                    watching={watching}
                    changeWatch={(v) => {
                      setWatch(v);
                      localStorage.setItem("watch-folders", v ? "on" : "off");
                    }}
                    locked={
                      !!analysis ||
                      !!detection ||
                      !!progress ||
                      historyStatus !== "ready"
                    }
                    incomplete={incomplete}
                    ask={askRemoval}
                    flush={flush}
                    cleared={cleared}
                  />
                )}
              />
            ) : dialog === "关于" ? (
              <p>
                ImageManager {version}
                <br />
                {tr(
                  "按拍摄日期分组，缺失时使用修改日期。重复检测比对 SHA-256。人脸使用 Tiny Face Detector，二维码使用 jsQR，色调由像素统计生成。隐藏与移出均保留原文件。",
                )}
                {!desktop && " " + tr("浏览器预览需在刷新后重新选择目录。")}
              </p>
            ) : dialog === "添加标签" ? (
              tagging(targets)
            ) : (
              <>
                <p>
                  {locale === "en" ? (
                    "Photos to process: " +
                    (targets.length || results.length) +
                    ". Existing files will be skipped."
                  ) : (
                    <>
                      处理{targets.length ? "已选" : "当前筛选的全部"}{" "}
                      {targets.length || results.length}{" "}
                      张图片，同名文件将跳过。
                    </>
                  )}
                </p>
                {dialog === "导出" ? (
                  <>
                    <button onClick={() => run("原图")}>
                      <Images />
                      {tr("导出原图")}
                    </button>{" "}
                    <button onClick={() => run("报告")}>
                      <FileSpreadsheet />
                      {tr("导出 CSV 报告")}
                    </button>
                  </>
                ) : (
                  <>
                    <label>
                      {tr("重命名前缀")}
                      <input
                        placeholder={tr("留空保留原名，否则追加 _0001")}
                        value={opt.prefix}
                        onChange={(e) => O({ ...opt, prefix: e.target.value })}
                      />
                    </label>
                    <label>
                      {tr("输出格式")}
                      <select
                        value={opt.format}
                        onChange={(e) => O({ ...opt, format: e.target.value })}
                      >
                        {["原格式", "JPG", "PNG", "WEBP"].map((f) => (
                          <option key={f} value={f}>
                            {tr(f)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("最长边（像素）")}
                      <input
                        type="number"
                        min="1"
                        placeholder={tr("保持尺寸，等比缩小")}
                        value={opt.max || ""}
                        onChange={(e) =>
                          O({ ...opt, max: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label>
                      {tr("右下角水印")}
                      <input
                        value={opt.watermark}
                        placeholder={tr("可选文字")}
                        onChange={(e) =>
                          O({ ...opt, watermark: e.target.value })
                        }
                      />
                    </label>
                    <p>
                      {tr(
                        "转换或编辑会重新编码并移除 EXIF，动图仅保留静态帧。编辑 GIF、BMP 请选择输出格式。",
                      )}
                    </p>
                    <button
                      className="primary"
                      disabled={/[\\/:*?"<>|]/.test(opt.prefix) || opt.max < 0}
                      onClick={() => run(dialog)}
                    >
                      {tr("导出处理后的副本")}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {dragging && (
        <div className="drop-cover">
          <div>
            <FolderPlus />
            {tr("松开即可添加文件夹")}
            <small>{tr("支持同时拖入多个文件夹，原图保留在原位置")}</small>
          </div>
        </div>
      )}
      {busy && (
        <div className="shade">
          <div className="progress">
            <LoaderCircle />
            {busy}
            {busy.includes("/") && (
              <button
                disabled={cancel}
                onClick={() => {
                  abort.current = true;
                  stop(true);
                }}
              >
                {tr("停止")}
              </button>
            )}
          </div>
        </div>
      )}
      {msg && !busy && (
        <div className="toast" onClick={() => say("")}>
          {msg}
        </div>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
void Promise.all([refreshSystemLanguage(), initialMarks()])
  .then(([, data]) => root.render(<App initialData={data} />))
  .catch((e) =>
    root.render(
      <section className="empty">
        <h2>{tr("图库加载失败")}</h2>
        <p>{errorText(e)}</p>
        <button onClick={() => location.reload()}>{tr("重新加载")}</button>
      </section>,
    ),
  );
