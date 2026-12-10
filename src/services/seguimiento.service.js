import api from './api';

export const seguimientoService = {
  // Flujos de mensajes (la unidad principal: proceso + fases ordenadas)
  getFlujos: async (params = {}) => {
    const { data } = await api.get('/seguimiento/flujos', { params });
    return data;
  },
  getFlujo: async (id) => {
    const { data } = await api.get(`/seguimiento/flujos/${id}`);
    return data;
  },
  createFlujo: async (payload) => {
    const { data } = await api.post('/seguimiento/flujos', payload);
    return data;
  },
  updateFlujo: async (id, payload) => {
    const { data } = await api.put(`/seguimiento/flujos/${id}`, payload);
    return data;
  },
  deleteFlujo: async (id) => {
    const { data } = await api.delete(`/seguimiento/flujos/${id}`);
    // 204 cuando se borro de verdad; { desactivado: true } cuando tenia historial.
    return data || null;
  },

  // Flujos + lo que ya se abrio de cada fase EN ESTE pedido
  getFlujosPedido: async (envioId, params) => {
    const { data } = await api.get(`/envios/${envioId}/seguimiento/flujos`, params ? { params } : undefined);
    return data;
  },

  getImagenProducto: async (envioId, itemId) => {
    const { data } = await api.get(`/envios/${envioId}/seguimiento/imagenes/${itemId}`, { responseType: 'blob' });
    return data;
  },

  // Variables disponibles para los mensajes (fuente unica: el backend)
  getVariables: async () => {
    const { data } = await api.get('/seguimiento/variables');
    return data;
  },

  // Plantillas sueltas (legacy pre-flujos)
  getPlantillas: async (params = {}) => {
    const { data } = await api.get('/seguimiento/plantillas', { params });
    return data;
  },
  getPlantilla: async (id) => {
    const { data } = await api.get(`/seguimiento/plantillas/${id}`);
    return data;
  },
  createPlantilla: async (payload) => {
    const { data } = await api.post('/seguimiento/plantillas', payload);
    return data;
  },
  updatePlantilla: async (id, payload) => {
    const { data } = await api.put(`/seguimiento/plantillas/${id}`, payload);
    return data;
  },
  deletePlantilla: async (id) => {
    await api.delete(`/seguimiento/plantillas/${id}`);
  },

  // Etiquetas
  getEtiquetas: async (params = {}) => {
    const { data } = await api.get('/seguimiento/etiquetas', { params });
    return data;
  },
  createEtiqueta: async (payload) => {
    const { data } = await api.post('/seguimiento/etiquetas', payload);
    return data;
  },
  updateEtiqueta: async (id, payload) => {
    const { data } = await api.put(`/seguimiento/etiquetas/${id}`, payload);
    return data;
  },
  deleteEtiqueta: async (id) => {
    await api.delete(`/seguimiento/etiquetas/${id}`);
  },

  // Etiquetas del pedido
  getEtiquetasPedido: async (envioId) => {
    const { data } = await api.get(`/envios/${envioId}/seguimiento/etiquetas`);
    return data;
  },
  addEtiquetaPedido: async (envioId, etiquetaId) => {
    const { data } = await api.post(`/envios/${envioId}/seguimiento/etiquetas`, { etiqueta_id: etiquetaId });
    return data;
  },
  removeEtiquetaPedido: async (envioId, etiquetaId) => {
    await api.delete(`/envios/${envioId}/seguimiento/etiquetas/${etiquetaId}`);
  },

  // Contacto WhatsApp
  crearContacto: async (envioId, payload) => {
    const { data } = await api.post(`/envios/${envioId}/seguimiento/contactos`, payload);
    return data;
  },

  // El operador confirma que mandó el mensaje de la fase: es lo que la hace avanzar.
  completarFase: async (envioId, faseId, payload) => {
    const { data } = await api.post(`/envios/${envioId}/seguimiento/fases/${faseId}/completar`, payload);
    return data;
  },
  descompletarFase: async (envioId, faseId) => {
    await api.delete(`/envios/${envioId}/seguimiento/fases/${faseId}/completar`);
  },

  // Recordatorios
  guardarNota: async (envioId, nota) => {
      const { data } = await api.post(`/envios/${envioId}/seguimiento/nota`, { nota });
      return data;
    },
    programarRecordatorio: async (envioId, payload) => {
    const { data } = await api.post(`/envios/${envioId}/seguimiento/recordatorio`, payload);
    return data;
  },
  completarRecordatorio: async (envioId, recordatorioId) => {
    await api.patch(`/envios/${envioId}/seguimiento/recordatorio/${recordatorioId}/completar`);
  },
  cancelarRecordatorio: async (envioId, recordatorioId) => {
    await api.patch(`/envios/${envioId}/seguimiento/recordatorio/${recordatorioId}/cancelar`);
  },

  // Plantillas de WhatsApp de las fases de un flujo (envío automático)
  getPlantillasWhatsappFlujo: async (flujoId) => {
    const { data } = await api.get(`/seguimiento/flujos/${flujoId}/whatsapp`);
    return data;
  },

  // Número de WhatsApp por el que salen los flujos (coexistencia o API)
  getWhatsapp: async () => {
    const { data } = await api.get('/seguimiento/whatsapp');
    return data;
  },
  prepararWhatsapp: async (modo) => {
    const { data } = await api.post('/seguimiento/whatsapp/preparar', { modo });
    return data;
  },
  conectarWhatsapp: async (payload) => {
    const { data } = await api.post('/seguimiento/whatsapp/conectar', payload);
    return data;
  },
  pedirHistorialWhatsapp: async () => {
    const { data } = await api.post('/seguimiento/whatsapp/historial');
    return data;
  },
  desconectarWhatsapp: async () => {
    const { data } = await api.delete('/seguimiento/whatsapp');
    return data;
  },

  // Página de Facebook e Instagram de Venta por WhatsApp (misma conexión que Marca Personal)
  getCanales: async () => {
    const { data } = await api.get('/seguimiento/whatsapp/canales');
    return data;
  },
  prepararCanales: async (payload = {}) => {
    const { data } = await api.post('/seguimiento/whatsapp/canales/preparar', payload);
    return data;
  },
  conectarCanales: async (payload) => {
    const { data } = await api.post('/seguimiento/whatsapp/canales/conectar', payload);
    return data;
  },
  desconectarCanales: async () => {
    const { data } = await api.delete('/seguimiento/whatsapp/canales');
    return data;
  },

  // Configuración
  getConfiguracion: async () => {
    const { data } = await api.get('/seguimiento/configuracion');
    return data;
  },
  updateConfiguracion: async (payload) => {
    const { data } = await api.put('/seguimiento/configuracion', payload);
    return data;
  },

  // Timeline
  getTimeline: async (envioId) => {
    const { data } = await api.get(`/envios/${envioId}/seguimiento/historial`);
    return data;
  }
};
