/**
 * Geometría, textos y valores iniciales de los nodos del constructor.
 * Qué nodos existen y sus salidas NO se definen acá: vienen del catálogo del
 * backend (/seguimiento/constructor/opciones). Acá solo se decide cómo se ven.
 */

import { presentarDisparador } from './bloques';

export const ANCHO_NODO = 248;
export const ALTO_CUERPO = 76;
export const ALTO_SALIDA = 30;

export const NOMBRE_SALIDA = {
  siguiente: 'Siguiente', si: 'Sí', no: 'No', respondio: 'Respondió', sin_respuesta: 'Sin respuesta', error: 'Error',
};

export const TONO_GRUPO = {
  disparador: 'inicio', Mensajes: 'mensaje', Tiempo: 'tiempo', 'Lógica': 'logica', Contactos: 'contacto', Pedidos: 'pedido', Integraciones: 'integracion',
};

export const NOMBRE_UNIDAD = { minutos: 'minutos', horas: 'horas', dias: 'días' };
const singular = { minutos: 'minuto', horas: 'hora', dias: 'día' };
export const formatoTiempo = (cantidad, unidad) => {
  const n = Number(cantidad) || 0;
  return `${n} ${n === 1 ? singular[unidad] || unidad : NOMBRE_UNIDAD[unidad] || unidad}`;
};

export function salidasDe(nodo, catalogo) {
  if (nodo.tipo === 'disparador') return ['siguiente'];
  return catalogo?.acciones?.find((a) => a.tipo === nodo.tipo)?.salidas || [];
}

/** Una sola salida "siguiente" va en el costado del cuerpo; varias, en filas con nombre. */
export const salidasConFila = (salidas) => !(salidas.length === 1 && salidas[0] === 'siguiente');

export function altoNodo(nodo, catalogo) {
  const s = salidasDe(nodo, catalogo);
  return ALTO_CUERPO + (salidasConFila(s) ? s.length * ALTO_SALIDA : 0);
}

export function puntoEntrada(nodo) {
  return { x: nodo.posicion.x, y: nodo.posicion.y + ALTO_CUERPO / 2 };
}

export function puntoSalida(nodo, salida, catalogo) {
  const s = salidasDe(nodo, catalogo);
  const x = nodo.posicion.x + ANCHO_NODO;
  if (!salidasConFila(s)) return { x, y: nodo.posicion.y + ALTO_CUERPO / 2 };
  const i = Math.max(0, s.indexOf(salida));
  return { x, y: nodo.posicion.y + ALTO_CUERPO + i * ALTO_SALIDA + ALTO_SALIDA / 2 };
}

