use crate::ast::{Direction, Document, NodeShape};
use crate::layout::flow::build_routed_edge;
use crate::layout::{LayoutNode, LayoutScene, LayoutSchemaCard, estimate_text_width};
use std::collections::HashMap;

pub fn layout_schema(doc: &Document) -> LayoutScene {
    let n = doc.schemas.len();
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
        .schemas
        .iter()
        .enumerate()
        .map(|(i, s)| (s.id.as_str(), i))
        .collect();

    let sizes: Vec<(f64, f64)> = doc
        .schemas
        .iter()
        .map(|block| {
            let mut max_w = estimate_text_width(&block.title, 8.6) + 52.0;
            if let Some(sub) = &block.subtitle {
                max_w = max_w.max(estimate_text_width(sub, 7.2) + 48.0);
            }
            for f in &block.fields {
                let line_len = f.visibility.len()
                    + f.name.len()
                    + f.field_type.len()
                    + f.badge.as_ref().map_or(0, |b| b.len() + 3)
                    + 5;
                max_w = max_w.max(line_len as f64 * 7.6 + 34.0);
            }
            for m in &block.methods {
                max_w = max_w.max(estimate_text_width(m, 7.6) + 34.0);
            }
            let w = max_w.clamp(200.0, 340.0);
            let header_h = if block.stereotype.is_some() || block.subtitle.is_some() {
                52.0
            } else {
                38.0
            };
            let fields_h = if block.fields.is_empty() {
                14.0
            } else {
                block.fields.len() as f64 * 22.0 + 16.0
            };
            let methods_h = if block.methods.is_empty() {
                0.0
            } else {
                block.methods.len() as f64 * 22.0 + 16.0
            };
            (w, header_h + fields_h + methods_h)
        })
        .collect();

    let cols = if n <= 2 { n } else { 3.min(n) };
    let pad_x = 60.0;
    let top_extra = if doc.frame.is_some() { 58.0 } else if doc.title.is_some() { 48.0 } else { 0.0 };
    let pad_y = 52.0 + top_extra;
    let gap_x = 104.0;
    let gap_y = 84.0;

    let mut col_widths = vec![0.0_f64; cols];
    let rows_count = n.div_ceil(cols);
    let mut row_heights = vec![0.0_f64; rows_count];

    for (i, &(w, h)) in sizes.iter().enumerate() {
        let r = i / cols;
        let c = i % cols;
        col_widths[c] = col_widths[c].max(w);
        row_heights[r] = row_heights[r].max(h);
    }

    let mut col_x = vec![0.0_f64; cols];
    let mut cx = pad_x;
    for c in 0..cols {
        col_x[c] = cx;
        cx += col_widths[c] + gap_x;
    }

    let mut row_y = vec![0.0_f64; rows_count];
    let mut cy = pad_y;
    for r in 0..rows_count {
        row_y[r] = cy;
        cy += row_heights[r] + gap_y;
    }

    let mut schemas = Vec::with_capacity(n);
    let mut proxy_nodes = Vec::with_capacity(n);
    let mut max_x = 420.0_f64;
    let mut max_y = 240.0_f64;

    for (i, block) in doc.schemas.iter().enumerate() {
        let r = i / cols;
        let c = i % cols;
        let (w, h) = sizes[i];
        let (x, y) = block
            .pos
            .unwrap_or((col_x[c] + (col_widths[c] - w) / 2.0, row_y[r]));

        max_x = max_x.max(x + w + pad_x);
        max_y = max_y.max(y + h + 60.0);

        schemas.push(LayoutSchemaCard {
            block: block.clone(),
            x,
            y,
            width: w,
            height: h,
        });
        proxy_nodes.push(LayoutNode {
            id: block.id.clone(),
            label: block.title.clone(),
            subtitle: block.subtitle.clone(),
            shape: NodeShape::Box,
            x,
            y,
            width: w,
            height: h,
            accent: None,
        });
    }

    let mut edges = Vec::new();
    for e in &doc.edges {
        let (Some(&u), Some(&v)) = (id_to_idx.get(e.from.as_str()), id_to_idx.get(e.to.as_str()))
        else {
            continue;
        };
        let a = &proxy_nodes[u];
        let b = &proxy_nodes[v];
        let dir = if (a.y - b.y).abs() > 40.0 {
            Direction::Down
        } else {
            Direction::Right
        };
        edges.push(build_routed_edge(a, b, e, dir, doc.routing));
    }

    LayoutScene {
        width: max_x.ceil(),
        height: max_y.ceil(),
        title: doc.title.clone(),
        frame: doc.frame.clone(),
        routing: doc.routing,
        groups: Vec::new(),
        nodes: Vec::new(),
        lifelines: Vec::new(),
        schemas,
        edges,
    }
}
