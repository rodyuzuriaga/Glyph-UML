import { resolveThemeById, type ThemeConfig } from "./themes";
import { preprocessGlyph } from "./preprocessor";
import { compileActivityDiagram } from "./modes/activity";
import { compileGanttDiagram } from "./modes/gantt";
import { compileStateDiagram } from "./modes/stateMachine";
import { compileTimingDiagram } from "./modes/timing";
import { compileWireframeDiagram } from "./modes/wireframe";

export type DiagramMode =
  | "flow"
  | "sequence"
  | "schema"
  | "mindmap"
  | "activity"
  | "state"
  | "gantt"
  | "timing"
  | "wireframe";
export type Direction = "right" | "down";
export type RoutingStyle = "ortho" | "curved";
export type NodeShape =
  | "box"
  | "rounded"
  | "cylinder"
  | "diamond"
  | "pill"
  | "actor"
  | "boundary"
  | "control"
  | "entity"
  | "package"
  | "usecase"
  | "note"
  | "component"
  | "node"
  | "state"
  | "start"
  | "end";
export type EdgeKind =
  | "solid"
  | "dashed"
  | "bi"
  | "inherit"
  | "compose"
  | "aggregate"
  | "line"
  | "er_one_many"
  | "er_many_one"
  | "er_one_one"
  | "er_many_many";

export interface CompileDiagnostic {
  line: number;
  col: number;
  message: string;
  sourceLine: string;
}

export interface CompileResult {
  svg: string;
  width: number;
  height: number;
  nodeCount: number;
  edgeCount: number;
  elapsedMs: number;
  mode: DiagramMode;
  theme: ThemeConfig;
  routing: RoutingStyle;
  positions: Record<string, { x: number; y: number }>;
  boxes: Record<string, { x: number; y: number; w: number; h: number }>;
}

interface Token {
  kind:
    | "ident"
    | "str"
    | "colon"
    | "comma"
    | "eq"
    | "lbrace"
    | "rbrace"
    | "lbracket"
    | "rbracket"
    | "arrow_solid"
    | "arrow_dashed"
    | "arrow_bi"
    | "arrow_inherit"
    | "arrow_compose"
    | "arrow_aggregate"
    | "arrow_line"
    | "arrow_er_one_many"
    | "arrow_er_many_one"
    | "arrow_er_one_one"
    | "arrow_er_many_many"
    | "newline"
    | "eof";
  val: string;
  line: number;
  col: number;
}

interface NodeDecl {
  id: string;
  label: string;
  subtitle: string | null;
  shape: NodeShape;
  group: string | null;
  accent: string | null;
  pos: { x: number; y: number } | null;
  size: { w: number; h: number } | null;
}

interface GroupDecl {
  id: string;
  label: string;
  members: string[];
}

interface EdgeDecl {
  from: string;
  to: string;
  kind: EdgeKind;
  label: string | null;
  fromMult: string | null;
  toMult: string | null;
  dashed: boolean;
}

interface SchemaField {
  visibility: string;
  name: string;
  fieldType: string;
  badge: string | null;
}

interface SchemaBlock {
  id: string;
  title: string;
  subtitle: string | null;
  stereotype: string | null;
  fields: SchemaField[];
  methods: string[];
  pos: { x: number; y: number } | null;
  size: { w: number; h: number } | null;
}

interface SeqFragment {
  kind: "alt" | "opt" | "loop";
  label: string;
  startEdgeIdx: number;
  endEdgeIdx: number;
  dividers: Array<{ edgeIdx: number; label: string }>;
}

interface SeqActivation {
  participantId: string;
  startEdgeIdx: number;
  endEdgeIdx: number;
}

interface MindMapNode {
  id: string;
  label: string;
  depth: number;
  children: MindMapNode[];
}

interface Document {
  mode: DiagramMode;
  themeId: string;
  direction: Direction;
  routing: RoutingStyle;
  title: string | null;
  frame: string | null;
  autonumber: boolean;
  nodes: NodeDecl[];
  groups: GroupDecl[];
  edges: EdgeDecl[];
  schemas: SchemaBlock[];
  seqFragments: SeqFragment[];
  seqActivations: SeqActivation[];
  mindmapRoots: MindMapNode[];
}

function parsePos(raw?: string): { x: number; y: number } | null {
  if (!raw) return null;
  const parts = raw.split(",");
  if (parts.length !== 2) return null;
  const x = Number(parts[0].trim());
  const y = Number(parts[1].trim());
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function parseSize(raw?: string): { w: number; h: number } | null {
  if (!raw) return null;
  const parts = raw.split(",");
  if (parts.length !== 2) return null;
  const w = Number(parts[0].trim());
  const h = Number(parts[1].trim());
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 32 || h < 24) return null;
  return { w, h };
}

