import api from './api';

// Rendición con los proveedores de Gesicom (backend: routes/proveedoresLiquidaciones.js).
const base = '/proveedores-liquidaciones';

export const proveedoresLiquidacionesService = {
  datosCobro: async () => (await api.get(`${base}/datos-cobro`)).data.datos,
  guardarDatosCobro: async datos => (await api.put(`${base}/datos-cobro`, datos)).data.datos,
  listar: async ({ pagina = 1, estado, proveedor } = {}) => (await api.get(base, { params: { pagina, ...(estado ? { estado } : {}), ...(proveedor ? { proveedor } : {}) } })).data,
  // Billetera: lo que debés y te deben, por proveedor (con los que te bloquearon por no pagar a tiempo).
  billetera: async () => (await api.get(`${base}/billetera`)).data,
  // El delivery de cada proveedor, para el selector de couriers de Rendición.
  couriers: async () => (await api.get(`${base}/couriers`)).data,
  detalle: async id => (await api.get(`${base}/${id}`)).data,
  cerrar: async id => (await api.post(`${base}/${id}/cerrar`)).data,
  ajustar: async (id, datos) => (await api.post(`${base}/${id}/ajustes`, datos)).data,
  observarPedido: async (id, pedidoId, motivo) => (await api.post(`${base}/${id}/pedidos/${pedidoId}/observar`, { motivo })).data,
  subirComprobante: async (id, archivo) => {
    const form = new FormData();
    form.append('comprobante', archivo);
    return (await api.post(`${base}/${id}/comprobante`, form)).data;
  },
  confirmar: async id => (await api.post(`${base}/${id}/confirmar`)).data,
  observarPago: async (id, motivo) => (await api.post(`${base}/${id}/observar`, { motivo })).data,
  descargarComprobante: async (id, indice, nombre) => {
    const { data } = await api.get(`${base}/${id}/comprobantes/${indice}`, { responseType: 'blob' });
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url; link.download = nombre || 'comprobante'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
