interface MdjNode {
  _type?: string;
  _id?: string;
  name?: string;
  text?: string;
  stereotype?: string;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  model?: { $ref?: string };
  head?: { $ref?: string };
  tail?: { $ref?: string };
  source?: { $ref?: string };
  target?: { $ref?: string };
  end1?: { reference?: { $ref?: string }; multiplicity?: string; aggregation?: string };
  end2?: { reference?: { $ref?: string }; multiplicity?: string; aggregation?: string };
  attributes?: MdjNode[];
  operations?: MdjNode[];
  columns?: MdjNode[];
  type?: string | { $ref?: string };
  visibility?: string;
  primaryKey?: boolean;
  foreignKey?: boolean;
  ownedElements?: MdjNode[];
  ownedViews?: MdjNode[];
  [key: string]: unknown;
}

function sanitizeId(raw: string, fallback: string, used: Set<string>): string {
  const clean = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  let base = clean && /^[a-zA-Z_]/.test(clean) ? clean : `${fallback}_${clean || "node"}`;
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let n = 2;
  while (used.has(`${base}_${n}`)) n++;
  base = `${base}_${n}`;
  used.add(base);
  return base;
}

function escapeStr(raw: string): string {
  return raw.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ").trim();
}

function indexById(root: unknown, map: Map<string, MdjNode>): void {
  if (!root || typeof root !== "object") return;
  if (Array.isArray(root)) {
    for (const item of root) indexById(item, map);
    return;
  }
  const obj = root as MdjNode;
  if (typeof obj._id === "string") {
    map.set(obj._id, obj);
  }
  for (const value of Object.values(obj)) {
    if (value && typeof value === "object") {
      indexById(value, map);
    }
  }
}

function collectDiagrams(root: unknown, out: MdjNode[]): void {
  if (!root || typeof root !== "object") return;
  if (Array.isArray(root)) {
    for (const item of root) collectDiagrams(item, out);
    return;
  }
  const obj = root as MdjNode;
  if (Array.isArray(obj.ownedViews) && obj.ownedViews.length > 0) {
    out.push(obj);
  }
  for (const value of Object.values(obj)) {
    if (value && typeof value === "object") {
      collectDiagrams(value, out);
    }
  }
}

function visSymbol(vis?: string): string {
  if (vis === "private") return "-";
  if (vis === "protected") return "#";
  if (vis === "package") return "~";
  return "+";
}

function resolveTypeName(t: MdjNode["type"], byId: Map<string, MdjNode>): string {
  if (!t) return "String";
  if (typeof t === "string") return t.trim() || "String";
  if (typeof t === "object" && t.$ref) {
    const ref = byId.get(t.$ref);
    return ref?.name?.trim() || "Object";
  }
  return "String";
}

const NODE_VIEW_MAP: Record<string, string> = {
  UMLActorView: "actor",
  UMLUseCaseView: "usecase",
  UMLPackageView: "package",
  UMLComponentView: "component",
  UMLNodeView: "node",
  UMLArtifactView: "box",
  UMLNoteView: "note",
  UMLStateView: "state",
  UMLPseudostateView: "start",
  UMLFinalStateView: "end",
  UMLActionView: "rounded",
  UMLDecisionNodeView: "diamond",
  UMLInitialNodeView: "start",
  UMLActivityFinalNodeView: "end",
  C4ElementView: "component",
  BPMNTaskView: "rounded",
  BPMNEventView: "start",
  BPMNGatewayView: "diamond",
  DFDProcessView: "rounded",
  DFDDataStoreView: "cylinder",
  DFDExternalEntityView: "box",
};

const SCHEMA_VIEW_TYPES = new Set([
  "UMLClassView",
  "UMLInterfaceView",
  "UMLEnumerationView",
  "ERDEntityView",
]);

