import { useMemo, useRef } from "react";
import type { CompileDiagnostic, DiagramMode } from "../compiler/glyph";

interface CodeDrawerProps {
  filename: string;
  code: string;
  mode: DiagramMode | null;
  elapsedMs: number | null;
  error: CompileDiagnostic | null;
  onChange: (value: string) => void;
}

const KEYWORD_RE =
  /^(mode|theme|direction|routing|title|frame|group|class|table|actor|boundary|control|entity|package|usecase)\b/;
const TYPE_RE = /\b(Int|String|Decimal|Date|Float|UUID|Boolean|Timestamp|Money|Receipt|Secret|OrderStatus|Result|void|u32|i32|f64)\b/g;

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlightLine(raw: string): string {
  if (/^\s*\/\//.test(raw)) {
    return `<span class="text-[#9CA3AF] italic">${escapeHtml(raw)}</span>`;
  }
  let html = escapeHtml(raw);

  // Strings
  html = html.replace(
    /"([^"\\]|\\.)*"/g,
    (m) => `<span class="text-[#E4E4E7]">${m}</span>`
  );

  // Leading keywords in Mint
  html = html.replace(
    /^(\s*)(mode|theme|direction|routing|title|frame|group|class|table|actor|boundary|control|entity|package|usecase)\b/,
    `$1<span class="text-[#34D399] font-medium">$2</span>`
  );

  // Inline [pk] and [fk] badges
  html = html.replace(
    /\[pk\]/gi,
    `<span class="px-1 rounded bg-amber-500/20 text-amber-300">[pk]</span>`
  );
  html = html.replace(
    /\[fk\]/gi,
    `<span class="px-1 rounded bg-cyan-500/20 text-cyan-300">[fk]</span>`
  );

  // Arrows
  html = html.replace(
    /(--\|&gt;|&lt;-&gt;|--&gt;|\*-&gt;|o-&gt;|-&gt;|--)/g,
    `<span class="text-[#22D3EE]">$1</span>`
  );

  // Types
  if (!KEYWORD_RE.test(raw.trim())) {
    html = html.replace(TYPE_RE, `<span class="text-[#67E8F9]">$1</span>`);
  }

  return html || " ";
}

export function CodeDrawer({
  filename,
  code,
  mode,
  elapsedMs,
  error,
  onChange,
}: CodeDrawerProps) {
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);

  const lines = useMemo(() => code.split(/\r?\n/), [code]);
  const highlightedHtml = useMemo(
    () =>
      lines
        .map((line, idx) => {
          const isErr = error?.line === idx + 1;
          const cls = isErr ? "bg-[#7F1D1D]/35 underline decoration-[#F87171] decoration-wavy" : "";
          return `<div class="${cls}">${highlightLine(line)}</div>`;
        })
        .join(""),
    [lines, error]
  );

  const syncScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const top = e.currentTarget.scrollTop;
    const left = e.currentTarget.scrollLeft;
    if (gutterRef.current) gutterRef.current.scrollTop = top;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = top;
      highlightRef.current.scrollLeft = left;
    }
  };

  return (
    <aside
      aria-label="GlyphUML source editor"
      className="w-[410px] shrink-0 h-full bg-[#111318] border-l border-white/[0.08] flex flex-col min-h-0"
    >
      <div className="h-9 px-3.5 border-b border-white/[0.08] flex items-center justify-between text-[12px] shrink-0">
        <span className="font-mono text-[#F4F4F5] truncate">{filename}</span>
        <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA] shrink-0">
          {mode ? `${mode} · ${elapsedMs !== null ? elapsedMs.toFixed(2) : "0.00"} ms` : "syntax"}
        </span>
      </div>

      <div className="flex-1 min-h-0 flex overflow-hidden relative bg-[#090A0D]">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 py-3.5 pr-2 text-right font-mono text-[12px] leading-6 text-[#8E8E98] select-none bg-[#0C0E13] border-r border-white/[0.06] overflow-hidden shrink-0"
        >
          {lines.map((_, i) => (
            <div
              key={i}
              className={error?.line === i + 1 ? "text-[#FCA5A5] font-semibold" : ""}
            >
              {i + 1}
            </div>
          ))}
        </div>

        <div className="flex-1 min-w-0 h-full relative overflow-hidden">
          <pre
            ref={highlightRef}
            aria-hidden="true"
            className="absolute inset-0 m-0 p-3.5 font-mono text-[12.5px] leading-6 text-[#A1A1AA] pointer-events-none overflow-hidden whitespace-pre"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
          <textarea
            aria-label="GlyphUML source"
            data-testid="glyph-editor"
            value={code}
            onScroll={syncScroll}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            className="absolute inset-0 w-full h-full p-3.5 bg-transparent text-transparent caret-[#10B981] font-mono text-[12.5px] leading-6 outline-none resize-none whitespace-pre overflow-auto overscroll-contain selection:bg-[#10B981]/25"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="m-3 p-3 rounded-lg bg-[#271014] border border-[#7F1D1D]/70 text-[12px] font-mono text-[#FCA5A5] space-y-1 shrink-0"
        >
          <div>
            error[L{error.line}:C{error.col}]: {error.message}
          </div>
          {error.sourceLine && (
            <div className="text-[#F87171]/75 truncate">{error.sourceLine}</div>
          )}
        </div>
      )}
    </aside>
  );
}
