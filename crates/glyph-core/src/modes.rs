use crate::ast::ThemeId;
use std::collections::HashMap;

pub struct SpecializedSvg {
    pub svg: String,
    pub width: f64,
    pub height: f64,
    pub node_count: usize,
    pub edge_count: usize,
}

fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub fn preprocess(source: &str) -> String {
    let mut defines: Vec<(String, String)> = Vec::new();
    let mut out = Vec::new();

    for raw in source.lines() {
        let trimmed = raw.trim();
        if let Some(rest) = trimmed.strip_prefix("!define ") {
            let mut parts = rest.trim().splitn(2, char::is_whitespace);
            if let (Some(k), Some(v)) = (parts.next(), parts.next()) {
                defines.push((k.trim().to_string(), v.trim().to_string()));
                out.push(String::new());
                continue;
            }
        }
        let mut line = raw.to_string();
        if !trimmed.starts_with("//") {
            for (k, v) in &defines {
                line = line.replace(k.as_str(), v.as_str());
            }
        }
        out.push(line);
    }
    out.join("\n")
}

struct Colors {
    paper: &'static str,
    card: &'static str,
    header: &'static str,
    header_text: &'static str,
    border: &'static str,
    text: &'static str,
    muted: &'static str,
    edge: &'static str,
    group: &'static str,
    accent: &'static str,
}

fn palette(theme: ThemeId) -> Colors {
    match theme {
        ThemeId::Drafting => Colors {
            paper: "#090A0D",
            card: "#111318",
            header: "#181C24",
            header_text: "#F4F4F5",
            border: "#3F4756",
            text: "#F4F4F5",
            muted: "#A1A1AA",
            edge: "#94A3B8",
            group: "rgba(255,255,255,0.03)",
            accent: "#10B981",
        },
        ThemeId::Cobalt => Colors {
            paper: "#0B192C",
            card: "#102542",
            header: "#16325B",
            header_text: "#F8FAFC",
            border: "#38BDF8",
            text: "#F8FAFC",
            muted: "#93C5FD",
            edge: "#38BDF8",
            group: "rgba(56,189,248,0.06)",
            accent: "#38BDF8",
        },
        ThemeId::Parchment => Colors {
            paper: "#F5F2EB",
            card: "#FFFDF9",
            header: "#EAE4D7",
            header_text: "#292524",
            border: "#78716C",
            text: "#292524",
            muted: "#57534E",
            edge: "#57534E",
            group: "rgba(41,37,36,0.04)",
            accent: "#B45309",
        },
        ThemeId::Ink => Colors {
            paper: "#FAF9F6",
            card: "#FFFFFF",
            header: "#F1F5F9",
            header_text: "#0F172A",
            border: "#334155",
            text: "#0F172A",
            muted: "#475569",
            edge: "#334155",
            group: "rgba(15,23,42,0.03)",
            accent: "#0F766E",
        },
    }
}

