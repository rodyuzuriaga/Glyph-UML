use crate::ast::Document;
use crate::layout::{LayoutEdge, LayoutLifeline, LayoutScene, estimate_text_width};
use std::collections::HashMap;

pub fn layout_sequence(doc: &Document) -> LayoutScene {
    let mut participants: Vec<(String, String)> = Vec::new();
    let mut seen: HashMap<String, usize> = HashMap::new();

    for node in &doc.nodes {
        if !seen.contains_key(&node.id) {
            seen.insert(node.id.clone(), participants.len());
            participants.push((node.id.clone(), node.label.clone()));
        }
    }
    for edge in &doc.edges {
        for id in [&edge.from, &edge.to] {
            if !seen.contains_key(id) {
                seen.insert(id.clone(), participants.len());
                participants.push((id.clone(), id.clone()));
            }
        }
    }

    if participants.is_empty() {
        return LayoutScene {
            width: 380.0,
            height: 200.0,
            title: doc.title.clone(),
            frame: doc.frame.clone(),
            routing: doc.routing,
            groups: Vec::new(),
            nodes: Vec::new(),
            lifelines: Vec::new(),
            schemas: Vec::new(),
            edges: Vec::new(),
        };
    }

    let pad_x = 56.0;
    let top_extra = if doc.frame.is_some() { 54.0 } else if doc.title.is_some() { 44.0 } else { 0.0 };
    let top_y = 40.0 + top_extra;
    let box_h = 40.0;
    let step_h = 54.0;
    let col_gap = 64.0;

    let widths: Vec<f64> = participants
        .iter()
        .map(|(_, label)| (estimate_text_width(label, 8.1) + 38.0).clamp(124.0, 210.0))
        .collect();

    let mut centers = Vec::with_capacity(participants.len());
    let mut cursor_x = pad_x;
    for &w in &widths {
        centers.push(cursor_x + w / 2.0);
        cursor_x += w + col_gap;
    }

    let total_w = (cursor_x - col_gap + pad_x).max(380.0);
    let bottom_y = top_y + box_h + 36.0 + (doc.edges.len().max(1) as f64) * step_h + 24.0;

    let lifelines: Vec<LayoutLifeline> = participants
        .iter()
        .enumerate()
        .map(|(i, (id, label))| LayoutLifeline {
            id: id.clone(),
            label: label.clone(),
            x: centers[i],
            top_y,
            bottom_y,
            box_width: widths[i],
            box_height: box_h,
        })
        .collect();

    let mut edges = Vec::with_capacity(doc.edges.len());
    for (step_idx, e) in doc.edges.iter().enumerate() {
        let Some(&u) = seen.get(&e.from) else { continue };
        let Some(&v) = seen.get(&e.to) else { continue };
        let y = top_y + box_h + 44.0 + (step_idx as f64) * step_h;
        let x1 = centers[u];
        let x2 = centers[v];

        if u == v {
            let lx = x1 + 46.0;
            let ly2 = y + 26.0;
            let path_d = format!("M {x1:.1} {y:.1} L {lx:.1} {y:.1} L {lx:.1} {ly2:.1} L {:.1} {ly2:.1}", x1 + 4.0);
            edges.push(LayoutEdge {
                path_d,
                label: e.label.clone(),
                label_x: lx + 12.0,
                label_y: y + 17.0,
                from_mult: None,
                to_mult: None,
                kind: e.kind,
                dashed: e.dashed,
            });
        } else {
            let dir = if x2 > x1 { 1.0 } else { -1.0 };
            let sx1 = x1 + dir * 2.0;
            let sx2 = x2 - dir * 2.0;
            let mid = (sx1 + sx2) / 2.0;
            edges.push(LayoutEdge {
                path_d: format!("M {sx1:.1} {y:.1} L {sx2:.1} {y:.1}"),
                label: e.label.clone(),
                label_x: mid,
                label_y: y - 9.0,
                from_mult: None,
                to_mult: None,
                kind: e.kind,
                dashed: e.dashed,
            });
        }
    }

    LayoutScene {
        width: total_w.ceil(),
        height: (bottom_y + box_h + 44.0).ceil(),
        title: doc.title.clone(),
        frame: doc.frame.clone(),
        routing: doc.routing,
        groups: Vec::new(),
        nodes: Vec::new(),
        lifelines,
        schemas: Vec::new(),
        edges,
    }
}
