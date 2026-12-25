<p align="center">
  <img src="./assets/glyph.svg" alt="GlyphUML" width="84" height="84" />
</p>

<h1 align="center">GlyphUML</h1>

<p align="center">
  A formal UML 2.5 and software architecture diagram language with a zero-dependency Rust compiler and a real-time interactive drafting studio.
</p>

<p align="center">
  <a href="https://rodyuzuriaga.github.io/Glyph-UML/"><img src="https://img.shields.io/badge/studio-Live%20Playground-0ea5e9?style=flat-square" alt="Live Studio" /></a>
  <a href="https://github.com/rodyuzuriaga/Glyph-UML/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/rodyuzuriaga/Glyph-UML/ci.yml?style=flat-square&label=CI" alt="CI" /></a>
  <a href="https://github.com/rodyuzuriaga/Glyph-UML/releases"><img src="https://img.shields.io/github/v/release/rodyuzuriaga/Glyph-UML?style=flat-square&color=18181b" alt="Release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-27272a?style=flat-square" alt="License" /></a>
</p>

## Architecture and Design

GlyphUML is built from first principles around a single typed grammar (`.glyph`) compiled by a pure Rust engine (`glyph-core`, 0 external crate dependencies) and paired with a bi-directional web drafting studio.

| Capability | Specification |
| :--- | :--- |
| Native UML 2.5 primitives | `class`, `table`, `actor`, `boundary`, `control`, `entity`, `package`, `usecase`, `group`, `frame` |
| Connectors and multiplicities | Solid (`->`), dashed dependency (`-->`), association (`--`), inheritance (`--\|>`), composition (`*->`), aggregation (`o->`), `[from="1", to="0..*"]` |
| Layout and routing | Sugiyama layered layout, crossing minimization, orthogonal (`ortho`) and curved (`curved`) edge routing, plus live `[at="x,y"]` manual placement |
| Real-time Studio | Full-bleed drafting canvas with 1-click UML notation rail, live drag-to-reposition synced back to `.glyph` source, and SVG / PNG 3x export |
| Compiler footprint | `0` external Rust crates, ~400 KB standalone CLI binary, sub-millisecond SVG compilation |

## Language Syntax

### Domain Class Diagram (`mode schema`)

```text
mode schema
theme ink
routing ortho
title "Logical Domain Model"

class Usuario {
  +idUsuario: Int [pk]
  #nombre: String
  #email: String
}

class Cliente {
  +idCliente: Int [pk]
  +idUsuario: Int [fk]
}

class OrdenDeCompra {
  +idOrden: Int [pk]
  #fecha: Date
  +total: Decimal
}

Cliente --|> Usuario
Cliente -> OrdenDeCompra : "+realiza" [from="1", to="0..*"]
```

### BCE Robustness Analysis (`frame`, `actor`, `boundary`, `control`, `entity`)

```text
theme ink
direction right
routing ortho
frame "sd DI RegistrarOrden"

actor cliente: ": AS_Cliente"
boundary interfaz: ": Interfaz_RegistrarOrden"
control ctrl: ": C_RegistrarOrden"
entity orden: ": ES_OrdenDeCompra"
entity detalle: ": ES_DetalleOrden"

cliente -- interfaz
interfaz -- ctrl
ctrl -- orden
ctrl -- detalle
```

### Use Case and View Package Diagrams (`usecase`, `package`)

```text
theme ink
direction down
routing ortho
title "Diagrama de Vistas"

boundary layout: "Layout"
package catalogo: "Interfaz_CatalogoProductos"
package registrar: "Interfaz_RegistrarOrden"
package envios: "Interfaz_ProcesarEnvios"

layout --> catalogo
layout --> registrar
layout --> envios
```

## CLI Usage

```bash
# Compile a .glyph source file to SVG
glyph build examples/architecture.glyph -o architecture.svg

# Select drafting theme (ink, parchment, drafting, cobalt) or transparent export
glyph build examples/schema.glyph --theme ink --transparent -o schema.svg

# Validate syntax with line and column diagnostics
glyph check examples/robustness.glyph

# Run built-in compiler benchmark
glyph bench --nodes 100 --runs 100
```

## Building from Source

```bash
git clone https://github.com/rodyuzuriaga/Glyph-UML.git
cd Glyph-UML

# Rust compiler and CLI
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cargo build --release --workspace

# Interactive Drafting Studio
cd playground
npm install
npm run build
npm run test:e2e
```

## License

MIT. See [LICENSE](./LICENSE).
