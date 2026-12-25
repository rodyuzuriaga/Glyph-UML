import type { ThemeConfig } from "../themes";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

interface GanttTask {
  name: string;
  startDay: number;
  duration: number;
  milestone: boolean;
  dependsOn: string | null;
}

export function compileGanttDiagram(
  source: string,
  theme: ThemeConfig,
  title: string | null
): { svgBody: string; width: number; height: number; nodeCount: number; edgeCount: number; boxes: Record<string, { x: number; y: number; w: number; h: number }> } {
  const tasks: GanttTask[] = [];
  const taskMap = new Map<string, GanttTask>();

  const ensureTask = (name: string): GanttTask => {
    const ex = taskMap.get(name);
    if (ex) return ex;
    const t: GanttTask = { name, startDay: 0, duration: 3, milestone: false, dependsOn: null };
    taskMap.set(name, t);
    tasks.push(t);
    return t;
  };

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//") || /^(?:mode|theme|title|project)\b/i.test(line)) continue;

    const durM = line.match(/^\[([^\]]+)\]\s+lasts\s+(\d+)\s+days?/i);
    if (durM) {
      const t = ensureTask(durM[1].trim());
      t.duration = Math.max(1, parseInt(durM[2], 10));
      continue;
    }

    const depM = line.match(/^\[([^\]]+)\]\s+starts\s+at\s+\[([^\]]+)\]'s\s+end/i);
    if (depM) {
      const target = ensureTask(depM[1].trim());
      const dep = ensureTask(depM[2].trim());
      target.dependsOn = dep.name;
      target.startDay = dep.startDay + dep.duration;
      continue;
    }

    const mileM = line.match(/^\[([^\]]+)\]\s+happens\s+at\s+\[([^\]]+)\]'s\s+end/i);
    if (mileM) {
      const target = ensureTask(mileM[1].trim());
      const dep = ensureTask(mileM[2].trim());
      target.milestone = true;
      target.duration = 0;
      target.dependsOn = dep.name;
      target.startDay = dep.startDay + dep.duration;
    }
  }

  // Propagate dependency chain in case declarations were out of order
  for (let pass = 0; pass < 3; pass++) {
    for (const t of tasks) {
      if (t.dependsOn && taskMap.has(t.dependsOn)) {
        const dep = taskMap.get(t.dependsOn)!;
        t.startDay = dep.startDay + dep.duration;
      }
    }
  }

  const maxDay = Math.max(12, ...tasks.map((t) => t.startDay + Math.max(1, t.duration) + 2));
  const labelW = 190;
  const dayW = 28;
  const rowH = 38;
  const topY = 48 + (title ? 34 : 0);
  const gridLeft = labelW + 24;
  const gridW = maxDay * dayW;
  const width = Math.ceil(gridLeft + gridW + 36);
  const height = Math.ceil(topY + 34 + Math.max(1, tasks.length) * rowH + 34);

  const out: string[] = [];
  const boxes: Record<string, { x: number; y: number; w: number; h: number }> = {};

  // Header & vertical day grid
  out.push(
    `<rect x="24" y="${topY}" width="${width - 48}" height="28" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="1" />` +
      `<text x="36" y="${topY + 18}" fill="${theme.headerText}" font-size="11.5" font-weight="600">Task / Milestone</text>`
  );
  for (let d = 0; d <= maxDay; d++) {
    const gx = gridLeft + d * dayW;
    out.push(
      `<line x1="${gx}" y1="${topY}" x2="${gx}" y2="${height - 24}" stroke="${theme.border}" stroke-opacity="0.18" stroke-width="1" />`
    );
    if (d < maxDay && d % 2 === 0) {
      out.push(
        `<text x="${gx + dayW / 2}" y="${topY + 18}" text-anchor="middle" fill="${theme.headerText}" font-size="10" class="mono">D${d + 1}</text>`
      );
    }
  }

  let edgeCount = 0;
  const barPos = new Map<string, { x: number; y: number; w: number; h: number }>();

  tasks.forEach((t, idx) => {
    const ry = topY + 28 + idx * rowH;
    const id = `gantt_${idx + 1}`;
    out.push(
      `<line x1="24" y1="${ry + rowH}" x2="${width - 24}" y2="${ry + rowH}" stroke="${theme.border}" stroke-opacity="0.2" stroke-width="1" />` +
        `<text x="34" y="${ry + rowH / 2 + 4}" fill="${theme.text}" font-size="11.5" font-weight="500">${esc(t.name)}</text>`
    );

    const bx = gridLeft + t.startDay * dayW;
    const by = ry + 8;
    const bh = rowH - 16;

    if (t.milestone) {
      const cy = ry + rowH / 2;
      out.push(
        `<g data-node-id="${id}"><polygon points="${bx},${cy - 9} ${bx + 9},${cy} ${bx},${cy + 9} ${bx - 9},${cy}" fill="${theme.accent}" stroke="${theme.border}" stroke-width="1.2" /></g>`
      );
      barPos.set(t.name, { x: bx - 9, y: cy - 9, w: 18, h: 18 });
      boxes[id] = { x: bx - 9, y: cy - 9, w: 18, h: 18 };
    } else {
      const bw = Math.max(16, t.duration * dayW);
      out.push(
        `<g data-node-id="${id}">` +
          `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="4" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${bx + bw / 2}" y="${by + bh / 2 + 3.5}" text-anchor="middle" fill="${theme.text}" font-size="10" class="mono">${t.duration}d</text>` +
          `</g>`
      );
      barPos.set(t.name, { x: bx, y: by, w: bw, h: bh });
      boxes[id] = { x: bx, y: by, w: bw, h: bh };
    }
  });

  // Dependency connectors: straight drop into milestones, clean L-elbow into task bars (zero zig-zags)
  for (const t of tasks) {
    if (!t.dependsOn) continue;
    const a = barPos.get(t.dependsOn);
    const b = barPos.get(t.name);
    if (!a || !b) continue;
    edgeCount++;
    if (t.milestone) {
      const cx = b.x + b.w / 2;
      const y1 = a.y + a.h;
      const y2 = b.y - 1;
      out.push(
        `<path d="M ${cx.toFixed(1)} ${y1.toFixed(1)} L ${cx.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="1.2" marker-end="url(#arrow-solid)" />`
      );
      continue;
    }
    const x1 = a.x + a.w - 8;
    const y1 = a.y + a.h;
    const x2 = b.x - 1;
    const y2 = b.y + b.h / 2;
    out.push(
      `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x1.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="1.2" marker-end="url(#arrow-solid)" />`
    );
  }

  return {
    svgBody: out.join("\n"),
    width,
    height,
    nodeCount: tasks.length,
    edgeCount,
    boxes,
  };
}
