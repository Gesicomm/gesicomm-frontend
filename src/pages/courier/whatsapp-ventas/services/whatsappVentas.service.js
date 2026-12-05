import api from '../../../../services/api';

/**
 * Cliente HTTP de Venta por WhatsApp. Cada lectura acepta `signal` para que
 * los hooks cancelen las solicitudes viejas (búsqueda que cambió, chat que
 * se cerró). Las reglas de negocio viven en el backend: acá solo hay transporte.
 */
const BASE = '/seguimiento/whatsapp';
const post = async (ruta, body, config) => (await api.post(`${BASE}${ruta}`, body, config)).data;
const get = async (ruta, config) => (await api.get(`${BASE}${ruta}`, config)).data;

export const whatsappVentasService = {
  estadoConexion: (config) => get('', config),
  buscarConversaciones: (body, { signal } = {}) => post('/conversaciones/search', body, { signal }),
  mensajes: (body, { signal } = {}) => post('/mensajes', body, { signal }),
  marcarLeida: (id) => post(`/conversaciones/${id}/leida`, {}),
  reemplazarEtiquetas: async (id, etiquetas) => (await api.put(`${BASE}/conversaciones/${id}/etiquetas`, { etiquetas })).data,
  etiquetasMasivas: (body) => post('/etiquetas/masivo', body),
  contactoResumen: (contacto, { signal } = {}) => get(`/contactos/${contacto}/resumen`, { signal }),
  buscarClientes: (busqueda, { signal } = {}) => post('/contactos/buscar', { busqueda }, { signal }),
  sincronizarEventos: (desde) => post('/eventos/sincronizar', { desde }),
  enviar: (body) => post('/enviar', body),
  /** Archivo + datos en multipart; `alProgreso` recibe 0–100 mientras sube. */
  enviarArchivo: ({ archivo, nombre, para, solicitud, texto }, { alProgreso, signal } = {}) => {
    const datos = new FormData();
    datos.append('para', para);
    datos.append('solicitud', solicitud);
    if (texto) datos.append('texto', texto);
    datos.append('archivo', archivo, nombre || archivo.name || 'archivo');
    return post('/archivos', datos, { signal, onUploadProgress: (e) => e.total && alProgreso?.(Math.round((e.loaded / e.total) * 100)) });
  },
  crearDifusion: (body) => post('/difusiones', body),
  listarDifusiones: () => get('/difusiones'),
  verDifusion: (id) => get(`/difusiones/${id}`),
  cancelarDifusion: (id) => post(`/difusiones/${id}/cancelar`, {}),
  mediaUrl: (mensajeId) => `${api.defaults.baseURL}${BASE}/mensajes/${mensajeId}/media`,
  // Catálogos que ya existen en Gesicom (se reutilizan, no se duplican).
  flujos: async () => (await api.get('/seguimiento/flujos', { params: { activo: true } })).data,
  plantillas: async () => (await api.get('/seguimiento/plantillas', { params: { activo: true } })).data,
  crearPlantilla: async (payload) => (await api.post('/seguimiento/plantillas', payload)).data,
  editarPlantilla: async (id, payload) => (await api.put(`/seguimiento/plantillas/${id}`, payload)).data,
  eliminarPlantilla: async (id) => (await api.delete(`/seguimiento/plantillas/${id}`)).data,
  etiquetas: async () => (await api.get('/seguimiento/etiquetas')).data,
  buscarProductos: async (texto, { signal } = {}) => (await api.post('/productos/buscar', { texto: texto || undefined, mios_solamente: true, activo: true, page: 1, limit: 20 }, { signal })).data,
};

export const errorDe = (e) => e?.response?.data?.error || e?.response?.data?.message || e?.message || 'No se pudo completar la operación.';
export const esCancelacion = (e) => e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED';
