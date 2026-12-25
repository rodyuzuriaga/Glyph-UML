use crate::ast::{
    DiagramMode, Diagnostic, Direction, Document, EdgeDecl, EdgeKind, GroupDecl, NodeDecl,
    NodeShape, RoutingStyle, SchemaBlock, SchemaField, Span, ThemeId,
};
use crate::lexer::{Token, TokenKind, tokenize};
use std::collections::HashMap;

pub fn parse(source: &str) -> Result<Document, Diagnostic> {
    let tokens = tokenize(source)?;
    let lines: Vec<String> = source.lines().map(|l| l.to_string()).collect();
    let mut parser = Parser {
        tokens,
        pos: 0,
        lines,
        doc: Document::default(),
        node_index: HashMap::new(),
    };
    parser.parse_document()?;
    Ok(parser.doc)
}

struct Parser {
    tokens: Vec<Token>,
    pos: usize,
    lines: Vec<String>,
    doc: Document,
    node_index: HashMap<String, usize>,
}

impl Parser {
    fn peek(&self) -> &Token {
        self.tokens
            .get(self.pos)
            .unwrap_or_else(|| self.tokens.last().expect("eof token"))
    }

    fn bump(&mut self) -> Token {
        let tok = self.peek().clone();
        if self.pos + 1 < self.tokens.len() {
            self.pos += 1;
        }
        tok
    }

    fn skip_newlines(&mut self) {
        while matches!(self.peek().kind, TokenKind::Newline) {
            self.bump();
        }
    }

    fn err(&self, span: Span, msg: impl Into<String>) -> Diagnostic {
        Diagnostic {
            message: msg.into(),
            span,
            source_line: self
                .lines
                .get(span.line.saturating_sub(1))
                .cloned()
                .unwrap_or_default(),
        }
    }

    fn ensure_node(&mut self, id: &str, group: Option<&str>) -> usize {
        if let Some(&idx) = self.node_index.get(id) {
            if let Some(g) = group
                && self.doc.nodes[idx].group.is_none()
            {
                self.doc.nodes[idx].group = Some(g.to_string());
            }
            return idx;
        }
        let idx = self.doc.nodes.len();
        self.doc.nodes.push(NodeDecl {
            id: id.to_string(),
            label: id.to_string(),
            subtitle: None,
            shape: NodeShape::Rounded,
            group: group.map(|s| s.to_string()),
            accent: None,
            pos: None,
        });
        self.node_index.insert(id.to_string(), idx);
        idx
    }

    fn parse_document(&mut self) -> Result<(), Diagnostic> {
        loop {
            self.skip_newlines();
            if matches!(self.peek().kind, TokenKind::Eof) {
                break;
            }
            self.parse_statement(None)?;
        }
        Ok(())
    }

    fn parse_typed_node(&mut self, shape: NodeShape, active_group: Option<&str>) -> Result<(), Diagnostic> {
        self.bump(); // keyword
        let id = self.expect_ident("node identifier")?;
        let label = if matches!(self.peek().kind, TokenKind::Colon) {
            self.bump();
            self.expect_word_or_str("node label")?
        } else {
            id.clone()
        };
        let attrs = if matches!(self.peek().kind, TokenKind::LBracket) {
            self.parse_attributes()?
        } else {
            HashMap::new()
        };
        self.expect_line_end()?;

        let idx = self.ensure_node(&id, active_group);
        self.doc.nodes[idx].label = label;
        self.doc.nodes[idx].shape = shape;
        apply_node_attrs(&mut self.doc.nodes[idx], &attrs);
        Ok(())
    }