fn wrap_svg(body: &str, width: f64, height: f64, title: Option<&str>, c: &Colors, transparent: bool) -> String {
    let bg = if transparent {
        String::new()
    } else {
        format!(r#"<rect x="0" y="0" width="{width:.0}" height="{height:.0}" fill="{}" />"#, c.paper)
    };
    let title_svg = title
        .map(|t| format!(r#"<text x="32" y="34" fill="{}" font-size="16" font-weight="600">{}</text>"#, c.text, esc(t)))
        .unwrap_or_default();
    format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0}" height="{height:.0}" viewBox="0 0 {width:.0} {height:.0}" role="img">
<defs>
  <marker id="arrow-solid" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="{edge}" /></marker>
</defs>
<style>text {{ font-family: Inter, -apple-system, sans-serif; }} .mono {{ font-family: "JetBrains Mono", monospace; }}</style>
{bg}
{title_svg}
{body}
</svg>"#,
        edge = c.edge
    )
}

fn extract_directive(source: &str, key: &str) -> Option<String> {
    for line in source.lines() {
        let t = line.trim();
        if let Some(rest) = t.strip_prefix(key)
            && rest.starts_with(char::is_whitespace)
        {
            let v = rest.trim().trim_matches('"');
            if !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    None
}

fn detect_theme(source: &str, override_t: Option<ThemeId>) -> ThemeId {
    if let Some(t) = override_t {
        return t;
    }
    match extract_directive(source, "theme").as_deref() {
        Some("obsidian" | "dark" | "drafting" | "nord") => ThemeId::Drafting,
        Some("blueprint" | "cobalt") => ThemeId::Cobalt,
        Some("sand" | "parchment" | "archival") => ThemeId::Parchment,
        _ => ThemeId::Ink,
    }
}

pub fn try_compile_specialized(
    source: &str,
    theme_override: Option<ThemeId>,
    transparent: bool,
) -> Option<SpecializedSvg> {
    let mode = extract_directive(source, "mode")?;
    let m = mode.to_lowercase();
    if !matches!(m.as_str(), "mindmap" | "wbs" | "activity" | "gantt" | "timing" | "state" | "wireframe") {
        return None;
    }
    let theme = detect_theme(source, theme_override);
    let c = palette(theme);
    let title = extract_directive(source, "title");

    match m.as_str() {
        "mindmap" | "wbs" => Some(compile_mindmap(source, title.as_deref(), &c, transparent)),
        "activity" => Some(compile_activity(source, title.as_deref(), &c, transparent)),
        "gantt" => Some(compile_gantt(source, title.as_deref(), &c, transparent)),
        "timing" => Some(compile_timing(source, title.as_deref(), &c, transparent)),
        "state" => Some(compile_state(source, title.as_deref(), &c, transparent)),
        "wireframe" => Some(compile_wireframe(source, title.as_deref(), &c, transparent)),
        _ => None,
    }
}

fn compile_mindmap(source: &str, title: Option<&str>, c: &Colors, transparent: bool) -> SpecializedSvg {
    struct MmNode { label: String, depth: usize, children: Vec<MmNode> }
    let mut flat: Vec<(usize, String)> = Vec::new();
    for raw in source.lines() {
        let trimmed = raw.trim();
        if trimmed.starts_with('*') {
            let leading = raw.len() - raw.trim_start().len();
            let stars = trimmed.chars().take_while(|&ch| ch == '*').count();
            let depth = if stars > 1 { stars - 1 } else { leading / 2 };
            let label = trimmed[stars..].trim().trim_matches('"').to_string();
            flat.push((depth, label));
        }
    }

    fn build(items: &[(usize, String)], idx: &mut usize, min_depth: usize) -> Vec<MmNode> {
        let mut out = Vec::new();
        while *idx < items.len() && items[*idx].0 >= min_depth {
            let (d, ref lbl) = items[*idx];
            if d > min_depth {
                break;
            }
            *idx += 1;
            let children = build(items, idx, d + 1);
            out.push(MmNode { label: lbl.clone(), depth: d, children });
        }
        out
    }

    let mut idx = 0;
    let roots = build(&flat, &mut idx, 0);

    fn subtree_h(n: &MmNode) -> f64 {
        if n.children.is_empty() { 34.0 } else {
            n.children.iter().map(subtree_h).sum::<f64>() + 14.0 * (n.children.len().saturating_sub(1) as f64)
        }
    }

    let mut body = Vec::new();
    let mut max_x = 460.0_f64;
    let mut max_y = 220.0_f64;
    let mut nodes = 0usize;
    let mut edges = 0usize;

    #[allow(clippy::too_many_arguments)]
    fn render(
        n: &MmNode, x: f64, top_y: f64, c: &Colors,
        body: &mut Vec<String>, max_x: &mut f64, max_y: &mut f64,
        nodes: &mut usize, edges: &mut usize,
    ) -> (f64, f64) {
        *nodes += 1;
        let w = (n.label.len() as f64 * 7.6 + 30.0).clamp(108.0, 280.0);
        let h = 34.0;
        let th = subtree_h(n);
        let y = top_y + (th - h) / 2.0;
        *max_x = max_x.max(x + w + 56.0);
        *max_y = max_y.max(top_y + th + 48.0);

        let mut cy = top_y;
        for ch in &n.children {
            let ch_h = subtree_h(ch);
            let (cx2, cy2) = render(ch, x + w + 54.0, cy, c, body, max_x, max_y, nodes, edges);
            *edges += 1;
            let x1 = x + w;
            let y1 = y + h / 2.0;
            let mx = (x1 + cx2) / 2.0;
            body.push(format!(
                r#"<path d="M {x1:.1} {y1:.1} C {mx:.1} {y1:.1}, {mx:.1} {cy2:.1}, {cx2:.1} {cy2:.1}" fill="none" stroke="{}" stroke-width="1.35" />"#,
                c.edge
            ));
            cy += ch_h + 14.0;
        }
        let fill = if n.depth == 0 { c.header } else { c.card };
        let txt = if n.depth == 0 { c.header_text } else { c.text };
        body.push(format!(
            r#"<rect x="{x:.1}" y="{y:.1}" width="{w:.1}" height="{h:.1}" rx="8" fill="{fill}" stroke="{}" stroke-width="1.3" /><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="12" font-weight="500">{}</text>"#,
            c.border, x + w / 2.0, y + h / 2.0 + 4.2, esc(&n.label)
        ));
        (x, y + h / 2.0)
    }

    let mut cur_y = if title.is_some() { 88.0 } else { 48.0 };
    for r in &roots {
        let h = subtree_h(r);
        render(r, 56.0, cur_y, c, &mut body, &mut max_x, &mut max_y, &mut nodes, &mut edges);
        cur_y += h + 28.0;
    }

    SpecializedSvg {
        svg: wrap_svg(&body.join("\n"), max_x, max_y, title, c, transparent),
        width: max_x,
        height: max_y,
        node_count: nodes,
        edge_count: edges,
    }
}

fn compile_activity(source: &str, title: Option<&str>, c: &Colors, transparent: bool) -> SpecializedSvg {
    let mut lanes: Vec<String> = Vec::new();
    let mut cur_lane = "Main".to_string();
    let mut steps: Vec<(String, String, String)> = Vec::new(); // (kind, lane, label)

    for raw in source.lines() {
        let t = raw.trim();
        if t.is_empty() || t.starts_with("//") || t.starts_with("mode ") || t.starts_with("theme ") || t.starts_with("title ") {
            continue;
        }
        if t.starts_with('|') && t.ends_with('|') && t.len() > 2 {
            cur_lane = t[1..t.len() - 1].trim().to_string();
            if !lanes.contains(&cur_lane) { lanes.push(cur_lane.clone()); }
            continue;
        }
        if !lanes.contains(&cur_lane) { lanes.push(cur_lane.clone()); }
        if t.eq_ignore_ascii_case("start") {
            steps.push(("start".into(), cur_lane.clone(), "Start".into()));
        } else if t.eq_ignore_ascii_case("stop") || t.eq_ignore_ascii_case("end") {
            steps.push(("stop".into(), cur_lane.clone(), "Stop".into()));
        } else if let Some(act) = t.strip_prefix(':') {
            steps.push(("action".into(), cur_lane.clone(), act.trim_end_matches(';').trim().into()));
        }
    }
    if lanes.is_empty() { lanes.push("Main".into()); }

    let lane_w = 240.0;
    let pad_x = 36.0;
    let top_y = if title.is_some() { 76.0 } else { 44.0 };
    let mut y = top_y + 56.0;
    let mut body = Vec::new();
    let mut prev: Option<(f64, f64)> = None;
    let mut edges = 0usize;

    for (kind, lane, label) in &steps {
        let idx = lanes.iter().position(|l| l == lane).unwrap_or(0);
        let cx = pad_x + idx as f64 * lane_w + lane_w / 2.0;
        if let Some((px, py)) = prev {
            edges += 1;
            let my = (py + y) / 2.0;
            body.push(format!(
                r#"<path d="M {px:.1} {py:.1} L {px:.1} {my:.1} L {cx:.1} {my:.1} L {cx:.1} {y:.1}" fill="none" stroke="{}" stroke-width="1.35" marker-end="url(#arrow-solid)" />"#,
                c.edge
            ));
        }
        if kind == "start" {
            body.push(format!(r#"<circle cx="{cx:.1}" cy="{:.1}" r="11" fill="{}" />"#, y + 11.0, c.border));
            prev = Some((cx, y + 22.0));
            y += 54.0;
        } else if kind == "stop" {
            body.push(format!(r#"<circle cx="{cx:.1}" cy="{:.1}" r="13" fill="{}" stroke="{}" stroke-width="1.4" /><circle cx="{cx:.1}" cy="{:.1}" r="7.5" fill="{}" />"#, y + 13.0, c.card, c.border, y + 13.0, c.border));
            prev = Some((cx, y + 26.0));
            y += 56.0;
        } else {
            let w = (label.len() as f64 * 7.5 + 28.0).clamp(130.0, 210.0);
            body.push(format!(
                r#"<rect x="{:.1}" y="{y:.1}" width="{w:.1}" height="40" rx="12" fill="{}" stroke="{}" stroke-width="1.35" /><text x="{cx:.1}" y="{:.1}" text-anchor="middle" fill="{}" font-size="11.8">{}</text>"#,
                cx - w / 2.0, c.card, c.border, y + 24.0, c.text, esc(label)
            ));
            prev = Some((cx, y + 40.0));
            y += 72.0;
        }
    }

    let width = (pad_x * 2.0 + lanes.len() as f64 * lane_w).max(460.0);
    let height = (y + 32.0).max(240.0);
    let mut header = Vec::new();
    for (i, lane) in lanes.iter().enumerate() {
        let lx = pad_x + i as f64 * lane_w;
        header.push(format!(
            r#"<rect x="{lx:.1}" y="{top_y:.1}" width="{lane_w:.1}" height="{:.1}" fill="{}" stroke="{}" stroke-opacity="0.4" /><rect x="{lx:.1}" y="{top_y:.1}" width="{lane_w:.1}" height="32" fill="{}" stroke="{}" /><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{}" font-size="12" font-weight="600">{}</text>"#,
            height - top_y - 20.0, if i % 2 == 0 { c.group } else { "none" }, c.border, c.header, c.border, lx + lane_w / 2.0, top_y + 20.0, c.header_text, esc(lane)
        ));
    }
    header.extend(body);

    SpecializedSvg {
        svg: wrap_svg(&header.join("\n"), width, height, title, c, transparent),
        width,
        height,
        node_count: steps.len(),
        edge_count: edges,
    }
}

fn compile_gantt(source: &str, title: Option<&str>, c: &Colors, transparent: bool) -> SpecializedSvg {
    let mut tasks: Vec<(String, usize, usize, bool)> = Vec::new();
    let mut idx_by_name: HashMap<String, usize> = HashMap::new();

    for raw in source.lines() {
        let t = raw.trim();
        if let Some(rest) = t.strip_prefix('[')
            && let Some(close) = rest.find(']')
        {
            let name = rest[..close].trim().to_string();
            let after = rest[close + 1..].trim();
            let idx = *idx_by_name.entry(name.clone()).or_insert_with(|| {
                tasks.push((name.clone(), 0, 3, false));
                tasks.len() - 1
            });
            if let Some(dur_s) = after.strip_prefix("lasts ") {
                if let Some(num) = dur_s.split_whitespace().next().and_then(|n| n.parse::<usize>().ok()) {
                    tasks[idx].2 = num.max(1);
                }
            } else if after.starts_with("starts at [") || after.starts_with("happens at [") {
                let is_mile = after.starts_with("happens");
                if let (Some(a), Some(b)) = (after.find('['), after.find(']')) {
                    let dep = after[a + 1..b].trim();
                    if let Some(&di) = idx_by_name.get(dep) {
                        tasks[idx].1 = tasks[di].1 + tasks[di].2;
                        if is_mile {
                            tasks[idx].2 = 0;
                            tasks[idx].3 = true;
                        }
                    }
                }
            }
        }
    }

    let max_day = tasks.iter().map(|t| t.1 + t.2.max(1) + 2).max().unwrap_or(12).max(12);
    let top_y = if title.is_some() { 78.0 } else { 44.0 };
    let grid_left = 210.0;
    let day_w = 28.0;
    let row_h = 36.0;
    let width = grid_left + max_day as f64 * day_w + 36.0;
    let height = top_y + 32.0 + tasks.len().max(1) as f64 * row_h + 32.0;

    let mut body = Vec::new();
    for (i, (name, start, dur, mile)) in tasks.iter().enumerate() {
        let ry = top_y + 28.0 + i as f64 * row_h;
        let bx = grid_left + *start as f64 * day_w;
        body.push(format!(r#"<text x="32" y="{:.1}" fill="{}" font-size="11.5">{}</text>"#, ry + 22.0, c.text, esc(name)));
        if *mile {
            let cy = ry + 18.0;
            body.push(format!(r#"<polygon points="{bx:.1},{:.1} {:.1},{cy:.1} {bx:.1},{:.1} {:.1},{cy:.1}" fill="{}" stroke="{}" />"#, cy - 8.0, bx + 8.0, cy + 8.0, bx - 8.0, c.accent, c.border));
        } else {
            let bw = (*dur as f64 * day_w).max(18.0);
            body.push(format!(r#"<rect x="{bx:.1}" y="{:.1}" width="{bw:.1}" height="20" rx="4" fill="{}" stroke="{}" /><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{}" font-size="10" class="mono">{dur}d</text>"#, ry + 8.0, c.card, c.border, bx + bw / 2.0, ry + 21.5, c.text));
        }
    }

    SpecializedSvg {
        svg: wrap_svg(&body.join("\n"), width, height, title, c, transparent),
        width,
        height,
        node_count: tasks.len(),
        edge_count: 0,
    }
}

fn compile_timing(source: &str, title: Option<&str>, c: &Colors, transparent: bool) -> SpecializedSvg {
    type TimingLane = (String, String, Vec<(usize, String)>);
    let mut lanes: Vec<TimingLane> = Vec::new();
    let mut by_id: HashMap<String, usize> = HashMap::new();
    let mut cur_t = 0usize;

    for raw in source.lines() {
        let t = raw.trim();
        if t.starts_with("robust ") || t.starts_with("concise ") {
            if let (Some(q1), Some(q2)) = (t.find('"'), t.rfind('"'))
                && q2 > q1
            {
                let label = t[q1 + 1..q2].to_string();
                if let Some(id) = t[q2 + 1..].trim().strip_prefix("as ") {
                    let id_s = id.trim().to_string();
                    by_id.insert(id_s.clone(), lanes.len());
                    lanes.push((id_s, label, Vec::new()));
                }
            }
        } else if let Some(ts) = t.strip_prefix('@') {
            if let Ok(v) = ts.trim().parse::<usize>() { cur_t = v; }
        } else if let Some((lhs, rhs)) = t.split_once(" is ")
            && let Some(&idx) = by_id.get(lhs.trim())
        {
            lanes[idx].2.push((cur_t, rhs.trim().trim_matches('"').to_string()));
        }
    }

    let max_t = lanes.iter().flat_map(|l| l.2.iter().map(|e| e.0)).max().unwrap_or(100) + 100;
    let top_y = if title.is_some() { 78.0 } else { 44.0 };
    let width = 760.0;
    let height = top_y + lanes.len().max(1) as f64 * 72.0 + 40.0;
    let x_of = |tm: usize| 184.0 + (tm as f64 / max_t as f64) * 530.0;
    let mut body = Vec::new();
    let mut events_total = 0usize;

    for (i, (_, label, evs)) in lanes.iter().enumerate() {
        let ly = top_y + i as f64 * 72.0;
        let my = ly + 36.0;
        body.push(format!(r#"<rect x="24" y="{ly:.1}" width="712" height="72" fill="{}" stroke="{}" stroke-opacity="0.3" /><text x="36" y="{:.1}" fill="{}" font-size="12" font-weight="600">{}</text>"#, if i % 2 == 0 { c.group } else { "none" }, c.border, my + 4.0, c.text, esc(label)));
        for (j, (tm, st)) in evs.iter().enumerate() {
            events_total += 1;
            let x1 = x_of(*tm);
            let x2 = x_of(evs.get(j + 1).map(|e| e.0).unwrap_or(max_t));
            let b = ((x2 - x1) / 4.0).min(8.0);
            body.push(format!(
                r#"<polygon points="{x1:.1},{my:.1} {:.1},{:.1} {:.1},{:.1} {x2:.1},{my:.1} {:.1},{:.1} {:.1},{:.1}" fill="{}" stroke="{}" /><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{}" font-size="10.5" class="mono">{}</text>"#,
                x1 + b, my - 14.0, x2 - b, my - 14.0, x2 - b, my + 14.0, x1 + b, my + 14.0, c.card, c.border, (x1 + x2) / 2.0, my + 3.8, c.text, esc(st)
            ));
        }
    }

    SpecializedSvg {
        svg: wrap_svg(&body.join("\n"), width, height, title, c, transparent),
        width,
        height,
        node_count: lanes.len(),
        edge_count: events_total,
    }
}

fn compile_state(source: &str, title: Option<&str>, c: &Colors, transparent: bool) -> SpecializedSvg {
    let mut states: Vec<String> = Vec::new();
    let mut edges: Vec<(String, String, Option<String>)> = Vec::new();
    for raw in source.lines() {
        let t = raw.trim();
        if let Some((lhs, rhs)) = t.split_once("->") {
            let from = lhs.trim().to_string();
            let (to_raw, lbl) = rhs.split_once(':').map(|(a, b)| (a.trim(), Some(b.trim().trim_matches('"').to_string()))).unwrap_or((rhs.trim(), None));
            let to = to_raw.to_string();
            if !states.contains(&from) { states.push(from.clone()); }
            if !states.contains(&to) { states.push(to.clone()); }
            edges.push((from, to, lbl));
        }
    }
    let top_y = if title.is_some() { 84.0 } else { 52.0 };
    let mut body = Vec::new();
    let mut pos: HashMap<String, (f64, f64, f64, f64)> = HashMap::new();
    let mut x = 52.0;
    for s in &states {
        let w = if s == "[*]" { 26.0 } else { (s.len() as f64 * 8.0 + 30.0).max(110.0) };
        let h = if s == "[*]" { 26.0 } else { 44.0 };
        let y = top_y + if s == "[*]" { 9.0 } else { 0.0 };
        pos.insert(s.clone(), (x, y, w, h));
        if s == "[*]" {
            body.push(format!(r#"<circle cx="{:.1}" cy="{:.1}" r="11" fill="{}" />"#, x + 13.0, y + 13.0, c.border));
        } else {
            body.push(format!(r#"<rect x="{x:.1}" y="{y:.1}" width="{w:.1}" height="{h:.1}" rx="12" fill="{}" stroke="{}" /><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{}" font-size="12" font-weight="600">{}</text>"#, c.card, c.border, x + w / 2.0, y + 26.0, c.text, esc(s)));
        }
        x += w + 68.0;
    }
    for (f, t, lbl) in &edges {
        if let (Some(&(ax, ay, aw, ah)), Some(&(bx, by, _, bh))) = (pos.get(f), pos.get(t)) {
            let (x1, y1, x2, y2) = (ax + aw, ay + ah / 2.0, bx, by + bh / 2.0);
            body.push(format!(r#"<path d="M {x1:.1} {y1:.1} L {x2:.1} {y2:.1}" fill="none" stroke="{}" stroke-width="1.3" marker-end="url(#arrow-solid)" />"#, c.edge));
            if let Some(l) = lbl {
                body.push(format!(r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{}" font-size="10.2" class="mono">{}</text>"#, (x1 + x2) / 2.0, y1 - 8.0, c.muted, esc(l)));
            }
        }
    }
    let width = x.max(460.0);
    let height = top_y + 110.0;
    SpecializedSvg {
        svg: wrap_svg(&body.join("\n"), width, height, title, c, transparent),
        width,
        height,
        node_count: states.len(),
        edge_count: edges.len(),
    }
}

fn compile_wireframe(source: &str, title: Option<&str>, c: &Colors, transparent: bool) -> SpecializedSvg {
    let rows: Vec<&str> = source
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with("//") && !l.starts_with("mode ") && !l.starts_with("theme ") && !l.starts_with("title "))
        .collect();
    let win_y: f64 = if title.is_some() { 76.0 } else { 40.0 };
    let win_w: f64 = 420.0;
    let mut cy: f64 = win_y + 44.0;
    let mut body = Vec::new();
    let mut count = 0usize;
    for r in &rows {
        if r.chars().all(|ch| ch == '-') && r.len() >= 3 {
            body.push(format!(r#"<line x1="52" y1="{:.1}" x2="440" y2="{:.1}" stroke="{}" stroke-opacity="0.3" />"#, cy + 4.0, cy + 4.0, c.border));
            cy += 18.0;
            continue;
        }
        let cells: Vec<&str> = r.split('|').map(str::trim).filter(|s| !s.is_empty()).collect();
        let col_w = (win_w - 32.0 - (cells.len().saturating_sub(1) as f64) * 10.0) / cells.len().max(1) as f64;
        for (i, cell) in cells.iter().enumerate() {
            count += 1;
            let cx = 52.0 + i as f64 * (col_w + 10.0);
            if cell.starts_with('[') && cell.ends_with(']') {
                let lbl = &cell[1..cell.len() - 1];
                body.push(format!(r#"<rect x="{cx:.1}" y="{cy:.1}" width="{col_w:.1}" height="28" rx="6" fill="{}" stroke="{}" /><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{}" font-size="11.5" font-weight="600">{}</text>"#, c.header, c.border, cx + col_w / 2.0, cy + 18.0, c.header_text, esc(lbl)));
            } else if cell.starts_with('"') && cell.ends_with('"') {
                let lbl = &cell[1..cell.len() - 1];
                body.push(format!(r#"<rect x="{cx:.1}" y="{cy:.1}" width="{col_w:.1}" height="28" rx="4" fill="{}" stroke="{}" /><text x="{:.1}" y="{:.1}" fill="{}" font-size="11" class="mono">{}</text>"#, c.card, c.border, cx + 10.0, cy + 18.0, c.muted, esc(lbl)));
            } else {
                body.push(format!(r#"<text x="{cx:.1}" y="{:.1}" fill="{}" font-size="11.5">{}</text>"#, cy + 18.0, c.text, esc(cell)));
            }
        }
        cy += 38.0;
    }
    let win_h = (cy - win_y + 12.0).max(120.0);
    let mut full = vec![format!(
        r#"<rect x="36" y="{win_y:.1}" width="{win_w:.1}" height="{win_h:.1}" rx="8" fill="{}" stroke="{}" /><rect x="36" y="{win_y:.1}" width="{win_w:.1}" height="26" rx="8" fill="{}" stroke="{}" />"#,
        c.paper, c.border, c.header, c.border
    )];
    full.extend(body);
    let width = win_w + 72.0;
    let height = win_y + win_h + 36.0;
    SpecializedSvg {
        svg: wrap_svg(&full.join("\n"), width, height, title, c, transparent),
        width,
        height,
        node_count: count,
        edge_count: 0,
    }
}
