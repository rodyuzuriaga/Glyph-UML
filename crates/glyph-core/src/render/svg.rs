use crate::ast::{EdgeKind, NodeShape, ThemeId};
use crate::layout::{LayoutEdge, LayoutNode, LayoutScene, LayoutSchemaCard};
use std::fmt::Write;

#[derive(Debug, Clone, Copy)]
pub struct ThemePalette {
    pub bg: &'static str,
    pub surface: &'static str,
    pub surface_alt: &'static str,
    pub group_bg: &'static str,
    pub border: &'static str,
    pub edge: &'static str,
    pub text: &'static str,
    pub text_muted: &'static str,
    pub accent: &'static str,
}

pub fn palette(theme: ThemeId) -> ThemePalette {
    match theme {
        ThemeId::Ink => ThemePalette {
            bg: "#ffffff",
            surface: "#ffffff",
            surface_alt: "#f8fafc",
            group_bg: "rgba(15,23,42,0.025)",
            border: "#1e293b",
            edge: "#334155",
            text: "#0f172a",
            text_muted: "#475569",
            accent: "#0f172a",
        },
        ThemeId::Drafting => ThemePalette {
            bg: "#111318",
            surface: "#181b22",
            surface_alt: "#1f242e",
            group_bg: "rgba(148,163,184,0.04)",
            border: "#363d4d",
            edge: "#94a3b8",
            text: "#f1f5f9",
            text_muted: "#94a3b8",
            accent: "#e2e8f0",
        },
        ThemeId::Cobalt => ThemePalette {
            bg: "#0b192c",
            surface: "#10233d",
            surface_alt: "#163052",
            group_bg: "rgba(147,197,253,0.05)",
            border: "#3b6ea5",
            edge: "#93c5fd",
            text: "#eff6ff",
            text_muted: "#93c5fd",
            accent: "#bfdbfe",
        },
        ThemeId::Parchment => ThemePalette {
            bg: "#f7f4ee",
            surface: "#fdfbf7",
            surface_alt: "#efe9dd",
            group_bg: "rgba(68,64,60,0.04)",
            border: "#57534e",
            edge: "#44403c",
            text: "#1c1917",
            text_muted: "#57534e",
            accent: "#292524",
        },
    }
}

