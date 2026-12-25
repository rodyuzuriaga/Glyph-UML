import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..", "..");
const outPdfPath = path.join(rootDir, "docs", "GlyphUML_Language_Reference_Guide_es.pdf");
const grammarText = fs.readFileSync(path.join(rootDir, "docs", "GRAMMAR.ebnf"), "utf-8");

const SPEC_SECTIONS = [
  {
    num: "3",
    title: "Diagramas de Clases y Modelo de Dominio (mode schema)",
    intro:
      "El modo `schema` define clases y entidades con bloques de atributos tipados, modificadores de visibilidad UML (`+` público, `#` protegido, `-` privado, `~` paquete), restricciones inline (`[pk]`, `[fk]`, `[uk]`), operaciones con firma y relaciones tipadas con multiplicidades explícitas.",
    code: `mode schema
theme academic
routing ortho
title "Modelo Logico de Dominio"

class Usuario {
  +idUsuario: Int [pk]
  #nombre: String
  #email: String
  -password: String
}

class Cliente {
  +idCliente: Int [pk]
  +idUsuario: Int [fk]
}

class OrdenDeCompra {
  +idOrden: Int [pk]
  +idCliente: Int [fk]
  #fecha: Date
  +total: Decimal
}

class DetalleOrden {
  +idDetalle: Int [pk]
  +idOrden: Int [fk]
  #cantidad: Int
  +subtotal: Decimal
}

class Pago {
  +idPago: Int [pk]
  +idOrden: Int [fk]
  #metodoPago: String
}

Cliente --|> Usuario
Cliente -> OrdenDeCompra : "+realiza" [from="1", to="0..*"]
OrdenDeCompra *-> DetalleOrden : "+contiene" [from="1", to="1..*"]
OrdenDeCompra -> Pago : "+se asocia" [from="1", to="1"]`,
  },
  {
    num: "4",
    title: "Modelado Relacional ER y DB Builder (Crow's Foot / SQL)",
    intro:
      "Las declaraciones `table` combinadas con operadores Crow's Foot (`||--o{`, `}|--||`, `||--||`, `}o--o{`) permiten modelar esquemas de bases de datos relacionales con validación semántica de llaves primarias y conversión bidireccional con SQL DDL (PostgreSQL, MySQL, SQLite) y Prisma Schema.",
    code: `mode schema
theme academic
routing ortho
title "Esquema Relacional (Crow's Foot)"

table users {
  +id: UUID [pk]
  +email: VARCHAR(255) [uk]
  +full_name: VARCHAR(120)
  +created_at: TIMESTAMPTZ
}

table orders {
  +id: UUID [pk]
  #user_id: UUID [fk]
  +total: NUMERIC(12,2)
  +status: VARCHAR(32)
}

table order_items {
  +id: UUID [pk]
  #order_id: UUID [fk]
  #product_id: UUID [fk]
  +qty: INTEGER
}

table products {
  +id: UUID [pk]
  +sku: VARCHAR(64) [uk]
  +price: NUMERIC(12,2)
}

users ||--o{ orders : "places" [from="1", to="0..*"]
orders ||--o{ order_items : "contains" [from="1", to="1..*"]
products ||--o{ order_items : "referenced" [from="1", to="0..*"]`,
  },
  {
    num: "5",
    title: "Diagramas de Secuencia (mode sequence)",
    intro:
      "El modo `sequence` modela interacciones temporales entre líneas de vida tipadas (`actor`, `participant`, `database`). Soporta numeración secuencial automática (`autonumber`), barras de activación (`activate` / `deactivate`) y fragmentos combinados UML 2.5 (`alt`, `else`, `opt`, `loop`, `end`).",
    code: `mode sequence
theme academic
autonumber
frame "sd Flujo de Pago Checkout"

actor client: "Cliente"
participant api: "Order API"
participant pay: "Pasarela Pago"
database db: "PostgreSQL"

client -> api : "POST /orders"
activate api
api -> db : "INSERT orden pendiente"
api -> pay : "authorize(monto)"
activate pay

alt "Pago Aprobado"
  pay --> api : "200 OK (tx_id)"
  api -> db : "UPDATE estado = PAGADO"
  api --> client : "201 Created"
else "Fondos Insuficientes"
  pay --> api : "402 Rechazado"
  api -> db : "UPDATE estado = FALLIDO"
  api --> client : "402 Payment Required"
end

deactivate pay
deactivate api`,
  },
  {
    num: "6",
    title: "Análisis de Robustez BCE y Casos de Uso",
    intro:
      "El lenguaje provee primitivas tipadas de ingeniería de requisitos (`actor`, `boundary`, `control`, `entity`, `usecase`) y marcos UML (`frame`) con estereotipos `<<include>>` / `<<extend>>` y generalización entre actores.",
    code: `theme academic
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
ctrl -- detalle`,
  },
  {
    num: "7",
    title: "Diagramas de Paquetes, Componentes y Despliegue",
    intro:
      "Con `direction down` y `routing ortho`, el motor aplica disciplina estricta por capas: las aristas hacia una fila inferior salen por el borde inferior y se distribuyen por el corredor inter-fila sin atravesar elementos hermanos. Incluye primitivas `package`, `component`, `node` y `note`.",
    code: `theme academic
direction down
routing ortho
title "Diagrama de Vistas y Despliegue"

boundary layout: "Layout"
package catalogo: "Interfaz_CatalogoProductos"
package registrar: "Interfaz_RegistrarOrden"
package consultar: "Interfaz_ConsultarOrdenes"
component api: "OrderService"
node cluster: "Kubernetes Pod"

layout --> catalogo
layout --> registrar
layout --> consultar
registrar --> api
api --> cluster`,
  },
  {
    num: "8",
    title: "Árboles Jerárquicos y MindMap (mode mindmap)",
    intro:
      "El modo `mindmap` interpreta listas con sangría precedidas por asterisco (`*`) y calcula la altura recursiva de cada subárbol para enlazar niveles mediante curvas Bézier horizontales sin solapamiento.",
    code: `mode mindmap
theme academic
title "Flujo General de Navegacion"

* "Aplicacion"
  * "Gestion de Ventas"
    * "Administrador de Ventas"
      * "Consultar Reporte de Ventas"
      * "Consultar Balance de Saldos"
    * "Cajero"
      * "Consultar Cliente"
        * "Registrar Cliente (extend)"
      * "Registrar Orden de Venta"
  * "Gestion de Compras"
    * "Coordinador de Compras"
      * "Registrar Orden de Compra"
      * "Registrar Proveedor"
  * "Seguridad"
    * "Login de Usuario"
      * "Cambiar Contrasena"`,
  },
  {
    num: "9",
    title: "Arquitectura de Sistemas y Agrupación (group)",
    intro:
      "Los bloques `group` envuelven nodos en contenedores lógicos con cálculo automático de caja envolvente, admitiendo formas `rounded`, `box`, `cylinder`, `diamond` y `pill`.",
    code: `theme academic
direction right
routing curved
title "Pipeline de Eventos Distribuido"

group "Capa de Borde" {
  client: "Cliente Web" [shape=rounded]
  gateway: "API Gateway"
}

group "Procesamiento" {
  auth: "Servicio Auth"
  ingest: "Worker Ingesta"
  queue: "Bus de Eventos" [shape=pill]
}

group "Persistencia" {
  pg: "PostgreSQL" [shape=cylinder]
  olap: "Almacen Columnar" [shape=cylinder]
}

client -> gateway : "HTTPS / TLS 1.3"
gateway -> auth : "Verificar JWT"
gateway -> ingest : "gRPC"
ingest -> queue : "Publicar"
queue -> pg : "Escritura"
queue -> olap : "Batch" [style=dashed]`,
  },
  {
    num: "10",
    title: "Diagramas de Actividad UML 2.5 con Swimlanes (mode activity)",
    intro:
      "El modo `activity` soporta carriles de responsabilidad (`|Carril|`), nodos iniciales y finales (`start`/`stop`), acciones (`:Acción;`), bifurcaciones condicionales (`if/else/endif`) y concurrencia (`fork`/`fork again`/`end fork`).",
    code: `mode activity
theme academic
title "Flujo de Cumplimiento de Orden (Swimlanes)"

|Cliente|
start
:Enviar Orden;

|Servicio de Ordenes|
if (Stock disponible?) then (si)
  :Reservar Inventario;
else (no)
  :Notificar Espera;
endif

|Almacen|
fork
  :Empaquetar Pedido;
fork again
  :Emitir Factura;
end fork

|Cliente|
:Recibir Envio;
stop`,
  },
  {
    num: "11",
    title: "Máquinas de Estado y Estados Compuestos (mode state)",
    intro:
      "El modo `state` permite declarar estados compuestos anidados (`state Nombre { ... }`), pseudoestados inicial/final (`[*]`) y transiciones etiquetadas con eventos o guardas.",
    code: `mode state
theme academic
title "Ciclo de Vida de Orden (Estados Compuestos)"

[*] -> Borrador
Borrador -> Procesando : "enviar()"

state "Procesamiento Activo" as Procesando {
  [*] -> Validando
  Validando -> Cobrando : "ok"
  Cobrando -> [*] : "pagado"
}

Procesando -> Enviado : "despachar()"
Enviado -> [*]`,
  },
  {
    num: "12",
    title: "Planificación de Proyectos y Cronogramas (mode gantt)",
    intro:
      "El modo `gantt` modela tareas con duración en días (`lasts N days`), cadenas de dependencias (`starts at [Tarea]'s end`) e hitos de entrega (`happens at [Tarea]'s end`).",
    code: `mode gantt
theme academic
title "Cronograma de Ingenieria v1.0"

[Especificacion] lasts 4 days
[Compilador Rust] lasts 8 days
[Compilador Rust] starts at [Especificacion]'s end
[Studio UI] lasts 6 days
[Studio UI] starts at [Especificacion]'s end
[Auditoria QA] lasts 4 days
[Auditoria QA] starts at [Compilador Rust]'s end
[Lanzamiento] happens at [Auditoria QA]'s end`,
  },
  {
    num: "13",
    title: "Diagramas de Temporización y Señales (mode timing)",
    intro:
      "El modo `timing` declara líneas de señal (`robust` / `concise`), marcas de tiempo (`@0`, `@100`, `@200`) y transiciones de estado (`X is Estado`), trazando formas de onda hexagonales sincronizadas.",
    code: `mode timing
theme academic
title "Temporizacion de Peticion HTTP"

robust "Cliente Web" as WC
concise "API Gateway" as GW
concise "PostgreSQL" as DB

@0
WC is Idle
GW is Ready
DB is Standby

@100
WC is Waiting
GW is Authenticating

@200
GW is Querying
DB is Executing

@350
DB is Standby
GW is Responding

@450
WC is Rendered
GW is Ready`,
  },
  {
    num: "14",
    title: "Prototipado de Interfaces y Preprocesador (mode wireframe & !define)",
    intro:
      "El modo `wireframe` permite bosquejar diálogos y formularios mediante sintaxis compacta (`[Botón]`, `\"Input\"`, `[X] Checkbox`, `---`, `|`), mientras que `!define NOMBRE VALOR` habilita macros deterministas antes del lexer en todos los modos.",
    code: `mode wireframe
theme academic
title "Dialogo de Autenticacion"

Iniciar sesion en GlyphUML
---
Correo | "ingeniero@empresa.com"
Clave | "••••••••••••"
[X] Recordar esta estacion
---
[Cancelar] | [Ingresar]`,
  },
];

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function formatProse(s) {
  return escapeHtml(s).replace(/`([^`]+)`/g, "<code>$1</code>");
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await page.goto("http://127.0.0.1:4173", { waitUntil: "networkidle" });
  const compiled = [];

  for (const sec of SPEC_SECTIONS) {
    const editor = page.getByTestId("glyph-editor");
    await editor.fill(sec.code);
    await page.waitForTimeout(120);
    const svgHtml = await page
      .getByTestId("glyph-stage")
      .locator("svg")
      .first()
      .evaluate((el) => el.outerHTML);
    compiled.push({ ...sec, svgHtml });
  }

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>GlyphUML v0.3: Especificación del Lenguaje</title>
<style>
  @page {
    size: A4;
    margin: 22mm 20mm 22mm 20mm;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Georgia", "Times New Roman", serif;
    color: #111827;
    background: #ffffff;
    font-size: 10pt;
    line-height: 1.55;
  }
  .title-block {
    border-top: 2px solid #111827;
    border-bottom: 1px solid #d1d5db;
    padding: 20px 0 18px 0;
    margin-bottom: 18px;
  }
  .doc-type {
    font-family: Inter, -apple-system, sans-serif;
    font-size: 8.5pt;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #4b5563;
    margin-bottom: 8px;
  }
  h1 {
    font-family: "Georgia", serif;
    font-size: 22pt;
    font-weight: 700;
    line-height: 1.2;
    margin: 0 0 10px 0;
    color: #030712;
  }
  .meta-row {
    font-family: Inter, -apple-system, sans-serif;
    font-size: 9.5pt;
    color: #374151;
    display: flex;
    justify-content: space-between;
    margin-top: 10px;
  }
  .abstract {
    background: #f9fafb;
    border-left: 2.5px solid #111827;
    padding: 10px 14px;
    margin: 14px 0 20px 0;
    font-size: 9.5pt;
  }
  .abstract-title {
    font-family: Inter, -apple-system, sans-serif;
    font-weight: 700;
    font-size: 8.5pt;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-bottom: 4px;
    color: #111827;
  }
  h2 {
    font-family: Inter, -apple-system, sans-serif;
    font-size: 12.5pt;
    font-weight: 700;
    color: #030712;
    border-bottom: 1px solid #e5e7eb;
    padding-bottom: 4px;
    margin: 22px 0 10px 0;
    page-break-after: avoid;
  }
  h3 {
    font-family: Inter, -apple-system, sans-serif;
    font-size: 10pt;
    font-weight: 600;
    color: #111827;
    margin: 12px 0 5px 0;
    page-break-after: avoid;
  }
  p {
    margin: 0 0 9px 0;
    text-align: justify;
  }
  code {
    font-family: "JetBrains Mono", Consolas, monospace;
    font-size: 8.3pt;
    background: #f3f4f6;
    padding: 1px 3.5px;
    border-radius: 2px;
    color: #111827;
  }
  pre {
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    color: #111827;
    padding: 9px 11px;
    border-radius: 3px;
    font-family: "JetBrains Mono", Consolas, monospace;
    font-size: 7.4pt;
    line-height: 1.4;
    white-space: pre-wrap;
    margin: 6px 0 12px 0;
    break-inside: avoid;
  }
  pre.two-col {
    column-count: 2;
    column-gap: 16px;
  }
  .figure {
    border: 1px solid #e5e7eb;
    padding: 8px;
    background: #ffffff;
    margin: 8px 0 10px 0;
    text-align: center;
    break-inside: avoid;
  }
  .figure svg {
    max-width: 100%;
    max-height: 92mm;
    width: auto;
    height: auto;
    display: inline-block;
  }
  .figcaption {
    font-family: Inter, -apple-system, sans-serif;
    font-size: 8pt;
    color: #4b5563;
    margin-top: 6px;
    text-align: center;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 14px 0;
    font-family: Inter, -apple-system, sans-serif;
    font-size: 8.3pt;
    break-inside: avoid;
  }
  th, td {
    text-align: left;
    padding: 5.5px 7px;
    border-bottom: 1px solid #e5e7eb;
    vertical-align: top;
  }
  th {
    border-top: 1.5px solid #111827;
    border-bottom: 1px solid #111827;
    font-weight: 600;
    color: #030712;
  }
  .page-break { page-break-before: always; }
  .toc {
    columns: 2;
    column-gap: 20px;
    font-family: Inter, -apple-system, sans-serif;
    font-size: 8.8pt;
    margin: 10px 0 16px 0;
  }
  .toc div { padding: 3px 0; border-bottom: 1px dotted #e5e7eb; }
</style>
</head>
<body>

<header class="title-block">
  <div class="doc-type">Especificación Técnica del Lenguaje · Versión 0.3</div>
  <h1>GlyphUML: Lenguaje Declarativo para Modelado UML 2.5, Esquemas Relacionales y Arquitectura</h1>
  <div class="meta-row">
    <span><strong>Autor:</strong> Rody Uzuriaga</span>
    <span>Repositorio: github.com/rodyuzuriaga/Glyph-UML · Licencia MIT</span>
  </div>
</header>

<div class="abstract">
  <div class="abstract-title">Resumen</div>
  <p style="margin:0">
    Este documento especifica formalmente la sintaxis, semántica, primitivas gráficas, algoritmos de disposición y puente de interoperabilidad del lenguaje <code>.glyph</code> (GlyphUML v0.2). A diferencia de soluciones dependientes de máquinas virtuales externas o motores de grafos propietarios, GlyphUML define una gramática única y estricta implementada en un compilador Rust sin dependencias externas (<code>glyph-core</code>) y un motor web bidireccional en TypeScript para edición en tiempo real.
  </p>
</div>

<h2>Índice</h2>
<div class="toc">
  <div>1. Alcance Real y Matriz de Implementación</div>
  <div>2. Referencia Léxica, Primitivas y Conectores</div>
  <div>3. Diagramas de Clases y Dominio (schema)</div>
  <div>4. Modelado Relacional ER y DB Builder</div>
  <div>5. Diagramas de Secuencia (sequence)</div>
  <div>6. Robustez BCE y Casos de Uso</div>
  <div>7. Paquetes, Componentes y Despliegue</div>
  <div>8. Árboles Jerárquicos y MindMap</div>
  <div>9. Arquitectura y Agrupación (group)</div>
  <div>10. Actividad UML con Swimlanes</div>
  <div>11. Máquinas de Estado Compuestas</div>
  <div>12. Cronogramas Gantt</div>
  <div>13. Temporización y Señales (timing)</div>
  <div>14. Wireframes UI y Preprocesador !define</div>
  <div>15. Gramática Formal EBNF (ISO/IEC 14977)</div>
  <div>16. Interoperabilidad, Estrés y CLI Rust</div>
</div>

<h2>1. Alcance Real y Matriz de Implementación</h2>
<p>
  La Tabla 1 resume con exactitud el estado verificado de cada familia de diagramas y capacidad en ambos compiladores (TypeScript en el Studio web y Rust puro en <code>crates/glyph-core</code>).
</p>
<table>
  <thead>
    <tr><th>Familia / Capacidad</th><th>Compilador Web (TS)</th><th>Compilador Nativo (Rust)</th><th>Estado</th></tr>
  </thead>
  <tbody>
    <tr><td>Clases UML 2.5, visibilidad, métodos, <code>[pk]/[fk]/[uk]</code></td><td>Implementado</td><td>Implementado</td><td>Estable</td></tr>
    <tr><td>Flujo, BCE (<code>actor/boundary/control/entity</code>), Casos de Uso, Paquetes</td><td>Implementado</td><td>Implementado</td><td>Estable</td></tr>
    <tr><td>Secuencia (<code>autonumber</code>, <code>activate</code>, <code>alt/else/opt/loop</code>)</td><td>Implementado</td><td>Básico + self-call</td><td>v0.3</td></tr>
    <tr><td>ER Crow's Foot (<code>||--o{</code>, <code>}|--||</code>, <code>||--||</code>, <code>}o--o{</code>) + SQL/Prisma</td><td>Implementado</td><td>Capa Studio/SDK</td><td>v0.3</td></tr>
    <tr><td>MindMap / WBS (<code>mode mindmap</code>) y Preprocesador (<code>!define</code>)</td><td>Implementado</td><td>Implementado</td><td>v0.3</td></tr>
    <tr><td>Actividad UML con Swimlanes, <code>if/else</code> y <code>fork/join</code> (<code>mode activity</code>)</td><td>Implementado</td><td>Implementado</td><td>v0.3</td></tr>
    <tr><td>Estados Compuestos (<code>mode state</code>), Gantt (<code>mode gantt</code>) y Timing (<code>mode timing</code>)</td><td>Implementado</td><td>Implementado</td><td>v0.3</td></tr>
    <tr><td>Wireframes UI (<code>mode wireframe</code>) e Importador StarUML <code>.mdj</code> / JSON</td><td>Implementado</td><td>Wireframe nativo</td><td>v0.3</td></tr>
  </tbody>
</table>

<h2>2. Referencia Léxica, Primitivas y Conectores</h2>
<h3>2.1 Primitivas de Nodo</h3>
<table>
  <thead>
    <tr><th>Palabra clave</th><th>Geometría SVG</th><th>Uso estándar</th></tr>
  </thead>
  <tbody>
    <tr><td><code>class</code> / <code>table</code></td><td>Caja con cabecera, atributos, badges <code>[pk]/[fk]</code> y métodos</td><td>Modelo de dominio UML y tablas relacionales ER</td></tr>
    <tr><td><code>actor</code></td><td>Figura humana UML 2.5 con etiqueta inferior y paquete opcional</td><td>Casos de uso, robustez BCE y secuencia</td></tr>
    <tr><td><code>boundary</code> / <code>control</code> / <code>entity</code></td><td>Notación estereotipada BCE (interfaz, flecha circular, entidad)</td><td>Diagramas de robustez y análisis</td></tr>
    <tr><td><code>package</code> / <code>usecase</code></td><td>Carpeta con pestaña superior / elipse UML</td><td>Diagramas de vistas, paquetes y casos de uso</td></tr>
    <tr><td><code>component</code> / <code>node</code> / <code>note</code></td><td>Caja con puertos laterales / cubo 3D / nota con esquina doblada</td><td>Arquitectura de componentes, despliegue y anotaciones</td></tr>
    <tr><td><code>state</code> / <code>start</code> / <code>end</code></td><td>Rectángulo redondeado con divisor / círculo sólido / diana final</td><td>Máquinas de estado básicas y flujo</td></tr>
    <tr><td><code>[shape=cylinder|diamond|pill|box]</code></td><td>Cilindro BD, rombo decisión, píldora bus, rectángulo</td><td>Arquitectura de sistemas y tuberías de datos</td></tr>
  </tbody>
</table>

<h3>2.2 Operadores de Relación y Atributos</h3>
<table>
  <thead>
    <tr><th>Operador</th><th>Semántica UML / ER</th><th>Atributos soportados</th></tr>
  </thead>
  <tbody>
    <tr><td><code>-&gt;</code> / <code>--&gt;</code> / <code>&lt;-&gt;</code> / <code>--</code></td><td>Asociación dirigida, dependencia punteada, bidireccional, línea simple</td><td><code>: "etiqueta"</code>, <code>[from="1", to="0..*"]</code></td></tr>
    <tr><td><code>--\|&gt;</code> / <code>*-&gt;</code> / <code>o-&gt;</code></td><td>Herencia (triángulo hueco), composición (rombo sólido), agregación (rombo hueco)</td><td><code>[style=dashed]</code></td></tr>
    <tr><td><code>||--o{</code> / <code>}|--||</code> / <code>||--||</code> / <code>}o--o{</code></td><td>Relaciones Crow's Foot 1:0..*, 1..*:1, 1:1 y 0..*:0..*</td><td><code>[from="...", to="..."]</code></td></tr>
    <tr><td>Atributos de geometría</td><td>Coordenadas y dimensiones manuales sincronizadas desde el lienzo</td><td><code>[at="x,y"]</code>, <code>[size="w,h"]</code>, <code>[from="Paq"]</code></td></tr>
  </tbody>
</table>

${compiled
  .map(
    (s) => `
