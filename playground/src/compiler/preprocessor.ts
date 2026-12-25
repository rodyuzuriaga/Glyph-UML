/**
 * GlyphUML Preprocessor:
 * Evaluates `!define NAME VALUE` directives before lexing so large models can share
 * reusable tokens, colors, stereotypes, or prefixes cleanly.
 */
export function preprocessGlyph(source: string): string {
  const defines = new Map<string, string>();
  const outLines: string[] = [];

  for (const raw of source.split(/\r?\n/)) {
    const defMatch = raw.match(/^\s*!define\s+([A-Za-z_][A-Za-z0-9_]*)\s+(.+?)\s*$/);
    if (defMatch) {
      defines.set(defMatch[1], defMatch[2]);
      outLines.push(""); // preserve line numbers for diagnostics
      continue;
    }

    let line = raw;
    if (defines.size > 0 && !/^\s*\/\//.test(line)) {
      for (const [k, v] of defines.entries()) {
        const re = new RegExp(`\\b${k}\\b`, "g");
        line = line.replace(re, v);
      }
    }
    outLines.push(line);
  }

  return outLines.join("\n");
}