    fn parse_statement(&mut self, active_group: Option<&str>) -> Result<(), Diagnostic> {
        let tok = self.peek().clone();
        match &tok.kind {
            TokenKind::Ident(word) => match word.as_str() {
                "theme" => {
                    self.bump();
                    let val = self.expect_word_or_str("theme name")?;
                    self.doc.theme = match val.to_ascii_lowercase().as_str() {
                        "ink" | "paper" | "light" | "vellum" => ThemeId::Ink,
                        "drafting" | "dark" | "obsidian" | "slate" => ThemeId::Drafting,
                        "cobalt" | "blueprint" => ThemeId::Cobalt,
                        "parchment" | "archival" | "editorial" => ThemeId::Parchment,
                        other => {
                            return Err(self.err(
                                tok.span,
                                format!("Unknown theme '{other}'. Expected ink, drafting, cobalt, or parchment"),
                            ));
                        }
                    };
                    self.expect_line_end()?;
                }
                "direction" => {
                    self.bump();
                    let val = self.expect_word_or_str("direction")?;
                    self.doc.direction = match val.to_ascii_lowercase().as_str() {
                        "right" | "lr" | "horizontal" => Direction::Right,
                        "down" | "tb" | "td" | "vertical" => Direction::Down,
                        other => {
                            return Err(self.err(
                                tok.span,
                                format!("Unknown direction '{other}'. Expected right or down"),
                            ));
                        }
                    };
                    self.expect_line_end()?;
                }
                "routing" => {
                    self.bump();
                    let val = self.expect_word_or_str("routing style")?;
                    self.doc.routing = match val.to_ascii_lowercase().as_str() {
                        "ortho" | "orthogonal" | "right-angle" => RoutingStyle::Ortho,
                        "curved" | "bezier" => RoutingStyle::Curved,
                        other => {
                            return Err(self.err(
                                tok.span,
                                format!("Unknown routing '{other}'. Expected ortho or curved"),
                            ));
                        }
                    };
                    self.expect_line_end()?;
                }
                "mode" => {
                    self.bump();
                    let val = self.expect_word_or_str("diagram mode")?;
                    self.doc.mode = match val.to_ascii_lowercase().as_str() {
                        "flow" | "arch" | "architecture" | "usecase" | "bce" => DiagramMode::Flow,
                        "sequence" | "seq" => DiagramMode::Sequence,
                        "schema" | "class" | "er" | "uml" => DiagramMode::Schema,
                        other => {
                            return Err(self.err(
                                tok.span,
                                format!("Unknown mode '{other}'. Expected flow, sequence, or schema"),
                            ));
                        }
                    };
                    self.expect_line_end()?;
                }
                "title" => {
                    self.bump();
                    self.doc.title = Some(self.expect_word_or_str("diagram title")?);
                    self.expect_line_end()?;
                }
                "frame" => {
                    self.bump();
                    self.doc.frame = Some(self.expect_word_or_str("UML frame header")?);
                    self.expect_line_end()?;
                }
                "actor" => self.parse_typed_node(NodeShape::Actor, active_group)?,
                "boundary" => self.parse_typed_node(NodeShape::Boundary, active_group)?,
                "control" => self.parse_typed_node(NodeShape::Control, active_group)?,
                "entity" => self.parse_typed_node(NodeShape::Entity, active_group)?,
                "package" => self.parse_typed_node(NodeShape::Package, active_group)?,
                "usecase" => self.parse_typed_node(NodeShape::UseCase, active_group)?,
                "group" => self.parse_group()?,
                "class" => {
                    self.doc.mode = DiagramMode::Schema;
                    self.parse_schema_block(false)?;
                }
                "table" => {
                    self.doc.mode = DiagramMode::Schema;
                    self.parse_schema_block(true)?;
                }
                _ => self.parse_node_or_edge(active_group)?,
            },
            _ => {
                return Err(self.err(
                    tok.span,
                    "Expected directive (theme, direction, routing, mode, frame, group, class, actor, boundary, control, entity, package, usecase) or statement",
                ));
            }
        }
        Ok(())
    }

    fn parse_group(&mut self) -> Result<(), Diagnostic> {
        self.bump();
        let first = self.expect_word_or_str("group name")?;
        let (id, label) = if matches!(self.peek().kind, TokenKind::Str(_)) {
            let lbl = self.expect_word_or_str("group label")?;
            (first, lbl)
        } else {
            let slug = first
                .chars()
                .map(|c| if c.is_alphanumeric() { c.to_ascii_lowercase() } else { '_' })
                .collect::<String>();
            (slug, first)
        };

        self.skip_newlines();
        let lbrace = self.bump();
        if !matches!(lbrace.kind, TokenKind::LBrace) {
            return Err(self.err(lbrace.span, "Expected '{' to open group block"));
        }

        let group_idx = self.doc.groups.len();
        self.doc.groups.push(GroupDecl {
            id: id.clone(),
            label,
            members: Vec::new(),
        });

        loop {
            self.skip_newlines();
            if matches!(self.peek().kind, TokenKind::RBrace) {
                self.bump();
                break;
            }
            if matches!(self.peek().kind, TokenKind::Eof) {
                return Err(self.err(lbrace.span, "Unclosed group block (missing '}')"));
            }
            self.parse_statement(Some(&id))?;
        }

        for node in &self.doc.nodes {
            if node.group.as_deref() == Some(id.as_str())
                && !self.doc.groups[group_idx].members.contains(&node.id)
            {
                self.doc.groups[group_idx].members.push(node.id.clone());
            }
        }
        Ok(())
    }

