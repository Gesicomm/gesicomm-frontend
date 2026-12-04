import { numeroPedidoVisible } from './pedidoNumero';
import { armarLinkWhatsappTexto, formatPrecio } from './mensajeWhatsapp';

export const MENSAJE_CHECKOUT_DEFAULT = '¡Hola, quiero confirmar mi pedido!\n\nPedido: {pedido}\nProductos:\n{productos}\nCantidad: {cantidad}\nTotal: {total}\n\nNombre: {cliente}\nCelular: {celular}\nDepartamento: {departamento}\nCiudad: {ciudad}\nDirección: {direccion}\nReferencia: {referencia}';

export const VARIABLES_CHECKOUT = [
  ['pedido', 'N.º de pedido', 'Número de pedido', '1001'],
  ['productos', 'Productos', 'Productos y cantidades', '• 2x Chomba Lacoste Clásica'],
  ['producto', 'Producto', 'Nombres de productos', 'Chomba Lacoste Clásica'],
  ['cantidad', 'Cantidad', 'Cantidad total de unidades', '2'],
  ['total', 'Total', 'Total del pedido', '300.000 Gs'],
  ['cliente', 'Nombre', 'Nombre del cliente', 'Martín'],
  ['celular', 'Celular', 'Celular del cliente', '0981 123 456'],
  ['departamento', 'Departamento', 'Departamento de entrega', 'Central'],
  ['ciudad', 'Ciudad', 'Ciudad de entrega', 'San Lorenzo'],
  ['direccion', 'Dirección', 'Dirección de entrega', 'Av. Mariscal López 123'],
  ['referencia', 'Referencia', 'Referencia de entrega', 'Casa con portón verde'],
  ['notas', 'Notas', 'Notas para la tienda', 'Entregar por la tarde'],
  ['url', 'Enlace', 'Enlace de la tienda'],
].map(([nombre, etiqueta, desc, ejemplo]) => ({
  variable: `{${nombre}}`,
  etiqueta,
  desc,
  ...(ejemplo !== undefined ? { ejemplo } : {}),
}));

const ALIAS_PLACEHOLDER = {
  nombre: 'cliente',
  telefono: 'celular',
};