<section class="page-break">
  <h2>${s.num}. ${escapeHtml(s.title)}</h2>
  <p>${formatProse(s.intro)}</p>
  <div class="figure">
    ${s.svgHtml}
    <div class="figcaption">Figura ${s.num}.1. Salida vectorial SVG compilada directamente por GlyphUML.</div>
  </div>
  <h3>Código fuente <code>.glyph</code></h3>
  <pre class="${s.code.split("\n").length > 22 ? "two-col" : ""}">${escapeHtml(s.code)}</pre>
</section>`
  )
  .join("")}

<section class="page-break">
  <h2>15. Gramática Formal EBNF (ISO/IEC 14977)</h2>
  <p>Definición formal de la sintaxis del lenguaje <code>.glyph</code> (archivo fuente: <code>docs/GRAMMAR.ebnf</code>).</p>
  <pre>${escapeHtml(grammarText)}</pre>
</section>

<section class="page-break">
  <h2>16. Interoperabilidad, Verificación, Estrés y CLI Rust</h2>
  <p>
    El paquete <code>@glyph-uml/core</code> (<code>packages/glyph-core/</code>) expone las funciones de compilación, conversión de modelos StarUML (<code>.mdj</code>), importación/exportación SQL y validación semántica para su uso embebido en aplicaciones TypeScript o Node.js.
  </p>
  <pre>import {
  compileGlyph,
  importStarUmlMdj,
  importSqlDdlToGlyph,
  exportGlyphToSql,
  validateSchemaSemantics,
} from "@glyph-uml/core";

const glyph = importSqlDdlToGlyph(sqlCreateTables);
const warnings = validateSchemaSemantics(glyph);
const { svg, elapsedMs } = compileGlyph(glyph);
const prisma = exportGlyphToSql(glyph, "prisma");</pre>

  <h2>12. Verificación, Estrés y Referencia CLI</h2>
  <table>
    <thead>
      <tr><th>Suite de Verificación</th><th>Cobertura</th><th>Resultado</th></tr>
    </thead>
    <tbody>
      <tr><td>Rust <code>cargo clippy -D warnings</code> + <code>cargo test</code></td><td>Lexer, parser, AST, layout, SVG, diagnósticos de línea/columna</td><td>0 warnings · 5/5 OK</td></tr>
      <tr><td>Playwright E2E + DB Builder + StarUML <code>.mdj</code></td><td>8 plantillas, SQL DDL ↔ <code>.glyph</code>, Prisma, resize, G502 Mouse4/5</td><td>12/12 OK</td></tr>
      <tr><td>Prueba de estrés extremo</td><td>60 clases (120 aristas) y grafo de 500 nodos / 1,000 relaciones</td><td>Sin bloqueo · 0 errores</td></tr>
      <tr><td>Accesibilidad WCAG 2.2 AA (<code>axe-core</code>)</td><td>Academic Monograph, Obsidian Mint y Swiss Corporate</td><td>0 violaciones serias/críticas</td></tr>
    </tbody>
  </table>

  <h3>Comandos del CLI Rust (<code>glyph</code>)</h3>
  <pre>glyph build examples/schema.glyph -o schema.svg
glyph build examples/architecture.glyph --theme ink --transparent -o arch.svg
glyph check examples/robustness.glyph
glyph bench --nodes 100 --runs 100</pre>
</section>

</body>
</html>`;

  const pdfPage = await browser.newPage();
  await pdfPage.setContent(html, { waitUntil: "networkidle" });
  await pdfPage.pdf({
    path: outPdfPath,
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: `<div></div>`,
    footerTemplate: `<div style="font-size:8pt;font-family:Inter,sans-serif;color:#6b7280;width:100%;padding:0 20mm;display:flex;justify-content:space-between;"><span>GlyphUML v0.3. Especificación del Lenguaje</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    margin: { top: "18mm", bottom: "18mm", left: "16mm", right: "16mm" },
  });

  await browser.close();
  const stat = fs.statSync(outPdfPath);
  console.log(`Generated ${outPdfPath} (${(stat.size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