    fn parse_schema_block(&mut self, is_table: bool) -> Result<(), Diagnostic> {
        self.bump();
        let id = self.expect_ident("schema identifier")?;
        let mut stereotype = None;
        let mut subtitle = None;
        let mut pos = None;

        if matches!(self.peek().kind, TokenKind::LBracket) {
            let attrs = self.parse_attributes()?;
            stereotype = attrs.get("stereotype").cloned().or_else(|| attrs.get("kind").cloned());
            subtitle = attrs.get("from").cloned().or_else(|| attrs.get("sub").cloned());
            pos = attrs.get("at").and_then(|s| parse_pos(s));
        }

        self.skip_newlines();
        let lbrace = self.bump();
        if !matches!(lbrace.kind, TokenKind::LBrace) {
            return Err(self.err(lbrace.span, "Expected '{' to open schema block"));
        }

        let mut fields = Vec::new();
        let mut methods = Vec::new();

        loop {
            self.skip_newlines();
            if matches!(self.peek().kind, TokenKind::RBrace) {
                self.bump();
                break;
            }
            if matches!(self.peek().kind, TokenKind::Eof) {
                return Err(self.err(lbrace.span, "Unclosed schema block (missing '}')"));
            }

            let mut parts = Vec::new();
            let mut badge = None;
            while !matches!(
                self.peek().kind,
                TokenKind::Newline | TokenKind::RBrace | TokenKind::Eof
            ) {
                match self.peek().kind.clone() {
                    TokenKind::LBracket => {
                        let attrs = self.parse_attributes()?;
                        badge = attrs
                            .get("pk")
                            .map(|_| "PK".to_string())
                            .or_else(|| attrs.get("fk").map(|_| "FK".to_string()))
                            .or_else(|| attrs.get("uk").map(|_| "UK".to_string()))
                            .or_else(|| attrs.get("key").cloned());
                    }
                    TokenKind::Colon => {
                        self.bump();
                        parts.push(":".to_string());
                    }
                    TokenKind::Ident(s) | TokenKind::Str(s) => {
                        self.bump();
                        parts.push(s);
                    }
                    _ => {
                        self.bump();
                    }
                }
            }

            let line_joined = parts.join(" ");
            if line_joined.contains('(') && line_joined.contains(')') {
                methods.push(line_joined.replace(" : ", ": "));
            } else if !parts.is_empty() {
                let mut first = parts[0].clone();
                let visibility = if first.starts_with('+')
                    || first.starts_with('-')
                    || first.starts_with('#')
                    || first.starts_with('~')
                {
                    let v = first.chars().next().unwrap().to_string();
                    first = first[1..].to_string();
                    v
                } else {
                    String::new()
                };

                let rest: Vec<String> = parts[1..]
                    .iter()
                    .filter(|p| p.as_str() != ":")
                    .cloned()
                    .collect();

                let (field_type, inline_badge) = if rest.len() >= 2
                    && matches!(rest.last().map(|s| s.as_str()), Some("PK" | "FK" | "UK"))
                {
                    (rest[..rest.len() - 1].join(" "), rest.last().cloned())
                } else {
                    (rest.join(" "), None)
                };

                fields.push(SchemaField {
                    visibility,
                    name: first,
                    field_type,
                    badge: badge.or(inline_badge),
                });
            }
        }

        self.doc.schemas.push(SchemaBlock {
            id: id.clone(),
            title: id,
            subtitle,
            stereotype,
            is_table,
            fields,
            methods,
            pos,
        });
        Ok(())
    }

    fn parse_node_or_edge(&mut self, active_group: Option<&str>) -> Result<(), Diagnostic> {
        let first_id = self.expect_ident("identifier")?;

        if let Some(edge_kind) = arrow_to_edge_kind(&self.peek().kind) {
            self.bump();
            let to_id = self.expect_ident("target node identifier")?;
            let mut label = None;
            if matches!(self.peek().kind, TokenKind::Colon) {
                self.bump();
                label = Some(self.expect_word_or_str("edge label")?);
            }
            let attrs = if matches!(self.peek().kind, TokenKind::LBracket) {
                self.parse_attributes()?
            } else {
                HashMap::new()
            };
            self.expect_line_end()?;

            if self.doc.mode != DiagramMode::Schema {
                self.ensure_node(&first_id, active_group);
                self.ensure_node(&to_id, active_group);
            }

            let dashed = matches!(edge_kind, EdgeKind::Dashed)
                || attrs
                    .get("style")
                    .is_some_and(|s| s.eq_ignore_ascii_case("dashed"));

            self.doc.edges.push(EdgeDecl {
                from: first_id,
                to: to_id,
                kind: edge_kind,
                label,
                from_mult: attrs.get("from").cloned(),
                to_mult: attrs.get("to").cloned(),
                dashed,
            });
            return Ok(());
        }

        let idx = self.ensure_node(&first_id, active_group);
        if matches!(self.peek().kind, TokenKind::Colon) {
            self.bump();
            self.doc.nodes[idx].label = self.expect_word_or_str("node label")?;
        }
        if matches!(self.peek().kind, TokenKind::LBracket) {
            let attrs = self.parse_attributes()?;
            apply_node_attrs(&mut self.doc.nodes[idx], &attrs);
        }
        self.expect_line_end()?;
        Ok(())
    }

