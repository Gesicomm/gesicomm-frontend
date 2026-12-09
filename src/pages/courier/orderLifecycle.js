export const CUSTOM_FLOW_TYPE = "PERSONALIZADO";

// Las etapas automáticas del seguimiento por WhatsApp. A cuál entra un pedido
// lo decide su estado (ver flujosBase.js en el backend), no una persona.
// "Otros flujos" queda para usos manuales que no dependen del ciclo del pedido.
export const FLOW_TYPES = {
  CONFIRMACION_PEDIDO_WEB: {
    label: "Confirmación de pedido web",
    stage: "comercial",
    hint: "Pedidos por confirmar que entraron por la tienda o una landing. Entran solos apenas se crean.",
  },
  VENTA_WHATSAPP: {
    label: "Venta por WhatsApp",
    stage: "comercial",
    hint: "Pedidos por confirmar que entraron por WhatsApp. Entran solos apenas se crean.",
  },
  CONSULTA_GENERAL_WHATSAPP: {
    label: "Consulta general por WhatsApp",
    stage: "comercial",
    hint: "Leads sin productos elegidos. Al elegir productos pasan al seguimiento del producto, conservando su historial.",
  },
  SEGUIMIENTO_PRODUCTO_WHATSAPP: {
    label: "Seguimiento de producto por WhatsApp",
    stage: "comercial",
    hint: "Leads con productos de interés. Presenta descripción y beneficios del catálogo; recién se crea el pedido al confirmar la compra.",
  },
  SEGUIMIENTO_ENVIO: {
    label: "Seguimiento de envío",
    stage: "seguimiento_envio",
    hint: "El pedido entra apenas se confirma (Pendiente de preparación) y habilita un mensaje en cada cambio de estado logístico: Confirmado, Preparado, Despachado y Reprogramado.",
  },
  ESCALAMIENTO_VENTAS: {
    label: "Escalamiento de ventas",
    stage: "recompra",
    hint: "Pedidos entregados. Entran solos al marcar Entregado para confirmar la recepción, consultar cómo le fue al cliente e invitar a una nueva compra.",
  },
  RECUPERACION_CLIENTES: {
    label: "Recuperación de clientes",
    stage: "recuperacion",
    hint: "Pedidos devueltos o perdidos. Entran solos al registrar la incidencia para atender al cliente y recuperar la relación.",
  },
  [CUSTOM_FLOW_TYPE]: {
    label: "Otros flujos",
    stage: "manual",
    hint: "Flujos manuales para casos propios de tu operación. Aparecen en el panel del pedido, pero no cambian de etapa automáticamente.",
  },
};

// No hay una etapa "Todos": un pedido se mira siempre dentro de la etapa en
// la que está.
export const STAGE_FILTERS = [
  { id: "comercial", label: "Proceso de confirmación" },
  { id: "seguimiento_envio", label: "Seguimiento de envío" },
  { id: "logistica", label: "Logística" },
  { id: "recompra", label: "Recompra" },
  { id: "recuperacion", label: "Recuperación" },
];

export const STAGE_LABELS = { comercial: "Proceso de confirmación", seguimiento_envio: "Seguimiento de envío", logistica: "Logística", recompra: "Recompra", recuperacion: "Recuperación" };

// Al confirmar, el pedido queda pendiente de preparación en Gestión Logística
// y entra al seguimiento de envío comercial para avisar en cada cambio de estado.
// Las dos bandejas comparten el estado operativo; Comercial gestiona mensajes.
// Al entregar, termina el seguimiento de envío y empieza Recompra.
export const COMMERCIAL_STATUSES = ["Pendiente", "EnSeguimiento", "Cancelado"];
export const SHIPPING_FOLLOWUP_STATUSES = ["Confirmado", "Preparado", "Despachado", "Reprogramado"];
export const RAHA_STATUS_META = {
  pendiente_confirmacion: { label: 'Confirmado', tone: 'success' },
  cargado: { label: 'Preparado', tone: 'info' },
  en_camino: { label: 'Despachado', tone: 'info' },
  entregado: { label: 'Entregado', tone: 'success' },
  devuelto: { label: 'Devuelto', tone: 'danger' },
};