function normalizarClavePlaceholder(clave) {
  const limpia = String(clave || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return ALIAS_PLACEHOLDER[limpia] || limpia;
}

/**
 * Reemplaza los placeholders de la plantilla de confirmación desde el checkout
 * usando los ítems comprados, el pedido creado y los datos del formulario.
 */
export function generarMensajeCheckout(plantilla, items = [], pedido = {}, cliente = {}, url = '') {
  const lista = Array.isArray(items) ? items : [];
  const pedidoSeguro = pedido || {};
  const clienteSeguro = cliente || {};
  const nombre = it => `${it.nombre || ''}${it.varianteNombre ? ` (${it.varianteNombre})` : ''}${it.ofertaNombre ? ` — ${it.ofertaNombre}` : ''}`;
  const totalCalculado = lista.reduce((n, it) => n + Number(it.precio || 0) * Number(it.cantidad || 0), 0);
  const referencia = String(
    clienteSeguro.referencia || pedidoSeguro.referencia || clienteSeguro.notas || pedidoSeguro.notas || '',
  ).trim();
  const notas = String(
    clienteSeguro.notas || pedidoSeguro.notas || clienteSeguro.referencia || pedidoSeguro.referencia || '',
  ).trim();

  const datos = {
    pedido: numeroPedidoVisible(pedidoSeguro),
    productos: lista.map(it => `• ${it.cantidad}x ${nombre(it)}`).join('\n'),
    producto: lista.map(nombre).join(', '),
    cantidad: lista.reduce((n, it) => n + Number(it.cantidad || 0), 0),
    total: formatPrecio(pedidoSeguro.monto ?? totalCalculado),
    cliente: String(clienteSeguro.nombre_cliente || '').trim(),
    celular: String(clienteSeguro.telefono || '').trim(),
    departamento: String(clienteSeguro.departamento || pedidoSeguro.departamento || '').trim(),
    ciudad: String(clienteSeguro.ciudad || pedidoSeguro.ciudad || '').trim(),
    direccion: String(clienteSeguro.direccion || pedidoSeguro.direccion || '').trim(),
    referencia,
    notas,
    url: String(url || '').trim(),
  };

  return String(plantilla || MENSAJE_CHECKOUT_DEFAULT)
    .replace(/\{([a-záéíóúñ_]+)\}/gi, (original, key) => {
      const clave = normalizarClavePlaceholder(key);
      return Object.hasOwn(datos, clave) ? String(datos[clave]) : original;
    })
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/**
 * Extrae el contacto efectivo del DTO público de la landing/tienda para el
 * mensaje de confirmación desde el checkout.
 */
export function contactoCheckoutDeData(data) {
  return {
    whatsapp: data?.contacto_landing?.whatsapp || data?.contacto?.whatsapp || data?.tienda?.whatsapp || data?.contacto_whatsapp || '',
    mensaje_checkout: data?.contacto?.mensaje_checkout || data?.tienda?.mensaje_checkout || '',
    confirmacion_checkout_whatsapp_activa:
      data?.contacto?.confirmacion_checkout_whatsapp_activa !== false
      && data?.tienda?.confirmacion_checkout_whatsapp_activa !== false,
  };
}

/**
 * Arma el mensaje y el link de WhatsApp para que el cliente envíe la
 * confirmación del pedido desde el checkout hacia el negocio.
 */
export function confirmacionCheckout(contacto, items, pedido, cliente, url = '') {
  if (contacto?.confirmacion_checkout_whatsapp_activa === false) {
    return { whatsapp_mensaje: null, whatsapp_url: null };
  }
  const mensaje = generarMensajeCheckout(contacto?.mensaje_checkout, items, pedido, cliente, url);
  const whatsapp_url = armarLinkWhatsappTexto(contacto?.whatsapp, mensaje);
  if (!whatsapp_url) {
    return { whatsapp_mensaje: null, whatsapp_url: null };
  }
  return { whatsapp_mensaje: mensaje, whatsapp_url };
}

/**
 * Abre WhatsApp en una nueva pestaña para no sacar al cliente de la tienda;
 * si el navegador bloquea la pestaña emergente, cae a redirección directa.
 */
export function redirigirAWhatsapp(url, navegar) {
  const destino = String(url || '').trim();
  if (!/^https:\/\/wa\.me\/\d+/i.test(destino)) return false;
  if (typeof navegar === 'function') {
    navegar(destino);
    return true;
  }
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) {
    return true;
  }
  // Sin 'noopener' en features para poder distinguir si abrió la pestaña o si fue bloqueada.
  const nuevaPestana = typeof window.open === 'function' ? window.open(destino, '_blank') : null;
  if (nuevaPestana) {
    try { nuevaPestana.opener = null; } catch { /* ventana cross-origin o restringida */ }
    return true;
  }
  window.location.assign(destino);
  return true;
}

/** Vista previa de la confirmación desde el checkout en Mi tienda. */
export function previewMensajeCheckout(plantilla, opciones = {}) {
  return generarMensajeCheckout(
    plantilla,
    [{ nombre: 'Chomba Lacoste Clásica', cantidad: 2, precio: 150000 }],
    { numero_pedido_tienda: 1, tienda_nombre: opciones?.tienda || 'Tu Tienda', monto: 300000 },
    {
      nombre_cliente: 'Martín',
      telefono: '0981 123 456',
      departamento: 'Central',
      ciudad: 'San Lorenzo',
      direccion: 'Av. Mariscal López 123',
      referencia: 'Casa con portón verde',
      notas: 'Entregar por la tarde',
    },
    opciones?.url || 'tu-tienda.gesicomm.com',
  );
}