    fn parse_attributes(&mut self) -> Result<HashMap<String, String>, Diagnostic> {
        let open = self.bump();
        let mut map = HashMap::new();
        while !matches!(self.peek().kind, TokenKind::RBracket | TokenKind::Eof) {
            let key = self.expect_ident("attribute key")?;
            if matches!(self.peek().kind, TokenKind::Equals) {
                self.bump();
                let val = self.expect_word_or_str("attribute value")?;
                map.insert(key.to_ascii_lowercase(), val);
            } else {
                map.insert(key.to_ascii_lowercase(), "true".to_string());
            }
            if matches!(self.peek().kind, TokenKind::Comma) {
                self.bump();
            }
        }
        let close = self.bump();
        if !matches!(close.kind, TokenKind::RBracket) {
            return Err(self.err(open.span, "Unclosed attribute block (missing ']')"));
        }
        Ok(map)
    }

    fn expect_ident(&mut self, what: &str) -> Result<String, Diagnostic> {
        let tok = self.bump();
        match tok.kind {
            TokenKind::Ident(s) => Ok(s),
            _ => Err(self.err(tok.span, format!("Expected {what}"))),
        }
    }

    fn expect_word_or_str(&mut self, what: &str) -> Result<String, Diagnostic> {
        let tok = self.bump();
        match tok.kind {
            TokenKind::Str(s) | TokenKind::Ident(s) => Ok(s),
            _ => Err(self.err(tok.span, format!("Expected {what}"))),
        }
    }

    fn expect_line_end(&mut self) -> Result<(), Diagnostic> {
        let tok = self.peek().clone();
        match tok.kind {
            TokenKind::Newline | TokenKind::Eof | TokenKind::RBrace => {
                if matches!(tok.kind, TokenKind::Newline) {
                    self.bump();
                }
                Ok(())
            }
            _ => Err(self.err(tok.span, "Unexpected token at end of statement")),
        }
    }
}

fn apply_node_attrs(node: &mut NodeDecl, attrs: &HashMap<String, String>) {
    if let Some(shape) = attrs.get("shape") {
        node.shape = match shape.to_ascii_lowercase().as_str() {
            "box" | "rect" => NodeShape::Box,
            "rounded" => NodeShape::Rounded,
            "cylinder" | "db" | "database" => NodeShape::Cylinder,
            "diamond" | "decision" => NodeShape::Diamond,
            "pill" | "stadium" => NodeShape::Pill,
            "actor" | "person" => NodeShape::Actor,
            "boundary" => NodeShape::Boundary,
            "control" => NodeShape::Control,
            "entity" => NodeShape::Entity,
            "package" | "folder" => NodeShape::Package,
            "usecase" | "ellipse" | "oval" => NodeShape::UseCase,
            _ => node.shape,
        };
    }
    if let Some(sub) = attrs.get("from").or_else(|| attrs.get("sub")) {
        node.subtitle = Some(sub.clone());
    }
    if let Some(color) = attrs.get("color").or_else(|| attrs.get("accent")) {
        node.accent = Some(color.clone());
    }
    if let Some(at) = attrs.get("at") {
        node.pos = parse_pos(at);
    }
}

fn parse_pos(raw: &str) -> Option<(f64, f64)> {
    let mut parts = raw.split(',');
    let x = parts.next()?.trim().parse::<f64>().ok()?;
    let y = parts.next()?.trim().parse::<f64>().ok()?;
    if x.is_finite() && y.is_finite() {
        Some((x, y))
    } else {
        None
    }
}

fn arrow_to_edge_kind(kind: &TokenKind) -> Option<EdgeKind> {
    match kind {
        TokenKind::ArrowSolid => Some(EdgeKind::Solid),
        TokenKind::ArrowDashed => Some(EdgeKind::Dashed),
        TokenKind::ArrowBi => Some(EdgeKind::Bidirectional),
        TokenKind::ArrowInherit => Some(EdgeKind::Inherit),
        TokenKind::ArrowCompose => Some(EdgeKind::Compose),
        TokenKind::ArrowAggregate => Some(EdgeKind::Aggregate),
        TokenKind::ArrowLine => Some(EdgeKind::Line),
        _ => None,
    }
}