/**
 * Estados logísticos de Móvil Express, con el nombre que ve el comercio.
 * `in_base` y `in_route` son momentos distintos del mismo tramo, así que
 * se nombran distinto aunque el pedido local esté Despachado en los dos.
 */
export const MOVIL_EXPRESS_STATUS_META = {
  pending: { label: 'Esperando retiro', tone: 'neutral' },
  picked_up: { label: 'Retirado', tone: 'info' },
  in_base: { label: 'En base', tone: 'info' },
  in_route: { label: 'En ruta', tone: 'info' },
  delivered: { label: 'Entregado', tone: 'success' },
  absent: { label: 'Cliente ausente', tone: 'warning' },
  rejected: { label: 'Rechazado por el cliente', tone: 'warning' },
  postponed: { label: 'Postergado', tone: 'warning' },
  returning: { label: 'En devolución', tone: 'warning' },
  returned: { label: 'Devuelto', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'danger' },
};

/** Qué mostrarle al comercio sobre el envío de Móvil Express, o null si no es de ellos. */
export function estadoMovilExpress(envio) {
  const logistica = envio?.movil_express;
  if (!logistica?.gestionado) return null;
  const meta = MOVIL_EXPRESS_STATUS_META[logistica.status] || MOVIL_EXPRESS_STATUS_META.pending;
  return {
    ...meta,
    guia: logistica.guide || null,
    trackingUrl: logistica.tracking_url || null,
    // Sin costo informado se muestra nada, no un cero: `Number(null)` es 0
    // y eso sería un costo de envío inventado.
    costo: logistica.service_fee === null || logistica.service_fee === undefined || logistica.service_fee === ''
      || !Number.isFinite(Number(logistica.service_fee))
      ? null
      : Number(logistica.service_fee),
    status: logistica.status || 'pending',
    statusAt: logistica.status_at || logistica.updated_at || null,
    // Sin guía todavía: el pedido se mandó y están procesándolo.
    procesando: !logistica.guide && ['enviado', 'incierto'].includes(logistica.estado_envio),
    aviso: logistica.reason || logistica.error || null,
    enRevision: logistica.estado_envio === 'revision',
  };
}

export function estadoParaSeguimiento(envio) {
  if (["Cancelado", "Perdido", "Devuelto", "Entregado"].includes(envio?.estado)) return envio.estado;
  if (envio?.estado_seguimiento) return envio.estado_seguimiento;
  if (!envio?.raha_logistica?.gestionado) return envio?.estado;
  return ({ pendiente_confirmacion: "Confirmado", cargado: "Preparado", en_camino: "Despachado", entregado: "Entregado", devuelto: "Devuelto" })[envio.raha_logistica.status || "pendiente_confirmacion"] || envio?.estado;
}

export function esRahaConfirmado(envio) {
  return estadoParaSeguimiento(envio) === 'Confirmado' && Boolean(envio?.raha_logistica?.gestionado)
    && (!envio.raha_logistica.status || envio.raha_logistica.status === 'pendiente_confirmacion');
}

export function puedeEnviarSeguimiento(envio) {
  return SHIPPING_FOLLOWUP_STATUSES.includes(estadoParaSeguimiento(envio));
}
export const LOGISTIC_STATUSES = ["Confirmado", "Preparado", "Despachado", "Reprogramado", "Entregado", "Devuelto", "Perdido"];
export const RECOMPRA_STATUSES = ["Entregado"];
export const RECOVERY_STATUSES = ["Devuelto", "Perdido"];

const ORDEN_ESTADO_ENVIO = { Confirmado: 1, Preparado: 2, Despachado: 3, Reprogramado: 4 };

/** Compatibilidad con los avisos base anteriores al estado activador. */
export function estadoActivadorEnvio(fase) {
  const configurado = fase?.estado_activador || fase?.transicion_estado_hasta
    || (fase?.accion_operativa === "PREPARAR_PEDIDO" ? "Preparado"
      : ["DESPACHAR_PEDIDO", "AVISO_EN_CAMINO"].includes(fase?.accion_operativa) ? "Despachado" : null);
  if (configurado) return configurado;
  const nombre = String(fase?.nombre || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/confirm/.test(nombre)) return "Confirmado";
  if (/prepar/.test(nombre)) return "Preparado";
  if (/reprogram/.test(nombre)) return "Reprogramado";
  if (/despach|camino/.test(nombre)) return "Despachado";
  return null;
}

