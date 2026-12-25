export type ThemeId =
  | "academic"
  | "obsidian"
  | "swiss"
  | "blueprint"
  | "nord"
  | "sand";

export type CanvasPattern = "dot" | "grid" | "solid";

export interface ThemeConfig {
  id: string;
  name: string;
  description: string;
  isDark: boolean;
  canvasBg: string;
  paperBg: string;
  pattern: CanvasPattern;
  cardBg: string;
  headerBg: string;
  headerText: string;
  border: string;
  borderWidth: number;
  borderRadius: number;
  edge: string;
  text: string;
  textMuted: string;
  accent: string;
  pkBg: string;
  pkText: string;
  fkBg: string;
  fkText: string;
  groupBg: string;
}

export const CURATED_THEMES: ThemeConfig[] = [
  {
    id: "academic",
    name: "Academic Monograph",
    description: "Editorial ivory paper with graphite ink and deep teal accents",
    isDark: false,
    canvasBg: "#EFECE4",
    paperBg: "#FAF9F6",
    pattern: "dot",
    cardBg: "#FFFFFF",
    headerBg: "#F1F5F4",
    headerText: "#0F172A",
    border: "#1E293B",
    borderWidth: 1.35,
    borderRadius: 4,
    edge: "#334155",
    text: "#1E293B",
    textMuted: "#475569",
    accent: "#0F766E",
    pkBg: "#FEF3C7",
    pkText: "#92400E",
    fkBg: "#CCFBF1",
    fkText: "#115E59",
    groupBg: "rgba(15, 118, 110, 0.035)",
  },
  {
    id: "obsidian",
    name: "Obsidian Mint",
    description: "Deep obsidian surfaces with surgical mint and turquoise accents",
    isDark: true,
    canvasBg: "#060709",
    paperBg: "#090A0D",
    pattern: "dot",
    cardBg: "#111318",
    headerBg: "#161922",
    headerText: "#F4F4F5",
    border: "#2A2F3D",
    borderWidth: 1.3,
    borderRadius: 6,
    edge: "#94A3B8",
    text: "#F4F4F5",
    textMuted: "#94A3B8",
    accent: "#10B981",
    pkBg: "rgba(245, 158, 11, 0.16)",
    pkText: "#FBBF24",
    fkBg: "rgba(6, 182, 212, 0.16)",
    fkText: "#22D3EE",
    groupBg: "rgba(16, 185, 129, 0.04)",
  },
  {
    id: "swiss",
    name: "Swiss Corporate",
    description: "Crisp white grid with solid black headers and editorial crimson",
    isDark: false,
    canvasBg: "#E5E7EB",
    paperBg: "#FFFFFF",
    pattern: "grid",
    cardBg: "#FFFFFF",
    headerBg: "#0F172A",
    headerText: "#FFFFFF",
    border: "#0F172A",
    borderWidth: 1.5,
    borderRadius: 0,
    edge: "#0F172A",
    text: "#0F172A",
    textMuted: "#475569",
    accent: "#DC2626",
    pkBg: "#FEE2E2",
    pkText: "#991B1B",
    fkBg: "#F1F5F9",
    fkText: "#0F172A",
    groupBg: "rgba(15, 23, 42, 0.03)",
  },
  {
    id: "blueprint",
    name: "Architectural Blueprint",
    description: "Technical navy drafting sheet with crisp cyan linework",
    isDark: true,
    canvasBg: "#071221",
    paperBg: "#0B192C",
    pattern: "grid",
    cardBg: "#10233D",
    headerBg: "#163052",
    headerText: "#EFF6FF",
    border: "#38BDF8",
    borderWidth: 1.3,
    borderRadius: 3,
    edge: "#7DD3FC",
    text: "#EFF6FF",
    textMuted: "#93C5FD",
    accent: "#38BDF8",
    pkBg: "rgba(251, 191, 36, 0.18)",
    pkText: "#FDE68A",
    fkBg: "rgba(56, 189, 248, 0.2)",
    fkText: "#BAE6FD",
    groupBg: "rgba(56, 189, 248, 0.06)",
  },
  {
    id: "nord",
    name: "Nord Slate",
    description: "Scandinavian slate palette calibrated for high-glare projectors",
    isDark: true,
    canvasBg: "#1D212A",
    paperBg: "#242933",
    pattern: "dot",
    cardBg: "#2E3440",
    headerBg: "#3B4252",
    headerText: "#ECEFF4",
    border: "#4C566A",
    borderWidth: 1.35,
    borderRadius: 6,
    edge: "#88C0D0",
    text: "#ECEFF4",
    textMuted: "#D8DEE9",
    accent: "#88C0D0",
    pkBg: "rgba(235, 203, 139, 0.2)",
    pkText: "#EBCB8B",
    fkBg: "rgba(136, 192, 208, 0.2)",
    fkText: "#88C0D0",
    groupBg: "rgba(136, 192, 208, 0.05)",
  },
  {
    id: "sand",
    name: "Warm Sand & Charcoal",
    description: "Executive warm sand sheet with charcoal typography and amber accents",
    isDark: false,
    canvasBg: "#E7E2D7",
    paperBg: "#F5F2EB",
    pattern: "dot",
    cardBg: "#FDFBF7",
    headerBg: "#EAE4D7",
    headerText: "#292524",
    border: "#292524",
    borderWidth: 1.35,
    borderRadius: 4,
    edge: "#44403C",
    text: "#292524",
    textMuted: "#57534E",
    accent: "#B45309",
    pkBg: "#FEF3C7",
    pkText: "#92400E",
    fkBg: "#E7E5E4",
    fkText: "#292524",
    groupBg: "rgba(180, 83, 9, 0.04)",
  },
];

export function resolveThemeById(id: string, customThemes: ThemeConfig[] = []): ThemeConfig {
  const lower = id.toLowerCase();
  const aliasMap: Record<string, ThemeId> = {
    academic: "academic",
    ink: "academic",
    paper: "academic",
    vellum: "academic",
    light: "academic",
    obsidian: "obsidian",
    dark: "obsidian",
    drafting: "obsidian",
    swiss: "swiss",
    corporate: "swiss",
    blueprint: "blueprint",
    cobalt: "blueprint",
    nord: "nord",
    slate: "nord",
    sand: "sand",
    parchment: "sand",
    archival: "sand",
  };
  const mapped = aliasMap[lower];
  return (
    customThemes.find((t) => t.id.toLowerCase() === lower) ??
    CURATED_THEMES.find((t) => t.id === (mapped ?? lower)) ??
    CURATED_THEMES[0]
  );
}

const CUSTOM_THEMES_KEY = "glyphuml.customThemes.v1";

export function loadCustomThemes(): ThemeConfig[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_THEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ThemeConfig[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(themes: ThemeConfig[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(themes));
  } catch {
    // ignore storage quota errors
  }
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
