import type { ThemeConfig } from "../themes";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Compiles Salt-style UI Wireframe syntax (`mode wireframe`):
 * - `[Button]` -> button
 * - `"Input placeholder"` -> text field
 * - `[X] Label` / `[ ] Label` -> checkbox
 * - `---` -> horizontal divider
 * - `a | b` -> horizontal row of controls
 */
export function compileWireframeDiagram(
  source: string,
  theme: ThemeConfig,
  title: string | null
): { svgBody: string; width: number; height: number; nodeCount: number; edgeCount: number; boxes: Record<string, { x: number; y: number; w: number; h: number }> } {
  const rows = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//") && !/^(?:mode|theme|title)\b/i.test(l));

  const padX = 36;
  const winX = padX;
  const winY = 44 + (title ? 34 : 0);
  const winW = 420;
  const out: string[] = [];
  const boxes: Record<string, { x: number; y: number; w: number; h: number }> = {};

  let cy = winY + 46;
  let count = 0;

  for (const row of rows) {
    if (/^-{3,}$/.test(row)) {
      out.push(`<line x1="${winX + 16}" y1="${cy + 6}" x2="${winX + winW - 16}" y2="${cy + 6}" stroke="${theme.border}" stroke-opacity="0.3" stroke-width="1" />`);
      cy += 18;
      continue;
    }

    const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
    const colW = (winW - 32 - (cells.length - 1) * 10) / Math.max(1, cells.length);

    cells.forEach((cell, idx) => {
      count++;
      const cx = winX + 16 + idx * (colW + 10);
      const id = `wf_${count}`;

      const chkM = cell.match(/^\[(x|X| )\]\s*(.*)$/);
      const btnM = cell.match(/^\[([^\]]+)\]$/);
      const inpM = cell.match(/^"([^"]*)"$/);

      if (chkM) {
        const checked = chkM[1].toLowerCase() === "x";
        out.push(
          `<g data-node-id="${id}">` +
            `<rect x="${cx}" y="${cy + 6}" width="14" height="14" rx="2.5" fill="${checked ? theme.accent : theme.cardBg}" stroke="${theme.border}" stroke-width="1.2" />` +
            (checked ? `<path d="M ${cx + 3} ${cy + 13} L ${cx + 6} ${cy + 16} L ${cx + 11} ${cy + 9.5}" fill="none" stroke="#ffffff" stroke-width="1.6" />` : "") +
            `<text x="${cx + 22}" y="${cy + 17}" fill="${theme.text}" font-size="11.5">${esc(chkM[2])}</text>` +
            `</g>`
        );
        boxes[id] = { x: cx, y: cy, w: colW, h: 28 };
      } else if (btnM) {
        out.push(
          `<g data-node-id="${id}">` +
            `<rect x="${cx}" y="${cy}" width="${colW}" height="28" rx="6" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="1.2" />` +
            `<text x="${cx + colW / 2}" y="${cy + 18}" text-anchor="middle" fill="${theme.headerText}" font-size="11.5" font-weight="600">${esc(btnM[1])}</text>` +
            `</g>`
        );
        boxes[id] = { x: cx, y: cy, w: colW, h: 28 };
      } else if (inpM) {
        out.push(
          `<g data-node-id="${id}">` +
            `<rect x="${cx}" y="${cy}" width="${colW}" height="28" rx="4" fill="${theme.cardBg}" stroke="${theme.border}" stroke-opacity="0.7" stroke-width="1.1" />` +
            `<text x="${cx + 10}" y="${cy + 18}" fill="${theme.textMuted}" font-size="11" class="mono">${esc(inpM[1])}</text>` +
            `</g>`
        );
        boxes[id] = { x: cx, y: cy, w: colW, h: 28 };
      } else {
        out.push(
          `<text x="${cx}" y="${cy + 18}" fill="${theme.text}" font-size="11.5" font-weight="500">${esc(cell)}</text>`
        );
        boxes[id] = { x: cx, y: cy, w: colW, h: 26 };
      }
    });

    cy += 38;
  }

  const winH = Math.max(120, cy - winY + 12);
  const chrome =
    `<rect x="${winX}" y="${winY}" width="${winW}" height="${winH}" rx="8" fill="${theme.paperBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
    `<rect x="${winX}" y="${winY}" width="${winW}" height="28" rx="8" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
    `<circle cx="${winX + 16}" cy="${winY + 14}" r="4" fill="${theme.border}" fill-opacity="0.45" />` +
    `<circle cx="${winX + 30}" cy="${winY + 14}" r="4" fill="${theme.border}" fill-opacity="0.45" />` +
    `<circle cx="${winX + 44}" cy="${winY + 14}" r="4" fill="${theme.border}" fill-opacity="0.45" />`;

  return {
    svgBody: `${chrome}\n${out.join("\n")}`,
    width: winW + padX * 2,
    height: winY + winH + 36,
    nodeCount: count,
    edgeCount: 0,
    boxes,
  };
}
