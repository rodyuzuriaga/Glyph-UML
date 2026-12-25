import { useState } from "react";
import { Check, Palette, RotateCcw, Save, Trash2 } from "lucide-react";
import {
  computeContrastRatio,
  CURATED_THEMES,
  type CanvasPattern,
  type ThemeConfig,
} from "../compiler/themes";

interface ThemeStudioPopoverProps {
  open: boolean;
  onClose: () => void;
  activeTheme: ThemeConfig;
  customThemes: ThemeConfig[];
  onSelectTheme: (theme: ThemeConfig) => void;
  onUpdateLiveTheme: (patch: Partial<ThemeConfig>) => void;
  onSaveCustomTheme: (name: string) => void;
  onDeleteCustomTheme: (id: string) => void;
  onResetCurrentTheme: () => void;
}

const PATTERNS: Array<{ id: CanvasPattern; label: string }> = [
  { id: "dot", label: "Dot-grid" },
  { id: "grid", label: "Grid" },
  { id: "solid", label: "Solid" },
];

export function ThemeStudioPopover({
  open,
  onClose,
  activeTheme,
  customThemes,
  onSelectTheme,
  onUpdateLiveTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onResetCurrentTheme,
}: ThemeStudioPopoverProps) {
  const [tab, setTab] = useState<"presets" | "customize">("presets");
  const [customName, setCustomName] = useState("");

  if (!open) return null;

  const textContrast = computeContrastRatio(activeTheme.text, activeTheme.cardBg);
  const headerContrast = computeContrastRatio(activeTheme.headerText, activeTheme.headerBg);
  const minContrast = Math.min(textContrast, headerContrast);
  const wcagPass = minContrast >= 4.5;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        role="dialog"
        aria-label="Theme Studio"
        data-testid="theme-studio-popover"
        className="absolute right-0 mt-2 w-[360px] rounded-xl bg-[#111318]/95 backdrop-blur-xl border border-white/[0.1] shadow-2xl z-50 text-[#F4F4F5] overflow-hidden"
      >
        <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[12px] font-medium">
            <Palette className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
            Theme Studio
          </span>
          <div className="flex rounded-lg bg-[#090A0D] p-0.5 border border-white/[0.08] text-[11px]">
            <button
              type="button"
              onClick={() => setTab("presets")}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                tab === "presets"
                  ? "bg-white/[0.12] text-[#F4F4F5]"
                  : "text-[#71717A] hover:text-[#D4D4D8]"
              }`}
            >
              Presets
            </button>
            <button
              type="button"
              onClick={() => setTab("customize")}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                tab === "customize"
                  ? "bg-[#10B981]/20 text-[#34D399]"
                  : "text-[#71717A] hover:text-[#D4D4D8]"
              }`}
            >
              Customize
            </button>
          </div>
        </div>

        {tab === "presets" ? (
          <div className="p-3 space-y-2 max-h-[380px] overflow-y-auto">
            {CURATED_THEMES.map((t) => {
              const selected = activeTheme.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTheme(t)}
                  className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between gap-3 transition-colors ${
                    selected
                      ? "bg-[#10B981]/10 border-[#10B981]/45"
                      : "bg-[#090A0D] border-white/[0.07] hover:border-white/[0.16]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-md border border-white/15 shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: t.paperBg }}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-sm"
                        style={{ backgroundColor: t.accent }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#F4F4F5] truncate">
                        {t.name}
                      </div>
                      <div className="text-[10.5px] text-[#A1A1AA] truncate">
                        {t.description}
                      </div>
                    </div>
                  </div>
                  {selected && <Check className="w-4 h-4 text-[#10B981] shrink-0" />}
                </button>
              );
            })}

            {customThemes.length > 0 && (
              <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
                <div className="text-[11px] text-[#71717A] px-1">Saved custom themes</div>
                {customThemes.map((ct) => (
                  <div
                    key={ct.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#090A0D] border border-white/[0.07]"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTheme(ct)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <span
                        className="w-4 h-4 rounded border border-white/20 shrink-0"
                        style={{ backgroundColor: ct.paperBg }}
                      />
                      <span className="text-[12px] text-[#F4F4F5] truncate">{ct.name}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${ct.name}`}
                      onClick={() => onDeleteCustomTheme(ct.id)}
                      className="p-1 text-[#71717A] hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="p-3.5 space-y-3 max-h-[400px] overflow-y-auto text-[11.5px]">
            {/* WCAG Live Contrast Meter */}
            <div
              data-testid="wcag-meter"
              className={`px-2.5 py-2 rounded-lg border flex items-center justify-between font-mono text-[11px] ${
                wcagPass
                  ? "bg-[#10B981]/10 border-[#10B981]/30 text-[#34D399]"
                  : "bg-[#7F1D1D]/25 border-[#EF4444]/40 text-[#FCA5A5]"
              }`}
            >
              <span>WCAG AA Contrast</span>
              <span>
                {minContrast.toFixed(1)}:1 {wcagPass ? "Pass" : "Low"}
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-[#A1A1AA] font-medium">Canvas</div>
              <div className="grid grid-cols-2 gap-2">
                <ColorField
                  label="Paper"
                  value={activeTheme.paperBg}
                  onChange={(v) => onUpdateLiveTheme({ paperBg: v })}
                />
                <ColorField
                  label="Backdrop"
                  value={activeTheme.canvasBg}
                  onChange={(v) => onUpdateLiveTheme({ canvasBg: v })}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#71717A]">Pattern</span>
                <div className="flex rounded-md bg-[#090A0D] p-0.5 border border-white/[0.08]">
                  {PATTERNS.map((pat) => (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => onUpdateLiveTheme({ pattern: pat.id })}
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        activeTheme.pattern === pat.id
                          ? "bg-white/[0.12] text-[#F4F4F5]"
                          : "text-[#71717A]"
                      }`}
                    >
                      {pat.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <div className="text-[#A1A1AA] font-medium">Classes and boxes</div>
              <div className="grid grid-cols-2 gap-2">
                <ColorField
                  label="Card fill"
                  value={activeTheme.cardBg}
                  onChange={(v) => onUpdateLiveTheme({ cardBg: v })}
                />
                <ColorField
                  label="Header"
                  value={activeTheme.headerBg}
                  onChange={(v) => onUpdateLiveTheme({ headerBg: v })}
                />
                <ColorField
                  label="Border"
                  value={activeTheme.border}
                  onChange={(v) => onUpdateLiveTheme({ border: v })}
                />
                <ColorField
                  label="Text"
                  value={activeTheme.text}
                  onChange={(v) => onUpdateLiveTheme({ text: v })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1">
                  <div className="flex justify-between text-[10.5px] text-[#71717A] font-mono">
                    <span>Stroke</span>
                    <span>{activeTheme.borderWidth.toFixed(1)}px</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="2.5"
                    step="0.1"
                    value={activeTheme.borderWidth}
                    onChange={(e) =>
                      onUpdateLiveTheme({ borderWidth: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#10B981]"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between text-[10.5px] text-[#71717A] font-mono">
                    <span>Radius</span>
                    <span>{activeTheme.borderRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="12"
                    step="1"
                    value={activeTheme.borderRadius}
                    onChange={(e) =>
                      onUpdateLiveTheme({ borderRadius: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-[#10B981]"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <div className="text-[#A1A1AA] font-medium">Connectors and badges</div>
              <div className="grid grid-cols-3 gap-2">
                <ColorField
                  label="Edges"
                  value={activeTheme.edge}
                  onChange={(v) => onUpdateLiveTheme({ edge: v })}
                />
                <ColorField
                  label="[PK]"
                  value={activeTheme.pkText}
                  onChange={(v) => onUpdateLiveTheme({ pkText: v })}
                />
                <ColorField
                  label="[FK]"
                  value={activeTheme.fkText}
                  onChange={(v) => onUpdateLiveTheme({ fkText: v })}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.08] flex items-center gap-1.5">
              <input
                type="text"
                aria-label="Custom theme name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Save preset name..."
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#090A0D] border border-white/[0.08] text-[12px] text-[#F4F4F5] outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                disabled={!customName.trim()}
                onClick={() => {
                  onSaveCustomTheme(customName.trim());
                  setCustomName("");
                }}
                className="h-8 px-2.5 rounded-lg bg-[#F4F4F5] hover:bg-white disabled:opacity-40 text-[#090A0D] text-[11.5px] font-semibold flex items-center gap-1"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
              <button
                type="button"
                aria-label="Reset theme"
                onClick={onResetCurrentTheme}
                className="h-8 w-8 rounded-lg bg-[#090A0D] border border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center justify-center"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#111318";
  return (
    <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#090A0D] border border-white/[0.07] cursor-pointer">
      <span className="text-[11px] text-[#A1A1AA] truncate">{label}</span>
      <input
        type="color"
        aria-label={label}
        value={safeHex}
        onChange={(e) => onChange(e.target.value)}
        className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
      />
    </label>
  );
}