function tokenize(source: string): Token[] {
  const lines = source.split(/\r?\n/);
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const fail = (msg: string, l: number, c: number): never => {
    const err: CompileDiagnostic = {
      line: l,
      col: c,
      message: msg,
      sourceLine: lines[l - 1] ?? "",
    };
    throw err;
  };

  while (i < source.length) {
    const ch = source[i];
    if (ch === " " || ch === "\t" || ch === "\r") {
      i++;
      col++;
      continue;
    }
    if (ch === "\n") {
      tokens.push({ kind: "newline", val: "\n", line, col });
      i++;
      line++;
      col = 1;
      continue;
    }
    if (ch === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i++;
      continue;
    }

    const sl = line;
    const sc = col;

    if (source.startsWith("||--o{", i)) { tokens.push({ kind: "arrow_er_one_many", val: "||--o{", line: sl, col: sc }); i += 6; col += 6; continue; }
    if (source.startsWith("}|--||", i)) { tokens.push({ kind: "arrow_er_many_one", val: "}|--||", line: sl, col: sc }); i += 6; col += 6; continue; }
    if (source.startsWith("||--||", i)) { tokens.push({ kind: "arrow_er_one_one", val: "||--||", line: sl, col: sc }); i += 6; col += 6; continue; }
    if (source.startsWith("}o--o{", i)) { tokens.push({ kind: "arrow_er_many_many", val: "}o--o{", line: sl, col: sc }); i += 6; col += 6; continue; }
    if (source.startsWith("--|>", i)) { tokens.push({ kind: "arrow_inherit", val: "--|>", line: sl, col: sc }); i += 4; col += 4; continue; }
    if (source.startsWith("<->", i)) { tokens.push({ kind: "arrow_bi", val: "<->", line: sl, col: sc }); i += 3; col += 3; continue; }
    if (source.startsWith("-->", i)) { tokens.push({ kind: "arrow_dashed", val: "-->", line: sl, col: sc }); i += 3; col += 3; continue; }
    if (source.startsWith("*->", i)) { tokens.push({ kind: "arrow_compose", val: "*->", line: sl, col: sc }); i += 3; col += 3; continue; }
    if (source.startsWith("o->", i)) { tokens.push({ kind: "arrow_aggregate", val: "o->", line: sl, col: sc }); i += 3; col += 3; continue; }
    if (source.startsWith("->", i)) { tokens.push({ kind: "arrow_solid", val: "->", line: sl, col: sc }); i += 2; col += 2; continue; }
    if (source.startsWith("--", i)) { tokens.push({ kind: "arrow_line", val: "--", line: sl, col: sc }); i += 2; col += 2; continue; }

    const singleMap: Record<string, Token["kind"]> = {
      ":": "colon",
      ",": "comma",
      "=": "eq",
      "{": "lbrace",
      "}": "rbrace",
      "[": "lbracket",
      "]": "rbracket",
    };
    if (singleMap[ch]) {
      tokens.push({ kind: singleMap[ch], val: ch, line: sl, col: sc });
      i++;
      col++;
      continue;
    }

    if (ch === '"') {
      i++;
      col++;
      let out = "";
      let closed = false;
      while (i < source.length) {
        const c = source[i];
        if (c === '"') { i++; col++; closed = true; break; }
        if (c === "\\" && i + 1 < source.length) { out += source[i + 1]; i += 2; col += 2; continue; }
        if (c === "\n") fail("Unterminated string literal", sl, sc);
        out += c;
        i++;
        col++;
      }
      if (!closed) fail("Unterminated string literal", sl, sc);
      tokens.push({ kind: "str", val: out, line: sl, col: sc });
      continue;
    }

    if (/[a-zA-Z0-9_+\-#~@$\u00C0-\u024F]/.test(ch)) {
      const start = i;
      while (
        i < source.length &&
        !source.startsWith("--|>", i) &&
        !source.startsWith("<->", i) &&
        !source.startsWith("-->", i) &&
        !source.startsWith("*->", i) &&
        !source.startsWith("o->", i) &&
        !source.startsWith("->", i) &&
        !source.startsWith("--", i) &&
        /[a-zA-Z0-9_\-.()<>?/+:#\u00C0-\u024F]/.test(source[i]) &&
        source[i] !== ":"
      ) {
        i++;
        col++;
      }
      tokens.push({ kind: "ident", val: source.slice(start, i), line: sl, col: sc });
      continue;
    }

    fail(`Unexpected character '${ch}'`, sl, sc);
  }

  tokens.push({ kind: "eof", val: "", line, col });
  return tokens;
}

const VALID_THEMES = new Set([
  "academic", "ink", "paper", "vellum", "light",
  "obsidian", "dark", "drafting",
  "swiss", "corporate",
  "blueprint", "cobalt",
  "nord", "slate",
  "sand", "parchment", "archival",
]);

function parseDocument(source: string): Document {
  const lines = source.split(/\r?\n/);

  const doc: Document = {
    mode: "flow",
    themeId: "academic",
    direction: "right",
    routing: "ortho",
    title: null,
    frame: null,
    autonumber: false,
    nodes: [],
    groups: [],
    edges: [],
    schemas: [],
    seqFragments: [],
    seqActivations: [],
    mindmapRoots: [],
  };

  // Fast-path for `mode mindmap` (indented `* "Label"` / `* Label` tree) before standard lexer
  if (/^\s*mode\s+(?:mindmap|wbs)\b/m.test(source)) {
    doc.mode = "mindmap";
    const stack: MindMapNode[] = [];
    let mmIdx = 0;
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith("//")) continue;
      const th = trimmed.match(/^theme\s+(\S+)/);
      if (th && VALID_THEMES.has(th[1].toLowerCase())) { doc.themeId = th[1].toLowerCase(); continue; }
      const ti = trimmed.match(/^title\s+"([^"]*)"/);
      if (ti) { doc.title = ti[1]; continue; }
      if (/^mode\s+/i.test(trimmed)) continue;

      const star = rawLine.match(/^(\s*)(\*+)\s+(.*)$/);
      if (star) {
        const leadingSpaces = star[1].replace(/\t/g, "  ").length;
        const stars = star[2].length;
        const depth = stars > 1 ? stars - 1 : Math.floor(leadingSpaces / 2);
        const rawLabel = star[3].trim();
        const label = rawLabel.startsWith('"') && rawLabel.endsWith('"') ? rawLabel.slice(1, -1) : rawLabel;
        const node: MindMapNode = { id: `mm_${++mmIdx}`, label, depth, children: [] };
        while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
          stack.pop();
        }
        if (stack.length === 0) doc.mindmapRoots.push(node);
        else stack[stack.length - 1].children.push(node);
        stack.push(node);
      }
    }
    return doc;
  }

  const tokens = tokenize(source);
  let pos = 0;
  const activeFragments: SeqFragment[] = [];
  const activeActivations = new Map<string, number>();
  const nodeIndex = new Map<string, number>();

  const peek = () => tokens[pos] ?? tokens[tokens.length - 1];
  const bump = () => {
    const t = peek();
    if (pos + 1 < tokens.length) pos++;
    return t;
  };
  const skipNewlines = () => {
    while (peek().kind === "newline") bump();
  };
  const fail = (tok: Token, message: string): never => {
    const err: CompileDiagnostic = {
      line: tok.line,
      col: tok.col,
      message,
      sourceLine: lines[tok.line - 1] ?? "",
    };
    throw err;
  };

  const ensureNode = (id: string, group: string | null) => {
    const existing = nodeIndex.get(id);
    if (existing !== undefined) {
      if (group && !doc.nodes[existing].group) doc.nodes[existing].group = group;
      return existing;
    }
    const idx = doc.nodes.length;
    doc.nodes.push({
      id,
      label: id,
      subtitle: null,
      shape: "rounded",
      group,
      accent: null,
      pos: null,
      size: null,
    });
    nodeIndex.set(id, idx);
    return idx;
  };

  const expectWordOrStr = (what: string): string => {
    const t = bump();
    if (t.kind === "str" || t.kind === "ident") return t.val;
    return fail(t, `Expected ${what}`);
  };
  const expectIdent = (what: string): string => {
    const t = bump();
    if (t.kind === "ident") return t.val;
    return fail(t, `Expected ${what}`);
  };
  const expectLineEnd = () => {
    const t = peek();
    if (t.kind === "newline") { bump(); return; }
    if (t.kind === "eof" || t.kind === "rbrace") return;
    fail(t, "Unexpected token at end of statement");
  };

  const parseAttrs = (): Record<string, string> => {
    const open = bump();
    const map: Record<string, string> = {};
    while (peek().kind !== "rbracket" && peek().kind !== "eof") {
      const key = expectIdent("attribute key").toLowerCase();
      if (peek().kind === "eq") {
        bump();
        map[key] = expectWordOrStr("attribute value");
      } else {
        map[key] = "true";
      }
      if (peek().kind === "comma") bump();
    }
    const close = bump();
    if (close.kind !== "rbracket") fail(open, "Unclosed attribute block (missing ']')");
    return map;
  };

  const applyNodeAttrs = (node: NodeDecl, attrs: Record<string, string>) => {
    if (attrs.shape) {
      const s = attrs.shape.toLowerCase();
      const map: Record<string, NodeShape> = {
        box: "box", rect: "box", rounded: "rounded",
        cylinder: "cylinder", db: "cylinder", database: "cylinder",
        diamond: "diamond", decision: "diamond",
        pill: "pill", stadium: "pill",
        actor: "actor", person: "actor",
        boundary: "boundary", control: "control", entity: "entity",
        package: "package", folder: "package",
        usecase: "usecase", ellipse: "usecase", oval: "usecase",
        note: "note", comment: "note",
        component: "component", service: "component", container: "component",
        node: "node", device: "node", server: "node",
        state: "state", activity: "state",
        start: "start", initial: "start",
        end: "end", final: "end",
      };
      if (map[s]) node.shape = map[s];
    }
    if (attrs.from || attrs.sub) node.subtitle = attrs.from ?? attrs.sub;
    if (attrs.color || attrs.accent) node.accent = attrs.color ?? attrs.accent;
    if (attrs.at) node.pos = parsePos(attrs.at);
    if (attrs.size) node.size = parseSize(attrs.size);
  };

  const parseTypedNode = (shape: NodeShape, activeGroup: string | null) => {
    bump();
    const id = expectIdent("node identifier");
    let label = id;
    if (peek().kind === "colon") {
      bump();
      label = expectWordOrStr("node label");
    }
    const attrs = peek().kind === "lbracket" ? parseAttrs() : {};
    expectLineEnd();
    const idx = ensureNode(id, activeGroup);
    doc.nodes[idx].label = label;
    doc.nodes[idx].shape = shape;
    applyNodeAttrs(doc.nodes[idx], attrs);
  };

  const arrowKind = (k: Token["kind"]): EdgeKind | null => {
    if (k === "arrow_solid") return "solid";
    if (k === "arrow_dashed") return "dashed";
    if (k === "arrow_bi") return "bi";
    if (k === "arrow_inherit") return "inherit";
    if (k === "arrow_compose") return "compose";
    if (k === "arrow_aggregate") return "aggregate";
    if (k === "arrow_line") return "line";
    if (k === "arrow_er_one_many") return "er_one_many";
    if (k === "arrow_er_many_one") return "er_many_one";
    if (k === "arrow_er_one_one") return "er_one_one";
    if (k === "arrow_er_many_many") return "er_many_many";
    return null;
  };

  const parseSchemaBlock = () => {
    bump();
    const id = expectIdent("schema identifier");
    let stereotype: string | null = null;
    let subtitle: string | null = null;
    let blockPos: { x: number; y: number } | null = null;
    let blockSize: { w: number; h: number } | null = null;
    if (peek().kind === "lbracket") {
      const attrs = parseAttrs();
      stereotype = attrs.stereotype ?? attrs.kind ?? null;
      subtitle = attrs.from ?? attrs.sub ?? null;
      blockPos = parsePos(attrs.at);
      blockSize = parseSize(attrs.size);
    }
    skipNewlines();
    const open = bump();
    if (open.kind !== "lbrace") fail(open, "Expected '{' to open schema block");

    const fields: SchemaField[] = [];
    const methods: string[] = [];

    while (true) {
      skipNewlines();
      if (peek().kind === "rbrace") { bump(); break; }
      if (peek().kind === "eof") fail(open, "Unclosed schema block (missing '}')");

      const parts: string[] = [];
      let badge: string | null = null;
      while (!["newline", "rbrace", "eof"].includes(peek().kind)) {
        if (peek().kind === "lbracket") {
          const attrs = parseAttrs();
          badge = attrs.pk ? "PK" : attrs.fk ? "FK" : attrs.uk ? "UK" : attrs.key ?? null;
        } else {
          parts.push(bump().val);
        }
      }

      const joined = parts.join(" ");
      if (joined.includes("(") && joined.includes(")")) {
        methods.push(joined.replace(/ : /g, ": "));
      } else if (parts.length > 0) {
        let first = parts[0];
        let visibility = "";
        if (/^[+\-#~]/.test(first)) {
          visibility = first[0];
          first = first.slice(1);
        }
        const rest = parts.slice(1).filter((p) => p !== ":");
        let fieldType = rest.join(" ");
        let inlineBadge: string | null = null;
        const last = rest[rest.length - 1];
        if (rest.length >= 2 && (last === "PK" || last === "FK" || last === "UK")) {
          fieldType = rest.slice(0, -1).join(" ");
          inlineBadge = last;
        }
        fields.push({ visibility, name: first, fieldType, badge: badge ?? inlineBadge });
      }
    }

    doc.schemas.push({ id, title: id, subtitle, stereotype, fields, methods, pos: blockPos, size: blockSize });
  };

  const parseStatement = (activeGroup: string | null) => {
    const tok = peek();
    if (tok.kind !== "ident") fail(tok, "Expected directive or statement");

    if (tok.val === "theme") {
      bump();
      const v = expectWordOrStr("theme name").toLowerCase();
      if (!VALID_THEMES.has(v)) {
        fail(tok, `Unknown theme '${v}'. Expected academic, obsidian, swiss, blueprint, nord, or sand`);
      }
      doc.themeId = v;
      expectLineEnd();
      return;
    }
    if (tok.val === "direction") {
      bump();
      const v = expectWordOrStr("direction").toLowerCase();
      if (v === "right" || v === "lr") doc.direction = "right";
      else if (v === "down" || v === "tb" || v === "td") doc.direction = "down";
      else fail(tok, `Unknown direction '${v}'. Expected right or down`);
      expectLineEnd();
      return;
    }
    if (tok.val === "routing") {
      bump();
      const v = expectWordOrStr("routing style").toLowerCase();
      if (v === "ortho" || v === "orthogonal") doc.routing = "ortho";
      else if (v === "curved" || v === "bezier") doc.routing = "curved";
      else fail(tok, `Unknown routing '${v}'. Expected ortho or curved`);
      expectLineEnd();
      return;
    }
    if (tok.val === "mode") {
      bump();
      const v = expectWordOrStr("mode").toLowerCase();
      if (v === "flow" || v === "arch" || v === "architecture" || v === "usecase" || v === "bce") doc.mode = "flow";
      else if (v === "sequence" || v === "seq") doc.mode = "sequence";
      else if (v === "schema" || v === "class" || v === "er" || v === "uml") doc.mode = "schema";
      else if (v === "mindmap" || v === "wbs") doc.mode = "mindmap";
      else fail(tok, `Unknown mode '${v}'. Expected flow, sequence, schema, or mindmap`);
      expectLineEnd();
      return;
    }
    if (tok.val === "autonumber") { bump(); doc.autonumber = true; expectLineEnd(); return; }
    if (tok.val === "activate") {
      bump();
      const id = expectIdent("participant identifier");
      expectLineEnd();
      activeActivations.set(id, doc.edges.length);
      return;
    }
    if (tok.val === "deactivate") {
      bump();
      const id = expectIdent("participant identifier");
      expectLineEnd();
      const startIdx = activeActivations.get(id);
      if (startIdx !== undefined) {
        doc.seqActivations.push({ participantId: id, startEdgeIdx: startIdx, endEdgeIdx: Math.max(startIdx, doc.edges.length - 1) });
        activeActivations.delete(id);
      }
      return;
    }
    if (tok.val === "alt" || tok.val === "opt" || tok.val === "loop") {
      const kind = tok.val;
      bump();
      const label = peek().kind === "str" || peek().kind === "ident" ? expectWordOrStr("fragment condition") : kind;
      expectLineEnd();
      activeFragments.push({ kind, label, startEdgeIdx: doc.edges.length, endEdgeIdx: doc.edges.length, dividers: [] });
      return;
    }
    if (tok.val === "else") {
      bump();
      const label = peek().kind === "str" || peek().kind === "ident" ? expectWordOrStr("else condition") : "else";
      expectLineEnd();
      const top = activeFragments[activeFragments.length - 1];
      if (top) top.dividers.push({ edgeIdx: doc.edges.length, label });
      return;
    }
    if (tok.val === "end" && doc.mode === "sequence" && activeFragments.length > 0) {
      bump();
      expectLineEnd();
      const top = activeFragments.pop();
      if (top) {
        top.endEdgeIdx = Math.max(top.startEdgeIdx, doc.edges.length - 1);
        doc.seqFragments.push(top);
      }
      return;
    }
    if (tok.val === "participant") { parseTypedNode("box", activeGroup); return; }
    if (tok.val === "database") { parseTypedNode("cylinder", activeGroup); return; }
    if (tok.val === "title") { bump(); doc.title = expectWordOrStr("title"); expectLineEnd(); return; }
    if (tok.val === "frame") { bump(); doc.frame = expectWordOrStr("UML frame header"); expectLineEnd(); return; }

    if (tok.val === "actor") { parseTypedNode("actor", activeGroup); return; }
    if (tok.val === "boundary") { parseTypedNode("boundary", activeGroup); return; }
    if (tok.val === "control") { parseTypedNode("control", activeGroup); return; }
    if (tok.val === "entity") { parseTypedNode("entity", activeGroup); return; }
    if (tok.val === "package") { parseTypedNode("package", activeGroup); return; }
    if (tok.val === "usecase") { parseTypedNode("usecase", activeGroup); return; }
    if (tok.val === "note") { parseTypedNode("note", activeGroup); return; }
    if (tok.val === "component") { parseTypedNode("component", activeGroup); return; }
    if (tok.val === "node") { parseTypedNode("node", activeGroup); return; }
    if (tok.val === "state") { parseTypedNode("state", activeGroup); return; }
    if (tok.val === "start") { parseTypedNode("start", activeGroup); return; }
    if (tok.val === "end") { parseTypedNode("end", activeGroup); return; }

    if (tok.val === "group") {
      bump();
      const first = expectWordOrStr("group name");
      let id = first.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      let label = first;
      if (peek().kind === "str") { id = first; label = expectWordOrStr("group label"); }
      skipNewlines();
      const open = bump();
      if (open.kind !== "lbrace") fail(open, "Expected '{' to open group block");
      const group: GroupDecl = { id, label, members: [] };
      doc.groups.push(group);
      while (true) {
        skipNewlines();
        if (peek().kind === "rbrace") { bump(); break; }
        if (peek().kind === "eof") fail(open, "Unclosed group block (missing '}')");
        parseStatement(id);
      }
      for (const n of doc.nodes) {
        if (n.group === id && !group.members.includes(n.id)) group.members.push(n.id);
      }
      return;
    }

    if (tok.val === "class" || tok.val === "table") {
      doc.mode = "schema";
      parseSchemaBlock();
      return;
    }

    const firstId = expectIdent("identifier");
    const ak = arrowKind(peek().kind);
    if (ak) {
      bump();
      const toId = expectIdent("target node identifier");
      let label: string | null = null;
      if (peek().kind === "colon") {
        bump();
        label = expectWordOrStr("edge label");
      }
      const attrs = peek().kind === "lbracket" ? parseAttrs() : {};
      expectLineEnd();
      if (doc.mode !== "schema") {
        ensureNode(firstId, activeGroup);
        ensureNode(toId, activeGroup);
      }
      doc.edges.push({
        from: firstId,
        to: toId,
        kind: ak,
        label,
        fromMult: attrs.from ?? null,
        toMult: attrs.to ?? null,
        dashed: ak === "dashed" || attrs.style?.toLowerCase() === "dashed",
      });
      return;
    }

    const idx = ensureNode(firstId, activeGroup);
    if (peek().kind === "colon") {
      bump();
      doc.nodes[idx].label = expectWordOrStr("node label");
    }
    if (peek().kind === "lbracket") {
      applyNodeAttrs(doc.nodes[idx], parseAttrs());
    }
    expectLineEnd();
  };

  while (true) {
    skipNewlines();
    if (peek().kind === "eof") break;
    parseStatement(null);
  }

  return doc;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function routeEdgeObstacleAware(
  a: Box,
  b: Box,
  e: EdgeDecl,
  dir: Direction,
  routing: RoutingStyle,
  edgeIdx: number,
  allBoxes: Box[]
) {
  const acx = a.x + a.w / 2;
  const acy = a.y + a.h / 2;
  const bcx = b.x + b.w / 2;
  const bcy = b.y + b.h / 2;

  // Deterministic slight lane offset so parallel or corridor edges never overlap
  const laneOffset = ((edgeIdx % 3) - 1) * 10;

  let horizontal =
    dir === "right"
      ? Math.abs(bcx - acx) >= Math.abs(bcy - acy) * 0.75
      : Math.abs(bcx - acx) > Math.abs(bcy - acy) * 1.45;

  // Enforce strict layer exit discipline: never exit sideways into a row strictly below/above in `direction down`,
  // nor exit vertically into a column strictly right/left in `direction right`.
  if (dir === "down" && (b.y >= a.y + a.h - 4 || a.y >= b.y + b.h - 4)) {
    horizontal = false;
  } else if (dir === "right" && (b.x >= a.x + a.w - 4 || a.x >= b.x + b.w - 4)) {
    horizontal = true;
  }

  if (horizontal) {
    const fwd = bcx >= acx;
    const x1 = fwd ? a.x + a.w : a.x;
    const x2 = fwd ? b.x : b.x + b.w;
    const minC = Math.min(x1, x2) + 14;
    const maxC = Math.max(x1, x2) - 14;
    const useCleanVBus = dir === "right" && (b.x >= a.x + a.w - 4 || a.x >= b.x + b.w - 4);
    const rawMidX = useCleanVBus ? (x1 + x2) / 2 : (x1 + x2) / 2 + laneOffset;
    const midX = maxC > minC ? Math.max(minC, Math.min(maxC, rawMidX)) : (x1 + x2) / 2;
    const d =
      routing === "ortho"
        ? Math.abs(acy - bcy) < 4
          ? `M ${x1.toFixed(1)} ${acy.toFixed(1)} L ${x2.toFixed(1)} ${bcy.toFixed(1)}`
          : `M ${x1.toFixed(1)} ${acy.toFixed(1)} L ${midX.toFixed(1)} ${acy.toFixed(1)} L ${midX.toFixed(1)} ${bcy.toFixed(1)} L ${x2.toFixed(1)} ${bcy.toFixed(1)}`
        : (() => {
            const dx = Math.max(36, Math.abs(x2 - x1)) * 0.45;
            const cx1 = fwd ? x1 + dx : x1 - dx;
            const cx2 = fwd ? x2 - dx : x2 + dx;
            return `M ${x1.toFixed(1)} ${acy.toFixed(1)} C ${cx1.toFixed(1)} ${acy.toFixed(1)}, ${cx2.toFixed(1)} ${bcy.toFixed(1)}, ${x2.toFixed(1)} ${bcy.toFixed(1)}`;
          })();
    const s = fwd ? 1 : -1;
    // Place verb label squarely on the longest segment midpoint
    const seg1Len = Math.abs(midX - x1);
    const seg2Len = Math.abs(bcy - acy);
    const seg3Len = Math.abs(x2 - midX);
    let lx = (x1 + x2) / 2;
    let ly = acy;
    if (routing === "ortho" && seg2Len >= 4) {
      if (seg2Len >= seg1Len && seg2Len >= seg3Len) {
        lx = midX;
        ly = (acy + bcy) / 2;
      } else if (seg1Len >= seg3Len) {
        lx = (x1 + midX) / 2;
        ly = acy;
      } else {
        lx = (midX + x2) / 2;
        ly = bcy;
      }
    }
    return {
      d,
      lx,
      ly,
      fm: e.fromMult ? { t: e.fromMult, x: x1 + s * 24, y: acy - 14 } : null,
      tm: e.toMult ? { t: e.toMult, x: x2 - s * 24, y: bcy - 14 } : null,
    };
  }

  // Vertical / diagonal routing: use clean shared bus for strict layer fan-outs (zero staggered kinks)
  const down = bcy >= acy;
  const y1 = down ? a.y + a.h : a.y;
  const y2 = down ? b.y : b.y + b.h;
  const minY = Math.min(y1, y2) + 14;
  const maxY = Math.max(y1, y2) - 14;
  const useCleanBus = dir === "down" && (b.y >= a.y + a.h - 4 || a.y >= b.y + b.h - 4);
  const rawMidY = useCleanBus ? (y1 + y2) / 2 : (y1 + y2) / 2 + laneOffset;
  let midY = maxY > minY ? Math.max(minY, Math.min(maxY, rawMidY)) : (y1 + y2) / 2;

  // Avoid passing midY directly through any intermediate box
  for (const box of allBoxes) {
    if (box.id === a.id || box.id === b.id) continue;
    const minX = Math.min(acx, bcx);
    const maxX = Math.max(acx, bcx);
    if (box.x + box.w > minX && box.x < maxX && midY > box.y - 8 && midY < box.y + box.h + 8) {
      midY = down ? box.y - 22 : box.y + box.h + 22;
    }
  }

  const d =
    routing === "ortho"
      ? Math.abs(acx - bcx) < 4
        ? `M ${acx.toFixed(1)} ${y1.toFixed(1)} L ${bcx.toFixed(1)} ${y2.toFixed(1)}`
        : `M ${acx.toFixed(1)} ${y1.toFixed(1)} L ${acx.toFixed(1)} ${midY.toFixed(1)} L ${bcx.toFixed(1)} ${midY.toFixed(1)} L ${bcx.toFixed(1)} ${y2.toFixed(1)}`
      : (() => {
          const dy = Math.max(30, Math.abs(y2 - y1)) * 0.45;
          const cy1 = down ? y1 + dy : y1 - dy;
          const cy2 = down ? y2 - dy : y2 + dy;
          return `M ${acx.toFixed(1)} ${y1.toFixed(1)} C ${acx.toFixed(1)} ${cy1.toFixed(1)}, ${bcx.toFixed(1)} ${cy2.toFixed(1)}, ${bcx.toFixed(1)} ${y2.toFixed(1)}`;
        })();
  const s = down ? 1 : -1;
  // Center verb label squarely on the primary segment midpoint
  const vSeg1 = Math.abs(midY - y1);
  const hSeg = Math.abs(bcx - acx);
  const vSeg2 = Math.abs(y2 - midY);
  let lx = (acx + bcx) / 2;
  let ly = midY;
  if (routing === "ortho" && hSeg < 48) {
    lx = acx;
    ly = (y1 + y2) / 2;
  } else if (routing === "ortho" && vSeg1 > hSeg && vSeg1 >= vSeg2) {
    lx = acx;
    ly = (y1 + midY) / 2;
  } else if (routing === "ortho" && vSeg2 > hSeg && vSeg2 > vSeg1) {
    lx = bcx;
    ly = (midY + y2) / 2;
  }
  return {
    d,
    lx,
    ly,
    fm: e.fromMult ? { t: e.fromMult, x: acx + 22, y: y1 + s * 18 } : null,
    tm: e.toMult ? { t: e.toMult, x: bcx + 22, y: y2 - s * 18 } : null,
  };
}

export function compileGlyph(
  rawSource: string,
  options?: {
    themeConfig?: ThemeConfig;
    routingOverride?: RoutingStyle;
    transparent?: boolean;
    selectedNodeId?: string | null;
    selectedNodeIds?: Set<string>;
  }
): CompileResult {
  const t0 = performance.now();
  const source = preprocessGlyph(rawSource);

  // Specialized multi-paradigm modes (activity, state, gantt, timing, wireframe)
  const modeMatch = source.match(/^\s*mode\s+(activity|state|gantt|timing|wireframe)\b/m);
  if (modeMatch) {
    const mode = modeMatch[1] as DiagramMode;
    const themeMatch = source.match(/^\s*theme\s+(\S+)/m);
    const titleMatch = source.match(/^\s*title\s+"([^"]*)"/m);
    const theme = options?.themeConfig ?? resolveThemeById(themeMatch?.[1] ?? "academic");
    const title = titleMatch?.[1] ?? null;
    const transparent = options?.transparent ?? false;

    const specialized =
      mode === "activity"
        ? compileActivityDiagram(source, theme, title)
        : mode === "state"
          ? compileStateDiagram(source, theme, title)
          : mode === "gantt"
            ? compileGanttDiagram(source, theme, title)
            : mode === "timing"
              ? compileTimingDiagram(source, theme, title)
              : compileWireframeDiagram(source, theme, title);

    const titleSvg = title
      ? `<text x="32" y="34" fill="${theme.text}" font-size="16" font-weight="600" letter-spacing="-0.015em">${escapeXml(title)}</text>`
      : "";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${specialized.width}" height="${specialized.height}" viewBox="0 0 ${specialized.width} ${specialized.height}" role="img">
<defs>
  <marker id="arrow-solid" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="${theme.edge}" /></marker>
</defs>
<style>text { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; } .mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }</style>
${transparent ? "" : `<rect x="0" y="0" width="${specialized.width}" height="${specialized.height}" fill="${theme.paperBg}" />`}
${titleSvg}
${specialized.svgBody}
</svg>`;

    const positions: Record<string, { x: number; y: number }> = {};
    for (const [id, b] of Object.entries(specialized.boxes)) {
      positions[id] = { x: Math.round(b.x), y: Math.round(b.y) };
    }
    return {
      svg,
      width: specialized.width,
      height: specialized.height,
      nodeCount: specialized.nodeCount,
      edgeCount: specialized.edgeCount,
      elapsedMs: performance.now() - t0,
      mode,
      theme,
      routing: options?.routingOverride ?? "ortho",
      positions,
      boxes: specialized.boxes,
    };
  }

  const doc = parseDocument(source);
  const theme = options?.themeConfig ?? resolveThemeById(doc.themeId);
  const routing = options?.routingOverride ?? doc.routing;
  const transparent = options?.transparent ?? false;
  const selectedIds = new Set<string>(options?.selectedNodeIds ?? []);
  if (options?.selectedNodeId) selectedIds.add(options.selectedNodeId);

  const lines: string[] = [];
  const positions: Record<string, { x: number; y: number }> = {};
  const boxesOut: Record<string, { x: number; y: number; w: number; h: number }> = {};
  let width = 460;
  let height = 240;

  const pillLabel = (text: string, cx: number, cy: number, isMultiplicity = false) => {
    const padX = isMultiplicity ? 5 : 7;
    const charW = isMultiplicity ? 6.4 : 6.7;
    const lw = Math.max(isMultiplicity ? 18 : 26, text.length * charW + padX * 2);
    const lh = isMultiplicity ? 17 : 18;
    const strokeAttr = isMultiplicity
      ? ` stroke="${theme.border}" stroke-opacity="0.18" stroke-width="0.75"`
      : "";
    return (
      `<rect x="${(cx - lw / 2).toFixed(1)}" y="${(cy - lh / 2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh}" rx="4" fill="${theme.paperBg}"${strokeAttr} />` +
      `<text x="${cx.toFixed(1)}" y="${(cy + 3.6).toFixed(1)}" text-anchor="middle" fill="${isMultiplicity ? theme.text : theme.textMuted}" font-size="${isMultiplicity ? "10.2" : "10.8"}" font-weight="${isMultiplicity ? 600 : 500}" class="mono">${escapeXml(text)}</text>`
    );
  };

  const pushRoutedEdge = (
    r: {
      d: string;
      lx: number;
      ly: number;
      fm: { t: string; x: number; y: number } | null;
      tm: { t: string; x: number; y: number } | null;
    },
    e: EdgeDecl
  ) => {
    const dash = e.dashed ? ' stroke-dasharray="5 4"' : "";
    const me =
      e.kind === "inherit"
        ? ' marker-end="url(#arrow-inherit)"'
        : e.kind === "dashed"
          ? ' marker-end="url(#arrow-open)"'
          : e.kind === "er_one_many" || e.kind === "er_many_many"
            ? ' marker-end="url(#crow-zero-many)"'
            : e.kind === "er_many_one" || e.kind === "er_one_one"
              ? ' marker-end="url(#crow-one)"'
              : e.kind === "line"
                ? ""
                : ' marker-end="url(#arrow-solid)"';
    const ms =
      e.kind === "bi"
        ? ' marker-start="url(#arrow-solid)"'
        : e.kind === "compose"
          ? ' marker-start="url(#diamond-solid)"'
          : e.kind === "aggregate"
            ? ' marker-start="url(#diamond-open)"'
            : e.kind === "er_one_many" || e.kind === "er_one_one"
              ? ' marker-start="url(#crow-one)"'
              : e.kind === "er_many_one" || e.kind === "er_many_many"
                ? ' marker-start="url(#crow-many)"'
                : "";
    lines.push(
      `<path d="${r.d}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}"${dash}${ms}${me} />`
    );
    if (r.fm) lines.push(pillLabel(r.fm.t, r.fm.x, r.fm.y, true));
    if (r.tm) lines.push(pillLabel(r.tm.t, r.tm.x, r.tm.y, true));
    if (e.label) lines.push(pillLabel(e.label, r.lx, r.ly, false));
  };

  if (doc.mode === "mindmap") {
    const padX = 56;
    const padY = 56 + (doc.title ? 40 : 0);
    const colGap = 54;
    const rowGap = 14;
    const nodeH = 34;

    const measureW = (label: string) => Math.max(108, Math.min(280, label.length * 7.6 + 30));

    interface LaidOut {
      node: MindMapNode;
      x: number;
      y: number;
      w: number;
      h: number;
      children: LaidOut[];
    }

    const subtreeHeight = (n: MindMapNode): number => {
      if (n.children.length === 0) return nodeH;
      return n.children.reduce((s, c) => s + subtreeHeight(c), 0) + rowGap * (n.children.length - 1);
    };

    let maxX = 480;
    let maxY = 240;

    const layoutTree = (n: MindMapNode, x: number, topY: number): LaidOut => {
      const w = measureW(n.label);
      const totalH = subtreeHeight(n);
      const y = topY + (totalH - nodeH) / 2;
      maxX = Math.max(maxX, x + w + padX);
      maxY = Math.max(maxY, topY + totalH + 48);
      boxesOut[n.id] = { x, y, w, h: nodeH };
      positions[n.id] = { x: Math.round(x), y: Math.round(y) };

      let childY = topY;
      const kids: LaidOut[] = [];
      for (const c of n.children) {
        const ch = subtreeHeight(c);
        kids.push(layoutTree(c, x + w + colGap, childY));
        childY += ch + rowGap;
      }
      return { node: n, x, y, w, h: nodeH, children: kids };
    };

    let curY = padY;
    const roots: LaidOut[] = [];
    for (const r of doc.mindmapRoots) {
      const h = subtreeHeight(r);
      roots.push(layoutTree(r, padX, curY));
      curY += h + 32;
    }

    let count = 0;
    const renderTree = (t: LaidOut) => {
      count++;
      const x1 = t.x + t.w;
      const y1 = t.y + t.h / 2;
      for (const c of t.children) {
        const x2 = c.x;
        const y2 = c.y + c.h / 2;
        const mx = (x1 + x2) / 2;
        lines.push(
          `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${mx.toFixed(1)} ${y1.toFixed(1)}, ${mx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${theme.edge}" stroke-width="${theme.borderWidth}" />`
        );
        renderTree(c);
      }
      const isRoot = t.node.depth === 0;
      const isSelected = selectedIds.has(t.node.id);
      const fill = isRoot ? theme.headerBg : theme.cardBg;
      const txt = isRoot ? theme.headerText : theme.text;
      const stroke = isSelected ? theme.accent : theme.border;
      lines.push(
        `<g data-node="${escapeXml(t.node.id)}" data-node-id="${escapeXml(t.node.id)}">` +
          `<rect x="${t.x.toFixed(1)}" y="${t.y.toFixed(1)}" width="${t.w.toFixed(1)}" height="${t.h}" rx="${Math.max(8, theme.borderRadius)}" fill="${fill}" stroke="${stroke}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${(t.x + t.w / 2).toFixed(1)}" y="${(t.y + t.h / 2 + 4.2).toFixed(1)}" text-anchor="middle" fill="${txt}" font-size="12" font-weight="${isRoot ? 600 : 500}">${escapeXml(t.node.label)}</text>` +
          `</g>`
      );
    };
    roots.forEach(renderTree);
    width = Math.ceil(maxX);
    height = Math.ceil(maxY);
    doc.nodes.length = count;
  } else if (doc.mode === "sequence") {
    const participants: Array<{ id: string; label: string }> = [];
    const seen = new Map<string, number>();
    for (const n of doc.nodes) {
      if (!seen.has(n.id)) { seen.set(n.id, participants.length); participants.push({ id: n.id, label: n.label }); }
    }
    for (const e of doc.edges) {
      for (const id of [e.from, e.to]) {
        if (!seen.has(id)) { seen.set(id, participants.length); participants.push({ id, label: id }); }
      }
    }
    const padX = 56;
    const topY = 42 + (doc.frame ? 54 : doc.title ? 44 : 0);
    const boxH = 40;
    const stepH = 56;
    const colGap = 68;
    const widths = participants.map((pt) => Math.max(128, Math.min(210, pt.label.length * 8.1 + 38)));
    const centers: number[] = [];
    let cx = padX;
    for (const w of widths) { centers.push(cx + w / 2); cx += w + colGap; }
    width = Math.ceil(Math.max(420, cx - colGap + padX));
    const bottomY = topY + boxH + 36 + Math.max(1, doc.edges.length) * stepH + 24;
    height = Math.ceil(bottomY + boxH + 44);

    participants.forEach((pt, idx) => {
      const x = centers[idx];
      const bw = widths[idx];
      const bx = x - bw / 2;
      const r = Math.min(6, theme.borderRadius);
      lines.push(
        `<g data-lifeline="${escapeXml(pt.id)}">` +
          `<line x1="${x.toFixed(1)}" y1="${(topY + boxH).toFixed(1)}" x2="${x.toFixed(1)}" y2="${bottomY.toFixed(1)}" stroke="${theme.border}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="5 4" />` +
          `<rect x="${bx.toFixed(1)}" y="${topY.toFixed(1)}" width="${bw.toFixed(1)}" height="${boxH}" rx="${r}" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${x.toFixed(1)}" y="${(topY + boxH / 2 + 4.5).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" font-size="12.5" font-weight="600">${escapeXml(pt.label)}</text>` +
          `<rect x="${bx.toFixed(1)}" y="${bottomY.toFixed(1)}" width="${bw.toFixed(1)}" height="${boxH}" rx="${r}" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
          `<text x="${x.toFixed(1)}" y="${(bottomY + boxH / 2 + 4.5).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" font-size="12.5" font-weight="600">${escapeXml(pt.label)}</text>` +
          `</g>`
      );
    });

    // Render UML 2.5 Combined Fragments (alt / else / opt / loop) behind messages
    for (const frag of doc.seqFragments) {
      const fy1 = topY + boxH + 18 + frag.startEdgeIdx * stepH;
      const fy2 = topY + boxH + 64 + frag.endEdgeIdx * stepH;
      const fx = Math.max(24, padX - 22);
      const fw = Math.max(200, width - fx * 2);
      const fh = Math.max(54, fy2 - fy1);
      const tabW = Math.max(56, frag.kind.length * 8 + 26);
      lines.push(
        `<g data-fragment="${escapeXml(frag.kind)}">` +
          `<rect x="${fx.toFixed(1)}" y="${fy1.toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="3" fill="${theme.groupBg}" stroke="${theme.border}" stroke-width="1.15" />` +
          `<polygon points="${fx.toFixed(1)},${fy1.toFixed(1)} ${(fx + tabW).toFixed(1)},${fy1.toFixed(1)} ${(fx + tabW).toFixed(1)},${(fy1 + 14).toFixed(1)} ${(fx + tabW - 9).toFixed(1)},${(fy1 + 22).toFixed(1)} ${fx.toFixed(1)},${(fy1 + 22).toFixed(1)}" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="1.15" />` +
          `<text x="${(fx + 10).toFixed(1)}" y="${(fy1 + 15).toFixed(1)}" fill="${theme.headerText}" font-size="10.5" font-weight="600" class="mono">${escapeXml(frag.kind)}</text>` +
          `<text x="${(fx + tabW + 10).toFixed(1)}" y="${(fy1 + 15).toFixed(1)}" fill="${theme.textMuted}" font-size="10.5" class="mono">[${escapeXml(frag.label)}]</text>`
      );
      for (const div of frag.dividers) {
        const dy = topY + boxH + 22 + div.edgeIdx * stepH;
        lines.push(
          `<line x1="${fx.toFixed(1)}" y1="${dy.toFixed(1)}" x2="${(fx + fw).toFixed(1)}" y2="${dy.toFixed(1)}" stroke="${theme.border}" stroke-dasharray="4 3" stroke-width="1" />` +
            `<text x="${(fx + 12).toFixed(1)}" y="${(dy + 14).toFixed(1)}" fill="${theme.textMuted}" font-size="10.5" class="mono">[${escapeXml(div.label)}]</text>`
        );
      }
      lines.push(`</g>`);
    }

    // Render UML 2.5 Activation Bars on lifelines
    for (const act of doc.seqActivations) {
      const pIdx = seen.get(act.participantId);
      if (pIdx === undefined) continue;
      const ax = centers[pIdx] - 5;
      const ay1 = topY + boxH + 36 + act.startEdgeIdx * stepH;
      const ay2 = topY + boxH + 54 + act.endEdgeIdx * stepH;
      lines.push(
        `<rect x="${ax.toFixed(1)}" y="${ay1.toFixed(1)}" width="10" height="${Math.max(18, ay2 - ay1).toFixed(1)}" rx="2" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="1.2" />`
      );
    }

    doc.edges.forEach((e, idx) => {
      const u = seen.get(e.from);
      const v = seen.get(e.to);
      if (u === undefined || v === undefined) return;
      const y = topY + boxH + 44 + idx * stepH;
      const x1 = centers[u];
      const x2 = centers[v];
      const numberedEdge = doc.autonumber && e.label ? { ...e, label: `${idx + 1}. ${e.label}` } : e;
      if (u === v) {
        const lx = x1 + 48;
        pushRoutedEdge(
          { d: `M ${x1.toFixed(1)} ${y.toFixed(1)} L ${lx.toFixed(1)} ${y.toFixed(1)} L ${lx.toFixed(1)} ${(y + 26).toFixed(1)} L ${(x1 + 4).toFixed(1)} ${(y + 26).toFixed(1)}`, lx: lx + 40, ly: y + 13, fm: null, tm: null },
          numberedEdge
        );
      } else {
        const dir = x2 > x1 ? 1 : -1;
        const sx1 = x1 + dir * 2;
        const sx2 = x2 - dir * 2;
        pushRoutedEdge(
          { d: `M ${sx1.toFixed(1)} ${y.toFixed(1)} L ${sx2.toFixed(1)} ${y.toFixed(1)}`, lx: (sx1 + sx2) / 2, ly: y - 13, fm: null, tm: null },
          numberedEdge
        );
      }
    });
  } else if (doc.mode === "schema") {
    const n = doc.schemas.length;
    const cols = n <= 2 ? Math.max(1, n) : n <= 9 ? 3 : Math.min(6, Math.ceil(Math.sqrt(n)));
    const padX = 64;
    const padY = 54 + (doc.frame ? 58 : doc.title ? 48 : 0);
    const gapX = 112;
    const gapY = 96;

    const sizes = doc.schemas.map((b) => {
      let maxW = b.title.length * 8.8 + 56;
      if (b.subtitle) maxW = Math.max(maxW, b.subtitle.length * 7.2 + 52);
      for (const f of b.fields) {
        const len = f.visibility.length + f.name.length + f.fieldType.length + (f.badge ? f.badge.length + 5 : 0) + 6;
        maxW = Math.max(maxW, len * 7.7 + 44);
      }
      for (const m of b.methods) maxW = Math.max(maxW, m.length * 7.6 + 38);
      const autoW = Math.max(216, Math.min(350, maxW));
      const headerH = b.stereotype || b.subtitle ? 52 : 40;
      const fieldsH = b.fields.length === 0 ? 14 : b.fields.length * 24 + 16;
      const methodsH = b.methods.length === 0 ? 0 : b.methods.length * 23 + 16;
      const autoH = headerH + fieldsH + methodsH;
      return {
        w: b.size ? Math.max(160, b.size.w) : autoW,
        h: b.size ? Math.max(autoH, b.size.h) : autoH,
      };
    });

    const colW = new Array<number>(cols).fill(0);
    const rowCount = Math.ceil(n / cols);
    const rowH = new Array<number>(rowCount).fill(0);
    sizes.forEach((s, i) => {
      colW[i % cols] = Math.max(colW[i % cols], s.w);
      rowH[Math.floor(i / cols)] = Math.max(rowH[Math.floor(i / cols)], s.h);
    });

    const colX: number[] = [];
    let cx = padX;
    for (const w of colW) { colX.push(cx); cx += w + gapX; }
    const rowY: number[] = [];
    let cy = padY;
    for (const h of rowH) { rowY.push(cy); cy += h + gapY; }

    const boxes = new Map<string, Box>();
    const allBoxList: Box[] = [];
    const cardSvg: string[] = [];
    let maxX = 480;
    let maxY = 280;

    doc.schemas.forEach((b, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const { w, h } = sizes[i];
      const x = b.pos ? b.pos.x : colX[c] + (colW[c] - w) / 2;
      const y = b.pos ? b.pos.y : rowY[r];
      positions[b.id] = { x: Math.round(x), y: Math.round(y) };
      boxesOut[b.id] = { x, y, w, h };
      const box: Box = { id: b.id, x, y, w, h };
      boxes.set(b.id, box);
      allBoxList.push(box);
      maxX = Math.max(maxX, x + w + padX);
      maxY = Math.max(maxY, y + h + 64);

      const headerH = b.stereotype || b.subtitle ? 52 : 40;
      const midX = x + w / 2;
      const rad = theme.borderRadius;
      const isSelected = selectedIds.has(b.id);
      const strokeColor = isSelected ? theme.accent : theme.border;
      const strokeW = isSelected ? theme.borderWidth + 0.8 : theme.borderWidth;

      let chunk = `<g data-schema="${escapeXml(b.id)}" data-node-id="${escapeXml(b.id)}" class="glyph-draggable">`;
      chunk += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rad}" fill="${theme.cardBg}" stroke="${strokeColor}" stroke-width="${strokeW}" />`;
      chunk += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${headerH}" rx="${rad}" fill="${theme.headerBg}" stroke="${strokeColor}" stroke-width="${strokeW}" />`;
      if (rad > 0) {
        chunk += `<rect x="${(x + strokeW / 2).toFixed(1)}" y="${(y + headerH - rad).toFixed(1)}" width="${(w - strokeW).toFixed(1)}" height="${rad}" fill="${theme.headerBg}" />`;
        chunk += `<line x1="${x.toFixed(1)}" y1="${(y + headerH).toFixed(1)}" x2="${(x + w).toFixed(1)}" y2="${(y + headerH).toFixed(1)}" stroke="${strokeColor}" stroke-width="${Math.max(1, theme.borderWidth * 0.85)}" />`;
      }

      if (b.stereotype) {
        chunk += `<text x="${midX.toFixed(1)}" y="${(y + 18).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" fill-opacity="0.75" font-size="10.5" class="mono">&lt;&lt;${escapeXml(b.stereotype)}&gt;&gt;</text>`;
        chunk += `<text x="${midX.toFixed(1)}" y="${(y + 39).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" font-size="13.5" font-weight="600">${escapeXml(b.title)}</text>`;
      } else if (b.subtitle) {
        chunk += `<text x="${midX.toFixed(1)}" y="${(y + 22).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" font-size="13.5" font-weight="600">${escapeXml(b.title)}</text>`;
        chunk += `<text x="${midX.toFixed(1)}" y="${(y + 40).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" fill-opacity="0.7" font-size="10.5">(from ${escapeXml(b.subtitle)})</text>`;
      } else {
        chunk += `<text x="${midX.toFixed(1)}" y="${(y + 25).toFixed(1)}" text-anchor="middle" fill="${theme.headerText}" font-size="13.5" font-weight="600">${escapeXml(b.title)}</text>`;
      }

      let fy = y + headerH + 21;
      for (const f of b.fields) {
        const left = `${f.visibility}${f.name}`;
        chunk += `<text x="${(x + 12).toFixed(1)}" y="${fy.toFixed(1)}" fill="${theme.text}" font-size="11.5" class="mono">${escapeXml(left)}</text>`;

        let rightEdge = x + w - 12;
        if (f.badge) {
          const isPk = f.badge.toUpperCase() === "PK";
          const bFill = isPk ? theme.pkBg : theme.fkBg;
          const bText = isPk ? theme.pkText : theme.fkText;
          const bw = Math.max(26, f.badge.length * 7 + 10);
          const bx = rightEdge - bw;
          chunk += `<rect x="${bx.toFixed(1)}" y="${(fy - 11.5).toFixed(1)}" width="${bw}" height="15" rx="3.5" fill="${bFill}" />`;
          chunk += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(fy - 0.5).toFixed(1)}" text-anchor="middle" fill="${bText}" font-size="9.5" font-weight="600" class="mono">${escapeXml(f.badge)}</text>`;
          rightEdge = bx - 6;
        }
        if (f.fieldType) {
          chunk += `<text x="${rightEdge.toFixed(1)}" y="${fy.toFixed(1)}" text-anchor="end" fill="${theme.textMuted}" font-size="11" class="mono">${escapeXml(f.fieldType)}</text>`;
        }
        fy += 24;
      }

      if (b.methods.length > 0) {
        const sepY = fy - 13;
        chunk += `<line x1="${x.toFixed(1)}" y1="${sepY.toFixed(1)}" x2="${(x + w).toFixed(1)}" y2="${sepY.toFixed(1)}" stroke="${theme.border}" stroke-opacity="0.45" stroke-width="1" />`;
        let my = sepY + 20;
        for (const m of b.methods) {
          chunk += `<text x="${(x + 12).toFixed(1)}" y="${my.toFixed(1)}" fill="${theme.text}" font-size="11.5" class="mono">${escapeXml(m)}</text>`;
          my += 23;
        }
      }
      chunk += `</g>`;
      cardSvg.push(chunk);
    });

    doc.edges.forEach((e, idx) => {
      const a = boxes.get(e.from);
      const b = boxes.get(e.to);
      if (!a || !b) return;
      const dir: Direction = Math.abs(a.y - b.y) > 40 ? "down" : "right";
      const r = routeEdgeObstacleAware(a, b, e, dir, routing, idx, allBoxList);
      pushRoutedEdge(r, e);
    });

    lines.push(...cardSvg);
    width = Math.ceil(maxX);
    height = Math.ceil(maxY);
  } else {
    const n = doc.nodes.length;
    const idToIdx = new Map(doc.nodes.map((node, idx) => [node.id, idx]));
    const adj: number[][] = Array.from({ length: n }, () => []);
    const rev: number[][] = Array.from({ length: n }, () => []);
    for (const e of doc.edges) {
      const u = idToIdx.get(e.from);
      const v = idToIdx.get(e.to);
      if (u !== undefined && v !== undefined && u !== v) {
        adj[u].push(v);
        rev[v].push(u);
      }
    }

    const layer = new Array<number>(n).fill(0);
    const visiting = new Array<boolean>(n).fill(false);
    const visited = new Array<boolean>(n).fill(false);
    const assign = (u: number): number => {
      if (visited[u]) return layer[u];
      if (visiting[u]) return 0;
      visiting[u] = true;
      let best = 0;
      for (const prev of rev[u]) {
        if (!visiting[prev]) best = Math.max(best, assign(prev) + 1);
      }
      visiting[u] = false;
      visited[u] = true;
      layer[u] = best;
      return best;
    };
    for (let i = 0; i < n; i++) assign(i);

    const maxL = layer.reduce((m, v) => Math.max(m, v), 0);
    const buckets: number[][] = Array.from({ length: maxL + 1 }, () => []);
    layer.forEach((l, i) => buckets[l].push(i));

    const bary = (node: number, nbrs: number[][], posMap: Map<number, number>) => {
      let sum = 0;
      let cnt = 0;
      for (const nb of nbrs[node]) {
        const pos = posMap.get(nb);
        if (pos !== undefined) { sum += pos; cnt++; }
      }
      return cnt === 0 ? 1e9 : sum / cnt;
    };

    for (let pass = 0; pass < 2; pass++) {
      for (let l = 1; l < buckets.length; l++) {
        const prevPos = new Map(buckets[l - 1].map((id, idx) => [id, idx]));
        buckets[l].sort((a, b) => bary(a, rev, prevPos) - bary(b, rev, prevPos) || a - b);
      }
      for (let l = buckets.length - 2; l >= 0; l--) {
        const nextPos = new Map(buckets[l + 1].map((id, idx) => [id, idx]));
        buckets[l].sort((a, b) => bary(a, adj, nextPos) - bary(b, adj, nextPos) || a - b);
      }
    }

    const padX = 64;
    const padY = 56 + (doc.frame ? 58 : doc.title ? 48 : 0);
    const layerGap = 132;
    const sibGap = 48;

    const sizes = doc.nodes.map((node) => {
      if (node.size) return { w: node.size.w, h: node.size.h };
      const baseW = node.label.length * 8.0 + 42;
      if (node.shape === "start" || node.shape === "end") return { w: 40, h: 40 };
      if (node.shape === "actor") return { w: Math.max(108, Math.min(210, baseW)), h: 84 };
      if (node.shape === "boundary" || node.shape === "control" || node.shape === "entity") {
        return { w: Math.max(120, Math.min(210, baseW)), h: 82 };
      }
      if (node.shape === "package") return { w: Math.max(168, Math.min(250, baseW)), h: 68 };
      if (node.shape === "usecase") return { w: Math.max(164, Math.min(240, baseW)), h: 58 };
      if (node.shape === "note") return { w: Math.max(168, Math.min(260, baseW + 16)), h: 66 };
      if (node.shape === "component") return { w: Math.max(164, Math.min(250, baseW + 18)), h: 62 };
      if (node.shape === "node") return { w: Math.max(160, Math.min(250, baseW + 16)), h: 66 };
      if (node.shape === "state") return { w: Math.max(146, Math.min(240, baseW)), h: 58 };
      if (node.shape === "diamond") return { w: Math.max(136, Math.min(220, baseW)), h: 66 };
      if (node.shape === "cylinder") return { w: Math.max(140, Math.min(240, baseW)), h: 62 };
      return { w: Math.max(136, Math.min(250, baseW)), h: 50 };
    });

    const coords: Box[] = new Array(n);
    if (doc.direction === "right") {
      const colW = buckets.map((b) => b.reduce((m, i) => Math.max(m, sizes[i].w), 132));
      const colH = buckets.map((b) => b.reduce((s, i) => s + sizes[i].h, 0) + sibGap * Math.max(0, b.length - 1));
      const maxH = colH.reduce((m, v) => Math.max(m, v), 0);
      let cx = padX;
      buckets.forEach((b, l) => {
        let cy = padY + (maxH - colH[l]) / 2;
        for (const i of b) {
          coords[i] = { id: doc.nodes[i].id, x: cx + (colW[l] - sizes[i].w) / 2, y: cy, w: sizes[i].w, h: sizes[i].h };
          cy += sizes[i].h + sibGap;
        }
        cx += colW[l] + layerGap;
      });
    } else {
      const rowH = buckets.map((b) => b.reduce((m, i) => Math.max(m, sizes[i].h), 50));
      const rowW = buckets.map((b) => b.reduce((s, i) => s + sizes[i].w, 0) + sibGap * Math.max(0, b.length - 1));
      const maxW = rowW.reduce((m, v) => Math.max(m, v), 0);
      let cy = padY;
      buckets.forEach((b, l) => {
        let cx = padX + (maxW - rowW[l]) / 2;
        for (const i of b) {
          coords[i] = { id: doc.nodes[i].id, x: cx, y: cy + (rowH[l] - sizes[i].h) / 2, w: sizes[i].w, h: sizes[i].h };
          cx += sizes[i].w + sibGap;
        }
        cy += rowH[l] + layerGap * 0.78;
      });
    }

    doc.nodes.forEach((node, i) => {
      if (node.pos) {
        coords[i].x = node.pos.x;
        coords[i].y = node.pos.y;
      }
      positions[node.id] = { x: Math.round(coords[i].x), y: Math.round(coords[i].y) };
      boxesOut[node.id] = { x: coords[i].x, y: coords[i].y, w: coords[i].w, h: coords[i].h };
    });

    let maxX = 460;
    let maxY = 240;
    for (const g of doc.groups) {
      let minGx = Infinity, minGy = Infinity, maxGx = -Infinity, maxGy = -Infinity;
      doc.nodes.forEach((node, i) => {
        if (g.members.includes(node.id)) {
          const c = coords[i];
          minGx = Math.min(minGx, c.x);
          minGy = Math.min(minGy, c.y);
          maxGx = Math.max(maxGx, c.x + c.w);
          maxGy = Math.max(maxGy, c.y + c.h);
        }
      });
      if (Number.isFinite(minGx)) {
        const gx = minGx - 24, gy = minGy - 38, gw = maxGx - minGx + 48, gh = maxGy - minGy + 62;
        maxX = Math.max(maxX, gx + gw + 44);
        maxY = Math.max(maxY, gy + gh + 44);
        lines.push(
          `<g data-group="${escapeXml(g.id)}">` +
            `<rect x="${gx.toFixed(1)}" y="${gy.toFixed(1)}" width="${gw.toFixed(1)}" height="${gh.toFixed(1)}" rx="${Math.max(4, theme.borderRadius)}" fill="${theme.groupBg}" stroke="${theme.border}" stroke-opacity="0.65" stroke-width="1" stroke-dasharray="5 3" />` +
            `<text x="${(gx + 14).toFixed(1)}" y="${(gy + 22).toFixed(1)}" fill="${theme.textMuted}" font-size="11.5" font-weight="600">${escapeXml(g.label)}</text>` +
            `</g>`
        );
      }
    }

    const anchorBox = (node: NodeDecl, c: Box): Box => {
      if (node.shape === "actor" || node.shape === "boundary" || node.shape === "control" || node.shape === "entity") {
        const cx = c.x + c.w / 2;
        const iconW = node.shape === "boundary" ? 60 : 48;
        return { id: c.id, x: cx - iconW / 2, y: c.y + 4, w: iconW, h: 52 };
      }
      return c;
    };

    doc.edges.forEach((e, idx) => {
      const u = idToIdx.get(e.from);
      const v = idToIdx.get(e.to);
      if (u === undefined || v === undefined) return;
      const boxA = anchorBox(doc.nodes[u], coords[u]);
      const boxB = anchorBox(doc.nodes[v], coords[v]);
      pushRoutedEdge(routeEdgeObstacleAware(boxA, boxB, e, doc.direction, routing, idx, coords), e);
    });

    doc.nodes.forEach((node, i) => {
      const c = coords[i];
      maxX = Math.max(maxX, c.x + c.w + padX);
      maxY = Math.max(maxY, c.y + c.h + 64);
      const isSelected = selectedIds.has(node.id);
      const stroke = isSelected ? theme.accent : node.accent ?? theme.border;
      const sw = isSelected ? theme.borderWidth + 0.8 : theme.borderWidth;
      const midX = c.x + c.w / 2;
      const midY = c.y + c.h / 2;
      let shapeSvg = "";

      if (node.shape === "actor") {
        const headCy = c.y + 13;
        const bodyTop = c.y + 23;
        const bodyBot = c.y + 44;
        const armY = c.y + 30;
        const footY = c.y + 58;
        shapeSvg =
          `<circle cx="${midX.toFixed(1)}" cy="${headCy.toFixed(1)}" r="10" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<line x1="${midX.toFixed(1)}" y1="${bodyTop.toFixed(1)}" x2="${midX.toFixed(1)}" y2="${bodyBot.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<line x1="${(midX - 15).toFixed(1)}" y1="${armY.toFixed(1)}" x2="${(midX + 15).toFixed(1)}" y2="${armY.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<line x1="${midX.toFixed(1)}" y1="${bodyBot.toFixed(1)}" x2="${(midX - 12).toFixed(1)}" y2="${footY.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<line x1="${midX.toFixed(1)}" y1="${bodyBot.toFixed(1)}" x2="${(midX + 12).toFixed(1)}" y2="${footY.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(c.y + 74).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${escapeXml(node.label)}</text>` +
          (node.subtitle
            ? `<text x="${midX.toFixed(1)}" y="${(c.y + 87).toFixed(1)}" text-anchor="middle" fill="${theme.textMuted}" font-size="10.5">(from ${escapeXml(node.subtitle)})</text>`
            : "");
      } else if (node.shape === "boundary") {
        const r = 20;
        const ccx = midX + 7;
        const ccy = c.y + 28;
        const bx = ccx - r - 12;
        shapeSvg =
          `<line x1="${bx.toFixed(1)}" y1="${(ccy - r).toFixed(1)}" x2="${bx.toFixed(1)}" y2="${(ccy + r).toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<line x1="${bx.toFixed(1)}" y1="${ccy.toFixed(1)}" x2="${(ccx - r).toFixed(1)}" y2="${ccy.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<circle cx="${ccx.toFixed(1)}" cy="${ccy.toFixed(1)}" r="${r}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(c.y + 68).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "control") {
        const r = 20;
        const ccy = c.y + 30;
        const topY = ccy - r;
        shapeSvg =
          `<circle cx="${midX.toFixed(1)}" cy="${ccy.toFixed(1)}" r="${r}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<path d="M ${(midX + 7).toFixed(1)} ${(topY - 6).toFixed(1)} L ${midX.toFixed(1)} ${topY.toFixed(1)} L ${(midX + 7).toFixed(1)} ${(topY + 6).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />` +
          `<text x="${midX.toFixed(1)}" y="${(c.y + 70).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "entity") {
        const r = 20;
        const ccy = c.y + 28;
        const baseY = ccy + r;
        shapeSvg =
          `<circle cx="${midX.toFixed(1)}" cy="${ccy.toFixed(1)}" r="${r}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<line x1="${(midX - r - 6).toFixed(1)}" y1="${baseY.toFixed(1)}" x2="${(midX + r + 6).toFixed(1)}" y2="${baseY.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(c.y + 68).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "package") {
        const tw = Math.max(44, Math.min(82, c.w * 0.36));
        const th = 15;
        const by = c.y + th;
        const bh = c.h - th;
        shapeSvg =
          `<rect x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" width="${tw.toFixed(1)}" height="${th}" fill="${theme.headerBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<rect x="${c.x.toFixed(1)}" y="${by.toFixed(1)}" width="${c.w.toFixed(1)}" height="${bh.toFixed(1)}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(by + bh / 2 + 4.5).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12.5" font-weight="600">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "usecase") {
        shapeSvg =
          `<ellipse cx="${midX.toFixed(1)}" cy="${midY.toFixed(1)}" rx="${(c.w / 2).toFixed(1)}" ry="${(c.h / 2).toFixed(1)}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(midY + 4).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="500">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "cylinder") {
        const rx = c.w / 2;
        const ry = 8;
        const bt = c.y + ry;
        const bb = c.y + c.h - ry;
        shapeSvg =
          `<path d="M ${c.x.toFixed(1)} ${bt.toFixed(1)} L ${c.x.toFixed(1)} ${bb.toFixed(1)} A ${rx.toFixed(1)} ${ry} 0 0 0 ${(c.x + c.w).toFixed(1)} ${bb.toFixed(1)} L ${(c.x + c.w).toFixed(1)} ${bt.toFixed(1)} Z" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<ellipse cx="${midX.toFixed(1)}" cy="${bt.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry}" fill="${theme.headerBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(midY + 7).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12.5" font-weight="500">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "note") {
        const fold = 14;
        shapeSvg =
          `<path d="M ${c.x.toFixed(1)} ${c.y.toFixed(1)} L ${(c.x + c.w - fold).toFixed(1)} ${c.y.toFixed(1)} L ${(c.x + c.w).toFixed(1)} ${(c.y + fold).toFixed(1)} L ${(c.x + c.w).toFixed(1)} ${(c.y + c.h).toFixed(1)} L ${c.x.toFixed(1)} ${(c.y + c.h).toFixed(1)} Z" fill="${theme.headerBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<path d="M ${(c.x + c.w - fold).toFixed(1)} ${c.y.toFixed(1)} L ${(c.x + c.w - fold).toFixed(1)} ${(c.y + fold).toFixed(1)} L ${(c.x + c.w).toFixed(1)} ${(c.y + fold).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(midY + 4).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="11.5" font-weight="500">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "component") {
        const rx = Math.max(3, theme.borderRadius);
        shapeSvg =
          `<rect x="${(c.x + 8).toFixed(1)}" y="${c.y.toFixed(1)}" width="${(c.w - 8).toFixed(1)}" height="${c.h.toFixed(1)}" rx="${rx}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<rect x="${c.x.toFixed(1)}" y="${(c.y + 12).toFixed(1)}" width="16" height="9" rx="1.5" fill="${theme.headerBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<rect x="${c.x.toFixed(1)}" y="${(c.y + c.h - 21).toFixed(1)}" width="16" height="9" rx="1.5" fill="${theme.headerBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${(midX + 4).toFixed(1)}" y="${(midY + 4.5).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "node") {
        const d = 10;
        shapeSvg =
          `<polygon points="${c.x.toFixed(1)},${(c.y + d).toFixed(1)} ${(c.x + d).toFixed(1)},${c.y.toFixed(1)} ${(c.x + c.w).toFixed(1)},${c.y.toFixed(1)} ${(c.x + c.w - d).toFixed(1)},${(c.y + d).toFixed(1)}" fill="${theme.headerBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<polygon points="${(c.x + c.w - d).toFixed(1)},${(c.y + d).toFixed(1)} ${(c.x + c.w).toFixed(1)},${c.y.toFixed(1)} ${(c.x + c.w).toFixed(1)},${(c.y + c.h - d).toFixed(1)} ${(c.x + c.w - d).toFixed(1)},${(c.y + c.h).toFixed(1)}" fill="${theme.headerBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<rect x="${c.x.toFixed(1)}" y="${(c.y + d).toFixed(1)}" width="${(c.w - d).toFixed(1)}" height="${(c.h - d).toFixed(1)}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${(c.x + (c.w - d) / 2).toFixed(1)}" y="${(c.y + d + (c.h - d) / 2 + 4).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "state") {
        shapeSvg =
          `<rect x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" width="${c.w.toFixed(1)}" height="${c.h.toFixed(1)}" rx="14" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<line x1="${c.x.toFixed(1)}" y1="${(c.y + 26).toFixed(1)}" x2="${(c.x + c.w).toFixed(1)}" y2="${(c.y + 26).toFixed(1)}" stroke="${stroke}" stroke-opacity="0.45" stroke-width="1" />` +
          `<text x="${midX.toFixed(1)}" y="${(c.y + 18).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12" font-weight="600">${escapeXml(node.label)}</text>`;
      } else if (node.shape === "start") {
        shapeSvg = `<circle cx="${midX.toFixed(1)}" cy="${midY.toFixed(1)}" r="12" fill="${stroke}" />`;
      } else if (node.shape === "end") {
        shapeSvg =
          `<circle cx="${midX.toFixed(1)}" cy="${midY.toFixed(1)}" r="14" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<circle cx="${midX.toFixed(1)}" cy="${midY.toFixed(1)}" r="8.5" fill="${stroke}" />`;
      } else if (node.shape === "diamond") {
        shapeSvg =
          `<polygon points="${midX.toFixed(1)},${c.y.toFixed(1)} ${(c.x + c.w).toFixed(1)},${midY.toFixed(1)} ${midX.toFixed(1)},${(c.y + c.h).toFixed(1)} ${c.x.toFixed(1)},${midY.toFixed(1)}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(midY + 4.5).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12.5" font-weight="500">${escapeXml(node.label)}</text>`;
      } else {
        const rx = node.shape === "box" ? Math.min(2, theme.borderRadius) : node.shape === "pill" ? c.h / 2 : Math.max(4, theme.borderRadius);
        shapeSvg =
          `<rect x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" width="${c.w.toFixed(1)}" height="${c.h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${theme.cardBg}" stroke="${stroke}" stroke-width="${sw}" />` +
          `<text x="${midX.toFixed(1)}" y="${(midY + 4.5).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="12.5" font-weight="500">${escapeXml(node.label)}</text>`;
      }

      lines.push(
        `<g data-node="${escapeXml(node.id)}" data-node-id="${escapeXml(node.id)}" class="glyph-draggable">${shapeSvg}</g>`
      );
    });

    width = Math.ceil(maxX);
    height = Math.ceil(maxY);
  }

  let frameSvg = "";
  if (doc.frame) {
    const fw = width - 28;
    const fh = height - 28;
    const tw = Math.max(130, Math.min(fw * 0.65, doc.frame.length * 7.8 + 38));
    const th = 30;
    frameSvg =
      `<g data-frame="true">` +
      `<rect x="14" y="14" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" fill="none" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
      `<polygon points="14,14 ${(14 + tw).toFixed(1)},14 ${(14 + tw).toFixed(1)},${(14 + th - 11).toFixed(1)} ${(14 + tw - 11).toFixed(1)},${(14 + th).toFixed(1)} 14,${(14 + th).toFixed(1)}" fill="${theme.headerBg}" stroke="${theme.border}" stroke-width="${theme.borderWidth}" />` +
      `<text x="26" y="33.5" fill="${theme.headerText}" font-size="12.5" font-weight="600">${escapeXml(doc.frame)}</text>` +
      `</g>`;
  } else if (doc.title) {
    frameSvg = `<text x="32" y="36" fill="${theme.text}" font-size="16" font-weight="600" letter-spacing="-0.015em">${escapeXml(doc.title)}</text>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
<defs>
  <marker id="arrow-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 1 1.5 L 9 5 L 1 8.5" fill="none" stroke="${theme.edge}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></marker>
  <marker id="arrow-solid" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="${theme.edge}" /></marker>
  <marker id="arrow-inherit" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="11" markerHeight="11" orient="auto"><path d="M 1 1.5 L 13 7 L 1 12.5 z" fill="${theme.paperBg}" stroke="${theme.edge}" stroke-width="1.4" /></marker>
  <marker id="diamond-solid" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="11" markerHeight="9" orient="auto"><path d="M 0 5 L 7 1 L 14 5 L 7 9 z" fill="${theme.edge}" /></marker>
  <marker id="diamond-open" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="11" markerHeight="9" orient="auto"><path d="M 1 5 L 7 1 L 13 5 L 7 9 z" fill="${theme.paperBg}" stroke="${theme.edge}" stroke-width="1.35" /></marker>
  <marker id="crow-one" viewBox="0 0 12 12" refX="6" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse"><line x1="4" y1="1.5" x2="4" y2="10.5" stroke="${theme.edge}" stroke-width="1.4" /><line x1="8" y1="1.5" x2="8" y2="10.5" stroke="${theme.edge}" stroke-width="1.4" /></marker>
  <marker id="crow-many" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="12" markerHeight="12" orient="auto-start-reverse"><path d="M 13 1.5 L 2 7 L 13 12.5 M 13 7 L 2 7" fill="none" stroke="${theme.edge}" stroke-width="1.35" /><line x1="2" y1="2" x2="2" y2="12" stroke="${theme.edge}" stroke-width="1.35" /></marker>
  <marker id="crow-zero-many" viewBox="0 0 18 14" refX="16" refY="7" markerWidth="14" markerHeight="12" orient="auto-start-reverse"><path d="M 17 1.5 L 8 7 L 17 12.5 M 17 7 L 8 7" fill="none" stroke="${theme.edge}" stroke-width="1.35" /><circle cx="4.5" cy="7" r="3" fill="${theme.paperBg}" stroke="${theme.edge}" stroke-width="1.3" /></marker>
</defs>
<style>text { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; } .mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; } .glyph-draggable { cursor: grab; } .glyph-draggable:active { cursor: grabbing; }</style>
${transparent ? "" : `<rect x="0" y="0" width="${width}" height="${height}" fill="${theme.paperBg}" />`}
${frameSvg}
${lines.join("\n")}
</svg>`;

  return {
    svg,
    width,
    height,
    nodeCount: doc.nodes.length + doc.schemas.length,
    edgeCount: doc.edges.length,
    elapsedMs: performance.now() - t0,
    mode: doc.mode,
    theme,
    routing,
    positions,
    boxes: boxesOut,
  };
}

function upsertNodeAttr(source: string, nodeId: string, key: string, value: string): string {
  const attr = `${key}="${value}"`;
  const escaped = nodeId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const keyRe = new RegExp(`\\b${key}\\s*=\\s*"[^"]*"`);

  const lines = source.split(/\r?\n/);
  const declRe = new RegExp(
    `^(\\s*(?:(?:actor|boundary|control|entity|package|usecase|note|component|node|state|start|end|class|table)\\s+)?${escaped}\\b[^\\n]*?)(\\{?)\\s*$`
  );

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/(?:->|-->|<->|--\|>|\*->|o->|--)/.test(line)) continue;
    const match = line.match(declRe);
    if (!match) continue;

    const head = match[1].trimEnd();
    const brace = match[2] ? " {" : "";
    if (/\[[^\]]*\]/.test(head)) {
      const updated = head.replace(/\[([^\]]*)\]/, (_m, inner: string) => {
        if (keyRe.test(inner)) {
          return `[${inner.replace(keyRe, attr)}]`;
        }
        const trimmed = inner.trim();
        return trimmed ? `[${trimmed}, ${attr}]` : `[${attr}]`;
      });
      lines[i] = `${updated}${brace}`;
    } else {
      lines[i] = `${head} [${attr}]${brace}`;
    }
    return lines.join("\n");
  }
  return source;
}

