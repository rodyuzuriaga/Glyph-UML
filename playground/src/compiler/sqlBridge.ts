export type SqlDialect = "postgresql" | "mysql" | "sqlite" | "prisma";

export interface SemanticWarning {
  line: number;
  message: string;
}

interface ParsedColumn {
  name: string;
  type: string;
  pk: boolean;
  fk: boolean;
  uk: boolean;
  nullable: boolean;
  refTable?: string;
  refColumn?: string;
}

interface ParsedTable {
  name: string;
  columns: ParsedColumn[];
  line: number;
}

function cleanSqlIdent(raw: string): string {
  return raw.replace(/[`"[\]]/g, "").trim();
}

function sanitizeGlyphIdent(raw: string): string {
  const clean = cleanSqlIdent(raw).replace(/[^a-zA-Z0-9_]+/g, "_");
  return /^[a-zA-Z_]/.test(clean) ? clean : `T_${clean}`;
}

/**
 * Parses PostgreSQL, MySQL, or SQLite CREATE TABLE DDL statements into clean .glyph schema code
 * with Crow's Foot ER relationships automatically inferred from FOREIGN KEY / REFERENCES clauses.
 */
export function importSqlDdlToGlyph(sql: string): string {
  const withoutComments = sql
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

  const tables: ParsedTable[] = [];
  const relations: Array<{ from: string; to: string; label: string }> = [];

  const tableRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[a-zA-Z0-9_`"\[\]]+\.)?([a-zA-Z0-9_`"\[\]]+)\s*\(([\s\S]*?)\)\s*;/gi;
  let match: RegExpExecArray | null;

  while ((match = tableRe.exec(withoutComments)) !== null) {
    const tableName = sanitizeGlyphIdent(match[1]);
    const body = match[2];

    // Split top-level comma-separated definitions (respecting parentheses in DECIMAL(10,2))
    const defs: string[] = [];
    let depth = 0;
    let cur = "";
    for (const ch of body) {
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) {
        if (cur.trim()) defs.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) defs.push(cur.trim());

    const columns: ParsedColumn[] = [];
    const pkCols = new Set<string>();
    const fkCols = new Set<string>();

    for (const def of defs) {
      const upper = def.toUpperCase();

      // Table-level PRIMARY KEY (col1, col2)
      const tblPk = def.match(/^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (tblPk) {
        for (const c of tblPk[1].split(",")) pkCols.add(cleanSqlIdent(c));
        continue;
      }

      // Table-level FOREIGN KEY (col) REFERENCES Target(id)
      const tblFk = def.match(
        /^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+(?:[a-zA-Z0-9_`"\[\]]+\.)?([a-zA-Z0-9_`"\[\]]+)\s*\(([^)]+)\)/i
      );
      if (tblFk) {
        const col = cleanSqlIdent(tblFk[1].split(",")[0]);
        const target = sanitizeGlyphIdent(tblFk[2]);
        fkCols.add(col);
        relations.push({ from: target, to: tableName, label: col });
        continue;
      }

      if (/^(?:CONSTRAINT|UNIQUE|INDEX|KEY|CHECK)\b/i.test(upper)) continue;

      const colMatch = def.match(/^([a-zA-Z0-9_`"\[\]]+)\s+([a-zA-Z0-9_]+(?:\([^)]*\))?)/);
      if (!colMatch) continue;

      const colName = cleanSqlIdent(colMatch[1]);
      const colType = colMatch[2].replace(/\s+/g, "");
      const isPk = /\bPRIMARY\s+KEY\b/i.test(def);
      const isUk = /\bUNIQUE\b/i.test(def);
      const refMatch = def.match(
        /\bREFERENCES\s+(?:[a-zA-Z0-9_`"\[\]]+\.)?([a-zA-Z0-9_`"\[\]]+)\s*(?:\(([^)]+)\))?/i
      );
      const isFk = Boolean(refMatch);
      if (refMatch) {
        relations.push({
          from: sanitizeGlyphIdent(refMatch[1]),
          to: tableName,
          label: colName,
        });
      }

      columns.push({
        name: colName,
        type: colType,
        pk: isPk,
        fk: isFk,
        uk: isUk,
        nullable: !/\bNOT\s+NULL\b/i.test(def) && !isPk,
      });
    }

    for (const c of columns) {
      if (pkCols.has(c.name)) c.pk = true;
      if (fkCols.has(c.name)) c.fk = true;
    }

    if (columns.length > 0) {
      tables.push({ name: tableName, columns, line: 1 });
    }
  }

  if (tables.length === 0) {
    throw new Error("No valid CREATE TABLE statements found in SQL input");
  }

  const out: string[] = [
    "mode schema",
    "theme academic",
    "routing ortho",
    'title "Database ER Schema"',
    "",
  ];

  for (const t of tables) {
    out.push(`table ${t.name} {`);
    for (const c of t.columns) {
      const badge = c.pk ? " [pk]" : c.fk ? " [fk]" : c.uk ? " [uk]" : "";
      const vis = c.pk ? "+" : c.fk ? "#" : "+";
      out.push(`  ${vis}${c.name}: ${c.type}${badge}`);
    }
    out.push("}");
    out.push("");
  }

  for (const r of relations) {
    out.push(`${r.from} ||--o{ ${r.to} : "${r.label}" [from="1", to="0..*"]`);
  }

  return `${out.join("\n").trim()}\n`;
}

function parseGlyphTables(source: string): {
  tables: ParsedTable[];
  edges: Array<{ from: string; to: string; label: string; line: number }>;
} {
  const lines = source.split(/\r?\n/);
  const tables: ParsedTable[] = [];
  const edges: Array<{ from: string; to: string; label: string; line: number }> = [];

  let current: ParsedTable | null = null;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith("//")) continue;

    if (!current) {
      const blk = raw.match(/^(?:class|table)\s+([a-zA-Z0-9_]+)[^{]*\{/);
      if (blk) {
        current = { name: blk[1], columns: [], line: i + 1 };
        continue;
      }
      const edge = raw.match(
        /^([a-zA-Z0-9_]+)\s*(?:\|\|--o\{|\}\|--\|\||\|\|--\|\||\}o--o\{|--\|>|<->|-->|\*->|o->|->|--)\s*([a-zA-Z0-9_]+)(?:\s*:\s*"([^"]*)")?/
      );
      if (edge) {
        edges.push({ from: edge[1], to: edge[2], label: edge[3] ?? "", line: i + 1 });
      }
    } else {
      if (raw.startsWith("}")) {
        tables.push(current);
        current = null;
        continue;
      }
      if (raw.includes("(") && raw.includes(")")) continue;
      const pk = /\[pk\]/i.test(raw);
      const fk = /\[fk\]/i.test(raw);
      const uk = /\[uk\]/i.test(raw);
      const stripped = raw.replace(/\[[^\]]*\]/g, "").trim();
      const parts = stripped.split(":");
      if (parts.length >= 1) {
        const name = parts[0].trim().replace(/^[+\-#~]/, "");
        const type = (parts[1] ?? "String").trim() || "String";
        if (name) {
          current.columns.push({ name, type, pk, fk, uk, nullable: !pk });
        }
      }
    }
  }
  return { tables, edges };
}

function mapTypeForDialect(raw: string, dialect: SqlDialect): string {
  const t = raw.trim().toLowerCase();
  if (dialect === "prisma") {
    if (t.startsWith("int") || t === "bigint" || t === "serial") return "Int";
    if (t.startsWith("decimal") || t.startsWith("numeric") || t === "float" || t === "double") return "Decimal";
    if (t.startsWith("bool")) return "Boolean";
    if (t.startsWith("date") || t.startsWith("time")) return "DateTime";
    if (t === "json" || t === "jsonb") return "Json";
    return "String";
  }
  if (dialect === "postgresql") {
    if (t === "string" || t === "varchar") return "VARCHAR(255)";
    if (t === "int" || t === "integer") return "INTEGER";
    if (t === "bigint") return "BIGINT";
    if (t === "uuid") return "UUID";
    if (t === "decimal" || t === "money") return "NUMERIC(12,2)";
    if (t === "float") return "DOUBLE PRECISION";
    if (t === "boolean" || t === "bool") return "BOOLEAN";
    if (t === "date") return "DATE";
    if (t === "timestamp" || t === "datetime") return "TIMESTAMPTZ";
    return raw.toUpperCase();
  }
  if (dialect === "mysql") {
    if (t === "string") return "VARCHAR(255)";
    if (t === "uuid") return "CHAR(36)";
    if (t === "int" || t === "integer") return "INT";
    if (t === "decimal" || t === "money") return "DECIMAL(12,2)";
    if (t === "boolean" || t === "bool") return "TINYINT(1)";
    if (t === "timestamp" || t === "datetime") return "DATETIME";
    return raw.toUpperCase();
  }
  // sqlite
  if (t.startsWith("int") || t === "bigint" || t.startsWith("bool")) return "INTEGER";
  if (t.startsWith("dec") || t === "float" || t === "double" || t === "money") return "REAL";
  return "TEXT";
}

/**
 * Exports a .glyph schema diagram to executable PostgreSQL, MySQL, SQLite DDL, or Prisma Schema.
 */
export function exportGlyphToSql(source: string, dialect: SqlDialect): string {
  const { tables, edges } = parseGlyphTables(source);
  if (tables.length === 0) {
    return `-- No class/table blocks found in current .glyph diagram\n`;
  }

  if (dialect === "prisma") {
    const out: string[] = [
      "// Generated by GlyphUML DB Builder",
      "datasource db {",
      '  provider = "postgresql"',
      '  url      = env("DATABASE_URL")',
      "}",
      "",
    ];
    for (const t of tables) {
      out.push(`model ${t.name} {`);
      for (const c of t.columns) {
        const pt = mapTypeForDialect(c.type, "prisma");
        const attrs: string[] = [];
        if (c.pk) attrs.push("@id");
        if (c.uk) attrs.push("@unique");
        const suffix = attrs.length ? ` ${attrs.join(" ")}` : "";
        out.push(`  ${c.name.padEnd(18)} ${pt}${suffix}`);
      }
      out.push("}");
      out.push("");
    }
    return out.join("\n").trim() + "\n";
  }

  const pkByTable = new Map<string, string>();
  for (const t of tables) {
    const pkCol = t.columns.find((c) => c.pk)?.name ?? t.columns[0]?.name ?? "id";
    pkByTable.set(t.name, pkCol);
  }

  const out: string[] = [`-- Generated by GlyphUML DB Builder (${dialect.toUpperCase()})`, ""];

  for (const t of tables) {
    out.push(`CREATE TABLE ${t.name} (`);
    const colLines: string[] = [];
    for (const c of t.columns) {
      const dt = mapTypeForDialect(c.type, dialect);
      const flags: string[] = [];
      if (c.pk) flags.push("PRIMARY KEY");
      else if (c.uk) flags.push("UNIQUE NOT NULL");
      else flags.push("NOT NULL");
      colLines.push(`  ${c.name} ${dt} ${flags.join(" ")}`);
    }

    // Add FOREIGN KEY constraints for edges pointing into this table
    const incoming = edges.filter((e) => e.to === t.name && pkByTable.has(e.from));
    for (const e of incoming) {
      const fkCol =
        t.columns.find((c) => c.fk && c.name.toLowerCase().includes(e.from.toLowerCase()))?.name ??
        t.columns.find((c) => c.fk)?.name;
      if (fkCol) {
        colLines.push(`  FOREIGN KEY (${fkCol}) REFERENCES ${e.from}(${pkByTable.get(e.from)})`);
      }
    }

    out.push(colLines.join(",\n"));
    out.push(");");
    out.push("");
  }

  return out.join("\n").trim() + "\n";
}

/**
 * Semantic Type Checker for .glyph schema/ER models:
 * - Verifies every table/class has a primary key in ER mode
 * - Verifies relation endpoints reference declared entities
 */
export function validateSchemaSemantics(source: string): SemanticWarning[] {
  const { tables, edges } = parseGlyphTables(source);
  if (tables.length === 0) return [];

  const warnings: SemanticWarning[] = [];
  const tableNames = new Set(tables.map((t) => t.name));

  for (const t of tables) {
    if (t.columns.length > 0 && !t.columns.some((c) => c.pk)) {
      warnings.push({
        line: t.line,
        message: `Entity '${t.name}' has no [pk] primary key column`,
      });
    }
  }

  for (const e of edges) {
    if (!tableNames.has(e.from)) {
      warnings.push({
        line: e.line,
        message: `Relation source '${e.from}' is not declared as a class or table`,
      });
    }
    if (!tableNames.has(e.to)) {
      warnings.push({
        line: e.line,
        message: `Relation target '${e.to}' is not declared as a class or table`,
      });
    }
  }

  return warnings;
}

/**
 * Converts arbitrary JSON data into an interactive .glyph object graph / mindmap.
 */
export function importJsonToGlyph(jsonText: string, rootName = "Root"): string {
  const data: unknown = JSON.parse(jsonText);
  const lines: string[] = [
    "mode mindmap",
    "theme academic",
    `title "JSON Structure: ${rootName}"`,
    "",
  ];
  let counter = 0;

  const walk = (val: unknown, label: string, depth: number) => {
    if (counter > 120) return;
    counter++;
    const indent = "  ".repeat(depth);
    if (val === null || typeof val !== "object") {
      const display = typeof val === "string" ? `${label}: \\"${val.slice(0, 28)}\\"` : `${label}: ${String(val)}`;
      lines.push(`${indent}* "${display}"`);
      return;
    }
    if (Array.isArray(val)) {
      lines.push(`${indent}* "${label} [${val.length}]"`);
      val.slice(0, 8).forEach((item, idx) => walk(item, `[${idx}]`, depth + 1));
      return;
    }
    lines.push(`${indent}* "${label}"`);
    for (const [k, v] of Object.entries(val as Record<string, unknown>).slice(0, 12)) {
      walk(v, k, depth + 1);
    }
  };

  walk(data, rootName, 0);
  return `${lines.join("\n")}\n`;
}
