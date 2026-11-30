import { api } from '../utils/api';

const BASE = '/api/integraciones/canales';

export const canalesIntegracionService = {
  previsualizarRga: (credenciales) => api.post(`${BASE}/catalogo/rga/previsualizar`, credenciales),
  importarPaginaRga: (payload) => api.post(`${BASE}/catalogo/rga/importar`, payload),
  listar: (filtros = {}) => api.post(`${BASE}/list`, filtros),
  crear: (payload) => api.post(BASE, payload),
  actualizar: (id, payload) => api.put(`${BASE}/${id}`, payload),
  probarRecepcion: (id, payload = {}) => api.post(`${BASE}/${id}/probar`, payload),

  listarCredenciales: (canalId) => api.post(`${BASE}/${canalId}/credenciales/list`, {}),
  generarCredencial: (canalId, payload) => api.post(`${BASE}/${canalId}/credenciales`, payload),
  rotarCredencial: (canalId, credId, payload = {}) => api.post(`${BASE}/${canalId}/credenciales/${credId}/rotar`, payload),
  revocarCredencial: (canalId, credId) => api.delete(`${BASE}/${canalId}/credenciales/${credId}`),

  listarProductos: (canalId, filtros = {}) => api.post(`${BASE}/${canalId}/productos/list`, filtros),
  buscarCatalogo: (canalId, q = '') => api.post(`${BASE}/${canalId}/productos/catalogo-buscar`, { q }),
  vincularProducto: (canalId, payload) => api.post(`${BASE}/${canalId}/productos/vincular`, payload),
  crearBorrador: (canalId, payload) => api.post(`${BASE}/${canalId}/productos/crear-borrador`, payload),
  autovincular: (canalId) => api.post(`${BASE}/${canalId}/productos/autovincular`, {}),

  listarPedidos: (canalId, filtros = {}) => api.post(`${BASE}/${canalId}/pedidos/list`, filtros),
  listarEventos: (canalId, filtros = {}) => api.post(`${BASE}/${canalId}/eventos/list`, filtros),

  listarWebhooks: (canalId) => api.post(`${BASE}/${canalId}/webhooks/list`, {}),
  crearWebhook: (canalId, payload) => api.post(`${BASE}/${canalId}/webhooks`, payload),
  actualizarWebhook: (canalId, subId, payload) => api.put(`${BASE}/${canalId}/webhooks/${subId}`, payload),
  eliminarWebhook: (canalId, subId) => api.delete(`${BASE}/${canalId}/webhooks/${subId}`),
  probarWebhook: (canalId, subId) => api.post(`${BASE}/${canalId}/webhooks/${subId}/probar`, {}),
  listarEntregasWebhook: (canalId, filtros = {}) => api.post(`${BASE}/${canalId}/webhooks/entregas/list`, filtros),
  reintentarEntregaWebhook: (canalId, entregaId) => api.post(`${BASE}/${canalId}/webhooks/entregas/${entregaId}/reintentar`, {}),

  generarSecretoEntrante: (canalId) => api.post(`${BASE}/${canalId}/webhook-entrante/secreto`, {}),
  guardarMapeoEntrante: (canalId, field_mapping) => api.put(`${BASE}/${canalId}/webhook-entrante/mapeo`, { field_mapping }),
  listarInboxEntrante: (canalId, filtros = {}) => api.post(`${BASE}/${canalId}/webhook-entrante/inbox/list`, filtros),
  reprocesarInboxEntrante: (canalId, inboxId) => api.post(`${BASE}/${canalId}/webhook-entrante/inbox/${inboxId}/reprocesar`, {}),
};
