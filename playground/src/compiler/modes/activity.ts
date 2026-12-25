import type { ThemeConfig } from "../themes";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

interface ActivityStep {
  kind: "start" | "stop" | "action" | "decision" | "fork";
  lane: string;
  label: string;
  yesLabel?: string;
  noLabel?: string;
  yesAction?: string;
  noAction?: string;
  branches?: string[];
}

export function compileActivityDiagram(
  source: string,
  theme: ThemeConfig,
  title: string | null
): { svgBody: string; width: number; height: number; nodeCount: number; edgeCount: number; boxes: Record<string, { x: number; y: number; w: number; h: number }> } {
  const rawLines = source.split(/\r?\n/);
  const lanes: string[] = [];
  let currentLane = "Main";
  const steps: ActivityStep[] = [];

  const ensureLane = (name: string) => {
    if (!lanes.includes(name)) lanes.push(name);
  };

  for (let i = 0; i < rawLines.length; i++) {
    const t = rawLines[i].trim();
    if (!t || t.startsWith("//") || /^(?:mode|theme|title|routing|direction)\b/i.test(t)) continue;

    const laneMatch = t.match(/^\|([^|]+)\|$/);
    if (laneMatch) {
      currentLane = laneMatch[1].trim();
      ensureLane(currentLane);
      continue;
    }

    ensureLane(currentLane);

    if (/^start$/i.test(t)) {
      steps.push({ kind: "start", lane: currentLane, label: "Start" });
      continue;
    }
    if (/^(?:stop|end)$/i.test(t)) {
      steps.push({ kind: "stop", lane: currentLane, label: "Stop" });
      continue;
    }

    const actMatch = t.match(/^:(.+?);?$/);
    if (actMatch) {
      steps.push({ kind: "action", lane: currentLane, label: actMatch[1].trim() });
      continue;
    }

    const ifMatch = t.match(/^if\s*\(([^)]+)\)\s*then\s*(?:\(([^)]*)\))?/i);
    if (ifMatch) {
      const cond = ifMatch[1].trim();
      const yesLabel = (ifMatch[2] ?? "yes").trim();
      let noLabel = "no";
      let yesAction = "";
      let noAction = "";
      let inElse = false;

      while (i + 1 < rawLines.length) {
        i++;
        const sub = rawLines[i].trim();
        if (/^endif$/i.test(sub)) break;
        const elseM = sub.match(/^else\s*(?:\(([^)]*)\))?/i);
        if (elseM) {
          inElse = true;
          if (elseM[1]) noLabel = elseM[1].trim();
          continue;
        }
        const subAct = sub.match(/^:(.+?);?$/);
        if (subAct) {
          if (!inElse) yesAction = subAct[1].trim();
          else noAction = subAct[1].trim();
        }
      }

      steps.push({
        kind: "decision",
        lane: currentLane,
        label: cond,
        yesLabel,
        noLabel,
        yesAction: yesAction || "Continue",
        noAction: noAction || "Skip",
      });
      continue;
    }

    if (/^fork$/i.test(t)) {
      const branches: string[] = [];
      while (i + 1 < rawLines.length) {
        i++;
        const sub = rawLines[i].trim();
        if (/^end\s*fork$/i.test(sub)) break;
        if (/^fork\s+again$/i.test(sub)) continue;
        const subAct = sub.match(/^:(.+?);?$/);
        if (subAct) branches.push(subAct[1].trim());
      }
      steps.push({ kind: "fork", lane: currentLane, label: "Fork", branches });
    }
  }

  if (lanes.length === 0) lanes.push("Main");
  const showLanes = lanes.length > 1 || lanes[0] !== "Main";
  const laneW = 300;
  const padX = 36;
  const topY = 44 + (title ? 34 : 0);
  const laneHeaderH = showLanes ? 34 : 0;

  const out: string[] = [];
  const boxes: Record<string, { x: number; y: number; w: number; h: number }> = {};

  const laneCenter = (name: string) => padX + lanes.indexOf(name) * laneW + laneW / 2;

  let curY = topY + laneHeaderH + 28;
  let prevAnchor: { x: number; y: number } | null = null;
  let edgeCount = 0;
  let nodeIdx = 0;

  const drawConnector = (x1: number, y1: number, x2: number, y2: number) => {
    edgeCount++;
    if (Math.abs(x1 - x2) < 2) {
      out.push(
        `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" marker-end="url(#arrow-solid)" />`
      );
    } else {
      const midY = (y1 + y2) / 2;
      out.push(
        `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x1.toFixed(1)} ${midY.toFixed(1)} L ${x2.toFixed(1)} ${midY.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" marker-end="url(#arrow-solid)" />`
      );
    }
  };

  for (const step of steps) {
    const cx = laneCenter(step.lane);
    const id = `act_${++nodeIdx}`;

    if (step.kind === "start") {
      const r = 11;
      const cy = curY + r;
      if (prevAnchor) drawConnector(prevAnchor.x, prevAnchor.y, cx, cy - r);
      out.push(`<g data-node-id="${id}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${theme.border}" /></g>`);
      boxes[id] = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
      prevAnchor = { x: cx, y: cy + r };
      curY = cy + r + 34;
    } else if (step.kind === "stop") {
      const r = 13;
      const cy = curY + r;
      if (prevAnchor) drawConnector(prevAnchor.x, prevAnchor.y, cx, cy - r);
      out.push(
        `<g data-node-id="${id}">` +
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7.5" fill="${theme.border}" />` +
          `</g>`
      );
      boxes[id] = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
      prevAnchor = { x: cx, y: cy + r };
      curY = cy + r + 34;
    } else if (step.kind === "action") {
      const w = Math.max(132, Math.min(212, step.label.length * 7.6 + 28));
      const h = 40;
      const x = cx - w / 2;
      const y = curY;
      if (prevAnchor) drawConnector(prevAnchor.x, prevAnchor.y, cx, y);
      out.push(
        `<g data-node-id="${id}">` +
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="12" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${cx.toFixed(1)}" y="${(y + h / 2 + 4).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="11.8" font-weight="500">${esc(step.label)}</text>` +
          `</g>`
      );
      boxes[id] = { x, y, w, h };
      prevAnchor = { x: cx, y: y + h };
      curY = y + h + 34;
    } else if (step.kind === "decision") {
      const dw = Math.max(104, Math.min(164, step.label.length * 6.5 + 34));
      const dh = 46;
      const dy = curY;
      const midY = dy + dh / 2;
      if (prevAnchor) drawConnector(prevAnchor.x, prevAnchor.y, cx, dy);
      out.push(
        `<g data-node-id="${id}">` +
          `<polygon points="${cx.toFixed(1)},${dy.toFixed(1)} ${(cx + dw / 2).toFixed(1)},${midY.toFixed(1)} ${cx.toFixed(1)},${(dy + dh).toFixed(1)} ${(cx - dw / 2).toFixed(1)},${midY.toFixed(1)}" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${cx.toFixed(1)}" y="${(midY + 3.8).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" font-size="10.8" font-weight="600">${esc(step.label)}</text>` +
          `</g>`
      );
      boxes[id] = { x: cx - dw / 2, y: dy, w: dw, h: dh };

      // Left (yes) and right (no) branches strictly outside diamond tips
      const brY = dy + dh + 28;
      const yesW = Math.max(106, Math.min(130, (step.yesAction?.length ?? 6) * 6.4 + 20));
      const noW = Math.max(106, Math.min(130, (step.noAction?.length ?? 6) * 6.4 + 20));
      const bh = 34;
      const lx = cx - Math.max(dw / 2 + 18, yesW / 2 + 12);
      const rx = cx + Math.max(dw / 2 + 18, noW / 2 + 12);
      const mergeY = brY + bh + 26;

      edgeCount += 4;
      out.push(
        `<path d="M ${(cx - dw / 2).toFixed(1)} ${midY.toFixed(1)} L ${lx.toFixed(1)} ${midY.toFixed(1)} L ${lx.toFixed(1)} ${brY.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" marker-end="url(#arrow-solid)" />` +
          `<text x="${((cx - dw / 2 + lx) / 2).toFixed(1)}" y="${(midY - 6).toFixed(1)}" text-anchor="middle" fill="${theme.textMuted}" font-size="9.8" class="mono">${esc(step.yesLabel ?? "yes")}</text>` +
          `<rect x="${(lx - yesW / 2).toFixed(1)}" y="${brY.toFixed(1)}" width="${yesW.toFixed(1)}" height="${bh}" rx="9" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${lx.toFixed(1)}" y="${(brY + bh / 2 + 3.8).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="10.5">${esc(step.yesAction ?? "")}</text>` +
          `<path d="M ${(cx + dw / 2).toFixed(1)} ${midY.toFixed(1)} L ${rx.toFixed(1)} ${midY.toFixed(1)} L ${rx.toFixed(1)} ${brY.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" marker-end="url(#arrow-solid)" />` +
          `<text x="${((cx + dw / 2 + rx) / 2).toFixed(1)}" y="${(midY - 6).toFixed(1)}" text-anchor="middle" fill="${theme.textMuted}" font-size="9.8" class="mono">${esc(step.noLabel ?? "no")}</text>` +
          `<rect x="${(rx - noW / 2).toFixed(1)}" y="${brY.toFixed(1)}" width="${noW.toFixed(1)}" height="${bh}" rx="9" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${rx.toFixed(1)}" y="${(brY + bh / 2 + 3.8).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="10.5">${esc(step.noAction ?? "")}</text>` +
          `<path d="M ${lx.toFixed(1)} ${(brY + bh).toFixed(1)} L ${lx.toFixed(1)} ${mergeY.toFixed(1)} L ${cx.toFixed(1)} ${mergeY.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" />` +
          `<path d="M ${rx.toFixed(1)} ${(brY + bh).toFixed(1)} L ${rx.toFixed(1)} ${mergeY.toFixed(1)} L ${cx.toFixed(1)} ${mergeY.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" />`
      );
      prevAnchor = { x: cx, y: mergeY };
      curY = mergeY + 28;
    } else if (step.kind === "fork") {
      const branches = step.branches && step.branches.length > 0 ? step.branches : ["Task A", "Task B"];
      const bWidths = branches.map((br) => Math.max(106, Math.min(134, br.length * 6.5 + 22)));
      const bGap = 16;
      const totalBranchesW = bWidths.reduce((s, w) => s + w, 0) + bGap * (branches.length - 1);
      const barW = Math.max(180, totalBranchesW + 12);
      const barY = curY;
      if (prevAnchor) drawConnector(prevAnchor.x, prevAnchor.y, cx, barY);
      out.push(`<rect x="${(cx - barW / 2).toFixed(1)}" y="${barY.toFixed(1)}" width="${barW.toFixed(1)}" height="6" rx="2" fill="${theme.border}" />`);

      const bY = barY + 26;
      const bh = 34;
      const joinY = bY + bh + 24;
      let cursorX = cx - totalBranchesW / 2;
      branches.forEach((br, idx) => {
        const bw = bWidths[idx];
        const bx = cursorX + bw / 2;
        cursorX += bw + bGap;
        edgeCount += 2;
        out.push(
          `<path d="M ${bx.toFixed(1)} ${(barY + 6).toFixed(1)} L ${bx.toFixed(1)} ${bY.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" marker-end="url(#arrow-solid)" />` +
            `<rect x="${(bx - bw / 2).toFixed(1)}" y="${bY.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh}" rx="9" fill="${theme.cardBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
            `<text x="${bx.toFixed(1)}" y="${(bY + bh / 2 + 3.8).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="10.2">${esc(br)}</text>` +
            `<path d="M ${bx.toFixed(1)} ${(bY + bh).toFixed(1)} L ${bx.toFixed(1)} ${joinY.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" marker-end="url(#arrow-solid)" />`
        );
      });
      out.push(`<rect x="${(cx - barW / 2).toFixed(1)}" y="${joinY.toFixed(1)}" width="${barW.toFixed(1)}" height="6" rx="2" fill="${theme.border}" />`);
      boxes[id] = { x: cx - barW / 2, y: barY, w: barW, h: joinY - barY + 6 };
      prevAnchor = { x: cx, y: joinY + 6 };
      curY = joinY + 36;
    }
  }

  const totalW = Math.max(460, padX * 2 + lanes.length * laneW);
  const totalH = Math.max(260, curY + 28);

  const laneBackdrop: string[] = [];
  if (showLanes) {
    lanes.forEach((lane, idx) => {
      const lx = padX + idx * laneW;
      const lh = totalH - topY - 20;
      laneBackdrop.push(
        `<rect x="${lx}" y="${topY}" width="${laneW}" height="${lh}" fill="${idx % 2 === 0 ? theme.groupBg : "none"}" stroke="${theme.border}" stroke-opacity="0.45" stroke-width="1" />` +
          `<rect x="${lx}" y="${topY}" width="${laneW}" height="${laneHeaderH}" fill="${theme.headerBg}" stroke="${theme.border}" stroke-opacity="0.65" stroke-width="1" />` +
          `<text x="${(lx + laneW / 2).toFixed(1)}" y="${(topY + 21).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" font-size="12" font-weight="600">${esc(lane)}</text>`
      );
    });
  }

  return {
    svgBody: [...laneBackdrop, ...out].join("\n"),
    width: Math.ceil(totalW),
    height: Math.ceil(totalH),
    nodeCount: steps.length,
    edgeCount,
    boxes,
  };
}