export function fasesDeSeguimientoParaPedido(flujo, envio) {
  if (flujo?.tipo !== "SEGUIMIENTO_ENVIO") return flujo?.fases || [];
  const estado = estadoParaSeguimiento(envio);
  const ordenActual = ORDEN_ESTADO_ENVIO[estado] || 0;
  return (flujo.fases || []).map((fase) => {
    const activador = estadoActivadorEnvio(fase);
    const ordenFase = ORDEN_ESTADO_ENVIO[activador] || 0;
    const superada = fase.superada || (ordenFase > 0 && ordenActual > ordenFase);
    const coincide = !activador || activador === estado;
    return { ...fase, estado_activador: activador, superada,
      disponible: fase.disponible !== false && puedeEnviarSeguimiento(envio) && coincide };
  });
}

// Nombre que se muestra para el estado Confirmado ahora que vive en
// Logística — "Confirmado" sigue siendo el valor real en Envio.estado (no
// se tocó la base ni envioController), esto es solo de presentación.
export const ESTADO_DISPLAY_LABEL = { Confirmado: "Pendiente de preparación" };

/** La etapa a la que pertenece el estado del pedido (un confirmado o entregado se ve del lado logístico; un entregado además en Recompra). */
export function etapaDePedido(envio) {
  return LOGISTIC_STATUSES.includes(envio?.estado) ? "logistica" : "comercial";
}

const TONO_POR_ESTADO = {
  Cancelado: "danger",
  Confirmado: "success",
  Despachado: "info",
  Reprogramado: "info",
  Devuelto: "neutral",
  Perdido: "danger",
  Entregado: "success",
};

// En Recompra el pedido ya está entregado: su estado es cómo viene el
// escalamiento de ventas (lo calcula el backend en `seguimiento`).
function estadoDeContacto(envio, etapa) {
  const seg = envio?.seguimiento;
  if (seg && !seg.terminado) return { etapa, id: `${etapa}_en_seguimiento`, label: "En seguimiento", tone: "info" };
  if (seg?.terminado) return { etapa, id: `${etapa}_completa`, label: "Seguimiento completo", tone: "success" };
  return { etapa, id: `${etapa}_sin_seguimiento`, label: "Sin seguimiento", tone: "neutral" };
}

/**
 * El estado del pedido en la etapa que se está mirando: el comercial
 * (Pendiente / Confirmado / Cancelado), el logístico o el de recompra.
 */
export function estadoDePedido(envio, etapaVista) {
  if (["recompra", "recuperacion"].includes(etapaVista)) return estadoDeContacto(envio, etapaVista);
  const estado = envio?.raha_logistica?.gestionado ? estadoParaSeguimiento(envio) : envio?.estado;
  const etapa = etapaDePedido({ ...envio, estado });
  if (esRahaConfirmado(envio)) return { etapa, id: 'Confirmado', label: etapaVista === 'logistica' ? ESTADO_DISPLAY_LABEL.Confirmado : 'Confirmado', tone: 'success' };
  if (etapa === "comercial" && estado !== "Cancelado") {
    return { etapa, id: "Pendiente", label: "Pendiente", tone: "warning" };
  }
  return { etapa, id: estado, label: ESTADO_DISPLAY_LABEL[estado] || estado, tone: TONO_POR_ESTADO[estado] || "neutral" };
}

const esEstado = (...ids) => (e) => ids.includes(estadoDePedido(e).id);

const LANES = {
  pendientes: { id: "pendiente", label: "Pendientes", columnBar: "bg-amber-400", match: esEstado("Pendiente") },
  cancelados: { id: "cancelado", label: "Cancelados", columnBar: "bg-red-400", match: esEstado("Cancelado") },
  confirmados: { id: "confirmado", label: "Pendientes de preparación", columnBar: "bg-teal-400", match: esEstado("Confirmado") },
  preparados: { id: "Preparado", label: "Preparados", columnBar: "bg-purple-400", estado: "Preparado", match: esEstado("Preparado") },
  // Un reprogramado sigue en la calle: va en la misma columna que los despachados.
  despachados: { id: "Despachado", label: "Despachados", columnBar: "bg-blue-400", estado: "Despachado", match: esEstado("Despachado", "Reprogramado") },
  entregados: { id: "Entregado", label: "Entregados", columnBar: "bg-emerald-400", estado: "Entregado", match: esEstado("Entregado") },
  devueltos: { id: "Devuelto", label: "Devueltos", columnBar: "bg-stone-400", estado: "Devuelto", match: esEstado("Devuelto") },
  perdidos: { id: "Perdido", label: "Perdidos", columnBar: "bg-stone-400", estado: "Perdido", match: esEstado("Perdido") },
};

