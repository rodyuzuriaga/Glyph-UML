import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Code2,
  Database,
  Download,
  FolderOpen,
  HelpCircle,
  LayoutGrid,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Spline,
} from "lucide-react";
import { extractEmbeddedGlyphSource } from "./compiler/exporter";
import {
  appendEdge,
  compileGlyph,
  renameNodeLabel,
  stripAllManualPositions,
  syncThemeDirective,
  upsertNodePosition,
  upsertNodeSize,
  type CompileDiagnostic,
  type CompileResult,
  type RoutingStyle,
} from "./compiler/glyph";
import { importStarUmlMdj } from "./compiler/mdjImporter";
import {
  importJsonToGlyph,
  importSqlDdlToGlyph,
  validateSchemaSemantics,
} from "./compiler/sqlBridge";
import {
  CURATED_THEMES,
  loadCustomThemes,
  resolveThemeById,
  saveCustomThemes,
  type ThemeConfig,
} from "./compiler/themes";
import { CodeDrawer } from "./components/CodeDrawer";
import { ExportPopover } from "./components/ExportPopover";
import { Minimap } from "./components/Minimap";
import { NOTATION_PALETTE, NotationRail, type PaletteItem } from "./components/NotationRail";
import { SqlBuilderPopover } from "./components/SqlBuilderPopover";
import { ThemeStudioPopover } from "./components/ThemeStudioPopover";
import { EXAMPLES } from "./examples";

interface GuideLine {
  orientation: "v" | "h";
  pos: number;
}

interface ConnectDraft {
  fromId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  hoverTargetId: string | null;
}

interface MarqueeRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export default function App() {
  const [activeId, setActiveId] = useState(EXAMPLES[0].id);
  const [sources, setSources] = useState<Record<string, string>>(() =>
    Object.fromEntries(EXAMPLES.map((e) => [e.id, e.code]))
  );
  const [customThemes, setCustomThemes] = useState<ThemeConfig[]>(() => loadCustomThemes());
  const [activeTheme, setActiveTheme] = useState<ThemeConfig>(() => CURATED_THEMES[0]);
  const [routingOverride, setRoutingOverride] = useState<RoutingStyle | null>(null);
  const [codeOpen, setCodeOpen] = useState(true);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [sqlMenuOpen, setSqlMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(true);

  // Infinite camera state: panX, panY, zoom
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  // Selection, smart guides, quick-connect, marquee, inline rename
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [guides, setGuides] = useState<GuideLine[]>([]);
  const [connectDraft, setConnectDraft] = useState<ConnectDraft | null>(null);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: string; value: string; x: number; y: number } | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const insertCountRef = useRef(1);
  const canvasRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastValidRef = useRef<CompileResult | null>(null);
  const rafRef = useRef<number | null>(null);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  panRef.current = pan;
  zoomRef.current = zoom;

  const activeExample = EXAMPLES.find((e) => e.id === activeId) ?? EXAMPLES[0];
  const code = sources[activeExample.id] ?? activeExample.code;
  const codeRef = useRef(code);
  codeRef.current = code;

  const commitCode = useCallback(
    (updater: string | ((prev: string) => string), recordHistory = true) => {
      setSources((prev) => {
        const current = prev[activeExample.id] ?? activeExample.code;
        const next = typeof updater === "function" ? updater(current) : updater;
        if (next === current) return prev;
        if (recordHistory) {
          undoStackRef.current.push(current);
          if (undoStackRef.current.length > 80) undoStackRef.current.shift();
          redoStackRef.current = [];
        }
        return { ...prev, [activeExample.id]: next };
      });
    },
    [activeExample.id, activeExample.code]
  );

