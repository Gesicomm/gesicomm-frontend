/**
 * Estado de la lista de conversaciones (reductor puro, sin React).
 *
 * - `items` por id + `ids` ordenados como el backend: ultima_actividad DESC, id DESC.
 * - Una conversación solo se reemplaza por una versión mayor: eventos
 *   repetidos o desordenados no pisan datos nuevos.
 * - Una página puede traer una conversación que ya llegó por tiempo real
 *   (cambió de posición mientras se paginaba): se deduplica por id.
 * - Con filtros activos, una conversación nueva que llega por tiempo real no
 *   se inserta (el backend es quien decide si cumple los filtros); se cuenta
 *   como actividad nueva para ofrecer recargar.
 */
export const estadoInicial = {
  items: {}, ids: [], cursor: null, hayMas: false, cargando: false, cargandoMas: false, error: '', aviso: null, actividadFueraDeFiltro: 0,
};

const mayorVersion = (a, b) => BigInt(a?.version ?? -1) > BigInt(b?.version ?? -1);

function comparar(a, b) {
  const ta = Date.parse(a.ultima_actividad) || 0;
  const tb = Date.parse(b.ultima_actividad) || 0;
  if (ta !== tb) return tb - ta;
  return BigInt(b.id) > BigInt(a.id) ? 1 : BigInt(b.id) < BigInt(a.id) ? -1 : 0;
}

function ubicar(ids, items, id) {
  const sin = ids.filter((x) => x !== id);
  const c = items[id];
  let i = 0;
  while (i < sin.length && comparar(items[sin[i]], c) <= 0) i += 1;
  sin.splice(i, 0, id);
  return sin;
}

/** Aplica una conversación (de una página o de un evento). */
function aplicar(estado, conv, { insertarNueva }) {
  const actual = estado.items[conv.id];
  if (actual && !mayorVersion(conv, actual)) return estado;
  if (!actual && !insertarNueva) return { ...estado, actividadFueraDeFiltro: estado.actividadFueraDeFiltro + 1 };
  // Datos que solo trae el listado (resumen de pedidos) se conservan.
  const items = { ...estado.items, [conv.id]: { ...actual, ...conv, pedidos: conv.pedidos ?? actual?.pedidos } };
  return { ...estado, items, ids: ubicar(estado.ids, items, conv.id) };
}

export function reducir(estado, accion) {
  switch (accion.tipo) {
    case 'cargar_inicio': return { ...estadoInicial, cargando: true };
    case 'cargar_mas_inicio': return { ...estado, cargandoMas: true, error: '' };
    case 'pagina': {
      let e = accion.primera ? { ...estadoInicial } : estado;
      for (const conv of accion.items) e = aplicar(e, conv, { insertarNueva: true });
      return { ...e, cursor: accion.cursor, hayMas: accion.hayMas, cargando: false, cargandoMas: false, error: '', aviso: accion.aviso ?? e.aviso };
    }
    case 'error': return { ...estado, cargando: false, cargandoMas: false, error: accion.error };
    case 'conversacion': return aplicar(estado, accion.conversacion, { insertarNueva: !accion.conFiltros });
    case 'pedidos': {
      const actual = estado.items[accion.id];
      if (!actual) return estado;
      return { ...estado, items: { ...estado.items, [accion.id]: { ...actual, pedidos: accion.pedidos } } };
    }
    default: return estado;
  }
}

/** Conversaciones incluidas en un evento del contrato v1. */
export function conversacionesDeEvento(evento) {
  const d = evento?.datos || {};
  if (Array.isArray(d.conversaciones)) return d.conversaciones;
  return d.conversacion ? [d.conversacion] : [];
}