export const KANBAN_CONTEXTS = {
  // Los pendientes se reparten por el paso del flujo de mensajes en el que
  // están (seguimiento.fase_posicion): "Pendientes" en una sola columna no
  // decía qué hacer con cada pedido. Solo agrupan: no cambian el estado.
  comercial: {
    label: "Comercial",
    lanes: [
      { id: "paso_1", label: "Paso 1", columnBar: "bg-amber-400", operational: true,
        match: (e) => LANES.pendientes.match(e) && Number(e?.seguimiento?.fase_posicion) === 1 && !e?.seguimiento?.terminado },
      { id: "paso_2", label: "Paso 2", columnBar: "bg-amber-400", operational: true,
        match: (e) => LANES.pendientes.match(e) && Number(e?.seguimiento?.fase_posicion) === 2 && !e?.seguimiento?.terminado },
      { id: "paso_3", label: "Paso 3 o más", columnBar: "bg-amber-400", operational: true,
        match: (e) => LANES.pendientes.match(e) && Number(e?.seguimiento?.fase_posicion) >= 3 && !e?.seguimiento?.terminado },
      { id: "sin_mensajes", label: "Sin mensajes por enviar", columnBar: "bg-stone-400", operational: true,
        match: (e) => LANES.pendientes.match(e) && (!(Number(e?.seguimiento?.fase_posicion) >= 1) || Boolean(e?.seguimiento?.terminado)) },
      LANES.cancelados,
    ],
  },
  seguimiento_envio: {
    label: "Seguimiento de envío",
    lanes: [
      { id: 'Confirmado', label: 'Confirmados', columnBar: 'bg-emerald-400', operational: true, match: (envio) => estadoParaSeguimiento(envio) === 'Confirmado' },
      ...[LANES.preparados, LANES.despachados].map((lane) => ({ ...lane, operational: true,
        match: (envio) => lane.match({ ...envio, estado: estadoParaSeguimiento(envio) }) })),
    ],
  },
  logistica: {
    label: "Logística",
    lanes: [LANES.confirmados, LANES.preparados, LANES.despachados, LANES.entregados, LANES.devueltos, LANES.perdidos],
  },
  // En recompra el pedido ya está entregado: lo que cambia es si todavía
  // tiene mensajes de escalamiento de ventas por enviar.
  recompra: {
    label: "Recompra",
    lanes: [
      { id: "recompra_pendiente", label: "Con mensajes por enviar", columnBar: "bg-blue-300", operational: true, match: (e) => Boolean(e?.seguimiento?.fase_id) },
      { id: "recompra_sin_mensajes", label: "Sin mensajes por enviar", columnBar: "bg-emerald-400", operational: true, match: (e) => !e?.seguimiento?.fase_id },
    ],
  },
  recuperacion: {
    label: "Recuperación",
    lanes: [
      { id: "recuperacion_pendiente", label: "Con mensajes por enviar", columnBar: "bg-amber-400", operational: true, match: (e) => Boolean(e?.seguimiento?.fase_id) },
      { id: "recuperacion_completa", label: "Sin mensajes por enviar", columnBar: "bg-emerald-400", operational: true, match: (e) => !e?.seguimiento?.fase_id },
    ],
  },
};

export function esPagoAnticipado(envio) {
  return envio?.pago_anticipado === true || envio?.pago_anticipado === 1 || String(envio?.pago_anticipado).toLowerCase() === "true";
}

export function paymentLine(envio) {
  if (esPagoAnticipado(envio)) {
    return `Pago anticipado${envio?.metodo_pago ? ` · ${envio.metodo_pago}` : ""}`;
  }
  return "Contra entrega";
}