pub fn render_svg(scene: &LayoutScene, theme: ThemeId, transparent: bool) -> String {
    let p = palette(theme);
    let mut out = String::with_capacity(6144);

    let _ = writeln!(
        out,
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img">"#,
        w = scene.width,
        h = scene.height
    );

    let _ = writeln!(
        out,
        r#"<defs>
  <marker id="arrow-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
    <path d="M 1 1.5 L 9 5 L 1 8.5" fill="none" stroke="{edge}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
  </marker>
  <marker id="arrow-solid" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="{edge}" />
  </marker>
  <marker id="arrow-inherit" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="11" markerHeight="11" orient="auto">
    <path d="M 1 1.5 L 13 7 L 1 12.5 z" fill="{bg}" stroke="{edge}" stroke-width="1.4" />
  </marker>
  <marker id="diamond-solid" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="11" markerHeight="9" orient="auto">
    <path d="M 0 5 L 7 1 L 14 5 L 7 9 z" fill="{edge}" />
  </marker>
  <marker id="diamond-open" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="11" markerHeight="9" orient="auto">
    <path d="M 1 5 L 7 1 L 13 5 L 7 9 z" fill="{bg}" stroke="{edge}" stroke-width="1.35" />
  </marker>
</defs>"#,
        edge = p.edge,
        bg = p.bg
    );

    let _ = writeln!(
        out,
        r#"<style>
  text {{ font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}
  .mono {{ font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }}
</style>"#
    );

    if !transparent {
        let _ = writeln!(
            out,
            r#"<rect x="0" y="0" width="{w}" height="{h}" fill="{bg}" />"#,
            w = scene.width,
            h = scene.height,
            bg = p.bg
        );
    }

    // Authentic UML 2.5 Interaction / Diagram Frame (notched pentagon header)
    if let Some(frame_label) = &scene.frame {
        let fw = scene.width - 28.0;
        let fh = scene.height - 28.0;
        let tab_w = (frame_label.chars().count() as f64 * 7.8 + 38.0).clamp(130.0, fw * 0.65);
        let tab_h = 30.0;
        let _ = writeln!(
            out,
            r#"<g data-frame="true">
  <rect x="14" y="14" width="{fw:.1}" height="{fh:.1}" fill="none" stroke="{border}" stroke-width="1.3" />
  <polygon points="14,14 {tx:.1},14 {tx:.1},{ty1:.1} {tx2:.1},{ty2:.1} 14,{ty2:.1}" fill="{alt}" stroke="{border}" stroke-width="1.3" />
  <text x="26" y="33.5" fill="{text}" font-size="12.5" font-weight="600">{label}</text>
</g>"#,
            fw = fw,
            fh = fh,
            border = p.border,
            tx = 14.0 + tab_w,
            tx2 = 14.0 + tab_w - 11.0,
            ty1 = 14.0 + tab_h - 11.0,
            ty2 = 14.0 + tab_h,
            alt = p.surface_alt,
            text = p.text,
            label = escape_xml(frame_label)
        );
    } else if let Some(title) = &scene.title {
        let _ = writeln!(
            out,
            r#"<text x="32" y="36" fill="{text}" font-size="16" font-weight="600" letter-spacing="-0.015em">{title}</text>"#,
            text = p.text,
            title = escape_xml(title)
        );
    }

    for g in &scene.groups {
        let _ = writeln!(
            out,
            r#"<g data-group="{id}">
  <rect x="{x:.1}" y="{y:.1}" width="{w:.1}" height="{h:.1}" rx="8" fill="{gbg}" stroke="{border}" stroke-width="1" stroke-dasharray="5 3" />
  <text x="{lx:.1}" y="{ly:.1}" fill="{muted}" font-size="11.5" font-weight="600">{label}</text>
</g>"#,
            id = escape_xml(&g.id),
            x = g.x, y = g.y, w = g.width, h = g.height,
            gbg = p.group_bg, border = p.border,
            lx = g.x + 14.0, ly = g.y + 22.0,
            muted = p.text_muted, label = escape_xml(&g.label)
        );
    }

    for ll in &scene.lifelines {
        let bx = ll.x - ll.box_width / 2.0;
        let _ = writeln!(
            out,
            r#"<g data-lifeline="{id}">
  <line x1="{x:.1}" y1="{y1:.1}" x2="{x:.1}" y2="{y2:.1}" stroke="{border}" stroke-width="1.2" stroke-dasharray="5 4" />
  <rect x="{bx:.1}" y="{ty:.1}" width="{bw:.1}" height="{bh:.1}" rx="4" fill="{surf}" stroke="{border}" stroke-width="1.3" />
  <text x="{x:.1}" y="{tly:.1}" text-anchor="middle" fill="{text}" font-size="12.5" font-weight="600">{label}</text>
  <rect x="{bx:.1}" y="{by:.1}" width="{bw:.1}" height="{bh:.1}" rx="4" fill="{surf}" stroke="{border}" stroke-width="1.3" />
  <text x="{x:.1}" y="{bly:.1}" text-anchor="middle" fill="{text}" font-size="12.5" font-weight="600">{label}</text>
</g>"#,
            id = escape_xml(&ll.id),
            x = ll.x, y1 = ll.top_y + ll.box_height, y2 = ll.bottom_y,
            bx = bx, ty = ll.top_y, by = ll.bottom_y,
            bw = ll.box_width, bh = ll.box_height,
            surf = p.surface, border = p.border, text = p.text,
            tly = ll.top_y + ll.box_height / 2.0 + 4.5,
            bly = ll.bottom_y + ll.box_height / 2.0 + 4.5,
            label = escape_xml(&ll.label)
        );
    }

    for e in &scene.edges {
        render_edge(&mut out, e, p);
    }
    for node in &scene.nodes {
        render_node(&mut out, node, p);
    }
    for card in &scene.schemas {
        render_schema_card(&mut out, card, p);
    }

    out.push_str("</svg>\n");
    out
}

fn render_node(out: &mut String, n: &LayoutNode, p: ThemePalette) {
    let stroke = n.accent.as_deref().unwrap_or(p.border);
    let cx = n.x + n.width / 2.0;
    let cy = n.y + n.height / 2.0;

    let _ = writeln!(out, r#"<g data-node="{}" class="glyph-draggable">"#, escape_xml(&n.id));
    match n.shape {
        NodeShape::Actor => {
            // Authentic UML 2.5 Stick Figure
            let head_cy = n.y + 13.0;
            let body_top = n.y + 23.0;
            let body_bot = n.y + 44.0;
            let arm_y = n.y + 30.0;
            let foot_y = n.y + 58.0;
            let _ = writeln!(
                out,
                r#"  <circle cx="{cx:.1}" cy="{head_cy:.1}" r="10" fill="{surf}" stroke="{stroke}" stroke-width="1.4" />
  <line x1="{cx:.1}" y1="{body_top:.1}" x2="{cx:.1}" y2="{body_bot:.1}" stroke="{stroke}" stroke-width="1.4" />
  <line x1="{al:.1}" y1="{arm_y:.1}" x2="{ar:.1}" y2="{arm_y:.1}" stroke="{stroke}" stroke-width="1.4" />
  <line x1="{cx:.1}" y1="{body_bot:.1}" x2="{fl:.1}" y2="{foot_y:.1}" stroke="{stroke}" stroke-width="1.4" />
  <line x1="{cx:.1}" y1="{body_bot:.1}" x2="{fr:.1}" y2="{foot_y:.1}" stroke="{stroke}" stroke-width="1.4" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12" font-weight="600">{label}</text>"#,
                cx = cx, head_cy = head_cy, body_top = body_top, body_bot = body_bot,
                al = cx - 15.0, ar = cx + 15.0, arm_y = arm_y,
                fl = cx - 12.0, fr = cx + 12.0, foot_y = foot_y,
                surf = p.surface, stroke = stroke,
                ly = n.y + 74.0, text = p.text, label = escape_xml(&n.label)
            );
            if let Some(sub) = &n.subtitle {
                let _ = writeln!(
                    out,
                    r#"  <text x="{cx:.1}" y="{sy:.1}" text-anchor="middle" fill="{muted}" font-size="10.5">(from {sub})</text>"#,
                    cx = cx, sy = n.y + 87.0, muted = p.text_muted, sub = escape_xml(sub)
                );
            }
        }
        NodeShape::Boundary => {
            // Authentic BCE Boundary symbol: vertical bar + stem + circle
            let r = 20.0;
            let ccx = cx + 7.0;
            let ccy = n.y + 28.0;
            let bar_x = ccx - r - 12.0;
            let _ = writeln!(
                out,
                r#"  <line x1="{bx:.1}" y1="{by1:.1}" x2="{bx:.1}" y2="{by2:.1}" stroke="{stroke}" stroke-width="1.5" />
  <line x1="{bx:.1}" y1="{ccy:.1}" x2="{sx2:.1}" y2="{ccy:.1}" stroke="{stroke}" stroke-width="1.5" />
  <circle cx="{ccx:.1}" cy="{ccy:.1}" r="{r:.1}" fill="{surf}" stroke="{stroke}" stroke-width="1.5" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12" font-weight="600">{label}</text>"#,
                bx = bar_x, by1 = ccy - r, by2 = ccy + r, ccy = ccy, sx2 = ccx - r,
                ccx = ccx, r = r, surf = p.surface, stroke = stroke,
                cx = cx, ly = n.y + 68.0, text = p.text, label = escape_xml(&n.label)
            );
        }
        NodeShape::Control => {
            // Authentic BCE Control symbol: circle with top arrowhead
            let r = 20.0;
            let ccy = n.y + 30.0;
            let top_y = ccy - r;
            let _ = writeln!(
                out,
                r#"  <circle cx="{cx:.1}" cy="{ccy:.1}" r="{r:.1}" fill="{surf}" stroke="{stroke}" stroke-width="1.5" />
  <path d="M {ax1:.1} {ay1:.1} L {cx:.1} {top_y:.1} L {ax2:.1} {ay2:.1}" fill="none" stroke="{stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12" font-weight="600">{label}</text>"#,
                cx = cx, ccy = ccy, r = r, surf = p.surface, stroke = stroke,
                ax1 = cx + 7.0, ay1 = top_y - 6.0, top_y = top_y, ax2 = cx + 7.0, ay2 = top_y + 6.0,
                ly = n.y + 70.0, text = p.text, label = escape_xml(&n.label)
            );
        }
        NodeShape::Entity => {
            // Authentic BCE Entity symbol: circle resting on horizontal baseline
            let r = 20.0;
            let ccy = n.y + 28.0;
            let base_y = ccy + r;
            let _ = writeln!(
                out,
                r#"  <circle cx="{cx:.1}" cy="{ccy:.1}" r="{r:.1}" fill="{surf}" stroke="{stroke}" stroke-width="1.5" />
  <line x1="{bl:.1}" y1="{base_y:.1}" x2="{br:.1}" y2="{base_y:.1}" stroke="{stroke}" stroke-width="1.5" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12" font-weight="600">{label}</text>"#,
                cx = cx, ccy = ccy, r = r, surf = p.surface, stroke = stroke,
                bl = cx - r - 6.0, br = cx + r + 6.0, base_y = base_y,
                ly = n.y + 68.0, text = p.text, label = escape_xml(&n.label)
            );
        }
        NodeShape::Package => {
            // Authentic UML Package folder with top-left tab
            let tab_w = (n.width * 0.36).clamp(44.0, 82.0);
            let tab_h = 15.0;
            let body_y = n.y + tab_h;
            let body_h = n.height - tab_h;
            let _ = writeln!(
                out,
                r#"  <rect x="{x:.1}" y="{y:.1}" width="{tw:.1}" height="{th:.1}" fill="{alt}" stroke="{stroke}" stroke-width="1.35" />
  <rect x="{x:.1}" y="{by:.1}" width="{w:.1}" height="{bh:.1}" fill="{surf}" stroke="{stroke}" stroke-width="1.35" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12.5" font-weight="600">{label}</text>"#,
                x = n.x, y = n.y, tw = tab_w, th = tab_h, alt = p.surface_alt,
                by = body_y, w = n.width, bh = body_h, surf = p.surface, stroke = stroke,
                cx = cx, ly = body_y + body_h / 2.0 + 4.5, text = p.text, label = escape_xml(&n.label)
            );
        }
        NodeShape::UseCase => {
            // Authentic UML Use Case ellipse
            let _ = writeln!(
                out,
                r#"  <ellipse cx="{cx:.1}" cy="{cy:.1}" rx="{rx:.1}" ry="{ry:.1}" fill="{surf}" stroke="{stroke}" stroke-width="1.35" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12" font-weight="500">{label}</text>"#,
                cx = cx, cy = cy, rx = n.width / 2.0, ry = n.height / 2.0,
                surf = p.surface, stroke = stroke,
                ly = cy + 4.0, text = p.text, label = escape_xml(&n.label)
            );
        }
        NodeShape::Cylinder => {
            let rx = n.width / 2.0;
            let ry = 8.0;
            let bt = n.y + ry;
            let bb = n.y + n.height - ry;
            let _ = writeln!(
                out,
                r#"  <path d="M {x:.1} {bt:.1} L {x:.1} {bb:.1} A {rx:.1} {ry:.1} 0 0 0 {xr:.1} {bb:.1} L {xr:.1} {bt:.1} Z" fill="{surf}" stroke="{stroke}" stroke-width="1.3" />
  <ellipse cx="{cx:.1}" cy="{bt:.1}" rx="{rx:.1}" ry="{ry:.1}" fill="{alt}" stroke="{stroke}" stroke-width="1.3" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12.5" font-weight="500">{label}</text>"#,
                x = n.x, xr = n.x + n.width, bt = bt, bb = bb, rx = rx, ry = ry,
                surf = p.surface, alt = p.surface_alt, stroke = stroke,
                cx = cx, ly = cy + 7.0, text = p.text, label = escape_xml(&n.label)
            );
        }
        NodeShape::Diamond => {
            let _ = writeln!(
                out,
                r#"  <polygon points="{cx:.1},{y:.1} {xr:.1},{cy:.1} {cx:.1},{yb:.1} {x:.1},{cy:.1}" fill="{surf}" stroke="{stroke}" stroke-width="1.3" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12.5" font-weight="500">{label}</text>"#,
                cx = cx, cy = cy, x = n.x, xr = n.x + n.width, y = n.y, yb = n.y + n.height,
                surf = p.surface, stroke = stroke, ly = cy + 4.5, text = p.text, label = escape_xml(&n.label)
            );
        }
        NodeShape::Box | NodeShape::Rounded | NodeShape::Pill => {
            let rx = match n.shape {
                NodeShape::Box => 2.0,
                NodeShape::Pill => n.height / 2.0,
                _ => 8.0,
            };
            let _ = writeln!(
                out,
                r#"  <rect x="{x:.1}" y="{y:.1}" width="{w:.1}" height="{h:.1}" rx="{rx:.1}" fill="{surf}" stroke="{stroke}" stroke-width="1.3" />
  <text x="{cx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text}" font-size="12.5" font-weight="500">{label}</text>"#,
                x = n.x, y = n.y, w = n.width, h = n.height, rx = rx,
                surf = p.surface, stroke = stroke,
                cx = cx, ly = cy + 4.5, text = p.text, label = escape_xml(&n.label)
            );
        }
    }
    out.push_str("</g>\n");
}

fn render_edge(out: &mut String, e: &LayoutEdge, p: ThemePalette) {
    let dash = if e.dashed { r#" stroke-dasharray="5 4""# } else { "" };
    let marker_end = match e.kind {
        EdgeKind::Inherit => r#" marker-end="url(#arrow-inherit)""#,
        EdgeKind::Dashed => r#" marker-end="url(#arrow-open)""#,
        EdgeKind::Line => "",
        _ => r#" marker-end="url(#arrow-solid)""#,
    };
    let marker_start = match e.kind {
        EdgeKind::Bidirectional => r#" marker-start="url(#arrow-solid)""#,
        EdgeKind::Compose => r#" marker-start="url(#diamond-solid)""#,
        EdgeKind::Aggregate => r#" marker-start="url(#diamond-open)""#,
        _ => "",
    };

    let _ = writeln!(
        out,
        r#"<path d="{d}" fill="none" stroke="{edge}" stroke-width="1.35"{dash}{ms}{me} />"#,
        d = e.path_d, edge = p.edge, dash = dash, ms = marker_start, me = marker_end
    );

    if let Some((m, mx, my)) = &e.from_mult {
        let _ = writeln!(
            out,
            r#"<text x="{mx:.1}" y="{my:.1}" text-anchor="middle" fill="{text}" font-size="11" class="mono">{m}</text>"#,
            mx = mx, my = my, text = p.text, m = escape_xml(m)
        );
    }
    if let Some((m, mx, my)) = &e.to_mult {
        let _ = writeln!(
            out,
            r#"<text x="{mx:.1}" y="{my:.1}" text-anchor="middle" fill="{text}" font-size="11" class="mono">{m}</text>"#,
            mx = mx, my = my, text = p.text, m = escape_xml(m)
        );
    }

    if let Some(label) = &e.label {
        let lw = (label.chars().count() as f64 * 6.8 + 14.0).max(28.0);
        let _ = writeln!(
            out,
            r#"<rect x="{rx:.1}" y="{ry:.1}" width="{lw:.1}" height="18" rx="3" fill="{bg}" />
<text x="{lx:.1}" y="{ly:.1}" text-anchor="middle" fill="{muted}" font-size="11" class="mono">{label}</text>"#,
            rx = e.label_x - lw / 2.0,
            ry = e.label_y - 12.5,
            lw = lw,
            bg = p.bg,
            lx = e.label_x,
            ly = e.label_y,
            muted = p.text_muted,
            label = escape_xml(label)
        );
    }
}

fn render_schema_card(out: &mut String, card: &LayoutSchemaCard, p: ThemePalette) {
    let b = &card.block;
    let has_sub = b.stereotype.is_some() || b.subtitle.is_some();
    let header_h = if has_sub { 52.0 } else { 38.0 };

    let _ = writeln!(
        out,
        r#"<g data-schema="{id}" class="glyph-draggable">
  <rect x="{x:.1}" y="{y:.1}" width="{w:.1}" height="{h:.1}" rx="3" fill="{surf}" stroke="{border}" stroke-width="1.35" />
  <rect x="{x:.1}" y="{y:.1}" width="{w:.1}" height="{hh:.1}" rx="3" fill="{alt}" stroke="{border}" stroke-width="1.35" />"#,
        id = escape_xml(&b.id),
        x = card.x, y = card.y, w = card.width, h = card.height, hh = header_h,
        surf = p.surface, alt = p.surface_alt, border = p.border
    );

    let cx = card.x + card.width / 2.0;
    if let Some(st) = &b.stereotype {
        let _ = writeln!(
            out,
            r#"  <text x="{cx:.1}" y="{sy:.1}" text-anchor="middle" fill="{muted}" font-size="10.5" class="mono">&lt;&lt;{st}&gt;&gt;</text>
  <text x="{cx:.1}" y="{ty:.1}" text-anchor="middle" fill="{text}" font-size="13" font-weight="600">{title}</text>"#,
            cx = cx, sy = card.y + 18.0, muted = p.text_muted, st = escape_xml(st),
            ty = card.y + 38.0, text = p.text, title = escape_xml(&b.title)
        );
    } else if let Some(sub) = &b.subtitle {
        let _ = writeln!(
            out,
            r#"  <text x="{cx:.1}" y="{ty:.1}" text-anchor="middle" fill="{text}" font-size="13" font-weight="600">{title}</text>
  <text x="{cx:.1}" y="{sy:.1}" text-anchor="middle" fill="{muted}" font-size="10.5">(from {sub})</text>"#,
            cx = cx, ty = card.y + 22.0, text = p.text, title = escape_xml(&b.title),
            sy = card.y + 40.0, muted = p.text_muted, sub = escape_xml(sub)
        );
    } else {
        let _ = writeln!(
            out,
            r#"  <text x="{cx:.1}" y="{ty:.1}" text-anchor="middle" fill="{text}" font-size="13" font-weight="600">{title}</text>"#,
            cx = cx, ty = card.y + 24.0, text = p.text, title = escape_xml(&b.title)
        );
    }

    let mut fy = card.y + header_h + 20.0;
    for field in &b.fields {
        let left_text = if field.visibility.is_empty() {
            field.name.clone()
        } else {
            format!("{}{}", field.visibility, field.name)
        };
        let _ = writeln!(
            out,
            r#"  <text x="{lx:.1}" y="{fy:.1}" fill="{text}" font-size="11.5" class="mono">{left}</text>"#,
            lx = card.x + 12.0, fy = fy, text = p.text, left = escape_xml(&left_text)
        );
        let right_text = match &field.badge {
            Some(badge) => format!("{} [{}]", field.field_type, badge),
            None => field.field_type.clone(),
        };
        if !right_text.is_empty() {
            let _ = writeln!(
                out,
                r#"  <text x="{rx:.1}" y="{fy:.1}" text-anchor="end" fill="{muted}" font-size="11" class="mono">{right}</text>"#,
                rx = card.x + card.width - 12.0, fy = fy, muted = p.text_muted, right = escape_xml(&right_text)
            );
        }
        fy += 22.0;
    }

    if !b.methods.is_empty() {
        let sep_y = fy - 12.0;
        let _ = writeln!(
            out,
            r#"  <path d="M {x:.1} {sy:.1} L {xr:.1} {sy:.1}" stroke="{border}" stroke-width="1" />"#,
            x = card.x, xr = card.x + card.width, sy = sep_y, border = p.border
        );
        let mut my = sep_y + 20.0;
        for m in &b.methods {
            let _ = writeln!(
                out,
                r#"  <text x="{lx:.1}" y="{my:.1}" fill="{text}" font-size="11.5" class="mono">{m}</text>"#,
                lx = card.x + 12.0, my = my, text = p.text, m = escape_xml(m)
            );
            my += 22.0;
        }
    }

    out.push_str("</g>\n");
}

fn escape_xml(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}
