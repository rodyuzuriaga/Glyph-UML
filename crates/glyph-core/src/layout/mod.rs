pub mod flow;
pub mod schema;
pub mod sequence;

use crate::ast::{DiagramMode, Document, EdgeKind, NodeShape, RoutingStyle, SchemaBlock};

#[derive(Debug, Clone)]
pub struct LayoutNode {
    pub id: String,
    pub label: String,
    pub subtitle: Option<String>,
    pub shape: NodeShape,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub accent: Option<String>,
}

#[derive(Debug, Clone)]
pub struct LayoutGroup {
    pub id: String,
    pub label: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone)]
pub struct LayoutEdge {
    pub path_d: String,
    pub label: Option<String>,
    pub label_x: f64,
    pub label_y: f64,
    pub from_mult: Option<(String, f64, f64)>,
    pub to_mult: Option<(String, f64, f64)>,
    pub kind: EdgeKind,
    pub dashed: bool,
}

#[derive(Debug, Clone)]
pub struct LayoutLifeline {
    pub id: String,
    pub label: String,
    pub x: f64,
    pub top_y: f64,
    pub bottom_y: f64,
    pub box_width: f64,
    pub box_height: f64,
}

#[derive(Debug, Clone)]
pub struct LayoutSchemaCard {
    pub block: SchemaBlock,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone)]
pub struct LayoutScene {
    pub width: f64,
    pub height: f64,
    pub title: Option<String>,
    pub frame: Option<String>,
    pub routing: RoutingStyle,
    pub groups: Vec<LayoutGroup>,
    pub nodes: Vec<LayoutNode>,
    pub lifelines: Vec<LayoutLifeline>,
    pub schemas: Vec<LayoutSchemaCard>,
    pub edges: Vec<LayoutEdge>,
}

pub fn compute_layout(doc: &Document) -> LayoutScene {
    match doc.mode {
        DiagramMode::Sequence => sequence::layout_sequence(doc),
        DiagramMode::Schema => schema::layout_schema(doc),
        DiagramMode::Flow => flow::layout_flow(doc),
    }
}

pub fn estimate_text_width(text: &str, char_px: f64) -> f64 {
    text.chars().count() as f64 * char_px
}
