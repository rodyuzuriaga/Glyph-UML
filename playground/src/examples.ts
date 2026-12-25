export interface GlyphExample {
  id: string;
  name: string;
  filename: string;
  code: string;
}

export const EXAMPLES: GlyphExample[] = [
  {
    id: "domain",
    name: "Domain Model",
    filename: "domain-model.glyph",
    code: `mode schema
theme academic
routing ortho
title "Logical Domain Model"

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
  #estado: String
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
  #estadoPago: String
}

Cliente --|> Usuario
Cliente -> OrdenDeCompra : "+realiza" [from="1", to="0..*"]
OrdenDeCompra *-> DetalleOrden : "+contiene" [from="1", to="1..*"]
OrdenDeCompra -> Pago : "+se asocia" [from="1", to="1"]`,
  },
  {
    id: "db",
    name: "DB Builder",
    filename: "schema-er.glyph",
    code: `mode schema
theme academic
routing ortho
title "Commerce Database ER (Crow's Foot)"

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
    id: "sequence",
    name: "Sequence",
    filename: "checkout-seq.glyph",
    code: `mode sequence
theme academic
autonumber
frame "sd Checkout Payment Flow"

actor client: "Client"
participant api: "Order API"
participant pay: "Payment Gateway"
database db: "PostgreSQL"

client -> api : "POST /orders"
activate api
api -> db : "INSERT pending order"
api -> pay : "authorize(amount)"
activate pay

alt "Payment Approved"
  pay --> api : "200 OK (tx_id)"
  api -> db : "UPDATE status = PAID"
  api --> client : "201 Created"
else "Insufficient Funds"
  pay --> api : "402 Declined"
  api -> db : "UPDATE status = FAILED"
  api --> client : "402 Payment Required"
end

deactivate pay
deactivate api`,
  },
  {
    id: "mindmap",
    name: "MindMap",
    filename: "navigation-map.glyph",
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
      * "Generar Ticket de Caja"
  * "Gestion de Compras"
    * "Coordinador de Compras"
      * "Registrar Orden de Compra"
      * "Registrar Proveedor"
      * "Registrar Factura de Compra"
  * "Seguridad"
    * "Login de Usuario"
      * "Cambiar Contrasena"
    * "Registrar Usuario"`,
  },
  {
    id: "activity",
    name: "Activity",
    filename: "order-activity.glyph",
    code: `mode activity
theme academic
title "Order Fulfillment Workflow (Swimlanes)"

|Customer|
start
:Submit Order;

|Order Service|
if (Stock available?) then (yes)
  :Reserve Inventory;
else (no)
  :Notify Backorder;
endif

|Warehouse|
fork
  :Pick & Pack Items;
fork again
  :Generate Invoice;
end fork

|Customer|
:Receive Shipment;
stop`,
  },
  {
    id: "state",
    name: "State Machine",
    filename: "order-states.glyph",
    code: `mode state
theme academic
title "Order Lifecycle (Composite States)"

[*] -> Draft
Draft -> Processing : "submit()"

state "Active Processing" as Processing {
  [*] -> Validating
  Validating -> Charging : "ok"
  Charging -> [*] : "paid"
}

Processing -> Shipped : "dispatch()"
Shipped -> [*]`,
  },
  {
    id: "gantt",
    name: "Gantt",
    filename: "release-gantt.glyph",
    code: `mode gantt
theme academic
title "Release v1.0 Engineering Schedule"

[Architecture Spec] lasts 4 days
[Rust Core Compiler] lasts 8 days
[Rust Core Compiler] starts at [Architecture Spec]'s end
[Studio UI & Canvas] lasts 6 days
[Studio UI & Canvas] starts at [Architecture Spec]'s end
[QA & Stress Audit] lasts 4 days
[QA & Stress Audit] starts at [Rust Core Compiler]'s end
[Production Release] happens at [QA & Stress Audit]'s end`,
  },
  {
    id: "timing",
    name: "Timing",
    filename: "http-timing.glyph",
    code: `mode timing
theme academic
title "HTTP Request Lifecycle Timing"

robust "Web Client" as WC
concise "API Gateway" as GW
concise "Postgres DB" as DB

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
    id: "wireframe",
    name: "Wireframe",
    filename: "login-wireframe.glyph",
    code: `mode wireframe
theme academic
title "Authentication Dialog Wireframe"

Sign in to GlyphUML Studio
---
Email | "engineer@company.com"
Password | "••••••••••••"
[X] Remember this workstation
---
[Cancel] | [Sign In]`,
  },
  {
    id: "bce",
    name: "BCE Robustness",
    filename: "robustness.glyph",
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
    id: "usecase",
    name: "Use Cases",
    filename: "use-cases.glyph",
    code: `theme academic
direction right
routing curved
title "System Use Cases"

actor empleado: "Usuario Empleado" [from="Paq-Seguridad"]
actor admin: "AS-Administrador" [from="Paq-Ventas"]

usecase login: "CUB-Login Usuario"
usecase orden: "CUB-Registrar Orden"
usecase pago: "CUS-Registrar Pago"
usecase stock: "CUS-Actualizar Stock"
usecase ticket: "CUS-Generar Ticket"

admin --|> empleado
empleado -> login
admin -> orden
orden --> pago : "<<include>>"
orden --> stock : "<<include>>"
orden --> ticket : "<<include>>"`,
  },
  {
    id: "views",
    name: "View Packages",
    filename: "views.glyph",
    code: `theme academic
direction down
routing ortho
title "Diagrama de Vistas"

boundary layout: "Layout"
package catalogo: "Interfaz_CatalogoProductos"
package registrar: "Interfaz_RegistrarOrden"
package consultar: "Interfaz_ConsultarOrdenes"
package envios: "Interfaz_ProcesarEnvios"
package quejas: "Interfaz_Quejas"

layout --> catalogo
layout --> registrar
layout --> consultar
layout --> envios
layout --> quejas`,
  },
  {
    id: "architecture",
    name: "Architecture",
    filename: "architecture.glyph",
    code: `theme obsidian
direction right
routing curved
title "Distributed Event Pipeline"

group "Edge Layer" {
  client: "Client App" [shape=rounded]
  gateway: "API Gateway"
}

group "Compute" {
  auth: "Auth Service"
  ingest: "Ingest Worker"
  queue: "Event Bus" [shape=pill]
}

group "Storage" {
  pg: "Postgres Primary" [shape=cylinder]
  olap: "Columnar Store" [shape=cylinder]
}

client -> gateway : "HTTPS / TLS 1.3"
gateway -> auth : "Verify JWT"
gateway -> ingest : "gRPC"
ingest -> queue : "Publish"
queue -> pg : "Ledger Write"
queue -> olap : "Batch Sink" [style=dashed]`,
  },
];
