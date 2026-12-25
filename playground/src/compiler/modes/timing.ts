import type { ThemeConfig } from "../themes";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

interface SignalLane {
  id: string;
  label: string;
  kind: "robust" | "concise";
  events: Array<{ time: number; state: string }>;
}

export function compileTimingDiagram(
  source: string,
  theme: ThemeConfig,
  title: string | null
): { svgBody: string; width: number; height: number; nodeCount: number; edgeCount: number; boxes: Record<string, { x: number; y: number; w: number; h: number }> } {
  const lanes: SignalLane[] = [];
  const laneById = new Map<string, SignalLane>();
  let currentTime = 0;

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//") || /^(?:mode|theme|title)\b/i.test(line)) continue;

    const decl = line.match(/^(robust|concise)\s+"([^"]+)"\s+as\s+([A-Za-z0-9_]+)/i);
    if (decl) {
      const lane: SignalLane = {
        id: decl[3],
        label: decl[2],
        kind: decl[1].toLowerCase() as "robust" | "concise",
        events: [],
      };
      lanes.push(lane);
      laneById.set(lane.id, lane);
      continue;
    }

    const timeM = line.match(/^@(\d+)/);
    if (timeM) {
      currentTime = parseInt(timeM[1], 10);
      continue;
    }

    const stateM = line.match(/^([A-Za-z0-9_]+)\s+is\s+(.+)$/i);
    if (stateM && laneById.has(stateM[1])) {
      laneById.get(stateM[1])!.events.push({
        time: currentTime,
        state: stateM[2].trim().replace(/^"|"$/g, ""),
      });
    }
  }

  const allTimes = Array.from(
    new Set([0, ...lanes.flatMap((l) => l.events.map((e) => e.time))])
  ).sort((a, b) => a - b);
  const maxTime = Math.max(100, (allTimes[allTimes.length - 1] ?? 100) + 100);

  const labelW = 160;
  const timelineW = 540;
  const topY = 48 + (title ? 34 : 0);
  const laneH = 74;
  const width = labelW + timelineW + 64;
  const height = topY + Math.max(1, lanes.length) * laneH + 46;
  const xOf = (t: number) => labelW + 24 + (t / maxTime) * timelineW;

  const out: string[] = [];
  const boxes: Record<string, { x: number; y: number; w: number; h: number }> = {};

  // Vertical time ticks
  for (const t of allTimes) {
    const tx = xOf(t);
    out.push(
      `<line x1="${tx.toFixed(1)}" y1="${topY}" x2="${tx.toFixed(1)}" y2="${height - 30}" stroke="${theme.border}" stroke-opacity="0.22" stroke-dasharray="3 3" stroke-width="1" />` +
        `<text x="${tx.toFixed(1)}" y="${height - 14}" text-anchor="middle" fill="${theme.textMuted}" font-size="10" class="mono">@${t}</text>`
    );
  }

  lanes.forEach((lane, idx) => {
    const ly = topY + idx * laneH;
    const midY = ly + laneH / 2;
    boxes[lane.id] = { x: 24, y: ly + 6, w: width - 48, h: laneH - 12 };

    out.push(
      `<rect x="24" y="${ly}" width="${width - 48}" height="${laneH}" fill="${idx % 2 === 0 ? theme.groupBg : "none"}" stroke="${theme.border}" stroke-opacity="0.35" stroke-width="1" />` +
        `<text x="36" y="${midY + 4}" fill="${theme.text}" font-size="12" font-weight="600">${esc(lane.label)}</text>`
    );

    const evs = lane.events.sort((a, b) => a.time - b.time);
    for (let i = 0; i < evs.length; i++) {
      const cur = evs[i];
      const nextT = evs[i + 1]?.time ?? maxTime;
      const x1 = xOf(cur.time);
      const x2 = xOf(nextT);
      const h = 28;
      const yTop = midY - h / 2;
      const yBot = midY + h / 2;
      const bevel = Math.min(8, (x2 - x1) / 4);

      out.push(
        `<polygon points="${x1.toFixed(1)},${midY.toFixed(1)} ${(x1 + bevel).toFixed(1)},${yTop.toFixed(1)} ${(x2 - bevel).toFixed(1)},${yTop.toFixed(1)} ${x2.toFixed(1)},${midY.toFixed(1)} ${(x2 - bevel).toFixed(1)},${yBot.toFixed(1)} ${(x1 + bevel).toFixed(1)},${yBot.toFixed(1)}" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${(midY + 3.8).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="10.5" class="mono">${esc(cur.state)}</text>`
      );
    }
  });

  return {
    svgBody: out.join("\n"),
    width: Math.ceil(width),
    height: Math.ceil(height),
    nodeCount: lanes.length,
    edgeCount: lanes.reduce((s, l) => s + l.events.length, 0),
    boxes,
  };
}
