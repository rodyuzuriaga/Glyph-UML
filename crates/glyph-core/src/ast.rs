#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Span {
    pub line: usize,
    pub col: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    pub message: String,
    pub span: Span,
    pub source_line: String,
}

impl std::fmt::Display for Diagnostic {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        writeln!(f, "error[L{}:C{}]: {}", self.span.line, self.span.col, self.message)?;
        if !self.source_line.is_empty() {
            writeln!(f, "  |")?;
            writeln!(f, "{:>3} | {}", self.span.line, self.source_line)?;
            let pad = " ".repeat(self.span.col.saturating_sub(1));
            writeln!(f, "  | {pad}^")?;
        }
        Ok(())
    }
}

impl std::error::Error for Diagnostic {}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ThemeId {
    Drafting,
    Ink,
    Cobalt,
    Parchment,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiagramMode {
    Flow,
    Sequence,
    Schema,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Direction {
    Right,
    Down,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RoutingStyle {
    Ortho,
    Curved,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NodeShape {
    Box,
    Rounded,
    Cylinder,
    Diamond,
    Pill,
    Actor,
    Boundary,
    Control,
    Entity,
    Package,
    UseCase,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EdgeKind {
    Solid,
    Dashed,
    Bidirectional,
    Inherit,
    Compose,
    Aggregate,
    Line,
}

#[derive(Debug, Clone, PartialEq)]
pub struct NodeDecl {
    pub id: String,
    pub label: String,
    pub subtitle: Option<String>,
    pub shape: NodeShape,
    pub group: Option<String>,
    pub accent: Option<String>,
    pub pos: Option<(f64, f64)>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GroupDecl {
    pub id: String,
    pub label: String,
    pub members: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EdgeDecl {
    pub from: String,
    pub to: String,
    pub kind: EdgeKind,
    pub label: Option<String>,
    pub from_mult: Option<String>,
    pub to_mult: Option<String>,
    pub dashed: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SchemaField {
    pub visibility: String,
    pub name: String,
    pub field_type: String,
    pub badge: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SchemaBlock {
    pub id: String,
    pub title: String,
    pub subtitle: Option<String>,
    pub stereotype: Option<String>,
    pub is_table: bool,
    pub fields: Vec<SchemaField>,
    pub methods: Vec<String>,
    pub pos: Option<(f64, f64)>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Document {
    pub mode: DiagramMode,
    pub theme: ThemeId,
    pub direction: Direction,
    pub routing: RoutingStyle,
    pub title: Option<String>,
    pub frame: Option<String>,
    pub nodes: Vec<NodeDecl>,
    pub groups: Vec<GroupDecl>,
    pub edges: Vec<EdgeDecl>,
    pub schemas: Vec<SchemaBlock>,
}

impl Default for Document {
    fn default() -> Self {
        Self {
            mode: DiagramMode::Flow,
            theme: ThemeId::Ink,
            direction: Direction::Right,
            routing: RoutingStyle::Ortho,
            title: None,
            frame: None,
            nodes: Vec::new(),
            groups: Vec::new(),
            edges: Vec::new(),
            schemas: Vec::new(),
        }
    }
}
