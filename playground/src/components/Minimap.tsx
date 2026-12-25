import { Map as MapIcon, X } from "lucide-react";

interface MinimapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface MinimapProps {
  open: boolean;
  onToggle: () => void;
  boxes: Record<string, MinimapBox>;
  docWidth: number;
  docHeight: number;
  selectedIds: Set<string>;
  panX: number;
  panY: number;
  zoom: number;
  viewportW: number;
  viewportH: number;
  onJumpTo: (worldX: number, worldY: number) => void;
}

export function Minimap({
  open,
  onToggle,
  boxes,
  docWidth,
  docHeight,
  selectedIds,
  panX,
  panY,
  zoom,
  viewportW,
  viewportH,
  onJumpTo,
}: MinimapProps) {
  if (!open) {
    return (
      <button
        type="button"
        aria-label="Open minimap"
        onClick={onToggle}
        className="h-8 px-2.5 rounded-lg bg-[#111318]/94 backdrop-blur-md border border-white/[0.1] text-[11px] font-mono text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-white/[0.2] shadow-xl flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#10B981]"
      >
        <MapIcon className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
        <span>Minimap</span>
      </button>
    );
  }

  const mapW = 168;
  const mapH = 104;
  const safeW = Math.max(1, docWidth);
  const safeH = Math.max(1, docHeight);
  const scale = Math.min((mapW - 12) / safeW, (mapH - 12) / safeH);
  const offsetX = (mapW - safeW * scale) / 2;
  const offsetY = (mapH - safeH * scale) / 2;

  const vpWorldW = Math.min(safeW, viewportW / Math.max(0.1, zoom));
  const vpWorldH = Math.min(safeH, viewportH / Math.max(0.1, zoom));
  const vpWorldX = Math.max(0, Math.min(safeW - vpWorldW, (safeW - vpWorldW) / 2 - panX / Math.max(0.1, zoom)));
  const vpWorldY = Math.max(0, Math.min(safeH - vpWorldH, (safeH - vpWorldH) / 2 - panY / Math.max(0.1, zoom)));

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = (e.clientX - rect.left - offsetX) / scale;
    const clickY = (e.clientY - rect.top - offsetY) / scale;
    onJumpTo(clickX, clickY);
  };

  return (
    <div
      data-testid="canvas-minimap"
      className="rounded-xl bg-[#111318]/95 backdrop-blur-xl border border-white/[0.12] shadow-2xl overflow-hidden select-none"
    >
      <div className="h-7 px-2.5 border-b border-white/[0.08] flex items-center justify-between text-[10.5px] font-mono text-[#D4D4D8]">
        <span>Minimap</span>
        <button
          type="button"
          aria-label="Close minimap"
          onClick={onToggle}
          className="w-5 h-5 rounded flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#10B981]"
        >
          <X className="w-3 h-3" strokeWidth={1.6} />
        </button>
      </div>
      <svg
        width={mapW}
        height={mapH}
        onClick={handleClick}
        className="block cursor-crosshair bg-[#090A0D]"
      >
        <rect
          x={offsetX}
          y={offsetY}
          width={safeW * scale}
          height={safeH * scale}
          rx={2}
          fill="rgba(255,255,255,0.03)"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={0.8}
        />
        {Object.entries(boxes).map(([id, b]) => {
          const isSel = selectedIds.has(id);
          return (
            <rect
              key={id}
              x={offsetX + b.x * scale}
              y={offsetY + b.y * scale}
              width={Math.max(3, b.w * scale)}
              height={Math.max(2, b.h * scale)}
              rx={1}
              fill={isSel ? "#10B981" : "rgba(244,244,245,0.42)"}
            />
          );
        })}
        <rect
          x={offsetX + vpWorldX * scale}
          y={offsetY + vpWorldY * scale}
          width={Math.max(12, vpWorldW * scale)}
          height={Math.max(10, vpWorldH * scale)}
          rx={2}
          fill="rgba(244,244,245,0.06)"
          stroke="rgba(244,244,245,0.45)"
          strokeWidth={1}
        />
      </svg>
    </div>
  );
}
