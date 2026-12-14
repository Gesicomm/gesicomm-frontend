import api from './api';

// Pago anticipado a los proveedores de Gesicom (backend: routes/proveedoresPagos.js).
const base = '/proveedores-pagos';

export const proveedoresPagosService = {
  pendientes: async () => (await api.get(base)).data,
  pagar: async ({ proveedor_id, pedidos, archivo }) => {
    const form = new FormData();
    form.append('proveedor_id', String(proveedor_id));
    form.append('pedidos', pedidos.join(','));
    form.append('comprobante', archivo);
    return (await api.post(base, form)).data;
  },
  reenviar: async (id, archivo) => {
    const form = new FormData();
    form.append('comprobante', archivo);
    return (await api.post(`${base}/${id}/comprobante`, form)).data;
  },
  descargarComprobante: async (id) => {
    const { data, headers } = await api.get(`${base}/${id}/comprobante`, { responseType: 'blob' });
    const nombre = /filename="?([^";]+)"?/.exec(headers?.['content-disposition'] || '')?.[1] || 'comprobante';
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url; link.download = nombre; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
