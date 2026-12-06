import axios from 'axios';
import { invalidarCacheSesion, irALoginPorSesionPerdida, renovarSesion } from '../utils/sesion';
import { apiBaseURL } from '../utils/apiBase';

const apiURL = apiBaseURL();

const API = axios.create({
  baseURL: apiURL,
  withCredentials: true,
});

// El backend guarda las imágenes con ruta relativa (ej: "/uploads/foto.jpg"),
// servida en la raíz del backend (server.js: app.use('/uploads', ...)), NO
// bajo /api. Si se usa esa ruta tal cual en un <img src>, el navegador la
// resuelve contra el origen del FRONTEND (Vite, otro puerto) en vez del
// backend, y la imagen sale rota. Este helper antepone el origen correcto.
const backendOrigin = apiURL.replace(/\/api$/, '');
export function getMediaUrl(url) {
  if (!url) return url;
  if (typeof url !== 'string') {
    url = url.url || url.ruta || url.path || url.src || '';
    if (!url || typeof url !== 'string') return '';
  }
  if (/^https?:\/\//.test(url) || url.startsWith('blob:') || url.startsWith('data:')) return url;
  return backendOrigin + url;
}

// ─────────────────────────────────────────────────────────────────────────
// Interceptor para manejo global de errores (especialmente 401)
//
// Flujo: 401 → renovar el access token con el refresh token (una sola vez,
// compartida entre todas las peticiones en vuelo — ver utils/sesion.js) →
// reintentar. Si la renovación falla, la sesión está realmente vencida: se
// va al login con el aviso, nunca se deja al usuario mirando un spinner.
// ─────────────────────────────────────────────────────────────────────────
// Consultas que viajan como POST solo porque sus filtros no entran en una
// URL: listados, buscadores y analítica. No escriben nada, así que no tienen
// por qué tirar la sesión compartida — cuando lo hacían, abrir el dashboard
// o el catálogo obligaba a volver a preguntar /auth/me y mi-estado al pedo.
// Esta lista es a propósito corta y explícita: ante la duda, no se agrega.
const LECTURAS_POR_POST = [
  /\/envios\/(?:metricas-dashboard|conteo-por-estado|conteo-por-abastecimiento)$/,
  /\/mis-landings\/[^/]+\/estadisticas-rango$/,
  /\/vitrina\/(?:catalogo-paginado|precios\/buscar)$/,
  /\/depositos\/listado$/,
  /\/mi-tienda\/fulfillment\/depositos$/,
  /\/publico\/admin\/prospectos-registro\/(?:buscar|exportar)$/,
  /\/seguimiento\/constructor\/(?:flujos|ejecuciones)\/buscar$/,
];
const esLecturaPorPost = (url) => !!url && LECTURAS_POR_POST.some((r) => r.test(String(url).split('?')[0]));

API.interceptors.response.use(
  (response) => {
    // Una escritura puede cambiar lo que dicen /auth/me o mi-estado (tienda
    // activa, plan): la respuesta compartida deja de valer. Ver utils/sesion.js.
    const metodo = (response.config?.method || 'get').toLowerCase();
    if (metodo !== 'get' && !esLecturaPorPost(response.config?.url)) invalidarCacheSesion();
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 403 && error.response?.data?.codigo === 'RUTA_NO_INCLUIDA') {
      invalidarCacheSesion();
      window.dispatchEvent(new Event('plan-acceso-actualizado'));
    }

    // Sin config no hay nada que reintentar (error de red antes de salir,
    // request cancelada). Antes esto reventaba al leer originalRequest.url.
    if (!originalRequest?.url) return Promise.reject(error);

    // Ignorar requests de login/refresh/me para evitar loops
    if (originalRequest.url.includes('/auth/login') ||
        originalRequest.url.includes('/auth/refresh') ||
        originalRequest.url.includes('/auth/me')) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      const renovado = await renovarSesion();
      if (renovado) return API(originalRequest);

      // Refresh token vencido o inexistente: sesión terminada de verdad.
      irALoginPorSesionPerdida();
      return Promise.reject(error);
    }

    // Un 401 en el reintento significa que ni con el token nuevo alcanza
    // (cookie de otra sesión, permisos revocados): tampoco hay que dejar a la
    // pantalla esperando.
    if (error.response?.status === 401 && originalRequest._retry) {
      irALoginPorSesionPerdida();
    }

    return Promise.reject(error);
  }
);

export default API;
