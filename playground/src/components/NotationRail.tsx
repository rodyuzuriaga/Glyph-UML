import { useState } from "react";
import type React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

export type PaletteCategory = "structural" | "behavioral" | "data" | "architecture";

export interface PaletteItem {
  id: string;
  label: string;
  category: PaletteCategory;
  shortcut?: string;
  snippet: (n: number, pos?: { x: number; y: number }) => string;
  icon: React.ReactNode;
}

const posSuffix = (pos?: { x: number; y: number }) =>
  pos ? ` [at="${Math.round(pos.x)},${Math.round(pos.y)}"]` : "";

export const NOTATION_PALETTE: PaletteItem[] = [
  // UML Structural
  {
    id: "class",
    label: "Class",
    category: "structural",
    shortcut: "7",
    snippet: (n, pos) =>
      `class Entity${n}${posSuffix(pos)} {\n  +id: UUID [pk]\n  +name: String\n  +save(): void\n}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="4" y="4" width="16" height="16" rx="1.5" />
        <line x1="4" y1="9.5" x2="20" y2="9.5" />
        <line x1="4" y1="15" x2="20" y2="15" />
      </svg>
    ),
  },
  {
    id: "package",
    label: "Package",
    category: "structural",
    shortcut: "5",
    snippet: (n, pos) => `package pkg_${n}: "Package_${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3.5 8 V5.5 H10.5 L12 8 Z" />
        <rect x="3.5" y="8" width="17" height="11" rx="1" />
      </svg>
    ),
  },
  {
    id: "component",
    label: "Component",
    category: "structural",
    snippet: (n, pos) => `component comp_${n}: "Service_${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="6" y="4.5" width="14" height="15" rx="1.5" />
        <rect x="3.5" y="7.5" width="5" height="3" />
        <rect x="3.5" y="13.5" width="5" height="3" />
      </svg>
    ),
  },
  {
    id: "note",
    label: "Note",
    category: "structural",
    snippet: (n, pos) => `note note_${n}: "Annotation ${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M5 4 H15 L19 8 V20 H5 Z" />
        <path d="M15 4 V8 H19" />
      </svg>
    ),
  },

  // UML Behavioral
  {
    id: "actor",
    label: "Actor",
    category: "behavioral",
    shortcut: "1",
    snippet: (n, pos) => `actor actor_${n}: "Actor ${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="5.5" r="2.5" />
        <line x1="12" y1="8" x2="12" y2="15" />
        <line x1="7" y1="11" x2="17" y2="11" />
        <line x1="12" y1="15" x2="8" y2="21" />
        <line x1="12" y1="15" x2="16" y2="21" />
      </svg>
    ),
  },
  {
    id: "boundary",
    label: "Boundary",
    category: "behavioral",
    shortcut: "2",
    snippet: (n, pos) => `boundary ui_${n}: "Interfaz_${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <line x1="4" y1="6" x2="4" y2="18" />
        <line x1="4" y1="12" x2="9" y2="12" />
        <circle cx="15" cy="12" r="5.5" />
      </svg>
    ),
  },
  {
    id: "control",
    label: "Control",
    category: "behavioral",
    shortcut: "3",
    snippet: (n, pos) => `control ctrl_${n}: "C_Control_${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="13" r="6" />
        <path d="M14.5 4.5 L11.5 7 L14.5 9.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: "entity",
    label: "Entity",
    category: "behavioral",
    shortcut: "4",
    snippet: (n, pos) => `entity ent_${n}: "ES_Entity_${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="11" r="6" />
        <line x1="5" y1="17.5" x2="19" y2="17.5" />
      </svg>
    ),
  },
  {
    id: "usecase",
    label: "Use Case",
    category: "behavioral",
    shortcut: "6",
    snippet: (n, pos) => `usecase uc_${n}: "CUB-Case ${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <ellipse cx="12" cy="12" rx="8.5" ry="5.5" />
      </svg>
    ),
  },
  {
    id: "state",
    label: "State",
    category: "behavioral",
    snippet: (n, pos) => `state st_${n}: "State_${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="4" y="6" width="16" height="12" rx="5" />
        <line x1="4" y1="11" x2="20" y2="11" />
      </svg>
    ),
  },

  // ERD / Data
  {
    id: "table",
    label: "ERD Table",
    category: "data",
    snippet: (n, pos) =>
      `table Table${n}${posSuffix(pos)} {\n  id: bigint [pk]\n  created_at: timestamp\n}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="4" y="4.5" width="16" height="15" rx="1.5" />
        <line x1="4" y1="9.5" x2="20" y2="9.5" />
        <line x1="10" y1="9.5" x2="10" y2="19.5" />
      </svg>
    ),
  },
  {
    id: "database",
    label: "Database",
    category: "data",
    snippet: (n, pos) => `db_${n}: "Database ${n}" [shape=cylinder${pos ? `, at="${Math.round(pos.x)},${Math.round(pos.y)}"` : ""}]`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <ellipse cx="12" cy="6.5" rx="7" ry="2.8" />
        <path d="M5 6.5 V17.5 C5 19.1 8.1 20.3 12 20.3 C15.9 20.3 19 19.1 19 17.5 V6.5" />
      </svg>
    ),
  },

  // C4 / Architecture
  {
    id: "node",
    label: "Deploy Node",
    category: "architecture",
    snippet: (n, pos) => `node host_${n}: "Cluster_${n}"${posSuffix(pos)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 9 L8 5 H20 V16 L16 20 H4 Z" />
        <path d="M4 9 H16 V20 M16 9 L20 5" />
      </svg>
    ),
  },
  {
    id: "decision",
    label: "Gateway",
    category: "architecture",
    snippet: (n, pos) => `gw_${n}: "Decision ${n}" [shape=diamond${pos ? `, at="${Math.round(pos.x)},${Math.round(pos.y)}"` : ""}]`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <polygon points="12,4 20,12 12,20 4,12" />
      </svg>
    ),
  },
];