export function upsertNodePosition(source: string, nodeId: string, x: number, y: number): string {
  const rx = Math.round(x);
  const ry = Math.round(y);
  return upsertNodeAttr(source, nodeId, "at", `${rx},${ry}`);
}

export function upsertNodeSize(source: string, nodeId: string, w: number, h: number): string {
  const rw = Math.max(48, Math.round(w));
  const rh = Math.max(36, Math.round(h));
  return upsertNodeAttr(source, nodeId, "size", `${rw},${rh}`);
}

export function renameNodeLabel(source: string, nodeId: string, newLabel: string): string {
  const clean = newLabel.replace(/"/g, '\\"').trim();
  if (!clean) return source;
  const escaped = nodeId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const lines = source.split(/\r?\n/);
  const declRe = new RegExp(
    `^(\\s*(?:(?:actor|boundary|control|entity|package|usecase|note|component|node|state|start|end)\\s+)?${escaped})\\s*:\\s*"[^"]*"(.*)$`
  );
  for (let i = 0; i < lines.length; i++) {
    if (declRe.test(lines[i])) {
      lines[i] = lines[i].replace(declRe, `$1: "${clean}"$2`);
      return lines.join("\n");
    }
  }
  return source;
}

export function appendEdge(source: string, fromId: string, toId: string, arrow = "->"): string {
  if (fromId === toId) return source;
  return `${source.trimEnd()}\n${fromId} ${arrow} ${toId}\n`;
}

export function stripAllManualPositions(source: string): string {
  return source
    .replace(/,\s*at="[^"]*"/g, "")
    .replace(/at="[^"]*",\s*/g, "")
    .replace(/\s*\[at="[^"]*"\]/g, "");
}

export function syncThemeDirective(source: string, themeId: string): string {
  if (/^\s*theme\s+\S+/m.test(source)) {
    return source.replace(/^(\s*theme\s+)\S+/m, `$1${themeId}`);
  }
  return `theme ${themeId}\n${source}`;
}
