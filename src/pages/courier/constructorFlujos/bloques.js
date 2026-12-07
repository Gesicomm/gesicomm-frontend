/**
 * Cómo se presentan los bloques en la paleta y en el lienzo: orden, nombre
 * corto e ícono. Qué bloques existen lo sigue diciendo el catálogo del
 * backend; acá solo se ordena lo que llega y se le pone cara.
 */
import {
  Megaphone, MessageCircle, Hash, Hand, ShoppingBag, KanbanSquare, ArrowRightLeft, Truck, Tag, Webhook,
  Send, FileText, Reply, Clock, GitBranch, OctagonX, Tags, PenLine, ClipboardCheck, Bot, Workflow, Plug, Zap,
} from "lucide-react";

// Los disparadores más usados primero: así arranca casi todo flujo de venta por WhatsApp.
export const ORDEN_DISPARADORES = [
  "anuncio_meta", "mensaje_entrante", "palabra_clave", "manual", "nuevo_pedido", "etapa_pedido",
  "estado_comercial", "estado_logistico", "etiqueta_agregada", "webhook",
];
export const DISPARADORES_PRINCIPALES = ["anuncio_meta", "mensaje_entrante", "palabra_clave", "manual"];

const DISPARADOR = {
  anuncio_meta: { nombre: "Anuncio de WhatsApp", descripcion: "Escribe tocando un anuncio de Meta", Icono: Megaphone },
  mensaje_entrante: { nombre: "Cualquier mensaje", descripcion: "Cualquier mensaje que llega por WhatsApp", Icono: MessageCircle },
  palabra_clave: { nombre: "Palabra clave", descripcion: "El mensaje contiene una palabra", Icono: Hash },
  manual: { nombre: "Inicio manual", descripcion: "Lo arranca alguien del equipo", Icono: Hand },
  nuevo_pedido: { nombre: "Nuevo pedido", descripcion: "Entra un pedido o un lead", Icono: ShoppingBag },
  etapa_pedido: { nombre: "Etapa del pedido", descripcion: "Mensajes del Tablero de cada pedido", Icono: KanbanSquare },
  estado_comercial: { nombre: "Cambio de estado comercial", descripcion: "Confirmado, cancelado…", Icono: ArrowRightLeft },
  estado_logistico: { nombre: "Cambio de estado logístico", descripcion: "Preparado, despachado, entregado…", Icono: Truck },
  etiqueta_agregada: { nombre: "Etiqueta agregada", descripcion: "Se le pone una etiqueta al contacto", Icono: Tag },
  webhook: { nombre: "Webhook entrante", descripcion: "Lo llama otro sistema", Icono: Webhook },
};

const ACCION = {
  enviar_mensaje: { Icono: Send },
  enviar_plantilla: { Icono: FileText },
  esperar_respuesta: { Icono: Reply },
  esperar: { Icono: Clock },
  condicion: { Icono: GitBranch },
  fin: { Icono: OctagonX },
  agregar_etiqueta: { Icono: Tag },
  quitar_etiqueta: { Icono: Tags },
  actualizar_campo: { Icono: PenLine },
  cambiar_estado_comercial: { Icono: ClipboardCheck },
  cambiar_estado_logistico: { Icono: Truck },
  activar_agente_ia: { Icono: Bot },
  ejecutar_flujo: { Icono: Workflow },
  webhook_saliente: { Icono: Plug },
};

export const ORDEN_GRUPOS = ["Mensajes", "Lógica", "Contactos", "Tiempo", "Pedidos", "Integraciones"];

export function presentarDisparador(d) {
  const p = DISPARADOR[d.evento] || {};
  return { ...d, nombreCorto: p.nombre || d.nombre, resumen: p.descripcion || d.descripcion, Icono: p.Icono || Zap };
}

export function iconoNodo(nodo) {
  if (nodo.tipo === "disparador") return DISPARADOR[nodo.config?.evento]?.Icono || Zap;
  return ACCION[nodo.tipo]?.Icono || GitBranch;
}

export const iconoAccion = (tipo) => ACCION[tipo]?.Icono || GitBranch;

export function disparadoresOrdenados(disparadores) {
  const pos = (e) => { const i = ORDEN_DISPARADORES.indexOf(e); return i < 0 ? 99 : i; };
  return [...(disparadores || [])].sort((a, b) => pos(a.evento) - pos(b.evento)).map(presentarDisparador);
}

export function gruposDeAcciones(acciones) {
  const g = new Map();
  for (const a of acciones || []) g.set(a.grupo, [...(g.get(a.grupo) || []), a]);
  const pos = (n) => { const i = ORDEN_GRUPOS.indexOf(n); return i < 0 ? 99 : i; };
  return [...g.entries()].sort((a, b) => pos(a[0]) - pos(b[0]));
}

/** Tipo MIME propio para arrastrar un bloque de la paleta al lienzo. */
export const MIME_BLOQUE = "application/x-gesicom-bloque";