  const triggerUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (prev !== undefined) {
      redoStackRef.current.push(codeRef.current);
      commitCode(prev, false);
    }
  }, [commitCode]);

  const triggerRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (next !== undefined) {
      undoStackRef.current.push(codeRef.current);
      commitCode(next, false);
    }
  }, [commitCode]);

  const { result, error } = useMemo<{
    result: CompileResult | null;
    error: CompileDiagnostic | null;
  }>(() => {
    try {
      const compiled = compileGlyph(code, {
        themeConfig: activeTheme,
        routingOverride: routingOverride ?? undefined,
        selectedNodeIds: selectedIds,
      });
      lastValidRef.current = compiled;
      return { result: compiled, error: null };
    } catch (err) {
      return {
        result: lastValidRef.current,
        error: err as CompileDiagnostic,
      };
    }
  }, [code, activeTheme, routingOverride, selectedIds]);

  const activeRouting = routingOverride ?? result?.routing ?? "ortho";
  const semanticWarnings = useMemo(
    () => (result?.mode === "schema" ? validateSchemaSemantics(code) : []),
    [code, result?.mode]
  );

  const handleInsertNotation = useCallback(
    (item: PaletteItem, pos?: { x: number; y: number }) => {
      const idx = insertCountRef.current++;
      const snippet = item.snippet(idx, pos);
      commitCode((prev) => `${prev.trimEnd()}\n\n${snippet}\n`);
    },
    [commitCode]
  );

  const resetCamera = useCallback(() => {
    const el = canvasRef.current;
    const res = lastValidRef.current;
    if (el && res && res.width > 0 && res.height > 0) {
      const availW = Math.max(320, el.clientWidth - 136);
      const availH = Math.max(240, el.clientHeight - 110);
      const fit = Math.min(1, availW / res.width, availH / res.height);
      const nextZ = Math.max(0.25, Number(fit.toFixed(2)));
      setZoom(nextZ);
      setPan({ x: 36, y: 0 });
    } else {
      setZoom(1);
      setPan({ x: 36, y: 0 });
    }
  }, []);

  // Auto-fit wide diagrams into viewport when switching templates
  useEffect(() => {
    const id = requestAnimationFrame(() => resetCamera());
    return () => cancelAnimationFrame(id);
  }, [activeId, resetCamera]);

  // Global keyboard shortcuts + Spacebar pan + Logitech G502 Mouse4/Mouse5 Undo/Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT";

      if (e.code === "Space" && !inInput) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        setCodeOpen((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "0") {
        e.preventDefault();
        resetCamera();
        return;
      }
      if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) triggerRedo();
        else triggerUndo();
        return;
      }
      if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        triggerRedo();
        return;
      }
      if (e.key === "Escape") {
        setSelectedIds(new Set());
        setRenameTarget(null);
        setConnectDraft(null);
        setShortcutsOpen(false);
        setThemeMenuOpen(false);
        setExportMenuOpen(false);
        setSqlMenuOpen(false);
        return;
      }
      if (!inInput && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const match = NOTATION_PALETTE.find((item) => item.shortcut === e.key);
        if (match) {
          e.preventDefault();
          handleInsertNotation(match);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };

    // Intercept Mouse4 (Back -> Undo) and Mouse5 (Forward -> Redo) on Logitech G502 Hero
    const onMouseDownGlobal = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        triggerUndo();
      } else if (e.button === 4) {
        e.preventDefault();
        triggerRedo();
      }
    };
    const onAuxClickGlobal = (e: MouseEvent) => {
      if (e.button === 1 || e.button === 3 || e.button === 4) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousedown", onMouseDownGlobal);
    window.addEventListener("auxclick", onAuxClickGlobal);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousedown", onMouseDownGlobal);
      window.removeEventListener("auxclick", onAuxClickGlobal);
    };
  }, [handleInsertNotation, resetCamera, triggerRedo, triggerUndo]);

  // Non-passive wheel listener: Ctrl+Wheel zoom-to-cursor, G502 tilt-wheel deltaX / Shift+Wheel horizontal pan
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const cx = e.clientX - rect.left - rect.width / 2;
        const cy = e.clientY - rect.top - rect.height / 2;
        const factor = Math.exp(-e.deltaY * 0.0018);
        const oldZ = zoomRef.current;
        const newZ = Math.max(0.1, Math.min(4, Number((oldZ * factor).toFixed(3))));
        const ratio = newZ / oldZ;
        setZoom(newZ);
        setPan((prev) => ({
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        }));
      } else if (e.shiftKey) {
        const delta = Math.abs(e.deltaX) > 0 ? e.deltaX : e.deltaY;
        setPan((prev) => ({ x: prev.x - delta, y: prev.y }));
      } else {
        setPan((prev) => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const svgEl = stageRef.current?.querySelector("svg");
      const rect = svgEl?.getBoundingClientRect();
      if (!rect || !result) return { x: 0, y: 0 };
      const scale = rect.width / Math.max(1, result.width);
      return {
        x: (clientX - rect.left) / (scale || 1),
        y: (clientY - rect.top) / (scale || 1),
      };
    },
    [result]
  );

  // Canvas pointer down: Middle-click pan, Space+Drag pan, or Marquee selection on empty canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // Middle mouse button (G502 scroll-wheel click) OR Space + left click -> 360° pan
    if (e.button === 1 || (e.button === 0 && spacePressed)) {
      e.preventDefault();
      setIsPanning(true);
      const startX = e.clientX;
      const startY = e.clientY;
      const startPan = { ...panRef.current };

      const onMove = (ev: PointerEvent) => {
        setPan({
          x: startPan.x + (ev.clientX - startX),
          y: startPan.y + (ev.clientY - startY),
        });
      };
      const onUp = () => {
        setIsPanning(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      return;
    }

    // Left click on empty background outside nodes -> Marquee selection
    if (
      e.button === 0 &&
      !(e.target as HTMLElement).closest("[data-node-id]") &&
      !(e.target as HTMLElement).closest("[data-overlay-handle]") &&
      !(e.target as HTMLElement).closest("aside") &&
      !(e.target as HTMLElement).closest("button") &&
      !(e.target as HTMLElement).closest("[data-testid='canvas-minimap']") &&
      result
    ) {
      const start = clientToWorld(e.clientX, e.clientY);
      setSelectedIds(new Set());
      setRenameTarget(null);

      const onMove = (ev: PointerEvent) => {
        const cur = clientToWorld(ev.clientX, ev.clientY);
        const rect: MarqueeRect = { x1: start.x, y1: start.y, x2: cur.x, y2: cur.y };
        setMarquee(rect);
        const minX = Math.min(rect.x1, rect.x2);
        const maxX = Math.max(rect.x1, rect.x2);
        const minY = Math.min(rect.y1, rect.y2);
        const maxY = Math.max(rect.y1, rect.y2);
        const hits = new Set<string>();
        for (const [id, b] of Object.entries(result.boxes)) {
          if (b.x + b.w >= minX && b.x <= maxX && b.y + b.h >= minY && b.y <= maxY) {
            hits.add(id);
          }
        }
        setSelectedIds(hits);
      };
      const onUp = () => {
        setMarquee(null);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    }
  };

  // Drag node(s) with Figma-style Smart Alignment Guides (Mint #10B981 + 4px snap, Alt disables snap)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || spacePressed) return;
    if ((e.target as HTMLElement).closest("[data-overlay-handle]")) return;

    const target = (e.target as HTMLElement | null)?.closest("[data-node-id]") as HTMLElement | null;
    if (!target || !result) return;

    const nodeId = target.getAttribute("data-node-id");
    if (!nodeId || !result.boxes[nodeId]) return;

    e.preventDefault();
    e.stopPropagation();

    let nextSel: Set<string>;
    if (e.shiftKey) {
      nextSel = new Set(selectedIds);
      if (nextSel.has(nodeId)) nextSel.delete(nodeId);
      else nextSel.add(nodeId);
    } else if (selectedIds.has(nodeId) && selectedIds.size > 1) {
      nextSel = new Set(selectedIds);
    } else {
      nextSel = new Set([nodeId]);
    }
    setSelectedIds(nextSel);

    const dragIds = Array.from(nextSel).filter((id) => result.boxes[id]);
    const origins = new Map(dragIds.map((id) => [id, { ...result.boxes[id] }]));
    const primaryOrigin = result.boxes[nodeId];
    const startWorld = clientToWorld(e.clientX, e.clientY);
    const beforeDragSource = codeRef.current;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      moved = true;
      const curWorld = clientToWorld(ev.clientX, ev.clientY);
      let dx = curWorld.x - startWorld.x;
      let dy = curWorld.y - startWorld.y;

      const activeGuides: GuideLine[] = [];
      if (!ev.altKey) {
        // Compute smart alignment snap against non-dragged boxes
        const candX = primaryOrigin.x + dx;
        const candY = primaryOrigin.y + dy;
        const candCx = candX + primaryOrigin.w / 2;
        const candCy = candY + primaryOrigin.h / 2;
        const candR = candX + primaryOrigin.w;
        const candB = candY + primaryOrigin.h;
        const threshold = 5;

        let snappedX = false;
        let snappedY = false;
        for (const [otherId, ob] of Object.entries(result.boxes)) {
          if (nextSel.has(otherId)) continue;
          const obCx = ob.x + ob.w / 2;
          const obCy = ob.y + ob.h / 2;

          if (!snappedX) {
            if (Math.abs(candCx - obCx) <= threshold) {
              dx += obCx - candCx;
              activeGuides.push({ orientation: "v", pos: obCx });
              snappedX = true;
            } else if (Math.abs(candX - ob.x) <= threshold) {
              dx += ob.x - candX;
              activeGuides.push({ orientation: "v", pos: ob.x });
              snappedX = true;
            } else if (Math.abs(candR - (ob.x + ob.w)) <= threshold) {
              dx += ob.x + ob.w - candR;
              activeGuides.push({ orientation: "v", pos: ob.x + ob.w });
              snappedX = true;
            }
          }
          if (!snappedY) {
            if (Math.abs(candCy - obCy) <= threshold) {
              dy += obCy - candCy;
              activeGuides.push({ orientation: "h", pos: obCy });
              snappedY = true;
            } else if (Math.abs(candY - ob.y) <= threshold) {
              dy += ob.y - candY;
              activeGuides.push({ orientation: "h", pos: ob.y });
              snappedY = true;
            } else if (Math.abs(candB - (ob.y + ob.h)) <= threshold) {
              dy += ob.y + ob.h - candB;
              activeGuides.push({ orientation: "h", pos: ob.y + ob.h });
              snappedY = true;
            }
          }
        }
      }

      setGuides(activeGuides);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        commitCode((prev) => {
          let next = prev;
          for (const id of dragIds) {
            const orig = origins.get(id)!;
            const nx = Math.round((orig.x + dx) / 2) * 2;
            const ny = Math.round((orig.y + dy) / 2) * 2;
            next = upsertNodePosition(next, id, nx, ny);
          }
          return next;
        }, false);
      });
    };

    const onUp = () => {
      setGuides([]);
      if (moved) {
        undoStackRef.current.push(beforeDragSource);
        redoStackRef.current = [];
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Resize handle drag -> updates [size="w,h"] live in .glyph
  const startResize = (
    e: React.PointerEvent,
    nodeId: string,
    axis: "e" | "s" | "se"
  ) => {
    if (!result || !result.boxes[nodeId]) return;
    e.preventDefault();
    e.stopPropagation();

    const orig = result.boxes[nodeId];
    const startWorld = clientToWorld(e.clientX, e.clientY);
    const beforeSource = codeRef.current;

    const onMove = (ev: PointerEvent) => {
      const cur = clientToWorld(ev.clientX, ev.clientY);
      const nw = axis === "s" ? orig.w : Math.max(72, orig.w + (cur.x - startWorld.x));
      const nh = axis === "e" ? orig.h : Math.max(44, orig.h + (cur.y - startWorld.y));
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        commitCode((prev) => upsertNodeSize(prev, nodeId, nw, nh), false);
      });
    };

    const onUp = () => {
      undoStackRef.current.push(beforeSource);
      redoStackRef.current = [];
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Quick-Connect drag from 4 cardinal ports -> creates new edge in .glyph
  const startQuickConnect = (
    e: React.PointerEvent,
    fromId: string,
    portX: number,
    portY: number
  ) => {
    if (!result) return;
    e.preventDefault();
    e.stopPropagation();

    let hoverTarget: string | null = null;
    setConnectDraft({ fromId, x1: portX, y1: portY, x2: portX, y2: portY, hoverTargetId: null });

    const onMove = (ev: PointerEvent) => {
      const cur = clientToWorld(ev.clientX, ev.clientY);
      hoverTarget = null;
      for (const [id, b] of Object.entries(result.boxes)) {
        if (id === fromId) continue;
        if (cur.x >= b.x - 10 && cur.x <= b.x + b.w + 10 && cur.y >= b.y - 10 && cur.y <= b.y + b.h + 10) {
          hoverTarget = id;
          break;
        }
      }
      setConnectDraft({ fromId, x1: portX, y1: portY, x2: cur.x, y2: cur.y, hoverTargetId: hoverTarget });
    };

    const onUp = () => {
      if (hoverTarget) {
        commitCode((prev) => appendEdge(prev, fromId, hoverTarget!, "->"), true);
      }
      setConnectDraft(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Double-click any node to inline-rename its label
  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement | null)?.closest("[data-node-id]") as HTMLElement | null;
    if (!target || !result) return;
    const nodeId = target.getAttribute("data-node-id");
    if (!nodeId || !result.boxes[nodeId]) return;
    const box = result.boxes[nodeId];
    setRenameTarget({ id: nodeId, value: nodeId, x: box.x + box.w / 2, y: box.y + box.h / 2 });
  };

  const handleImportFile = useCallback(
    async (file: File) => {
      const txt = await file.text();
      try {
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".mdj")) {
          const glyph = importStarUmlMdj(txt);
          commitCode(glyph);
          setImportNotice(`Imported StarUML model: ${file.name}`);
          setTimeout(() => setImportNotice(null), 3500);
        } else if (lower.endsWith(".sql")) {
          const glyph = importSqlDdlToGlyph(txt);
          commitCode(glyph);
          setImportNotice(`Imported SQL DDL: ${file.name}`);
          setTimeout(() => setImportNotice(null), 3500);
        } else if (lower.endsWith(".json")) {
          const glyph = importJsonToGlyph(txt, file.name.replace(/\.json$/i, ""));
          commitCode(glyph);
          setImportNotice(`Visualized JSON: ${file.name}`);
          setTimeout(() => setImportNotice(null), 3500);
        } else if (lower.endsWith(".svg")) {
          const embedded = extractEmbeddedGlyphSource(txt);
          if (embedded) {
            commitCode(embedded);
            setImportNotice(`Restored embedded .glyph from ${file.name}`);
            setTimeout(() => setImportNotice(null), 3500);
          }
        } else {
          commitCode(txt);
          setImportNotice(`Loaded ${file.name}`);
          setTimeout(() => setImportNotice(null), 3000);
        }
      } catch (err) {
        setImportNotice(`Import failed: ${(err as Error).message}`);
        setTimeout(() => setImportNotice(null), 4000);
      }
    },
    [commitCode]
  );

  // Drag-and-drop from Left UML Palette OR .mdj / .svg / .glyph file
  const handleCanvasDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const paletteId = e.dataTransfer.getData("application/x-glyph-item");
    if (paletteId) {
      const item = NOTATION_PALETTE.find((p) => p.id === paletteId);
      if (item) {
        const wPos = clientToWorld(e.clientX, e.clientY);
        handleInsertNotation(item, { x: Math.max(32, wPos.x - 60), y: Math.max(32, wPos.y - 30) });
      }
      return;
    }

    const file = e.dataTransfer.files?.[0];
    if (file) void handleImportFile(file);
  };

  const handleSelectTheme = (theme: ThemeConfig) => {
    setActiveTheme(theme);
    const knownId = CURATED_THEMES.some((t) => t.id === theme.id) ? theme.id : null;
    if (knownId) {
      commitCode((prev) => syncThemeDirective(prev, knownId), false);
    }
  };

  const handleSaveCustomTheme = (name: string) => {
    const id = `custom-${Date.now()}`;
    const saved: ThemeConfig = { ...activeTheme, id, name };
    const next = [...customThemes, saved];
    setCustomThemes(next);
    saveCustomThemes(next);
    setActiveTheme(saved);
  };

  const handleDeleteCustomTheme = (id: string) => {
    const next = customThemes.filter((t) => t.id !== id);
    setCustomThemes(next);
    saveCustomThemes(next);
    if (activeTheme.id === id) setActiveTheme(CURATED_THEMES[0]);
  };

  const patternClass =
    activeTheme.pattern === "solid"
      ? ""
      : activeTheme.pattern === "grid"
        ? activeTheme.isDark
          ? "pattern-grid-dark"
          : "pattern-grid-light"
        : activeTheme.isDark
          ? "pattern-dot-dark"
          : "pattern-dot-light";

  const activeSingleId = selectedIds.size === 1 ? Array.from(selectedIds)[0] : null;
  const activeOverlayId = activeSingleId ?? hoveredNodeId;
  const activeOverlayBox = activeOverlayId && result ? result.boxes[activeOverlayId] : null;
  const selectedBox = activeSingleId && result ? result.boxes[activeSingleId] : null;

  return (
    <div className="w-screen h-screen flex flex-col bg-[#090A0D] text-[#F4F4F5] overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mdj,.sql,.json,.glyph,.svg,.txt"
        className="hidden"
        aria-label="Import diagram file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportFile(f);
          e.target.value = "";
        }}
      />

      {/* Precision Monochrome Header (32px unified control height, zero truncation, zero decorative dots) */}
      <header className="h-12 shrink-0 px-3 bg-[#090A0D] border-b border-white/[0.08] flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <img src="./glyph.svg" alt="GlyphUML" className="w-6 h-6 rounded-md" />
            <span className="text-[13px] font-semibold tracking-[-0.015em] text-[#F4F4F5] whitespace-nowrap">
              GlyphUML
            </span>
          </div>

          <span className="h-4 w-px bg-white/[0.08] shrink-0" aria-hidden="true" />

          {/* Segmented Control */}
          <div
            role="tablist"
            aria-label="Diagram templates"
            className="h-8 flex items-center p-0.5 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto"
          >
            {EXAMPLES.map((ex) => {
              const selected = ex.id === activeExample.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveId(ex.id);
                    setRoutingOverride(null);
                    setSelectedIds(new Set());
                    setRenameTarget(null);
                    resetCamera();
                    undoStackRef.current = [];
                    redoStackRef.current = [];
                    const m = (sources[ex.id] ?? ex.code).match(/^\s*theme\s+(\S+)/m);
                    if (m) setActiveTheme(resolveThemeById(m[1], customThemes));
                  }}
                  className={`h-7 px-2.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors duration-100 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-[#10B981] ${
                    selected
                      ? "bg-[#F4F4F5] text-[#090A0D] shadow-sm"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  }`}
                >
                  <span>{ex.name}</span>
                  {selected && result && (
                    <span className="text-[10px] font-mono tabular-nums opacity-70">
                      {result.nodeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Unified 32px Canvas & Export Toolbar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="h-8 flex items-center rounded-lg bg-[#111318] border border-white/[0.08] p-0.5">
            <button
              type="button"
              title="Import StarUML (.mdj), SQL DDL (.sql), JSON (.json), or Glyph (.glyph)"
              onClick={() => fileInputRef.current?.click()}
              className="h-7 px-2.5 rounded-md text-[12px] text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.07] whitespace-nowrap flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
              <span className="hidden 2xl:inline">Import</span>
            </button>

            <span className="h-4 w-px bg-white/[0.08] mx-0.5" aria-hidden="true" />

            <div className="relative">
              <button
                type="button"
                aria-expanded={sqlMenuOpen}
                aria-haspopup="dialog"
                title="Database SQL Builder (Import SQL / Export PostgreSQL, MySQL, SQLite, Prisma)"
                onClick={() => {
                  setSqlMenuOpen((v) => !v);
                  setThemeMenuOpen(false);
                  setExportMenuOpen(false);
                }}
                className="h-7 px-2.5 rounded-md text-[12px] text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.07] whitespace-nowrap flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
              >
                <Database className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
                <span>SQL</span>
              </button>

              <SqlBuilderPopover
                open={sqlMenuOpen}
                onClose={() => setSqlMenuOpen(false)}
                glyphSource={code}
                onApplyGlyph={(glyph, notice) => {
                  commitCode(glyph);
                  setImportNotice(notice);
                  setTimeout(() => setImportNotice(null), 3500);
                }}
              />
            </div>

            <span className="h-4 w-px bg-white/[0.08] mx-0.5" aria-hidden="true" />

            <button
              type="button"
              title="Toggle orthogonal vs curved routing"
              onClick={() => setRoutingOverride(activeRouting === "ortho" ? "curved" : "ortho")}
              className="h-7 px-2.5 rounded-md text-[12px] text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.07] whitespace-nowrap flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
            >
              <Spline className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
              <span>{activeRouting === "ortho" ? "Ortho" : "Curved"}</span>
            </button>

            <span className="h-4 w-px bg-white/[0.08] mx-0.5" aria-hidden="true" />

            <button
              type="button"
              title="Reset manual coordinates to auto-layout"
              onClick={() => commitCode((prev) => stripAllManualPositions(prev))}
              className="h-7 px-2.5 rounded-md text-[12px] text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.07] whitespace-nowrap flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
              <span className="hidden xl:inline">Auto-layout</span>
            </button>

            <span className="h-4 w-px bg-white/[0.08] mx-0.5" aria-hidden="true" />

            <div className="relative">
              <button
                type="button"
                aria-expanded={themeMenuOpen}
                aria-haspopup="dialog"
                onClick={() => {
                  setThemeMenuOpen((v) => !v);
                  setExportMenuOpen(false);
                }}
                className="h-7 px-2.5 rounded-md text-[12px] text-[#F4F4F5] hover:bg-white/[0.07] whitespace-nowrap flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
              >
                <Palette className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
                <span>{activeTheme.name}</span>
                <ChevronDown className="w-3 h-3 text-[#A1A1AA]" strokeWidth={1.6} />
              </button>

              <ThemeStudioPopover
                open={themeMenuOpen}
                onClose={() => setThemeMenuOpen(false)}
                activeTheme={activeTheme}
                customThemes={customThemes}
                onSelectTheme={handleSelectTheme}
                onUpdateLiveTheme={(patch) =>
                  setActiveTheme((prev) => ({ ...prev, ...patch }))
                }
                onSaveCustomTheme={handleSaveCustomTheme}
                onDeleteCustomTheme={handleDeleteCustomTheme}
                onResetCurrentTheme={() =>
                  setActiveTheme(resolveThemeById(activeTheme.id, customThemes))
                }
              />
            </div>
          </div>

          <button
            type="button"
            aria-pressed={codeOpen}
            onClick={() => setCodeOpen((v) => !v)}
            className={`h-8 px-2.5 rounded-lg border text-[12px] font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981] ${
              codeOpen
                ? "bg-white/[0.11] border-white/[0.18] text-[#F4F4F5]"
                : "bg-[#111318] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Code</span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={!result}
              aria-expanded={exportMenuOpen}
              aria-haspopup="dialog"
              onClick={() => {
                setExportMenuOpen((v) => !v);
                setThemeMenuOpen(false);
              }}
              className="h-8 px-3 rounded-lg bg-[#F4F4F5] hover:bg-white disabled:opacity-40 text-[#090A0D] text-[12px] font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Export</span>
            </button>

            {result && (
              <ExportPopover
                open={exportMenuOpen}
                onClose={() => setExportMenuOpen(false)}
                rawSvg={result.svg}
                baseW={result.width}
                baseH={result.height}
                baseFilename={activeExample.filename}
                paperBg={activeTheme.paperBg}
                glyphSource={code}
              />
            )}
          </div>
        </div>
      </header>

      {/* Workspace: Floating Categorized Rail + Infinite Camera Canvas + Right DSL Editor */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        <section
          ref={canvasRef}
          data-testid="infinite-canvas"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleCanvasDrop}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={(e) => {
            const target = (e.target as HTMLElement | null)?.closest("[data-node-id]");
            setHoveredNodeId(target ? target.getAttribute("data-node-id") : null);
          }}
          className={`flex-1 min-w-0 h-full relative overflow-hidden overscroll-contain flex items-center justify-center ${patternClass} ${
            isPanning ? "cursor-grabbing" : spacePressed ? "cursor-grab" : ""
          }`}
          style={{
            backgroundColor: activeTheme.canvasBg,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
        >
          <NotationRail onInsert={(item) => handleInsertNotation(item)} />

          {result && (
            <div
              ref={stageRef}
              data-testid="glyph-stage"
              onPointerDown={handleStagePointerDown}
              onDoubleClick={handleStageDoubleClick}
              className="relative shrink-0 rounded-lg shadow-[0_18px_50px_rgba(0,0,0,0.28)] ring-1 ring-black/15 origin-center will-change-transform"
              style={{
                width: `${result.width}px`,
                height: `${result.height}px`,
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }}
            >
              <div
                className="w-full h-full"
                dangerouslySetInnerHTML={{
                  __html: result.svg.replace(
                    /<svg /,
                    `<svg style="width:100%;height:100%;display:block;" `
                  ),
                }}
              />

              {/* Interactive Overlay Layer: Smart Guides, Resize Handles, Quick-Connect Ports, Marquee */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
                viewBox={`0 0 ${result.width} ${result.height}`}
              >
                {/* Smart Alignment Guides (Mint #10B981) */}
                {guides.map((g, i) =>
                  g.orientation === "v" ? (
                    <line
                      key={i}
                      x1={g.pos}
                      y1={0}
                      x2={g.pos}
                      y2={result.height}
                      stroke="#10B981"
                      strokeWidth={1 / zoom}
                      strokeDasharray="4 3"
                    />
                  ) : (
                    <line
                      key={i}
                      x1={0}
                      y1={g.pos}
                      x2={result.width}
                      y2={g.pos}
                      stroke="#10B981"
                      strokeWidth={1 / zoom}
                      strokeDasharray="4 3"
                    />
                  )
                )}

                {/* 4 Cardinal Quick-Connect Ports on Hovered or Selected Node */}
                {activeOverlayBox && activeOverlayId && (
                  <g className="pointer-events-auto" data-overlay-handle="ports">
                    {[
                      { x: activeOverlayBox.x + activeOverlayBox.w / 2, y: activeOverlayBox.y - 2 },
                      { x: activeOverlayBox.x + activeOverlayBox.w + 2, y: activeOverlayBox.y + activeOverlayBox.h / 2 },
                      { x: activeOverlayBox.x + activeOverlayBox.w / 2, y: activeOverlayBox.y + activeOverlayBox.h + 2 },
                      { x: activeOverlayBox.x - 2, y: activeOverlayBox.y + activeOverlayBox.h / 2 },
                    ].map((pt, idx) => (
                      <circle
                        key={idx}
                        cx={pt.x}
                        cy={pt.y}
                        r={4.5}
                        fill="#10B981"
                        stroke="#090A0D"
                        strokeWidth={1.4}
                        className="cursor-crosshair"
                        onPointerDown={(e) => startQuickConnect(e, activeOverlayId, pt.x, pt.y)}
                      />
                    ))}
                  </g>
                )}

                {/* Resize Handles (E, S, SE) on Selected Node */}
                {selectedBox && activeSingleId && (
                  <g className="pointer-events-auto" data-overlay-handle="resize">
                    <rect
                      x={selectedBox.x}
                      y={selectedBox.y}
                      width={selectedBox.w}
                      height={selectedBox.h}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth={1.2 / zoom}
                      strokeDasharray="3 2"
                      className="pointer-events-none"
                    />
                    {/* East handle */}
                    <rect
                      data-testid="resize-handle-e"
                      x={selectedBox.x + selectedBox.w - 4}
                      y={selectedBox.y + selectedBox.h / 2 - 10}
                      width={8}
                      height={20}
                      rx={2}
                      fill="#F4F4F5"
                      stroke="#10B981"
                      strokeWidth={1.4}
                      className="cursor-ew-resize"
                      onPointerDown={(e) => startResize(e, activeSingleId, "e")}
                    />
                    {/* South handle */}
                    <rect
                      data-testid="resize-handle-s"
                      x={selectedBox.x + selectedBox.w / 2 - 10}
                      y={selectedBox.y + selectedBox.h - 4}
                      width={20}
                      height={8}
                      rx={2}
                      fill="#F4F4F5"
                      stroke="#10B981"
                      strokeWidth={1.4}
                      className="cursor-ns-resize"
                      onPointerDown={(e) => startResize(e, activeSingleId, "s")}
                    />
                    {/* South-East corner handle */}
                    <rect
                      data-testid="resize-handle-se"
                      x={selectedBox.x + selectedBox.w - 5}
                      y={selectedBox.y + selectedBox.h - 5}
                      width={10}
                      height={10}
                      rx={2}
                      fill="#10B981"
                      stroke="#090A0D"
                      strokeWidth={1.4}
                      className="cursor-nwse-resize"
                      onPointerDown={(e) => startResize(e, activeSingleId, "se")}
                    />
                  </g>
                )}

                {/* Live Quick-Connect Rubber Band */}
                {connectDraft && (
                  <g>
                    <line
                      x1={connectDraft.x1}
                      y1={connectDraft.y1}
                      x2={connectDraft.x2}
                      y2={connectDraft.y2}
                      stroke="#10B981"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                    />
                    <circle cx={connectDraft.x2} cy={connectDraft.y2} r={4} fill="#10B981" />
                  </g>
                )}

                {/* Marquee Selection Box */}
                {marquee && (
                  <rect
                    x={Math.min(marquee.x1, marquee.x2)}
                    y={Math.min(marquee.y1, marquee.y2)}
                    width={Math.abs(marquee.x2 - marquee.x1)}
                    height={Math.abs(marquee.y2 - marquee.y1)}
                    fill="rgba(16,185,129,0.12)"
                    stroke="#10B981"
                    strokeWidth={1.2 / zoom}
                  />
                )}
              </svg>

              {/* Inline Rename Popover on Double-Click */}
              {renameTarget && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitCode((prev) => renameNodeLabel(prev, renameTarget.id, renameTarget.value));
                    setRenameTarget(null);
                  }}
                  className="absolute z-40 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${renameTarget.x}px`, top: `${renameTarget.y}px` }}
                >
                  <input
                    autoFocus
                    aria-label="Rename element"
                    value={renameTarget.value}
                    onChange={(e) =>
                      setRenameTarget((prev) => (prev ? { ...prev, value: e.target.value } : null))
                    }
                    onBlur={() => setRenameTarget(null)}
                    className="h-7 px-2 rounded-md bg-[#111318] border border-[#10B981] text-[12px] font-mono text-[#F4F4F5] shadow-xl outline-none"
                  />
                </form>
              )}
            </div>
          )}

          {/* Bottom-Left: Standalone Clean Minimap (zero permanent hint clutter) */}
          <div className="fixed bottom-10 left-[94px] z-30 flex flex-col items-start gap-2">
            {importNotice && (
              <div
                role="status"
                className="px-3 h-7 rounded-lg bg-[#111318]/95 backdrop-blur-md border border-white/[0.12] text-[11px] font-mono text-[#F4F4F5] shadow-xl flex items-center"
              >
                {importNotice}
              </div>
            )}
            {result && (
              <Minimap
                open={minimapOpen}
                onToggle={() => setMinimapOpen((v) => !v)}
                boxes={result.boxes}
                docWidth={result.width}
                docHeight={result.height}
                selectedIds={selectedIds}
                panX={pan.x}
                panY={pan.y}
                zoom={zoom}
                viewportW={canvasRef.current?.clientWidth ?? 900}
                viewportH={canvasRef.current?.clientHeight ?? 600}
                onJumpTo={(wx, wy) => {
                  setPan({
                    x: (result.width / 2 - wx) * zoom,
                    y: (result.height / 2 - wy) * zoom,
                  });
                }}
              />
            )}
          </div>

          {/* Bottom-Right: Compact Shortcuts Popover + Zoom Pill */}
          <div
            className="fixed bottom-10 z-30 flex items-center gap-2"
            style={{ right: codeOpen ? "426px" : "20px" }}
          >
            <div className="relative">
              <button
                type="button"
                aria-label="Keyboard and mouse shortcuts"
                aria-expanded={shortcutsOpen}
                onClick={() => setShortcutsOpen((v) => !v)}
                className="h-9 w-9 rounded-lg bg-[#111318]/94 backdrop-blur-md border border-white/[0.1] text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-white/[0.2] shadow-xl flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
              >
                <HelpCircle className="w-4 h-4" strokeWidth={1.6} />
              </button>

              {shortcutsOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShortcutsOpen(false)} />
                  <div
                    role="dialog"
                    aria-label="Shortcuts"
                    data-testid="shortcuts-popover"
                    className="absolute bottom-11 right-0 z-50 w-[280px] p-3 rounded-xl bg-[#111318]/96 backdrop-blur-xl border border-white/[0.12] shadow-2xl text-[11.5px] text-[#D4D4D8] space-y-2"
                  >
                    <div className="font-semibold text-[#F4F4F5] pb-1 border-b border-white/[0.08]">
                      Canvas & Mouse Shortcuts
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#A1A1AA]">Pan 360°</span>
                      <kbd className="font-mono text-[10.5px] text-[#F4F4F5]">Middle-click / Space+Drag</kbd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#A1A1AA]">Horizontal pan</span>
                      <kbd className="font-mono text-[10.5px] text-[#F4F4F5]">Tilt-wheel / Shift+Wheel</kbd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#A1A1AA]">Zoom to cursor</span>
                      <kbd className="font-mono text-[10.5px] text-[#F4F4F5]">Ctrl + Wheel</kbd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#A1A1AA]">Undo / Redo</span>
                      <kbd className="font-mono text-[10.5px] text-[#F4F4F5]">Mouse4 / Mouse5 / Ctrl+Z</kbd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#A1A1AA]">Disable snap</span>
                      <kbd className="font-mono text-[10.5px] text-[#F4F4F5]">Hold Alt while dragging</kbd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#A1A1AA]">Reset camera</span>
                      <kbd className="font-mono text-[10.5px] text-[#F4F4F5]">Ctrl + 0</kbd>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318]/94 backdrop-blur-md border border-white/[0.1] shadow-xl">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.1, Number((z - 0.15).toFixed(2))))}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#10B981]"
              >
                <Minus className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <span className="px-2 text-[11px] font-mono tabular-nums text-[#F4F4F5]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#10B981]"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                aria-label="Reset camera"
                onClick={resetCamera}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#10B981]"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </section>

        {codeOpen && (
          <CodeDrawer
            filename={activeExample.filename}
            code={code}
            mode={result?.mode ?? null}
            elapsedMs={result?.elapsedMs ?? null}
            error={error}
            onChange={(val) => commitCode(val)}
          />
        )}
      </main>

      <footer
        data-testid="status-bar"
        className="h-7 shrink-0 px-3 bg-[#090A0D] border-t border-white/[0.08] flex items-center justify-between text-[11px] font-mono tabular-nums text-[#A1A1AA] select-none"
      >
        <div className="flex items-center gap-3">
          {error ? (
            <span className="text-[#FCA5A5]">Diagnostic on L{error.line} (showing last valid)</span>
          ) : result ? (
            <>
              <span className="text-[#F4F4F5] font-medium">Ready</span>
              <span>{result.nodeCount} elements</span>
              <span>{result.edgeCount} relations</span>
              <span>{result.elapsedMs.toFixed(2)} ms</span>
              {semanticWarnings.length > 0 && (
                <span className="text-amber-300" title={semanticWarnings.map((w) => `L${w.line}: ${w.message}`).join("\n")}>
                  {semanticWarnings.length} schema warning{semanticWarnings.length > 1 ? "s" : ""}
                </span>
              )}
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <span>UML 2.5 · StarUML .mdj</span>
          <span className="text-[#D4D4D8]">Local only</span>
        </div>
      </footer>
    </div>
  );
}