const EDGE_ARROW_MAP: Record<string, string> = {
  UMLGeneralizationView: "--|>",
  UMLInterfaceRealizationView: "-->",
  UMLRealizationView: "-->",
  UMLDependencyView: "-->",
  UMLIncludeView: "-->",
  UMLExtendView: "-->",
  UMLNoteLinkView: "--",
  UMLAssociationView: "->",
  UMLControlFlowView: "->",
  UMLTransitionView: "->",
  ERDRelationshipView: "--",
  C4RelationshipView: "->",
  BPMNSequenceFlowView: "->",
  DFDDataFlowView: "->",
};

export function importStarUmlMdj(jsonContent: string): string {
  const parsed = JSON.parse(jsonContent) as MdjNode;
  const byId = new Map<string, MdjNode>();
  indexById(parsed, byId);

  const diagrams: MdjNode[] = [];
  collectDiagrams(parsed, diagrams);
  if (diagrams.length === 0) {
    throw new Error("No StarUML diagram views found in .mdj file");
  }

  // Pick the richest diagram (most ownedViews) so multi-diagram models open cleanly
  diagrams.sort((a, b) => (b.ownedViews?.length ?? 0) - (a.ownedViews?.length ?? 0));
  const diagram = diagrams[0];
  const views = diagram.ownedViews ?? [];

  const hasSchemaViews = views.some((v) => v._type && SCHEMA_VIEW_TYPES.has(v._type));
  const isSequence = diagram._type === "UMLSequenceDiagram";
  const mode = isSequence ? "sequence" : hasSchemaViews ? "schema" : "flow";

  const lines: string[] = [
    `mode ${mode}`,
    `theme academic`,
    `routing ortho`,
  ];
  if (diagram.name) {
    lines.push(`title "${escapeStr(diagram.name)}"`);
  }
  lines.push("");

  // Normalize coordinates so minimum left/top starts near (64, 96)
  const positioned = views.filter((v) => typeof v.left === "number" && typeof v.top === "number");
  const minLeft = positioned.length > 0 ? Math.min(...positioned.map((v) => v.left ?? 0)) : 0;
  const minTop = positioned.length > 0 ? Math.min(...positioned.map((v) => v.top ?? 0)) : 0;
  const normX = (x?: number) => Math.max(36, Math.round((x ?? minLeft) - minLeft + 64));
  const normY = (y?: number) => Math.max(84, Math.round((y ?? minTop) - minTop + 96));

  const usedIds = new Set<string>();
  const viewIdToGlyphId = new Map<string, string>();
  const modelIdToGlyphId = new Map<string, string>();

  for (const view of views) {
    const vType = view._type ?? "";
    const model = view.model?.$ref ? byId.get(view.model.$ref) : undefined;
    const rawName = (model?.name || view.text || model?.text || "").trim();

    if (mode === "schema" && SCHEMA_VIEW_TYPES.has(vType)) {
      const id = sanitizeId(rawName || "Entity", "Entity", usedIds);
      if (view._id) viewIdToGlyphId.set(view._id, id);
      if (model?._id) modelIdToGlyphId.set(model._id, id);

      const attrs: string[] = [];
      if (vType === "UMLInterfaceView") attrs.push(`stereotype="interface"`);
      else if (vType === "UMLEnumerationView") attrs.push(`stereotype="enum"`);
      else if (model?.stereotype) attrs.push(`stereotype="${escapeStr(model.stereotype)}"`);
      if (typeof view.left === "number" && typeof view.top === "number") {
        attrs.push(`at="${normX(view.left)},${normY(view.top)}"`);
      }
      if (typeof view.width === "number" && typeof view.height === "number" && view.width >= 140) {
        attrs.push(`size="${Math.round(view.width)},${Math.round(view.height)}"`);
      }

      const attrStr = attrs.length > 0 ? ` [${attrs.join(", ")}]` : "";
      lines.push(`class ${id}${attrStr} {`);

      const fields = model?.attributes ?? model?.columns ?? [];
      for (const f of fields) {
        const fname = (f.name ?? "field").trim().replace(/\s+/g, "_");
        const ftype = resolveTypeName(f.type, byId);
        const vis = visSymbol(f.visibility);
        const badge = f.primaryKey ? " [pk]" : f.foreignKey ? " [fk]" : "";
        lines.push(`  ${vis}${fname}: ${ftype}${badge}`);
      }

      const ops = model?.operations ?? [];
      for (const op of ops) {
        const oname = (op.name ?? "method").trim();
        const vis = visSymbol(op.visibility);
        lines.push(`  ${vis}${oname}()`);
      }
      lines.push("}");
      lines.push("");
    } else if (mode !== "schema" && NODE_VIEW_MAP[vType]) {
      const keyword = NODE_VIEW_MAP[vType];
      const id = sanitizeId(rawName || keyword, keyword, usedIds);
      if (view._id) viewIdToGlyphId.set(view._id, id);
      if (model?._id) modelIdToGlyphId.set(model._id, id);

      const label = escapeStr(rawName || id);
      const attrs: string[] = [];
      if (typeof view.left === "number" && typeof view.top === "number") {
        attrs.push(`at="${normX(view.left)},${normY(view.top)}"`);
      }
      if (typeof view.width === "number" && typeof view.height === "number" && view.width >= 80) {
        attrs.push(`size="${Math.round(view.width)},${Math.round(view.height)}"`);
      }
      const attrStr = attrs.length > 0 ? ` [${attrs.join(", ")}]` : "";
      if (["box", "rounded", "cylinder", "diamond"].includes(keyword)) {
        lines.push(`${id}: "${label}" [shape=${keyword}${attrs.length ? `, ${attrs.join(", ")}` : ""}]`);
      } else {
        lines.push(`${keyword} ${id}: "${label}"${attrStr}`);
      }
    }
  }

  lines.push("");

  // Emit relationship edges
  for (const view of views) {
    const vType = view._type ?? "";
    if (!EDGE_ARROW_MAP[vType]) continue;

    const model = view.model?.$ref ? byId.get(view.model.$ref) : undefined;
    const fromId =
      (view.tail?.$ref && viewIdToGlyphId.get(view.tail.$ref)) ||
      (model?.source?.$ref && modelIdToGlyphId.get(model.source.$ref)) ||
      (model?.end1?.reference?.$ref && modelIdToGlyphId.get(model.end1.reference.$ref));
    const toId =
      (view.head?.$ref && viewIdToGlyphId.get(view.head.$ref)) ||
      (model?.target?.$ref && modelIdToGlyphId.get(model.target.$ref)) ||
      (model?.end2?.reference?.$ref && modelIdToGlyphId.get(model.end2.reference.$ref));

    if (!fromId || !toId) continue;

    let arrow = EDGE_ARROW_MAP[vType];
    if (vType === "UMLAssociationView") {
      if (model?.end1?.aggregation === "composite" || model?.end2?.aggregation === "composite") {
        arrow = "*->";
      } else if (model?.end1?.aggregation === "shared" || model?.end2?.aggregation === "shared") {
        arrow = "o->";
      }
    }

    let label = model?.name?.trim() || "";
    if (vType === "UMLIncludeView" && !label) label = "<<include>>";
    if (vType === "UMLExtendView" && !label) label = "<<extend>>";

    const edgeAttrs: string[] = [];
    if (model?.end1?.multiplicity) edgeAttrs.push(`from="${escapeStr(model.end1.multiplicity)}"`);
    if (model?.end2?.multiplicity) edgeAttrs.push(`to="${escapeStr(model.end2.multiplicity)}"`);

    const labelPart = label ? ` : "${escapeStr(label)}"` : "";
    const attrPart = edgeAttrs.length > 0 ? ` [${edgeAttrs.join(", ")}]` : "";
    lines.push(`${fromId} ${arrow} ${toId}${labelPart}${attrPart}`);
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
