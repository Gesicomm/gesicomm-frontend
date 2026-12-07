import api from './api';

/**
 * Flujos de WhatsApp en formato de nodos (los de cada etapa del pedido y los
 * que corren solos por otro disparador).
 * Los listados viajan por POST con filtros y paginación del servidor.
 * El Tablero y el envío a mano siguen leyendo las fases por seguimiento.service.js.
 */
const base = '/seguimiento/constructor';

export const flujosConstructorService = {
  opciones: async () => (await api.get(`${base}/opciones`)).data,
  listar: async ({ buscar = '', estado = 'todos', tipo = 'todos', pagina = 1, porPagina = 20 } = {}) =>
    (await api.post(`${base}/flujos/buscar`, { buscar, estado, tipo, pagina, porPagina })).data,
  obtener: async (id) => (await api.get(`${base}/flujos/${id}`)).data,
  crear: async (payload) => (await api.post(`${base}/flujos`, payload)).data,
  actualizar: async (id, payload) => (await api.put(`${base}/flujos/${id}`, payload)).data,
  eliminar: async (id) => (await api.delete(`${base}/flujos/${id}`)).data,
  duplicar: async (id) => (await api.post(`${base}/flujos/${id}/duplicar`)).data,
  validar: async (id) => (await api.post(`${base}/flujos/${id}/validar`)).data,
  activar: async (id, activo) => (await api.post(`${base}/flujos/${id}/activo`, { activo })).data,
  tokenWebhook: async (id) => (await api.post(`${base}/flujos/${id}/webhook-token`)).data,
  ejecutar: async (id, { contacto, envioId, nombre } = {}) =>
    (await api.post(`${base}/flujos/${id}/ejecutar`, { contacto, envio_id: envioId, nombre })).data,
  /** Anuncios de la conexión de Publicidad; Meta filtra por nombre y pagina con cursor. */
  anuncios: async ({ cuentaId, buscar = '', cursor } = {}) =>
    (await api.post(`${base}/anuncios/buscar`, { cuenta_id: cuentaId, buscar, cursor })).data,
  subirArchivo: async (archivo) => {
    const form = new FormData();
    form.append('archivo', archivo);
    return (await api.post(`${base}/archivos`, form)).data;
  },
  ejecuciones: async ({ flujoId, envioId, contacto, estado, pagina = 1, porPagina = 20 } = {}) =>
    (await api.post(`${base}/ejecuciones/buscar`, {
      flujo_id: flujoId, envio_id: envioId, contacto, estado, pagina, por_pagina: porPagina,
    })).data,
  ejecucion: async (id) => (await api.get(`${base}/ejecuciones/${id}`)).data,
  detener: async (id) => (await api.post(`${base}/ejecuciones/${id}/detener`)).data,
};

/** Mensaje legible de un error del backend (incluye la lista de errores de validación). */
export function mensajeDeError(err, porDefecto = 'No se pudo completar la operación.') {
  const data = err?.response?.data;
  const lista = Array.isArray(data?.errores) ? data.errores.map((e) => (typeof e === 'string' ? e : e?.mensaje)).filter(Boolean) : [];
  return [data?.error || err?.message || porDefecto, ...lista].join('\n· ');
}
