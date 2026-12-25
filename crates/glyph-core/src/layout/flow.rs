use crate::ast::{Direction, Document, EdgeDecl, NodeShape, RoutingStyle};
use crate::layout::{LayoutEdge, LayoutGroup, LayoutNode, LayoutScene, estimate_text_width};
use std::collections::{HashMap, HashSet};

pub fn layout_flow(doc: &Document) -> LayoutScene {
    let n = doc.nodes.len();
    if n == 0 {
        return LayoutScene {
            width: 420.0,
            height: 220.0,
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

    let id_to_idx: HashMap<&str, usize> = doc
        .nodes
        .iter()
        .enumerate()
        .map(|(i, node)| (node.id.as_str(), i))
        .collect();

    let mut adj: Vec<Vec<usize>> = vec![Vec::new(); n];
    let mut rev: Vec<Vec<usize>> = vec![Vec::new(); n];
    for e in &doc.edges {
        if let (Some(&u), Some(&v)) = (id_to_idx.get(e.from.as_str()), id_to_idx.get(e.to.as_str()))
            && u != v
        {
            adj[u].push(v);
            rev[v].push(u);
        }
    }

    let mut layer = vec![0usize; n];
    let mut visiting = vec![false; n];
    let mut visited = vec![false; n];

    fn assign_layer(
        u: usize,
        rev: &[Vec<usize>],
        layer: &mut [usize],
        visiting: &mut [bool],
        visited: &mut [bool],
    ) -> usize {
        if visited[u] {
            return layer[u];
        }
        if visiting[u] {
            return 0;
        }
        visiting[u] = true;
        let mut best = 0usize;
        for &p in &rev[u] {
            if !visiting[p] {
                let pl = assign_layer(p, rev, layer, visiting, visited);
                best = best.max(pl + 1);
            }
        }
        visiting[u] = false;
        visited[u] = true;
        layer[u] = best;
        best
    }

    for i in 0..n {
        assign_layer(i, &rev, &mut layer, &mut visiting, &mut visited);
    }

    let max_layer = layer.iter().copied().max().unwrap_or(0);
    let mut buckets: Vec<Vec<usize>> = vec![Vec::new(); max_layer + 1];
    for (i, &l) in layer.iter().enumerate() {
        buckets[l].push(i);
    }

    for _pass in 0..2 {
        for l in 1..buckets.len() {
            let prev_pos: HashMap<usize, usize> = buckets[l - 1]
                .iter()
                .enumerate()
                .map(|(pos, &idx)| (idx, pos))
                .collect();
            buckets[l].sort_by(|&a, &b| {
                barycenter(a, &rev, &prev_pos)
                    .total_cmp(&barycenter(b, &rev, &prev_pos))
                    .then_with(|| a.cmp(&b))
            });
        }
        for l in (0..buckets.len().saturating_sub(1)).rev() {
            let next_pos: HashMap<usize, usize> = buckets[l + 1]
                .iter()
                .enumerate()
                .map(|(pos, &idx)| (idx, pos))
                .collect();
            buckets[l].sort_by(|&a, &b| {
                barycenter(a, &adj, &next_pos)
                    .total_cmp(&barycenter(b, &adj, &next_pos))
                    .then_with(|| a.cmp(&b))
            });
        }
    }

    let pad_x = 64.0;
    let top_extra = if doc.frame.is_some() { 58.0 } else if doc.title.is_some() { 48.0 } else { 0.0 };
    let pad_y = 56.0 + top_extra;
    let layer_gap = 128.0;
    let sibling_gap = 46.0;

    let sizes: Vec<(f64, f64)> = doc
        .nodes
        .iter()
        .map(|node| {
            let base_w = estimate_text_width(&node.label, 8.0) + 42.0;
            match node.shape {
                NodeShape::Actor => (base_w.clamp(108.0, 210.0), 84.0),
                NodeShape::Boundary | NodeShape::Control | NodeShape::Entity => {
                    (base_w.clamp(120.0, 210.0), 82.0)
                }
                NodeShape::Package => (base_w.clamp(168.0, 250.0), 68.0),
                NodeShape::UseCase => (base_w.clamp(164.0, 240.0), 58.0),
                NodeShape::Diamond => (base_w.clamp(136.0, 220.0), 66.0),
                NodeShape::Cylinder => (base_w.clamp(140.0, 240.0), 62.0),
                _ => (base_w.clamp(136.0, 250.0), 50.0),
            }
        })
        .collect();

    let mut positions: Vec<(f64, f64)> = vec![(0.0, 0.0); n];

    match doc.direction {
        Direction::Right => {
            let layer_widths: Vec<f64> = buckets
                .iter()
                .map(|b| b.iter().map(|&i| sizes[i].0).fold(132.0_f64, f64::max))
                .collect();
            let layer_heights: Vec<f64> = buckets
                .iter()
                .map(|b| {
                    let sum: f64 = b.iter().map(|&i| sizes[i].1).sum();
                    sum + sibling_gap * b.len().saturating_sub(1) as f64
                })
                .collect();
            let max_col_h = layer_heights.iter().copied().fold(0.0_f64, f64::max);

            let mut cursor_x = pad_x;
            for (l, bucket) in buckets.iter().enumerate() {
                let col_w = layer_widths[l];
                let col_h = layer_heights[l];
                let mut cursor_y = pad_y + (max_col_h - col_h) / 2.0;
                for &idx in bucket {
                    let (w, h) = sizes[idx];
                    positions[idx] = (cursor_x + (col_w - w) / 2.0, cursor_y);
                    cursor_y += h + sibling_gap;
                }
                cursor_x += col_w + layer_gap;
            }
        }
        Direction::Down => {
            let layer_heights: Vec<f64> = buckets
                .iter()
                .map(|b| b.iter().map(|&i| sizes[i].1).fold(50.0_f64, f64::max))
                .collect();
            let layer_widths: Vec<f64> = buckets
                .iter()
                .map(|b| {
                    let sum: f64 = b.iter().map(|&i| sizes[i].0).sum();
                    sum + sibling_gap * b.len().saturating_sub(1) as f64
                })
                .collect();
            let max_row_w = layer_widths.iter().copied().fold(0.0_f64, f64::max);

            let mut cursor_y = pad_y;
            for (l, bucket) in buckets.iter().enumerate() {
                let row_h = layer_heights[l];
                let row_w = layer_widths[l];
                let mut cursor_x = pad_x + (max_row_w - row_w) / 2.0;
                for &idx in bucket {
                    let (w, h) = sizes[idx];
                    positions[idx] = (cursor_x, cursor_y + (row_h - h) / 2.0);
                    cursor_x += w + sibling_gap;
                }
                cursor_y += row_h + layer_gap * 0.78;
            }
        }
    }

    // Apply explicit manual coordinates [at="x,y"] when provided
    for (i, node) in doc.nodes.iter().enumerate() {
        if let Some((mx, my)) = node.pos {
            positions[i] = (mx, my);
        }
    }

    let nodes: Vec<LayoutNode> = doc
        .nodes
        .iter()
        .enumerate()
        .map(|(i, node)| LayoutNode {
            id: node.id.clone(),
            label: node.label.clone(),
            subtitle: node.subtitle.clone(),
            shape: node.shape,
            x: positions[i].0,
            y: positions[i].1,
            width: sizes[i].0,
            height: sizes[i].1,
            accent: node.accent.clone(),
        })
        .collect();

    let mut groups = Vec::new();
    for g in &doc.groups {
        let member_set: HashSet<&str> = g.members.iter().map(|s| s.as_str()).collect();
        let mut min_x = f64::INFINITY;
        let mut min_y = f64::INFINITY;
        let mut max_x = f64::NEG_INFINITY;
        let mut max_y = f64::NEG_INFINITY;
        for node in &nodes {
            if member_set.contains(node.id.as_str()) {
                min_x = min_x.min(node.x);
                min_y = min_y.min(node.y);
                max_x = max_x.max(node.x + node.width);
                max_y = max_y.max(node.y + node.height);
            }
        }
        if min_x.is_finite() {
            groups.push(LayoutGroup {
                id: g.id.clone(),
                label: g.label.clone(),
                x: min_x - 24.0,
                y: min_y - 38.0,
                width: (max_x - min_x) + 48.0,
                height: (max_y - min_y) + 62.0,
            });
        }
    }

    let mut edges = Vec::new();
    for e in &doc.edges {
        let (Some(&u), Some(&v)) = (id_to_idx.get(e.from.as_str()), id_to_idx.get(e.to.as_str()))
        else {
            continue;
        };
        edges.push(build_routed_edge(&nodes[u], &nodes[v], e, doc.direction, doc.routing));
    }

    let mut max_x = 420.0_f64;
    let mut max_y = 220.0_f64;
    for node in &nodes {
        max_x = max_x.max(node.x + node.width + pad_x);
        max_y = max_y.max(node.y + node.height + 64.0);
    }
    for g in &groups {
        max_x = max_x.max(g.x + g.width + 44.0);
        max_y = max_y.max(g.y + g.height + 44.0);
    }

    LayoutScene {
        width: max_x.ceil(),
        height: max_y.ceil(),
        title: doc.title.clone(),
        frame: doc.frame.clone(),
        routing: doc.routing,
        groups,
        nodes,
        lifelines: Vec::new(),
        schemas: Vec::new(),
        edges,
    }
}

fn barycenter(node: usize, neighbors: &[Vec<usize>], pos_map: &HashMap<usize, usize>) -> f64 {
    let mut sum = 0.0;
    let mut count = 0usize;
    for &nb in &neighbors[node] {
        if let Some(&p) = pos_map.get(&nb) {
            sum += p as f64;
            count += 1;
        }
    }
    if count == 0 {
        f64::MAX / 2.0
    } else {
        sum / count as f64
    }
}

pub fn build_routed_edge(
    a: &LayoutNode,
    b: &LayoutNode,
    e: &EdgeDecl,
    direction: Direction,
    routing: RoutingStyle,
) -> LayoutEdge {
    let acx = a.x + a.width / 2.0;
    let acy = a.y + a.height / 2.0;
    let bcx = b.x + b.width / 2.0;
    let bcy = b.y + b.height / 2.0;

    let horizontal = match direction {
        Direction::Right => (bcx - acx).abs() >= (bcy - acy).abs() * 0.75,
        Direction::Down => (bcx - acx).abs() > (bcy - acy).abs() * 1.35,
    };

    let (x1, y1, x2, y2, path_d, label_x, label_y, fm_pos, tm_pos) = if horizontal {
        let forward = bcx >= acx;
        let x1 = if forward { a.x + a.width } else { a.x };
        let x2 = if forward { b.x } else { b.x + b.width };
        let mid_x = (x1 + x2) / 2.0;
        let path = match routing {
            RoutingStyle::Ortho => {
                if (acy - bcy).abs() < 4.0 {
                    format!("M {x1:.1} {acy:.1} L {x2:.1} {bcy:.1}")
                } else {
                    format!("M {x1:.1} {acy:.1} L {mid_x:.1} {acy:.1} L {mid_x:.1} {bcy:.1} L {x2:.1} {bcy:.1}")
                }
            }
            RoutingStyle::Curved => {
                let dx = (x2 - x1).abs().max(36.0) * 0.45;
                let cx1 = if forward { x1 + dx } else { x1 - dx };
                let cx2 = if forward { x2 - dx } else { x2 + dx };
                format!("M {x1:.1} {acy:.1} C {cx1:.1} {acy:.1}, {cx2:.1} {bcy:.1}, {x2:.1} {bcy:.1}")
            }
        };
        let dir_sign = if forward { 1.0 } else { -1.0 };
        (
            x1,
            acy,
            x2,
            bcy,
            path,
            mid_x,
            (acy + bcy) / 2.0 - 9.0,
            (x1 + dir_sign * 18.0, acy - 8.0),
            (x2 - dir_sign * 18.0, bcy - 8.0),
        )
    } else {
        let down = bcy >= acy;
        let y1 = if down { a.y + a.height } else { a.y };
        let y2 = if down { b.y } else { b.y + b.height };
        let mid_y = (y1 + y2) / 2.0;
        let path = match routing {
            RoutingStyle::Ortho => {
                if (acx - bcx).abs() < 4.0 {
                    format!("M {acx:.1} {y1:.1} L {bcx:.1} {y2:.1}")
                } else {
                    format!("M {acx:.1} {y1:.1} L {acx:.1} {mid_y:.1} L {bcx:.1} {mid_y:.1} L {bcx:.1} {y2:.1}")
                }
            }
            RoutingStyle::Curved => {
                let dy = (y2 - y1).abs().max(30.0) * 0.45;
                let cy1 = if down { y1 + dy } else { y1 - dy };
                let cy2 = if down { y2 - dy } else { y2 + dy };
                format!("M {acx:.1} {y1:.1} C {acx:.1} {cy1:.1}, {bcx:.1} {cy2:.1}, {bcx:.1} {y2:.1}")
            }
        };
        let dir_sign = if down { 1.0 } else { -1.0 };
        (
            acx,
            y1,
            bcx,
            y2,
            path,
            (acx + bcx) / 2.0,
            mid_y - 8.0,
            (acx + 14.0, y1 + dir_sign * 16.0),
            (bcx + 14.0, y2 - dir_sign * 12.0),
        )
    };

    let _ = (x1, y1, x2, y2);
    LayoutEdge {
        path_d,
        label: e.label.clone(),
        label_x,
        label_y,
        from_mult: e.from_mult.as_ref().map(|m| (m.clone(), fm_pos.0, fm_pos.1)),
        to_mult: e.to_mult.as_ref().map(|m| (m.clone(), tm_pos.0, tm_pos.1)),
        kind: e.kind,
        dashed: e.dashed,
    }
}
