pub mod ast;
pub mod layout;
pub mod lexer;
pub mod parser;
pub mod render {
    pub mod svg;
}

use ast::{Diagnostic, ThemeId};
use std::time::Instant;

#[derive(Debug, Clone, Default)]
pub struct CompileOptions {
    pub theme_override: Option<ThemeId>,
    pub transparent: bool,
}

#[derive(Debug, Clone)]
pub struct CompileOutput {
    pub svg: String,
    pub width: f64,
    pub height: f64,
    pub node_count: usize,
    pub edge_count: usize,
    pub elapsed_us: u128,
}

pub fn compile(source: &str) -> Result<CompileOutput, Diagnostic> {
    compile_with_options(source, &CompileOptions::default())
}

pub fn compile_with_options(
    source: &str,
    options: &CompileOptions,
) -> Result<CompileOutput, Diagnostic> {
    let start = Instant::now();
    let doc = parser::parse(source)?;
    let theme = options.theme_override.unwrap_or(doc.theme);
    let scene = layout::compute_layout(&doc);
    let svg = render::svg::render_svg(&scene, theme, options.transparent);
    let elapsed_us = start.elapsed().as_micros();

    Ok(CompileOutput {
        svg,
        width: scene.width,
        height: scene.height,
        node_count: doc.nodes.len() + doc.schemas.len(),
        edge_count: doc.edges.len(),
        elapsed_us,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compiles_grouped_architecture_diagram() {
        let src = r#"
theme obsidian
direction right
title "Edge Ingestion Pipeline"

group "Edge" {
  client: "Web Client" [shape=rounded]
  gw: "API Gateway"
}

group "Core" {
  auth: "Auth Service"
  db: "Postgres" [shape=cylinder]
}

client -> gw : "HTTPS"
gw -> auth : "Verify JWT"
gw -> db : "Read / Write" [style=dashed]
"#;
        let out = compile(src).expect("compile flow");
        assert!(out.svg.starts_with("<svg"));
        assert!(out.svg.contains("API Gateway"));
        assert!(out.svg.contains("Edge Ingestion Pipeline"));
        assert_eq!(out.node_count, 4);
        assert_eq!(out.edge_count, 3);
    }

    #[test]
    fn compiles_sequence_diagram_with_self_call() {
        let src = r#"
mode sequence
theme vellum

client: "Browser"
api: "Gateway"
idp: "Identity"

client -> api : "POST /login"
api -> idp : "Validate PKCE"
idp -> idp : "Sign JWT"
idp --> api : "200 OK"
api --> client : "Set-Cookie"
"#;
        let out = compile(src).expect("compile sequence");
        assert!(out.svg.contains("data-lifeline=\"idp\""));
        assert!(out.svg.contains("Validate PKCE"));
        assert_eq!(out.edge_count, 5);
    }

    #[test]
    fn compiles_schema_class_and_er_diagram() {
        let src = r#"
mode schema
theme blueprint

class Order {
  +id: UUID
  +status: OrderStatus
  +total(): Money
}

class LineItem {
  +sku: String
  +qty: i32
}

Order *-> LineItem : "1..*"
"#;
        let out = compile(src).expect("compile schema");
        assert!(out.svg.contains("data-schema=\"Order\""));
        assert!(out.svg.contains("diamond-solid"));
        assert_eq!(out.node_count, 2);
    }

    #[test]
    fn compiles_bce_robustness_and_usecase_uml25() {
        let src = r#"
theme ink
frame "sd DI RegistrarOrden"
routing ortho

actor cliente: ": AS_Cliente"
boundary ui: ": Interfaz_RegistrarOrden"
control ctrl: ": C_RegistrarOrden"
entity orden: ": ES_OrdenDeCompra"
entity detalle: ": ES_DetalleOrden"

cliente -- ui
ui -- ctrl
ctrl -- orden
ctrl -- detalle
"#;
        let out = compile(src).expect("compile bce");
        assert!(out.svg.contains("data-frame=\"true\""));
        assert!(out.svg.contains("sd DI RegistrarOrden"));
        assert!(out.svg.contains(": AS_Cliente"));
        assert_eq!(out.node_count, 5);
        assert_eq!(out.edge_count, 4);
    }

    #[test]
    fn reports_exact_line_and_column_on_syntax_error() {
        let src = "theme nonexistent\nA -> B\n";
        let err = compile(src).expect_err("should fail");
        assert_eq!(err.span.line, 1);
        assert!(err.to_string().contains("error[L1:C1]"));
    }
}
