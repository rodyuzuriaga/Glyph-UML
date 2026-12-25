import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Minus,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import {
  executeExportPreset,
  prepareExportSvg,
  resolveExportDimensions,
  type ExportFormat,
  type ExportPresetRow,
  type ExportScalePreset,
} from "../compiler/exporter";

interface ExportPopoverProps {
  open: boolean;
  onClose: () => void;
  rawSvg: string;
  baseW: number;
  baseH: number;
  baseFilename: string;
  paperBg: string;
  glyphSource: string;
}

const SCALES: ExportScalePreset[] = [
  "0.5x",
  "0.75x",
  "1x",
  "1.5x",
  "2x",
  "3x",
  "4x",
  "1280w",
  "1920w",
];

const FORMATS: Array<{ id: ExportFormat; label: string }> = [
  { id: "svg", label: "SVG" },
  { id: "png", label: "PNG" },
  { id: "webp", label: "WEBP" },
  { id: "pdf", label: "PDF" },
];

const PADDINGS: Array<0 | 16 | 32 | 64> = [0, 16, 32, 64];

export function ExportPopover({
  open,
  onClose,
  rawSvg,
  baseW,
  baseH,
  baseFilename,
  paperBg,
  glyphSource,
}: ExportPopoverProps) {
  const [presets, setPresets] = useState<ExportPresetRow[]>([
    {
      id: "p-1",
      scale: "2x",
      format: "png",
      suffix: "@2x",
      transparent: false,
      scope: "full",
      padding: 16,
      embedSource: true,
    },
  ]);
  const [activeAdvancedId, setActiveAdvancedId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [exporting, setExporting] = useState(false);

  if (!open) return null;

  const primaryPreset = presets[0];
  const dims = primaryPreset
    ? resolveExportDimensions(baseW, baseH, primaryPreset.scale, primaryPreset.padding)
    : { width: baseW, height: baseH, multiplier: 1, dpi: 96 };

  const previewSvg = primaryPreset
    ? prepareExportSvg(rawSvg, baseW, baseH, {
        transparent: primaryPreset.transparent,
        paperBg,
        padding: primaryPreset.padding,
        embedSource: false,
        glyphSource: "",
      })
    : rawSvg;

  const addPreset = () => {
    const nextIdx = presets.length + 1;
    setPresets((prev) => [
      ...prev,
      {
        id: `p-${Date.now()}-${nextIdx}`,
        scale: "1x",
        format: "svg",
        suffix: "",
        transparent: false,
        scope: "full",
        padding: 16,
        embedSource: true,
      },
    ]);
  };

  const removePreset = (id: string) => {
    setPresets((prev) => (prev.length > 1 ? prev.filter((p) => p.id !== id) : prev));
    if (activeAdvancedId === id) setActiveAdvancedId(null);
  };

  const updatePreset = (id: string, patch: Partial<ExportPresetRow>) => {
    setPresets((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleRunExport = async () => {
    setExporting(true);
    try {
      for (const preset of presets) {
        await executeExportPreset({
          rawSvg,
          baseW,
          baseH,
          baseFilename,
          paperBg,
          glyphSource,
          preset,
        });
      }
    } finally {
      setExporting(false);
    }
  };

  const stem = baseFilename.replace(/\.[^.]+$/, "") || "diagram";

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        role="dialog"
        aria-label="Export presets"
        data-testid="export-popover"
        className="absolute right-0 mt-2 w-[340px] rounded-xl bg-[#111318]/95 backdrop-blur-xl border border-white/[0.1] shadow-2xl z-50 text-[#F4F4F5] overflow-visible"
      >
        <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#F4F4F5]">Export</span>
          <button
            type="button"
            aria-label="Add export preset"
            onClick={addPreset}
            className="w-6 h-6 rounded-md text-[#A1A1AA] hover:text-[#10B981] hover:bg-white/[0.06] flex items-center justify-center transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-3 space-y-2 max-h-[240px] overflow-y-auto">
          {presets.map((row) => {
            const advOpen = activeAdvancedId === row.id;
            return (
              <div key={row.id} className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Export scale"
                    value={row.scale}
                    onChange={(e) => {
                      const scale = e.target.value as ExportScalePreset;
                      const autoSuffix = scale === "1x" ? "" : `@${scale}`;
                      updatePreset(row.id, { scale, suffix: autoSuffix });
                    }}
                    className="h-8 w-[84px] px-2 rounded-lg bg-[#090A0D] border border-white/[0.08] text-[12px] font-mono text-[#F4F4F5] outline-none focus:border-[#10B981]"
                  >
                    {SCALES.map((s) => (
                      <option key={s} value={s} className="bg-[#111318]">
                        {s}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Export format"
                    value={row.format}
                    onChange={(e) =>
                      updatePreset(row.id, { format: e.target.value as ExportFormat })
                    }
                    className="h-8 flex-1 px-2 rounded-lg bg-[#090A0D] border border-white/[0.08] text-[12px] font-mono text-[#F4F4F5] outline-none focus:border-[#10B981]"
                  >
                    {FORMATS.map((f) => (
                      <option key={f.id} value={f.id} className="bg-[#111318]">
                        {f.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-label="Advanced export options"
                    aria-expanded={advOpen}
                    onClick={() => setActiveAdvancedId(advOpen ? null : row.id)}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                      advOpen
                        ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]"
                        : "bg-[#090A0D] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]"
                    }`}
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>

                  <button
                    type="button"
                    aria-label="Remove export preset"
                    disabled={presets.length === 1}
                    onClick={() => removePreset(row.id)}
                    className="w-7 h-8 rounded-lg text-[#71717A] hover:text-[#F4F4F5] hover:bg-white/[0.06] disabled:opacity-30 flex items-center justify-center transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                </div>

                {advOpen && (
                  <div
                    data-testid="export-advanced-panel"
                    className="p-2.5 rounded-lg bg-[#090A0D] border border-white/[0.08] space-y-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#A1A1AA]">Suffix</span>
                      <input
                        type="text"
                        aria-label="File suffix"
                        value={row.suffix}
                        onChange={(e) => updatePreset(row.id, { suffix: e.target.value })}
                        placeholder="@2x"
                        className="w-28 h-7 px-2 rounded bg-[#111318] border border-white/[0.08] font-mono text-[#F4F4F5] outline-none focus:border-[#10B981]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#A1A1AA]">Background</span>
                      <div className="flex rounded-md bg-[#111318] p-0.5 border border-white/[0.08]">
                        <button
                          type="button"
                          onClick={() => updatePreset(row.id, { transparent: false })}
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            !row.transparent
                              ? "bg-white/[0.12] text-[#F4F4F5]"
                              : "text-[#71717A]"
                          }`}
                        >
                          Theme
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePreset(row.id, { transparent: true })}
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            row.transparent
                              ? "bg-[#10B981]/20 text-[#34D399]"
                              : "text-[#71717A]"
                          }`}
                        >
                          Transparent
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#A1A1AA]">Padding</span>
                      <div className="flex items-center gap-1">
                        {PADDINGS.map((pad) => (
                          <button
                            key={pad}
                            type="button"
                            onClick={() => updatePreset(row.id, { padding: pad })}
                            className={`px-1.5 py-0.5 rounded font-mono ${
                              row.padding === pad
                                ? "bg-white/[0.14] text-[#F4F4F5]"
                                : "text-[#71717A] hover:text-[#D4D4D8]"
                            }`}
                          >
                            {pad}px
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[#A1A1AA]">Embed .glyph metadata</span>
                      <input
                        type="checkbox"
                        checked={row.embedSource}
                        onChange={(e) =>
                          updatePreset(row.id, { embedSource: e.target.checked })
                        }
                        className="accent-[#10B981]"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Collapsible Live Preview */}
        <div className="border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => setPreviewOpen((v) => !v)}
            className="w-full px-3.5 py-2 flex items-center justify-between text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5]"
          >
            <span className="flex items-center gap-1.5 font-medium">
              {previewOpen ? (
                <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
              Preview
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-[#71717A]">
              {dims.width} x {dims.height} px · {dims.dpi} DPI
            </span>
          </button>

          {previewOpen && primaryPreset && (
            <div className="px-3.5 pb-3 space-y-1.5">
              <div
                data-testid="export-preview-box"
                className={`h-28 rounded-lg border border-white/[0.08] overflow-hidden flex items-center justify-center p-2 ${
                  primaryPreset.transparent ? "checkerboard-bg" : ""
                }`}
                style={{
                  backgroundColor: primaryPreset.transparent ? undefined : paperBg,
                }}
              >
                <div
                  className="w-full h-full flex items-center justify-center [&>svg]:max-w-full [&>svg]:max-h-full [&>svg]:w-auto [&>svg]:h-auto"
                  dangerouslySetInnerHTML={{ __html: previewSvg }}
                />
              </div>
              <div className="text-[10.5px] font-mono text-[#71717A] truncate">
                {stem}
                {primaryPreset.suffix}.{primaryPreset.format}
                {presets.length > 1 ? ` (+${presets.length - 1} more)` : ""}
              </div>
            </div>
          )}
        </div>

        <div className="p-3 border-t border-white/[0.08]">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleRunExport()}
            className="w-full h-9 rounded-lg bg-[#F4F4F5] hover:bg-white disabled:opacity-50 text-[#090A0D] text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.8} />
            <span>
              {exporting
                ? "Rendering..."
                : presets.length === 1
                  ? `Export ${primaryPreset.format.toUpperCase()}`
                  : `Export ${presets.length} files`}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
