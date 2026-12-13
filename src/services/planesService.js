import API from './api';
import { compartirPorSesion } from '../utils/sesion';

/**
 * Planes y suscripciones de Gesicomm. Son endpoints PÚBLICOS: el flujo es
 * elegir plan → pagar → recién ahí registrarse, así que quien los consume
 * todavía no tiene cuenta ni token de sesión.
 */
export const planesService = {
  /** Catálogo activo, ordenado. Reemplaza al catálogo hardcodeado del front. */
  listar: () => API.get('/planes', { headers: { 'Cache-Control': 'no-cache' } }).then(r => r.data),

  /**
   * Estado de suscripción de la cuenta logueada. RequireTienda y UserLayout
   * lo piden al montar cada pantalla: comparten la misma respuesta (ver
   * compartirPorSesion en utils/sesion.js).
   */
  miEstado: () => compartirPorSesion('suscripciones/mi-estado', () => API.get('/suscripciones/mi-estado').then(({ data }) => {
    if (data?.tiene_suscripcion_activa && data.meta_prueba_hotmart) {
      void window.__gesicomMeta?.registrarPrueba?.(data.meta_prueba_hotmart).catch(() => {});
    }
    return data;
  })),

  /**
   * Arranca el pago de un plan.
   * @returns {{ payment_url, hash_pedido, suscripcion_id, referencia }}
   */
  crearCheckoutIntent: (payload) => API.post('/suscripciones/checkout-intents', payload).then(r => r.data),
  checkout: (payload) => API.post('/suscripciones/checkout', payload).then(r => r.data),

  /** Estado del cobro, para la pantalla a la que vuelve el comprador. */
  estado: (hash) => API.get(`/suscripciones/estado/${hash}`).then(r => r.data),

  /** Valida el token de alta antes de mostrar el formulario de registro. */
  validarToken: (token) => API.get(`/suscripciones/token/${token}`).then(r => r.data),
  reenviarActivacion: (token) => API.post('/suscripciones/reenviar-activacion', { token }).then(r => r.data),
  corregirCorreoActivacion: (token, email) => API.post('/suscripciones/corregir-correo', { token, email }).then(r => r.data),

  /** Configuracion del programa de afiliados para el panel admin. */
  afiliadosConfig: () => API.get('/config/payment-gateways/afiliados').then(r => r.data),
  guardarAfiliadosConfig: (payload) => API.put('/config/payment-gateways/afiliados', payload).then(r => r.data),

  /** Catalogo completo de planes para el panel admin. */
  planesAdmin: () => API.get('/config/payment-gateways/planes', { headers: { 'Cache-Control': 'no-cache' } }).then(r => r.data),
  guardarPlanesAdmin: (planes) => API.put('/config/payment-gateways/planes', { planes }).then(r => r.data),
  eliminarPlanAdmin: (codigo) => API.delete(`/config/payment-gateways/planes/${encodeURIComponent(codigo)}`).then(r => r.data),
};
