import type { ThemeConfig } from "../themes";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

interface StateNode {
  id: string;
  label: string;
  parent: string | null;
  children: string[];
}

interface StateEdge {
  from: string;
  to: string;
  label: string | null;
}

export function compileStateDiagram(
  source: string,
  theme: ThemeConfig,
  title: string | null
): { svgBody: string; width: number; height: number; nodeCount: number; edgeCount: number; boxes: Record<string, { x: number; y: number; w: number; h: number }> } {
  const nodes = new Map<string, StateNode>();
  const edges: StateEdge[] = [];
  const stack: string[] = [];

  const ensure = (id: string, parent: string | null): StateNode => {
    const ex = nodes.get(id);
    if (ex) {
      if (parent && !ex.parent && id !== parent) {
        ex.parent = parent;
        nodes.get(parent)?.children.push(id);
      }
      return ex;
    }
    const n: StateNode = { id, label: id === "[*]" ? "[*]" : id, parent, children: [] };
    nodes.set(id, n);
    if (parent && nodes.has(parent)) nodes.get(parent)!.children.push(id);
    return n;
  };

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//") || /^(?:mode|theme|title|direction|routing)\b/i.test(line)) continue;

    if (line === "}") {
      stack.pop();
      continue;
    }

    const parent = stack[stack.length - 1] ?? null;
    const compM = line.match(/^state\s+(?:"([^"]+)"\s+as\s+)?([A-Za-z0-9_]+)\s*\{$/i);
    if (compM) {
      const id = compM[2];
      const n = ensure(id, parent);
      if (compM[1]) n.label = compM[1];
      stack.push(id);
      continue;
    }

    const transM = line.match(/^(\[\*\]|[A-Za-z0-9_]+)\s*-{1,2}>\s*(\[\*\]|[A-Za-z0-9_]+)(?:\s*:\s*"?([^"]*)"?)?$/);
    if (transM) {
      const fromId = transM[1] === "[*]" ? (parent ? `${parent}__start` : "__start") : transM[1];
      const toId = transM[2] === "[*]" ? (parent ? `${parent}__end` : "__end") : transM[2];
      const f = ensure(fromId, parent);
      if (transM[1] === "[*]") f.label = "__start";
      const t = ensure(toId, parent);
      if (transM[2] === "[*]") t.label = "__end";
      edges.push({ from: fromId, to: toId, label: transM[3]?.trim() || null });
    }
  }

  const topNodes = Array.from(nodes.values()).filter((n) => !n.parent);
  const boxes: Record<string, { x: number; y: number; w: number; h: number }> = {};
  const out: string[] = [];

  const padX = 56;
  const topY = 56 + (title ? 34 : 0);
  const compH = 124;
  const axisY = topY + compH / 2;
  let curX = padX;
  let maxY = topY + compH + 56;

  for (const n of topNodes) {
    if (n.label === "__start" || n.label === "__end") {
      boxes[n.id] = { x: curX, y: axisY - 14, w: 28, h: 28 };
      curX += 84;
    } else if (n.children.length > 0) {
      // Composite state container with nested child states laid out horizontally inside
      let innerX = curX + 24;
      const innerY = topY + 46;
      for (const cid of n.children) {
        const cn = nodes.get(cid)!;
        const cw = cn.label.startsWith("__") ? 26 : Math.max(108, cn.label.length * 7.8 + 26);
        const ch = cn.label.startsWith("__") ? 26 : 44;
        boxes[cid] = { x: innerX, y: innerY + (cn.label.startsWith("__") ? 9 : 0), w: cw, h: ch };
        innerX += cw + 58;
      }
      const compW = Math.max(220, innerX - curX - 24);
      boxes[n.id] = { x: curX, y: topY, w: compW, h: compH };
      curX += compW + 116;
      maxY = Math.max(maxY, topY + compH + 56);
    } else {
      const w = Math.max(120, n.label.length * 8 + 30);
      const h = 48;
      boxes[n.id] = { x: curX, y: axisY - h / 2, w, h };
      curX += w + 116;
      maxY = Math.max(maxY, topY + compH + 56);
    }
  }

  // Render composite containers first, then leaf states
  for (const n of nodes.values()) {
    const b = boxes[n.id];
    if (!b) continue;
    if (n.children.length > 0) {
      out.push(
        `<g data-node-id="${esc(n.id)}">` +
          `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="12" fill="${theme.groupBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<line x1="${b.x}" y1="${b.y + 28}" x2="${b.x + b.w}" y2="${b.y + 28}" stroke="${theme.border}" stroke-opacity="0.5" stroke-width="1" />` +
          `<text x="${b.x + 14}" y="${b.y + 19}" fill="${theme.text}" font-size="12" font-weight="600">${esc(n.label)}</text>` +
          `</g>`
      );
    }
  }

  for (const n of nodes.values()) {
    const b = boxes[n.id];
    if (!b || n.children.length > 0) continue;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    if (n.label === "__start") {
      out.push(`<g data-node-id="${esc(n.id)}"><circle cx="${cx}" cy="${cy}" r="11" fill="${theme.border}" /></g>`);
    } else if (n.label === "__end") {
      out.push(
        `<g data-node-id="${esc(n.id)}"><circle cx="${cx}" cy="${cy}" r="12" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" /><circle cx="${cx}" cy="${cy}" r="7" fill="${theme.border}" /></g>`
      );
    } else {
      out.push(
        `<g data-node-id="${esc(n.id)}">` +
          `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="12" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${esc(n.label)}</text>` +
          `</g>`
      );
    }
  }

  for (const e of edges) {
    const a = boxes[e.from];
    const b = boxes[e.to];
    if (!a || !b) continue;
    const fwd = b.x >= a.x;
    const x1 = fwd ? a.x + a.w : a.x;
    const y1 = a.y + a.h / 2;
    const x2 = fwd ? b.x : b.x + b.w;
    const y2 = b.y + b.h / 2;
    const mx = (x1 + x2) / 2;
    const d =
      Math.abs(y1 - y2) < 2
        ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`
        : `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${mx.toFixed(1)} ${y1.toFixed(1)} L ${mx.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    out.push(
      `<path d="${d}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" marker-end="url(#arrow-solid)" />`
    );
    if (e.label) {
      const lw = Math.max(28, e.label.length * 6.5 + 12);
      const ly = (y1 + y2) / 2 - 14;
      out.push(
        `<rect x="${(mx - lw / 2).toFixed(1)}" y="${(ly - 9).toFixed(1)}" width="${lw.toFixed(1)}" height="18" rx="4" fill="${theme.paperBg}" />` +
          `<text x="${mx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" fill="${theme.textMuted}" font-size="10.2" class="mono">${esc(e.label)}</text>`
      );
    }
  }

  return {
    svgBody: out.join("\n"),
    width: Math.ceil(Math.max(460, curX + 24)),
    height: Math.ceil(maxY),
    nodeCount: nodes.size,
    edgeCount: edges.length,
    boxes,
  };
}
