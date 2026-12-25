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