export function curva(a, b) {
  const dx = Math.max(60, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

export function idNuevo(definicion) {
  const usados = new Set(definicion.nodos.map((n) => n.id));
  let i = definicion.nodos.length;
  while (usados.has(`n${i}`)) i += 1;
  return `n${i}`;
}

export function configInicial(tipo) {
  switch (tipo) {
    case 'enviar_mensaje': return { formato: 'texto', texto: '', url: '', nombre: '', etiqueta_id: null, estado_activador: '', incluir_imagen_producto: false };
    case 'enviar_plantilla': return { plantilla: '', idioma: '', parametros: [] };
    case 'esperar': return { cantidad: 1, unidad: 'horas' };
    case 'esperar_respuesta': return { guardar_en: 'respuesta', cantidad: 24, unidad: 'horas' };
    case 'agregar_etiqueta':
    case 'quitar_etiqueta': return { etiqueta_id: null };
    case 'actualizar_campo': return { campo: '', valor: '' };
    case 'cambiar_estado_comercial':
    case 'cambiar_estado_logistico': return { estado: '' };
    case 'ejecutar_flujo': return { flujo_id: null };
    case 'webhook_saliente': return { url: '', metodo: 'POST', encabezados: [], cuerpo: '', guardar_en: '' };
    case 'condicion': return { operador: 'y', reglas: [{ campo: 'respuesta', op: 'contiene', clave: '', valor: '' }] };
    default: return {};
  }
}

export function nombreNodo(nodo, catalogo) {
  if (nodo.tipo === 'disparador') {
    if (nodo.config?.evento === 'etapa_pedido') return catalogo?.etapas?.find((e) => e.tipo === nodo.config.etapa)?.nombre || 'Etapa del pedido';
    const d = catalogo?.disparadores?.find((x) => x.evento === nodo.config?.evento);
    return d ? presentarDisparador(d).nombreCorto : 'Elegí el disparador';
  }
  // Los mensajes de un flujo de etapa tienen nombre propio (la columna del Tablero).
  if (nodo.tipo === 'enviar_mensaje' && nodo.config?.nombre) return nodo.config.nombre;
  return catalogo?.acciones?.find((a) => a.tipo === nodo.tipo)?.nombre || nodo.tipo;
}

export function grupoNodo(nodo, catalogo) {
  if (nodo.tipo === 'disparador') return 'disparador';
  return catalogo?.acciones?.find((a) => a.tipo === nodo.tipo)?.grupo || 'Lógica';
}

const recortar = (t, n = 70) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};

/** Una línea que dice qué hace el nodo con su configuración actual. */
export function resumenNodo(nodo, catalogo) {
  const c = nodo.config || {};
  const etiqueta = (id) => catalogo?.etiquetas?.find((e) => Number(e.id) === Number(id))?.nombre;
  const estado = (v) => [...(catalogo?.estados?.comercial || []), ...(catalogo?.estados?.logistica || [])].find((e) => e.valor === v)?.nombre || v;
  switch (nodo.tipo) {
    case 'disparador':
      if (c.evento === 'etapa_pedido') return c.etapa === 'PERSONALIZADO' ? 'Lo abre el operador desde el pedido' : `Etapa del pedido${c.principal ? ' · principal' : ''}`;
      if (c.evento === 'palabra_clave') return c.palabras?.length ? `${c.coincidencia === 'exacta' ? 'Es' : 'Contiene'}: ${c.palabras.join(', ')}` : 'Sin palabras todavía';
      if (['estado_comercial', 'estado_logistico'].includes(c.evento)) return c.estados?.length ? c.estados.map(estado).join(', ') : 'Cualquier estado de la etapa';
      if (c.evento === 'etiqueta_agregada') return etiqueta(c.etiqueta_id) || 'Elegí la etiqueta';
      if (c.evento === 'anuncio_meta') {
        const lista = c.anuncios?.length ? c.anuncios : (c.anuncio_id ? [{ id: c.anuncio_id }] : []);
        if (!lista.length) return 'Cualquier anuncio';
        const primero = lista[0].nombre || `Anuncio ${lista[0].id}`;
        return lista.length > 1 ? `${primero} y ${lista.length - 1} más` : primero;
      }
      if (c.evento === 'nuevo_pedido') return c.solo_pedidos ? 'Solo pedidos (no leads)' : 'Pedidos y leads';
      return catalogo?.disparadores?.find((d) => d.evento === c.evento)?.descripcion || '';
    case 'enviar_mensaje':
      if (c.formato === 'texto') {
        const prefijo = c.incluir_imagen_producto ? 'Imagen del producto · ' : '';
        return `${prefijo}${recortar(c.texto, c.incluir_imagen_producto ? 48 : 70) || 'Mensaje vacío'}`;
      }
      return `${{ imagen: 'Imagen', video: 'Video', audio: 'Audio' }[c.formato]}${c.url ? '' : ' sin archivo'}${c.texto ? ` · ${recortar(c.texto, 40)}` : ''}`;
    case 'enviar_plantilla': return c.plantilla ? `${c.plantilla} (${c.idioma || '—'})` : 'Elegí la plantilla';
    case 'esperar': return `Esperar ${formatoTiempo(c.cantidad, c.unidad)}`;
    case 'esperar_respuesta': return `Guarda en {{var.${c.guardar_en || 'respuesta'}}}${c.cantidad ? ` · hasta ${formatoTiempo(c.cantidad, c.unidad)}` : ' · sin límite'}`;
    case 'agregar_etiqueta':
    case 'quitar_etiqueta': return etiqueta(c.etiqueta_id) || 'Elegí la etiqueta';
    case 'actualizar_campo': return c.campo ? `${c.campo} = ${recortar(c.valor, 40) || '(vacío)'}` : 'Elegí el campo';
    case 'cambiar_estado_comercial':
    case 'cambiar_estado_logistico': return c.estado ? `Pasar a ${estado(c.estado)}` : 'Elegí el estado';
    case 'activar_agente_ia': return catalogo?.agentes?.find((a) => a.activo) ? `Responde ${catalogo.agentes.find((a) => a.activo).nombre} (panel de WhatsApp)` : 'La IA del panel de WhatsApp responde';
    case 'ejecutar_flujo': return catalogo?.flujos?.find((f) => Number(f.id) === Number(c.flujo_id))?.nombre || 'Elegí el flujo';
    case 'webhook_saliente': return c.url ? `${c.metodo} ${recortar(c.url.replace(/^https:\/\//, ''), 44)}` : 'Falta la URL';
    case 'condicion': return c.reglas?.length ? `${c.reglas.length} regla${c.reglas.length === 1 ? '' : 's'} · ${c.operador === 'o' ? 'alguna' : 'todas'}` : 'Sin reglas';
    case 'fin': return 'Termina la ejecución';
    default: return '';
  }
}

/** Posición libre a la derecha del nodo de origen (o al final si no hay origen). */
export function posicionNueva(definicion, origen, catalogo) {
  if (origen) {
    const hermanos = definicion.conexiones.filter((c) => c.desde === origen.id).length;
    return { x: origen.posicion.x + ANCHO_NODO + 90, y: origen.posicion.y + hermanos * (altoNodo(origen, catalogo) + 40) };
  }
  const maxX = Math.max(0, ...definicion.nodos.map((n) => n.posicion.x));
  return { x: maxX + ANCHO_NODO + 90, y: 120 };
}

export function salidaLibre(definicion, nodo, catalogo) {
  return salidasDe(nodo, catalogo).find((s) => !definicion.conexiones.some((c) => c.desde === nodo.id && c.salida === s)) || null;
}

export const ESTADOS_EJECUCION = {
  en_curso: { nombre: 'En curso', tono: 'info' },
  esperando: { nombre: 'Esperando', tono: 'info' },
  esperando_respuesta: { nombre: 'Esperando respuesta', tono: 'info' },
  completada: { nombre: 'Completada', tono: 'ok' },
  detenida: { nombre: 'Detenida', tono: 'neutro' },
  fallida: { nombre: 'Falló', tono: 'error' },
};
export const ejecucionActiva = (estado) => ['en_curso', 'esperando', 'esperando_respuesta'].includes(estado);

export function fechaCorta(valor) {
  if (!valor) return '—';
  return new Date(valor).toLocaleString('es-PY', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
