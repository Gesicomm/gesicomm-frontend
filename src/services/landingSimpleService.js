import API from './api';
import { compactarItemsLanding } from '../lib/landingItems';

// Servicio de "Landing simple" — 3 templates rígidos (Fitness/Beauty/Tech).
// Mismo estilo que landingService.js, pero apuntando al módulo nuevo:
// el comercio solo edita contenido, nunca estructura (ver backend
// landingSimple.service.js).
export const landingSimpleService = {
  listarTemplates: () => API.get('/landing-templates', { params: { kind: 'rigido' } }).then(r => r.data),

  listar: () => API.get('/mis-landings-simples').then(r => r.data),
  listarPaymentLogos: () => API.get('/mis-landings-simples/payment-logos').then(r => r.data),
  crear: (templateId, colores = null, items = []) => API.post('/mis-landings-simples', { template_id: templateId, items: compactarItemsLanding(items), ...(colores ? { colores } : {}) }).then(r => r.data),
  // `venta` es lo que se armó en el panel de ofertas del wizard (qué
  // ofertas se muestran, combos, recomendados, tipo de venta): viaja junto
  // con el prompt para que la primera generación ya traiga esos bloques.
  crearDesdeIA: (prompt, items = [], venta = null, base = null) =>
    API.post('/mis-landings-simples/ai-draft', { prompt, items, venta, base }).then(r => r.data),
  // Vuelve a generar el HTML/CSS de una landing YA CREADA con un prompt
  // nuevo — misma fila, mismo id, mismos productos (los de "Configurar
  // venta"). A diferencia de crearDesdeIA, no crea otra landing.
  // target: 'inicio' | 'producto' (ficha general) | 'producto_especifico' | 'categoria' | 'checkout'
  // (ficha propia — requiere contentId, el content_id público del producto).
  regenerarConIA: (id, prompt, target = 'inicio', contentId = null) =>
    API.post(`/mis-landings-simples/${id}/ai-regenerar`, { prompt, target, contentId }).then(r => r.data),
  // Reemplaza el order bump y los paquetes de las fichas por el bloque
  // canónico de Gesicomm (foto, precio anterior, ahorro, estados). Las
  // landings nuevas ya salen así; esto repara las anteriores sin regenerar
  // con IA, que tardaría minutos y cambiaría el diseño.
  actualizarBloquesVenta: (id) =>
    API.post(`/mis-landings-simples/${id}/bloques-venta`).then(r => r.data),
  crearDesdeOnboarding: (templateSlug, items) =>
    API.post('/mis-landings-simples/onboarding', { template_slug: templateSlug, items: compactarItemsLanding(items) }).then(r => r.data),
  // Lienzo en blanco (kind='codigo'): no lleva template_id — el template
  // de código es uno solo y lo resuelve el backend por slug.
  crearLienzoBlanco: (items = []) => API.post('/mis-landings-simples/lienzo-blanco', { items: compactarItemsLanding(items) }).then(r => r.data),
  obtener: (id) => API.get(`/mis-landings-simples/${id}`).then(r => r.data),
  actualizar: (id, payload) => API.put(`/mis-landings-simples/${id}`, {
    ...payload,
    ...(payload.items !== undefined ? { items: compactarItemsLanding(payload.items) } : {}),
  }).then(r => r.data),
  // Borrador: el mismo payload de actualizar, guardado sin publicar.
  guardarBorrador: (id, datos) => API.put(`/mis-landings-simples/${id}/borrador`, {
    datos: { ...datos, ...(datos.items !== undefined ? { items: compactarItemsLanding(datos.items) } : {}) },
  }).then(r => r.data),
  descartarBorrador: (id) => API.delete(`/mis-landings-simples/${id}/borrador`).then(r => r.data),
  eliminar: (id) => API.delete(`/mis-landings-simples/${id}`).then(r => r.data),
  cambiarEstado: (id, activo, opciones = {}) => API.patch(`/mis-landings-simples/${id}/estado`, {
    activo,
    ...(opciones.aceptarContenidoIA ? { aceptar_contenido_ia: true } : {}),
  }).then(r => r.data),

  subirLogo: (id, formData) =>
    API.post(`/mis-landings-simples/${id}/logo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data),
  eliminarLogo: (id) => API.delete(`/mis-landings-simples/${id}/logo`).then(r => r.data),

  subirHeroImagen: (id, formData) =>
    API.post(`/mis-landings-simples/${id}/hero-imagen`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data),
  eliminarHeroImagen: (id) => API.delete(`/mis-landings-simples/${id}/hero-imagen`).then(r => r.data),

  generarTokenMCP: (tiendaId) => API.post('/mcp/token', { tienda_id: tiendaId }).then(r => r.data),
  revocarTokenMCP: () => API.post('/mcp/token/revocar').then(r => r.data),
  estadoConexionMCP: () => API.get('/mcp/estado').then(r => r.data),

  // Fotos propias de la ficha (antes/después, ingredientes...). Las landings
  // rígidas son filas de la misma tabla Landing, así que se reusa el
  // endpoint de imágenes de sección de /mis-landings: chequea que la landing
  // sea de la tienda, sube a R2 y devuelve { url } sin atarla a ninguna
  // columna — la URL queda guardada dentro de Landing.content.
  // Video MP4/WebM o GIF, sin reprocesar. FormData con el campo 'archivo'.
  // Devuelve { url, tipo: 'video'|'gif' }.
  subirMedioFicha: (id, formData) =>
    API.post(`/mis-landings/${id}/seccion-medio`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data),
  subirImagenFicha: (id, formData) =>
    API.post(`/mis-landings/${id}/seccion-imagen`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data),
};
