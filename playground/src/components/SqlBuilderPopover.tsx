import { useMemo, useState } from "react";
import { Check, Copy, Database, Download } from "lucide-react";
import {
  exportGlyphToSql,
  importSqlDdlToGlyph,
  type SqlDialect,
} from "../compiler/sqlBridge";

interface SqlBuilderPopoverProps {
  open: boolean;
  onClose: () => void;
  glyphSource: string;
  onApplyGlyph: (glyph: string, notice: string) => void;
}

const DIALECTS: Array<{ id: SqlDialect; label: string; ext: string }> = [
  { id: "postgresql", label: "PostgreSQL", ext: "sql" },
  { id: "mysql", label: "MySQL", ext: "sql" },
  { id: "sqlite", label: "SQLite", ext: "sql" },
  { id: "prisma", label: "Prisma", ext: "prisma" },
];

const SAMPLE_SQL = `CREATE TABLE users (
  id UUID PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE orders (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  total NUMERIC(12,2) NOT NULL,
  status VARCHAR(32) NOT NULL
);`;

export function SqlBuilderPopover({
  open,
  onClose,
  glyphSource,
  onApplyGlyph,
}: SqlBuilderPopoverProps) {
  const [tab, setTab] = useState<"export" | "import">("export");
  const [dialect, setDialect] = useState<SqlDialect>("postgresql");
  const [sqlInput, setSqlInput] = useState(SAMPLE_SQL);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generated = useMemo(
    () => exportGlyphToSql(glyphSource, dialect),
    [glyphSource, dialect]
  );

  if (!open) return null;

  const activeDialect = DIALECTS.find((d) => d.id === dialect) ?? DIALECTS[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(generated);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([generated], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `schema.${activeDialect.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    try {
      setErrorMsg(null);
      const glyph = importSqlDdlToGlyph(sqlInput);
      onApplyGlyph(glyph, "Generated ER schema from SQL DDL");
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        role="dialog"
        aria-label="Database SQL Builder"
        data-testid="sql-builder-popover"
        className="absolute right-0 mt-2 w-[420px] rounded-xl bg-[#111318]/96 backdrop-blur-xl border border-white/[0.12] shadow-2xl z-50 text-[#F4F4F5] overflow-hidden"
      >
        <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[12px] font-medium">
            <Database className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.6} />
            DB Builder (SQL)
          </span>
          <div className="flex rounded-lg bg-[#090A0D] p-0.5 border border-white/[0.08] text-[11px]">
            <button
              type="button"
              onClick={() => setTab("export")}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                tab === "export"
                  ? "bg-white/[0.12] text-[#F4F4F5]"
                  : "text-[#A1A1AA] hover:text-[#F4F4F5]"
              }`}
            >
              Export DDL
            </button>
            <button
              type="button"
              onClick={() => setTab("import")}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                tab === "import"
                  ? "bg-white/[0.12] text-[#F4F4F5]"
                  : "text-[#A1A1AA] hover:text-[#F4F4F5]"
              }`}
            >
              Import SQL
            </button>
          </div>
        </div>

        {tab === "export" ? (
          <div className="p-3 space-y-2.5">
            <div className="flex items-center gap-1">
              {DIALECTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDialect(d.id)}
                  className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium transition-colors ${
                    dialect === d.id
                      ? "bg-[#F4F4F5] text-[#090A0D]"
                      : "bg-[#090A0D] text-[#A1A1AA] hover:text-[#F4F4F5] border border-white/[0.08]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <pre
              data-testid="sql-export-preview"
              className="p-3 rounded-lg bg-[#090A0D] border border-white/[0.08] font-mono text-[11px] leading-5 text-[#D4D4D8] max-h-[240px] overflow-auto whitespace-pre"
            >
              {generated}
            </pre>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="h-8 px-3 rounded-lg bg-[#090A0D] border border-white/[0.1] hover:border-white/[0.2] text-[12px] text-[#F4F4F5] flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="h-8 px-3 rounded-lg bg-[#F4F4F5] hover:bg-white text-[#090A0D] text-[12px] font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .{activeDialect.ext}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-3 space-y-2.5">
            <label className="block text-[11px] text-[#A1A1AA]">
              Paste PostgreSQL, MySQL, or SQLite CREATE TABLE statements:
            </label>
            <textarea
              aria-label="SQL DDL input"
              data-testid="sql-import-input"
              value={sqlInput}
              onChange={(e) => setSqlInput(e.target.value)}
              rows={9}
              spellCheck={false}
              className="w-full p-2.5 rounded-lg bg-[#090A0D] border border-white/[0.1] font-mono text-[11.5px] leading-5 text-[#F4F4F5] outline-none focus:border-[#10B981] resize-none"
            />
            {errorMsg && (
              <div role="alert" className="text-[11px] font-mono text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleImport}
                className="h-8 px-3.5 rounded-lg bg-[#F4F4F5] hover:bg-white text-[#090A0D] text-[12px] font-semibold"
              >
                Build ER Diagram
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
