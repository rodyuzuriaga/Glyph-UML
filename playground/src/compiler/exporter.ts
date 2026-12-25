export type ExportFormat = "svg" | "png" | "webp" | "pdf";
export type ExportScalePreset =
  | "0.5x"
  | "0.75x"
  | "1x"
  | "1.5x"
  | "2x"
  | "3x"
  | "4x"
  | "1280w"
  | "1920w";

export interface ExportPresetRow {
  id: string;
  scale: ExportScalePreset;
  format: ExportFormat;
  suffix: string;
  transparent: boolean;
  scope: "full" | "selection";
  padding: 0 | 16 | 32 | 64;
  embedSource: boolean;
}

export function resolveExportDimensions(
  baseW: number,
  baseH: number,
  scalePreset: ExportScalePreset,
  padding: number
): { width: number; height: number; multiplier: number; dpi: number } {
  const paddedW = Math.max(1, baseW + padding * 2);
  const paddedH = Math.max(1, baseH + padding * 2);

  if (scalePreset.endsWith("w")) {
    const targetW = parseInt(scalePreset.slice(0, -1), 10) || paddedW;
    const mult = targetW / paddedW;
    return {
      width: Math.round(targetW),
      height: Math.round(paddedH * mult),
      multiplier: mult,
      dpi: Math.round(96 * mult),
    };
  }

  const mult = parseFloat(scalePreset.replace("x", "")) || 1;
  return {
    width: Math.round(paddedW * mult),
    height: Math.round(paddedH * mult),
    multiplier: mult,
    dpi: Math.round(96 * mult),
  };
}

export function prepareExportSvg(
  rawSvg: string,
  baseW: number,
  baseH: number,
  opts: {
    transparent: boolean;
    paperBg: string;
    padding: number;
    embedSource: boolean;
    glyphSource: string;
  }
): string {
  const pad = opts.padding;
  const totalW = baseW + pad * 2;
  const totalH = baseH + pad * 2;

  let body = rawSvg
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "");

  if (opts.transparent) {
    body = body.replace(/<rect x="0" y="0" width="[^"]+" height="[^"]+" fill="[^"]+" \/>/, "");
  }

  const metaTag = opts.embedSource
    ? `<metadata class="glyph-source"><![CDATA[${opts.glyphSource.replace(/]]>/g, "]]]]><![CDATA[>")}]]></metadata>\n`
    : "";

  const bgRect = opts.transparent
    ? ""
    : `<rect x="${-pad}" y="${-pad}" width="${totalW}" height="${totalH}" fill="${opts.paperBg}" />\n`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="${-pad} ${-pad} ${totalW} ${totalH}" role="img">\n${metaTag}${bgRect}${body}\n</svg>`;
}

export function extractEmbeddedGlyphSource(svgText: string): string | null {
  const match = svgText.match(/<metadata class="glyph-source"><!\[CDATA\[([\s\S]*?)\]\]><\/metadata>/);
  return match ? match[1] : null;
}

function buildPdfFromJpeg(
  jpegBytes: Uint8Array,
  pixelW: number,
  pixelH: number,
  pageW: number,
  pageH: number
): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  offsets.push(cursor);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets.push(cursor);
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  const wPt = pageW.toFixed(2);
  const hPt = pageH.toFixed(2);
  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(cursor);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pixelW} /Height ${pixelH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  const streamBody = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(cursor);
  pushStr(`5 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream\nendobj\n`);

  const xrefPos = cursor;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out = new Uint8Array(cursor);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function executeExportPreset(params: {
  rawSvg: string;
  baseW: number;
  baseH: number;
  baseFilename: string;
  paperBg: string;
  glyphSource: string;
  preset: ExportPresetRow;
}): Promise<string> {
  const { preset, baseW, baseH, paperBg, glyphSource } = params;
  const stem = params.baseFilename.replace(/\.[^.]+$/, "") || "diagram";
  const filename = `${stem}${preset.suffix}.${preset.format}`;
  const svgStr = prepareExportSvg(params.rawSvg, baseW, baseH, {
    transparent: preset.format === "pdf" ? false : preset.transparent,
    paperBg: preset.transparent && preset.format === "pdf" ? "#ffffff" : paperBg,
    padding: preset.padding,
    embedSource: preset.embedSource,
    glyphSource,
  });

  if (preset.format === "svg") {
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    triggerDownload(blob, filename);
    return filename;
  }

  const dims = resolveExportDimensions(baseW, baseH, preset.scale, preset.padding);
  const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to rasterize SVG for export"));
      el.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, dims.width);
    canvas.height = Math.max(1, dims.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (!preset.transparent || preset.format === "pdf") {
      ctx.fillStyle = preset.transparent ? "#ffffff" : paperBg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    if (preset.format === "pdf") {
      const jpegBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("JPEG encoding failed"))),
          "image/jpeg",
          0.96
        );
      });
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const pdfBytes = buildPdfFromJpeg(
        jpegBytes,
        canvas.width,
        canvas.height,
        (baseW + preset.padding * 2) * 0.75,
        (baseH + preset.padding * 2) * 0.75
      );
      const buf = pdfBytes.buffer.slice(
        pdfBytes.byteOffset,
        pdfBytes.byteOffset + pdfBytes.byteLength
      ) as ArrayBuffer;
      triggerDownload(new Blob([buf], { type: "application/pdf" }), filename);
      return filename;
    }

    const mime = preset.format === "webp" ? "image/webp" : "image/png";
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`${preset.format.toUpperCase()} encoding failed`))),
        mime,
        0.95
      );
    });
    triggerDownload(outBlob, filename);
    return filename;
  } finally {
    URL.revokeObjectURL(url);
  }
}
