<p align="center">
  <img src="./assets/glyph.svg" alt="GlyphUML" width="84" height="84" />
</p>

<h1 align="center">GlyphUML</h1>

<p align="center">
  A formal UML 2.5, relational ER (Crow's Foot), and software architecture diagram language (<code>.glyph</code>) with a zero-dependency Rust compiler, bidirectional SQL DDL builder, StarUML <code>.mdj</code> importer, and interactive drafting studio.
</p>

<p align="center">
  <a href="https://rodyuzuriaga.github.io/Glyph-UML/"><img src="https://img.shields.io/badge/studio-Live%20Playground-10b981?style=flat-square" alt="Live Studio" /></a>
  <a href="./docs/GlyphUML_Language_Reference_Guide_es.pdf"><img src="https://img.shields.io/badge/docs-Language%20Reference%20PDF-18181b?style=flat-square" alt="Reference Guide PDF" /></a>
  <a href="https://github.com/rodyuzuriaga/Glyph-UML/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/rodyuzuriaga/Glyph-UML/ci.yml?style=flat-square&label=CI" alt="CI" /></a>
  <a href="https://github.com/rodyuzuriaga/Glyph-UML/releases"><img src="https://img.shields.io/github/v/release/rodyuzuriaga/Glyph-UML?style=flat-square&color=18181b" alt="Release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-27272a?style=flat-square" alt="License" /></a>
</p>

## Architecture and Design

GlyphUML is built from first principles around a single typed grammar ([`docs/GRAMMAR.ebnf`](./docs/GRAMMAR.ebnf)) compiled by a pure Rust engine (`glyph-core`, `0` external crate dependencies) and paired with a bidirectional web drafting studio, a TypeScript SDK ([`packages/glyph-core`](./packages/glyph-core)), and a VS Code language extension ([`editors/vscode-glyph`](./editors/vscode-glyph)).

| Capability | Specification |
| :--- | :--- |
| Diagram modes (9 formal modes) | `flow`, `sequence` (`autonumber`, `activate`/`deactivate`, `alt`/`else`/`opt`/`loop`), `schema` (UML Class & ER), `mindmap` / WBS, `activity` (swimlanes, `if/else`, `fork/join`), `state` (composite nested states), `gantt`, `timing`, `wireframe`, plus `!define` preprocessor |
| Native UML 2.5 & architecture primitives | `class`, `table`, `actor`, `boundary`, `control`, `entity`, `package`, `usecase`, `component`, `node`, `note`, `state`, `start`, `end`, `group`, `frame` |
| Connectors & Crow's Foot ER | `->`, `-->`, `<->`, `--\|>`, `*->`, `o->`, `--`, `\|\|--o{`, `}\|--\|\|`, `\|\|--\|\|`, `}o--o{`, `[from="1", to="0..*"]` |
| DB Builder (SQL DDL ↔ `.glyph`) | Import PostgreSQL / MySQL / SQLite `CREATE TABLE` dumps into ER diagrams; export PostgreSQL, MySQL, SQLite DDL, and Prisma Schema with PK/FK semantic validation |
| StarUML & JSON interoperability | Native `.mdj` JSON importer (`importStarUmlMdj`) and JSON tree visualizer (`importJsonToGlyph`) |
| Drafting Studio & precision input | Infinite 360° camera (Middle-Click / Space+Drag pan, tilt-wheel horizontal scroll, Ctrl+Wheel zoom-to-cursor, Mouse4/Mouse5 Undo/Redo), Smart Guides, Resize Handles (`[size="w,h"]`), Quick-Connect ports, Marquee multi-select, Minimap, 6 curated themes + Theme Studio, multi-preset SVG/PNG/WEBP/PDF export with embedded `.glyph` metadata |
| Verification & accessibility | `0` Rust external crates, ~434 KB CLI binary, `axe-core` WCAG 2.2 AA (`0` violations), 500-node / 1,000-edge stress tested |

## Official Language Reference (PDF)

Download or read the complete Spanish language specification (academic format, live vector diagrams compiled directly by GlyphUML):
[`docs/GlyphUML_Language_Reference_Guide_es.pdf`](./docs/GlyphUML_Language_Reference_Guide_es.pdf) (Author: Rody Uzuriaga).

## Language Syntax

### Domain Class & Relational ER (`mode schema`)

```text
mode schema
theme academic
routing ortho
title "Commerce Database ER"

table users {
  +id: UUID [pk]
  +email: VARCHAR(255) [uk]
  +created_at: TIMESTAMPTZ
}

table orders {
  +id: UUID [pk]
  #user_id: UUID [fk]
  +total: NUMERIC(12,2)
}

users ||--o{ orders : "places" [from="1", to="0..*"]
```

### Advanced Sequence Diagram (`mode sequence`)

```text
mode sequence
theme academic
autonumber
frame "sd Checkout Payment Flow"

actor client: "Client"
participant api: "Order API"
database db: "PostgreSQL"

client -> api : "POST /orders"
activate api
api -> db : "INSERT pending order"

alt "Payment Approved"
  api --> client : "201 Created"
else "Declined"
  api --> client : "402 Payment Required"
end

deactivate api
```

### MindMap / WBS (`mode mindmap`)

```text
mode mindmap
theme academic
title "System Navigation"

* "Application"
  * "Sales"
    * "Create Order"
    * "Generate Receipt"
  * "Security"
    * "User Login"
```

## CLI Usage

```bash
# Compile a .glyph source file to SVG
glyph build examples/architecture.glyph -o architecture.svg

# Select drafting theme or transparent export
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