const CATEGORIES: Array<{ id: PaletteCategory; label: string }> = [
  { id: "behavioral", label: "UML" },
  { id: "structural", label: "Struct" },
  { id: "data", label: "ERD" },
  { id: "architecture", label: "C4" },
];

interface NotationRailProps {
  onInsert: (item: PaletteItem) => void;
}

export function NotationRail({ onInsert }: NotationRailProps) {
  const [openGroups, setOpenGroups] = useState<Record<PaletteCategory, boolean>>({
    behavioral: true,
    structural: true,
    data: false,
    architecture: false,
  });

  const toggleGroup = (id: PaletteCategory) =>
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <aside
      aria-label="UML 2.5 notation palette"
      className="absolute left-3 top-3 bottom-14 z-30 w-[72px] p-1.5 rounded-xl bg-[#111318]/94 backdrop-blur-xl border border-white/[0.1] shadow-2xl flex flex-col gap-2 overflow-y-auto overscroll-contain select-none"
    >
      {CATEGORIES.map((cat) => {
        const isOpen = openGroups[cat.id];
        const items = NOTATION_PALETTE.filter((i) => i.category === cat.id);
        return (
          <div key={cat.id} className="flex flex-col gap-1">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggleGroup(cat.id)}
              className="w-full h-6 px-1.5 rounded-md flex items-center justify-between text-[9.5px] font-mono font-semibold uppercase tracking-wider text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
            >
              <span>{cat.label}</span>
              {isOpen ? (
                <ChevronDown className="w-3 h-3 text-[#A1A1AA]" strokeWidth={1.6} />
              ) : (
                <ChevronRight className="w-3 h-3 text-[#A1A1AA]" strokeWidth={1.6} />
              )}
            </button>
            {isOpen &&
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-glyph-item", item.id);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => onInsert(item)}
                  title={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ""} - Click or drag onto canvas`}
                  className="group relative w-full py-1.5 px-1 rounded-lg text-[#D4D4D8] hover:text-[#FFFFFF] hover:bg-white/[0.08] active:bg-white/[0.12] flex flex-col items-center gap-1 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
                >
                  {item.icon}
                  <span className="text-[9.5px] leading-none font-medium tracking-tight truncate max-w-[58px]">
                    {item.label}
                  </span>
                </button>
              ))}
          </div>
        );
      })}
    </aside>
  );
}
