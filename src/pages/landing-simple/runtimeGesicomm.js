/**
 * Runtime de Gesicomm dentro del iframe del lienzo en blanco.
 *
 * Es el CONTRATO entre el HTML que escribe el comercio (o que le genera
 * una IA con el prompt maestro, ver promptsCodigo.js) y el sistema: el
 * HTML solo declara atributos `data-gesicomm-*`, y este runtime los llena
 * con los productos reales y convierte los clics en mensajes al contenedor,
 * que es el que tiene el carrito, el checkout y el tracking.
 *
 * Se serializa con toString() dentro del documento del iframe (ver
 * construirDocumentoCodigo.js), así que esta función NO puede referenciar
 * nada de afuera de su propio cuerpo: ni imports, ni constantes del
 * módulo. Por lo mismo está escrita en ES5 y sin la cadena de cierre de
 * script en ningún lado.
 *
 * Nunca usa innerHTML con datos: todo lo que viene del catálogo entra por
 * textContent o por atributos validados. El catálogo lo carga el comercio,
 * pero se pinta en la landing de otro (sus visitantes), y el día que se
 * reutilice para catálogos compartidos no puede ser un vector de XSS.
 *
 * Referencia rápida de atributos (el detalle vive en el prompt maestro):
 *   data-gesicomm-lista="catalogo|categorias|productos|productos_destacados|productos_manual|
 *                        productos_ofertas|productos_novedades|combos|recomendados|ofertas|
 *                        variantes|imagenes"
 *     "productos_ofertas": productos con descuento activo (precio_antes > precio) — vitrina de
 *     "Ofertas" real, respaldada por datos. "productos_novedades": productos ordenados del más
 *     reciente al más antiguo (LandingItem.created_at). "productos_manual": el comercio elige
 *     EXACTAMENTE cuáles van (panel "Secciones" del editor), vía data-gesicomm-productos-curados
 *     en el propio elemento de la lista. NO existe (todavía) ningún "más vendidos" calculado:
 *     el sistema no tiene módulo de Pedidos/Checkout que cuente ventas — por eso esa vitrina en
 *     la plantilla base usa "productos_manual": el comercio carga a mano lo que sabe que vende.
 *     "catalogo" es la grilla navegable: la afectan data-gesicomm-buscar,
 *     data-gesicomm-filtro="categoria|orden", data-gesicomm-pagina="anterior|siguiente",
 *     data-gesicomm-cargar-mas, data-gesicomm-paginacion y data-gesicomm-sin-resultados.
 *     En las vistas de catálogo y categoría el runtime agrega solo el selector
 *     "Mostrar 25/50/75/100" (data-gesicomm-filtro="porPagina") y, si el HTML no
 *     trae paginación, también Anterior/Siguiente.
 *     + un <template> adentro que se clona por cada elemento
 *     + opcionales data-gesicomm-categoria, data-gesicomm-limite
 *   data-gesicomm-bind="nombre|descripcion|descripcion_larga|precio|precio_antes|
 *                       descuento|imagen|categoria|etiqueta|stock|url|incluye"
 *   data-gesicomm-comprar[="id"]   agrega y abre el carrito ("principal" = el producto estrella)
 *   data-gesicomm-agregar[="id"]   agrega sin abrir el carrito
 *   data-gesicomm-ver[="id"]       va a la ficha del producto
 *   data-gesicomm-inicio           vuelve al inicio
 *   data-gesicomm-oferta           (dentro de una lista de ofertas) agrega esa oferta
 *   data-gesicomm-bump             casilla de un order bump: marcada, la oferta se
 *                                  suma cuando se toca "Comprar" del producto
 *   listas de ofertas: "ofertas" (todas), "ofertas_bump", "ofertas_upsell", "ofertas_pack"
 *   data-gesicomm-quitar           (dentro de una fila de "checkout_items") saca esa línea
 *                                  del pedido; el runtime lo agrega solo si la plantilla no lo trae
 *   checkout: "checkout_items" (el pedido), "checkout_bumps" (order bumps de lo que ya está
 *     en el pedido, con la misma tarjeta/casilla data-gesicomm-bump de la ficha: marcarla suma
 *     la oferta al pedido y desmarcarla la quita) y "checkout_recomendados" (otros productos de
 *     la landing; data-gesicomm-agregar los suma sin salir del checkout)
 *   bind "ahorro" → "Ahorrás Gs X" (ofertas con precio anterior)
 *   data-gesicomm-variante         (dentro de la lista "variantes") elige la variante
 *   data-gesicomm-cantidad-input   input numérico de cantidad en la ficha
 *   data-gesicomm-total            total en vivo de la ficha (producto × cantidad + bumps marcados)
 *   data-gesicomm-whatsapp[="texto"] abre el WhatsApp de la tienda
 *   data-gesicomm-redes            links a las redes de la tienda (Mi Tienda); se oculta sin ninguna
 *   data-gesicomm-evento="Nombre"  registra un evento de tracking propio
 *   <form data-gesicomm-form="contacto"> consulta → WhatsApp + evento Lead
 *   data-gesicomm-link="contacto|catalogo|politica-privacidad|politica-reembolso|
 *                       terminos-servicio|politica-envio|aviso-legal"  páginas de la tienda
 *     (un href="/contacto" a secas también se reconoce y se corrige)
 *   data-gesicomm-checkout="producto:ID" — formato viejo, sigue andando
 *   data-gesicomm-lista="estadisticas"  prueba social cuantitativa (binds "valor"/"etiqueta"),
 *                                       fuente: venta.prueba_social.items (Configurar venta)
 *   data-gesicomm-countdown            envuelve la cuenta regresiva de una oferta; adentro,
 *     data-gesicomm-countdown-parte="horas|minutos|segundos" recibe el número ya calculado.
 *     Fuente: venta.urgencia (activo + fin_at, cargados en Configurar venta). Si no está
 *     activo o fin_at ya pasó, el bloque se oculta solo — mismo criterio que una lista vacía.
 */
export function runtimeGesicomm(plantillas) {
  var datos = window.__GESICOMM__ || {};
  var productos = Array.isArray(datos.productos) ? datos.productos : [];
  var productoActual = datos.producto || null;
  var varianteElegida = null;
  // Order bumps marcados en la ficha: se suman al tocar "Comprar".
  var bumpsElegidos = {};

  // ─── Catálogo navegable ───────────────────────────────────────────────
  // Una landing puede vender miles de productos: la respuesta trae solo la
  // primera página completa. Si hay más (paginado), búsqueda, filtros y
  // páginas se le piden al contenedor, que consulta al servidor — el iframe
  // no tiene red. Si no, todo se resuelve acá con lo que ya vino.
  var metaCatalogo = datos.catalogo || {};
  var paginado = !!metaCatalogo.paginado;
  // Catálogo y categoría SIEMPRE paginan, con el tamaño que elige el
  // visitante ("Mostrar 25 / 50 / 75 / 100"), también en el preview del
  // editor, donde todo el catálogo está en memoria. El resto de las vistas
  // (la grilla del inicio) conserva el tamaño que manda el servidor.
  var TAMANOS_PAGINA = [25, 50, 75, 100];
  var porPaginaElegida = 0;
  function vistaListado() { return datos.vista === 'catalogo' || datos.vista === 'categoria'; }
  function tamanoPagina() {
    if (vistaListado()) return porPaginaElegida || TAMANOS_PAGINA[0];
    return metaCatalogo.por_pagina || metaCatalogo.porPagina || 20;
  }
  var porPagina = tamanoPagina();
  var filtros = { busqueda: '', tipo: '', categoria: datos.categoria && datos.categoria.nombre ? datos.categoria.nombre : '', marca: '', etiqueta: '', precioMin: '', precioMax: '', disponibilidad: 'todos', soloDescuento: '', orden: '', pagina: 1 };
  if (datos.filtro) {
    if (datos.filtro.tipo === 'combo' || datos.filtro.tipo === 'producto') filtros.tipo = datos.filtro.tipo;
    if (datos.filtro.etiqueta) filtros.etiqueta = datos.filtro.etiqueta;
    if (datos.filtro.badge && !filtros.etiqueta) filtros.etiqueta = datos.filtro.badge;
    if (datos.filtro.categoria) filtros.categoria = datos.filtro.categoria;
    if (datos.filtro.busqueda) filtros.busqueda = datos.filtro.busqueda;
  }
  try {
    var rawUrl = (typeof datos.pagina_url === 'string' && datos.pagina_url) || (typeof window !== 'undefined' && window.location ? window.location.href : '');
    var baseValida = /^https?:\/\//i.test(rawUrl) ? rawUrl : 'https://gesicomm.local';
    var paramsIniciales = new URL(rawUrl || '', baseValida).searchParams;
    if (!filtros.tipo && ['combo', 'producto'].indexOf(paramsIniciales.get('tipo')) !== -1) filtros.tipo = paramsIniciales.get('tipo');
    if (!filtros.etiqueta && paramsIniciales.get('etiqueta')) filtros.etiqueta = paramsIniciales.get('etiqueta');
    if (!filtros.etiqueta && paramsIniciales.get('badge')) filtros.etiqueta = paramsIniciales.get('badge');
    if (!filtros.categoria && paramsIniciales.get('categoria')) filtros.categoria = paramsIniciales.get('categoria');
    if (!filtros.busqueda && paramsIniciales.get('busqueda')) filtros.busqueda = paramsIniciales.get('busqueda');
  } catch (e) { /* URLSearchParams no disponible: usa los filtros por defecto */ }
  var catalogoVista = {
    items: productos.slice(),
    pagina: 1,
    totalPaginas: 1,
    total: metaCatalogo.total || productos.length,
    categorias: [],
    marcas: [],
    etiquetas: [],
    cargando: false,
  };
  var pedidoCatalogo = 0;
  // Todo producto que la página vio alguna vez: comprar desde la página 7
  // tiene que encontrar el producto aunque no esté en la primera.
  var conocidos = productos.slice();

  // Cupón del checkout: `cuponAplicado` es lo que ya validó el contenedor
  // (código + descuento), se manda como campo oculto del form al confirmar.
  var pedidoCupon = 0;
  var cuponAplicado = null;
  var cuponError = '';
  var cuponValidando = false;

  var MARCAS_DIACRITICAS = null;
  // Tacho del botón "quitar" del resumen del pedido. Va como SVG y no como
  // texto ("×", "🗑") porque cada tienda trae su propia tipografía y el
  // carácter salía de distinto tamaño en cada una.
  var ICONO_QUITAR_ITEM = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>';
  try { MARCAS_DIACRITICAS = new RegExp('\\p{M}', 'gu'); } catch (e) { /* navegador viejo: sin quitar tildes */ }
  function normalizar(texto) {
    var t = String(texto || '').toLowerCase();
    return MARCAS_DIACRITICAS && t.normalize ? t.normalize('NFD').replace(MARCAS_DIACRITICAS, '') : t;
  }

  function recordar(items) {
    (items || []).forEach(function (it) {
      for (var i = 0; i < conocidos.length; i++) if (conocidos[i].id === it.id) return;
      conocidos.push(it);
    });
  }

  // Páginas de la tienda (legales, contacto, catálogo). Su URL depende de
  // dónde se ve la landing (subdominio de la tienda o /l/:slug), así que la
  // manda el contenedor en datos.paginas y acá se reescriben los href: un
  // "/politica-privacidad" escrito a mano daba 404 fuera del subdominio.
  var PAGINAS_TIENDA = ['contacto', 'catalogo', 'checkout', 'politica-privacidad', 'politica-reembolso', 'terminos-servicio', 'politica-envio', 'aviso-legal'];
  // Solo rutas internas: un link a otro dominio que termine en /contacto es de ese sitio.
  var RUTA_PAGINA = /^\/?(?:l\/[^/?#]+\/)?(contacto|catalogo|checkout|politica-privacidad|politica-reembolso|terminos-servicio|politica-envio|aviso-legal)\/?(?:[?#].*)?$/i;
  var RUTA_CATEGORIA = /^\/?(?:l\/[^/?#]+\/)?categoria\/([^/?#]+)\/?(?:[?#].*)?$/i;
  var paginasTienda = datos.paginas || {};

  function paginaDeEnlace(a) {
    var explicita = a.getAttribute('data-gesicomm-link');
    if (explicita && PAGINAS_TIENDA.indexOf(explicita) !== -1) return explicita;
    var href = a.getAttribute('href') || '';
    var m = href.match(RUTA_PAGINA);
    return m ? m[1].toLowerCase() : null;
  }

  function categoriaDesdeSlug(slug) {
    var buscado = normalizar(String(slug || '').replace(/-/g, ' '));
    var fuente = (catalogoVista.categorias && catalogoVista.categorias.length ? catalogoVista.categorias : productos.map(function (p) { return p.categoria; }));
    for (var i = 0; i < fuente.length; i++) {
      var cat = String(fuente[i] || '').trim();
      if (!cat) continue;
      var slugCat = normalizar(cat).trim().replace(/[^a-z0-9]+/g, ' ').trim();
      if (slugCat === buscado) return cat;
    }
    return String(slug || '').replace(/-/g, ' ');
  }

  function categoriaDeEnlace(a) {
    var href = a && a.getAttribute ? (a.getAttribute('href') || '') : '';
    var m = href.match(RUTA_CATEGORIA);
    return m ? categoriaDesdeSlug(decodeURIComponent(m[1])) : null;
  }

  function prepararEnlacesTienda() {
    var enlaces = document.querySelectorAll('a[href], [data-gesicomm-link]');
    for (var i = 0; i < enlaces.length; i++) {
      var pagina = paginaDeEnlace(enlaces[i]);
      if (!pagina) continue;
      enlaces[i].setAttribute('data-gesicomm-link', pagina);
      if (enlaces[i].tagName === 'A' && paginasTienda[pagina]) {
        var original = enlaces[i].getAttribute('href') || '';
        var extra = '';
        var queryIdx = original.indexOf('?');
        var hashIdx = original.indexOf('#');
        if (queryIdx >= 0) extra = original.slice(queryIdx);
        else if (hashIdx >= 0) extra = original.slice(hashIdx);
        enlaces[i].setAttribute('href', paginasTienda[pagina] + extra);
      }
    }
  }

  function enviar(mensaje) {
    try { parent.postMessage(mensaje, '*'); } catch (e) { /* sin contenedor: nada que hacer */ }
  }

  function formatoDescuento(antes, precio) {
    var porcentaje = (antes - precio) / antes * 100;
    if (!(porcentaje > 0) || !isFinite(porcentaje)) return '0';
    var decimales = Math.min(15, Math.max(2, 1 - Math.floor(Math.log(porcentaje) / Math.LN10)));
    return Number(porcentaje.toFixed(decimales)).toLocaleString('es-PY', { maximumFractionDigits: decimales });
  }

  /**
   * Si este elemento de una lista es una venta cruzada que se suma de
   * regalo: 0 es un precio real acá (ver Oferta.precio_order_bump), a
   * diferencia del 0 "campo vacío" que formatoPrecio deja en blanco.
   */
  function esRegaloRuntime(item) {
    return !!item
      && (item.estrategia === 'order_bump' || item.estrategia === 'upsell')
      && item.precio_efectivo !== undefined
      && item.precio_efectivo !== null
      && Number(item.precio_efectivo) === 0;
  }

  function formatoPrecio(valor) {
    var n = Number(valor);
    if (!isFinite(n) || n <= 0) return '';
    return 'Gs ' + Math.round(n).toLocaleString('es-PY');
  }

  // La landing corre en un iframe srcdoc: ahí window.location.href es
  // "about:srcdoc", no la dirección que ve el cliente, y así salía el {url}
  // de los mensajes de WhatsApp. La dirección real la manda la página
  // contenedora en datos.pagina_url (ver datosRuntimePublico).
  function urlPagina() {
    var url = String(datos.pagina_url || '');
    if (url) return url;
    var propia = String(window.location.href || '');
    return /^https?:/i.test(propia) ? propia : '';
  }

  function aplicarPlantillaWhatsapp(plantilla, item) {
    var msg = String(plantilla || '');
    var producto = item || productoActual || productos[0] || null;
    var precio = producto ? precioDe(producto, varianteElegida) : null;
    msg = msg.replace(/\{producto\}/gi, producto && producto.nombre ? producto.nombre : 'este producto');
    msg = msg.replace(/\{precio\}/gi, precio ? formatoPrecio(precio) : '');
    msg = msg.replace(/\{url\}/gi, urlPagina());
    return msg.replace(/[ \t]+\n/g, '\n').trim();
  }

  // Consulta sin producto (inicio, categorías, contacto del pie): plantilla
  // general de Mi Tienda, solo con {url}. Antes caía a la de producto y el
  // cliente mandaba "me interesa este producto" desde el inicio.
  function mensajeConsultaGeneral() {
    var tienda = datos.tienda || {};
    var plantilla = tienda.mensaje_general || 'Hola, quiero hacer una consulta.';
    var msg = String(plantilla)
      .replace(/\{producto\}/gi, 'sus productos')
      .replace(/\{precio\}/gi, '')
      .replace(/\{url\}/gi, urlPagina())
      .replace(/[ \t]+\n/g, '\n').trim();
    if (tienda.incluir_url && !/\{url\}/i.test(plantilla) && urlPagina()) msg += '\n' + urlPagina();
    return msg;
  }

  function mensajeWhatsapp(texto) {
    var tienda = datos.tienda || {};
    if (!texto && !productoActual) return mensajeConsultaGeneral();
    var plantilla = texto || tienda.mensaje || 'Hola, me interesa {producto}';
    var msg = aplicarPlantillaWhatsapp(plantilla, productoActual);
    var tienePrecioInline = /\{precio\}/i.test(plantilla);
    var tieneUrlInline = /\{url\}/i.test(plantilla);
    if (tienda.incluir_precio && productoActual && !tienePrecioInline) {
      var precio = precioDe(productoActual, varianteElegida);
      if (precio) msg += '\nPrecio: ' + formatoPrecio(precio);
    }
    if (tienda.incluir_url && !tieneUrlInline && urlPagina()) msg += '\n' + urlPagina();
    return msg;
  }

  function buscar(id) {
    if (id === null || id === undefined || id === '') return null;
    var clave = String(id).trim();
    // "principal": el primer producto de la landing (en "Producto estrella",
    // el elegido como estrella). Así la página no depende de un id escrito.
    if (clave === 'principal') return productos[0] || null;
    var colon = clave.match(/^(producto|combo):(\d+)$/);
    for (var i = 0; i < conocidos.length; i++) {
      var p = conocidos[i];
      if (colon) {
        if (p.tipo === colon[1] && String(p.referencia_id) === colon[2]) return p;
      } else if (p.id === clave || p.tipo + '-' + p.referencia_id === clave) {
        return p;
      }
    }
    if (productoActual && (productoActual.id === clave)) return productoActual;
    return null;
  }

  function productosDestacados() {
    var ids = datos.venta && Array.isArray(datos.venta.destacados) ? datos.venta.destacados : [];
    var visiblesInicio = productos.filter(function (p) { return p.mostrar_en_inicio !== false; });
    if (!ids.length) return visiblesInicio.slice(0, 4);
    var salida = [];
    for (var i = 0; i < ids.length; i++) {
      var item = buscar(ids[i]);
      if (item && item.mostrar_en_inicio !== false && salida.indexOf(item) === -1) salida.push(item);
    }
    return salida.length ? salida : visiblesInicio.slice(0, 4);
  }

  function productosOfertaLimitada() {
    var base = productos.filter(function (p) {
      return p.mostrar_en_inicio !== false && Number(p.descuento_pct) > 0;
    });
    var urgencia = datos.venta && datos.venta.urgencia;
    var ids = urgencia && Array.isArray(urgencia.productos) ? urgencia.productos : [];
    if (urgencia && urgencia.activo && !urgenciaVigente(urgencia)) return [];
    if (!ids.length) return base;
    // La selección a mano vence con la propia urgencia: pasada la fecha, la
    // sección entera se oculta sola (lista vacía) en vez de quedar con la
    // cuenta regresiva clavada en cero y el descuento igual mostrado.
    if (!urgenciaVigente(urgencia)) return [];
    var salida = [];
    for (var i = 0; i < ids.length; i++) {
      var item = buscar(ids[i]);
      if (item && item.mostrar_en_inicio !== false && Number(item.descuento_pct) > 0 && salida.indexOf(item) === -1) salida.push(item);
    }
    return salida;
  }

  // Vitrina "elegida a mano" (panel "Secciones" del editor, ver
  // plantillaInicioEditor.js): data-gesicomm-productos-curados en el propio
  // elemento de la lista, JSON [{id, nombre}] — el runtime solo usa "id"
  // (resuelve el producto REAL con buscar(), nunca confía en "nombre",
  // que es apenas para que el editor muestre algo sin tener que re-pedir
  // el catálogo). Sirve para que el comercio arme vitrinas como "Más
  // vendidos" a mano: hoy no hay módulo de Pedidos que pueda calcularla sola.
  function productosCuradosDe(el) {
    var raw = el && el.getAttribute && el.getAttribute('data-gesicomm-productos-curados');
    if (!raw) return [];
    var curados;
    try { curados = JSON.parse(raw); } catch (e) { return []; }
    if (!Array.isArray(curados)) return [];
    var salida = [];
    for (var i = 0; i < curados.length; i++) {
      var item = buscar(curados[i] && curados[i].id);
      if (item && item.mostrar_en_inicio !== false && salida.indexOf(item) === -1) salida.push(item);
    }
    return salida;
  }

  // ─── Toast mínimo — el aviso de "agregado" / "elegí una opción" ─────────
  var toastEl = null;
  var toastTimer = null;
  function toast(texto) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;'
        + 'background:#111827;color:#fff;padding:12px 18px;border-radius:999px;font:600 14px/1.3 system-ui,sans-serif;'
        + 'box-shadow:0 10px 30px rgba(0,0,0,.25);transition:opacity .2s;opacity:0;pointer-events:none;max-width:90vw;text-align:center';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = texto;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = '0'; }, 2200);
  }

  // ─── Binding ──────────────────────────────────────────────────────────
  function urlSegura(u) {
    var s = String(u || '');
    return /^(https?:)?\/\//i.test(s) || s.charAt(0) === '/' || s.charAt(0) === '#' ? s : '';
  }

  function precioDe(item, variante) {
    if (variante && Number(variante.precio_efectivo) > 0) return variante.precio_efectivo;
    return item.precio;
  }

  function descuentoBotonPct(valor) {
    var n = Number(String(valor == null ? '' : valor).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(95, Math.round(n * 10) / 10);
  }

  function formatoPct(valor) {
    return descuentoBotonPct(valor).toLocaleString('es-PY', { maximumFractionDigits: 1 });
  }

  function totalConDescuentoBoton(total, pct) {
    var d = descuentoBotonPct(pct);
    return d > 0 ? Math.max(0, Math.round((Number(total) || 0) * (100 - d) / 100)) : total;
  }

  function descuentoDeElemento(el) {
    var cont = el && el.closest ? el.closest('[data-gesicomm-descuento-pct]') : null;
    return descuentoBotonPct(cont && cont.getAttribute('data-gesicomm-descuento-pct'));
  }

  function prepararDescuentoBotonPrincipal() {
    if (!productoActual) return;
    var pct = descuentoBotonPct(productoActual.cta_descuento_pct);
    var botones = document.querySelectorAll('[data-gesicomm-boton-principal-pago]');
    for (var i = 0; i < botones.length; i++) {
      if (pct > 0) botones[i].setAttribute('data-gesicomm-descuento-pct', String(pct));
      else botones[i].removeAttribute('data-gesicomm-descuento-pct');
      var badge = botones[i].querySelector('[data-gesicomm-cta-descuento]');
      if (badge) {
        badge.textContent = pct > 0 ? '-' + formatoPct(pct) + '%' : '';
        badge.style.display = pct > 0 ? '' : 'none';
      }
    }
  }

  // ─── Pago anticipado: desactivado ───────────────────────────────────────
  // No hay pago online. Las landings guardadas antes todavía traen en su HTML
  // el botón y la opción del checkout con el valor viejo (METODO_LEGADO), y la
  // plantilla base trae el botón principal como "anticipado": se
  // ocultan acá, en la tienda publicada y en la vista previa.
  var METODO_LEGADO = 'pagopar';
  function pagoAnticipadoDisponible() {
    return false;
  }
  function bloquearPagoAnticipado(el, bloquear) {
    if (!bloquear) {
      if (!el.hasAttribute('data-gesicomm-pago-bloqueado')) return;
      el.removeAttribute('data-gesicomm-pago-bloqueado');
      el.style.removeProperty('display');
      return;
    }
    el.setAttribute('data-gesicomm-pago-bloqueado', '');
    // important: el CSS propio de una landing no lo puede volver a mostrar.
    el.style.setProperty('display', 'none', 'important');
  }
  function aplicarPagoAnticipado() {
    var bloquear = !pagoAnticipadoDisponible();
    var botones = document.querySelectorAll('[data-gesicomm-metodo-pago="' + METODO_LEGADO + '"], [data-gesicomm-metodo-pago="anticipado"]');
    for (var i = 0; i < botones.length; i++) bloquearPagoAnticipado(botones[i], bloquear);
    var radios = document.querySelectorAll('input[name="payment_method"][value="' + METODO_LEGADO + '"]');
    for (var j = 0; j < radios.length; j++) {
      var radio = radios[j];
      bloquearPagoAnticipado(radio.closest('label') || radio, bloquear);
      radio.disabled = bloquear;
      if (!bloquear || !radio.checked) continue;
      // Venía marcado por defecto: pasa a la primera opción que sí se cobra.
      radio.checked = false;
      var otros = (radio.form || document).querySelectorAll('input[name="payment_method"]');
      for (var k = 0; k < otros.length; k++) {
        if (otros[k] !== radio && !otros[k].disabled) { otros[k].checked = true; break; }
      }
    }
    // Solo se sincroniza cuando el contenedor cambia el método: repintar el
    // resumen no debe deshacer lo que el cliente acaba de seleccionar.
    if (datos.checkout_metodo_pago && datos.checkout_metodo_pago !== ultimoMetodoCheckout) {
      ultimoMetodoCheckout = datos.checkout_metodo_pago;
      var metodo = 'contra_entrega';
      var elegido = document.querySelector('input[name="payment_method"][value="' + metodo + '"]')
        || (metodo === 'contra_entrega' ? document.querySelector('input[name="payment_method"][value="efectivo"]') : null);
      if (elegido) elegido.checked = true;
    }
    acomodarCompraSinAnticipado();
    prepararCamposCheckout();
  }
  var ultimoMetodoCheckout = null;
  // ─── Datos del comprador en el checkout ─────────────────────────────────
  // Documento y correo: opcionales con pago contra entrega. "Necesito factura"
  // muestra y exige razón social y RUC. El checkout base ya trae los campos; a uno personalizado se le
  // agregan el correo y la casilla de promociones copiando el del celular.
  function campoCheckout(form, nombre) { return form.querySelector('[name="' + nombre + '"]'); }
  function rotuloDeCampo(campo) {
    var caja = campo && campo.closest ? campo.closest('label') : null;
    return caja ? caja.querySelector('span') : null;
  }
  function asegurarCamposAnticipado(form) {
    var telefono = campoCheckout(form, 'telefono');
    var cajaTelefono = telefono && telefono.closest ? telefono.closest('label') : null;
    if (!campoCheckout(form, 'email') && cajaTelefono) {
      var cajaEmail = cajaTelefono.cloneNode(true);
      var entrada = cajaEmail.querySelector('input');
      var rotulo = cajaEmail.querySelector('span');
      if (entrada) {
        entrada.name = 'email'; entrada.type = 'email'; entrada.value = '';
        entrada.setAttribute('autocomplete', 'email'); entrada.setAttribute('maxlength', '160');
        entrada.removeAttribute('required'); entrada.removeAttribute('placeholder');
        if (rotulo) rotulo.textContent = 'Correo electronico';
        cajaTelefono.insertAdjacentElement('afterend', cajaEmail);
      }
    }
    var email = campoCheckout(form, 'email');
    if (email && !campoCheckout(form, 'acepta_promociones')) {
      var cajaAcepta = document.createElement('label');
      cajaAcepta.style.cssText = 'display:flex;align-items:flex-start;gap:10px;grid-column:1/-1;font-size:13px;line-height:1.45;cursor:pointer';
      var casilla = document.createElement('input');
      casilla.type = 'checkbox'; casilla.name = 'acepta_promociones';
      casilla.style.cssText = 'width:18px;height:18px;min-height:0;margin:1px 0 0;flex-shrink:0';
      var texto = document.createElement('span');
      texto.textContent = 'Quiero recibir promociones y descuentos de la tienda en mi correo.';
      cajaAcepta.appendChild(casilla); cajaAcepta.appendChild(texto);
      (email.closest('label') || email).insertAdjacentElement('afterend', cajaAcepta);
    }
  }
  function prepararCamposCheckout() {
    var forms = document.querySelectorAll('form[data-gesicomm-checkout-form]');
    for (var i = 0; i < forms.length; i++) {
      var form = forms[i];
      asegurarCamposAnticipado(form);
      var anticipado = !!form.querySelector('input[name="payment_method"][value="' + METODO_LEGADO + '"]:checked');
      exigirCampoCheckout(campoCheckout(form, 'documento'), anticipado);
      exigirCampoCheckout(campoCheckout(form, 'email'), anticipado);
      var obligatorios = form.querySelectorAll('[required]');
      for (var r = 0; r < obligatorios.length; r++) exigirCampoCheckout(obligatorios[r], true);
      var avisos = form.querySelectorAll('[data-gesicomm-si-anticipado]');
      for (var a = 0; a < avisos.length; a++) avisos[a].style.display = anticipado ? '' : 'none';
      // Sin la casilla (checkout personalizado) no se toca nada de la factura.
      var casillaFactura = campoCheckout(form, 'quiere_factura');
      if (!casillaFactura) continue;
      var quiereFactura = !!casillaFactura.checked;
      var cajasFactura = form.querySelectorAll('[data-gesicomm-si-factura]');
      for (var c = 0; c < cajasFactura.length; c++) cajasFactura[c].style.display = quiereFactura ? '' : 'none';
      ['razon_social', 'ruc'].forEach(function (nombre) {
        var campo = campoCheckout(form, nombre);
        if (!campo) return;
        // Destildó: lo que había escrito no viaja con el pedido.
        if (!quiereFactura) campo.value = '';
        exigirCampoCheckout(campo, quiereFactura);
      });
    }
  }
  function exigirCampoCheckout(campo, obligatorio) {
    if (!campo) return;
    campo.required = !!obligatorio;
    var rotulo = rotuloDeCampo(campo);
    if (!rotulo) return;
    if (!rotulo.hasAttribute('data-gesicomm-rotulo')) rotulo.setAttribute('data-gesicomm-rotulo', rotulo.textContent.replace(/\s*\*\s*$/, ''));
    rotulo.textContent = rotulo.getAttribute('data-gesicomm-rotulo') + (obligatorio ? ' *' : '');
  }
  // La validación nativa ocurre ANTES de submit. Dentro del iframe su aviso
  // puede pasar inadvertido: dejamos también un error persistente en el campo.
  function mostrarErrorCampoCheckout(campo) {
    var rotulo = rotuloDeCampo(campo);
    var nombre = rotulo ? rotulo.textContent.replace(/\s*\*\s*$/, '') : campo.name;
    var texto = campo.validity.valueMissing
      ? (campo.tagName === 'SELECT' ? 'Seleccioná ' : 'Completá ') + nombre.toLowerCase() + ' para confirmar tu pedido.'
      : (campo.validity.typeMismatch && campo.type === 'email' ? 'Ingresá un correo electrónico válido.' : campo.validationMessage);
    var error = campo.nextElementSibling;
    if (!error || !error.hasAttribute('data-gesicomm-error-campo')) {
      error = document.createElement('small');
      error.setAttribute('data-gesicomm-error-campo', '');
      error.id = 'gc-checkout-error-' + campo.name;
      error.style.cssText = 'display:block;color:#f87171;font-size:13px;line-height:1.4;margin-top:6px';
      error.setAttribute('role', 'alert');
      campo.insertAdjacentElement('afterend', error);
      var descripcion = campo.getAttribute('aria-describedby') || '';
      campo.setAttribute('aria-describedby', (descripcion + ' ' + error.id).trim());
    }
    error.textContent = texto;
    campo.setAttribute('aria-invalid', 'true');
  }
  function limpiarErroresCheckout(e) {
    var form = e.target && e.target.closest ? e.target.closest('form[data-gesicomm-checkout-form]') : null;
    if (!form) return;
    var campos = form.querySelectorAll('[aria-invalid="true"]');
    for (var i = 0; i < campos.length; i++) {
      if (!campos[i].validity.valid) continue;
      campos[i].removeAttribute('aria-invalid');
      var error = campos[i].nextElementSibling;
      if (error && error.hasAttribute('data-gesicomm-error-campo')) error.textContent = '';
    }
  }
  document.addEventListener('invalid', function (e) {
    var campo = e.target;
    var form = campo.closest && campo.closest('form[data-gesicomm-checkout-form]');
    if (!form) return;
    e.preventDefault();
    mostrarErrorCampoCheckout(campo);
    var primero = null;
    for (var i = 0; i < form.elements.length; i++) {
      if (form.elements[i].willValidate && !form.elements[i].validity.valid) { primero = form.elements[i]; break; }
    }
    if (campo === primero) {
      campo.focus({ preventScroll: true });
      desplazarA(campo, 'center', false);
    }
  }, true);
  document.addEventListener('input', limpiarErroresCheckout);
  document.addEventListener('change', limpiarErroresCheckout);
  // Sin el botón principal, el selector de cantidad quedaba solo en su fila
  // y los botones abajo. El primer botón de compra que sí se cobra (contra
  // entrega) sube a esa fila, al lado de la cantidad. La lista de botones se
  // rearma en cada render, así que el que se subió antes se descarta.
  function acomodarCompraSinAnticipado() {
    var subidos = document.querySelectorAll('[data-gesicomm-pago-promovido]');
    for (var s = 0; s < subidos.length; s++) subidos[s].parentNode.removeChild(subidos[s]);
    var principal = document.querySelector('[data-gesicomm-boton-principal-pago][data-gesicomm-pago-bloqueado]');
    var fila = principal ? principal.parentNode : null;
    if (!fila || !fila.querySelector('[data-gesicomm-cantidad-input]')) return;
    var reemplazo = document.querySelector('[data-gesicomm-accion-pago="checkout"]:not([data-gesicomm-pago-bloqueado])');
    if (!reemplazo) return;
    reemplazo.setAttribute('data-gesicomm-pago-promovido', '');
    reemplazo.style.flex = '1';
    reemplazo.style.minHeight = '52px';
    fila.insertBefore(reemplazo, principal);
  }

  // Total de la compra de la ficha: producto (con variante y cantidad) + los
  // order bumps marcados. Lo muestran los elementos data-gesicomm-total (ej.
  // dentro del botón: "Comprar ahora · Gs 160.000"), así marcar la oferta
  // da una confirmación inmediata de que se sumó.
  // ─── Paquetes por cantidad ("Elegí tu oferta") ─────────────────────
  // Cuando la ficha tiene la lista "paquetes", elegir el paquete ES elegir
  // la cantidad: 1 unidad / Pack x2 / Pack x3, una sola decisión y un solo
  // botón. paqueteElegido: null = 1 unidad; si no, el id de la oferta.
  var paqueteElegido;
  function paquetesDelProducto() {
    return (productoActual && productoActual.ofertas || []).filter(function (o) { return o.estrategia === 'normal'; });
  }
  function hayPaquetes() {
    return paquetesDelProducto().length > 0 && !!document.querySelector('[data-gesicomm-lista="paquetes"]');
  }
  function opcionesDePaquete() {
    if (!productoActual) return [];
    var unidad = Number(precioDe(productoActual, varianteElegida)) || 0;
    var paquetes = paquetesDelProducto().slice().sort(function (a, b) { return (Number(a.unidades) || 99) - (Number(b.unidades) || 99); });
    // Etiquetas y paquete destacado: los elige el comercio en Configurar
    // venta (venta.paquetes). Sin nada configurado, solo "Mayor ahorro"
    // (se calcula); un "Más elegido" nunca se inventa.
    var conf = (datos.venta && datos.venta.paquetes) || {};
    var imagen = productoActual.imagen || '';
    var opciones = [{ id: 'unidad', titulo: '1 unidad', unidades: 1, unidades_texto: 'x1', imagen: imagen, precio_efectivo: unidad, precio_antes: null, por_unidad: null, ahorro: 0, ahorro_pct: '' }];
    var hayEtiquetas = false;
    var destacado = null;
    paquetes.forEach(function (o) {
      var u = Number(o.unidades) || 0;
      var precio = Number(o.precio_efectivo) || 0;
      var sueltas = u > 1 ? u * unidad : 0;
      var ahorro = sueltas > precio ? sueltas - precio : 0;
      var c = conf[o.id] || conf[String(o.id)] || {};
      if (c.etiqueta) hayEtiquetas = true;
      var op = {
        id: String(o.id),
        titulo: u > 1 ? 'Pack x' + u : (o.nombre || 'Paquete'),
        unidades: u || null,
        unidades_texto: u > 1 ? 'x' + u : '',
        imagen: o.imagen || imagen,
        precio_efectivo: precio,
        precio_antes: ahorro ? sueltas : null,
        por_unidad: u > 1 ? Math.round(precio / u) : null,
        ahorro: ahorro,
        ahorro_pct: ahorro ? Math.round((ahorro / sueltas) * 100) + '% OFF' : '',
        etiqueta: c.etiqueta || '',
        destacado: c.destacado === true,
        oferta: o,
      };
      if (op.destacado && !destacado) destacado = op;
      opciones.push(op);
    });
    if (!hayEtiquetas && opciones.length > 2) {
      var mejor = null;
      opciones.forEach(function (op) { if (op.ahorro > 0 && (!mejor || op.ahorro > mejor.ahorro)) mejor = op; });
      if (mejor) mejor.etiqueta = 'Mayor ahorro';
    }
    if (paqueteElegido === undefined) {
      // Arranca en el destacado; si no hay, en el primer paquete.
      paqueteElegido = destacado ? destacado.id : (opciones[1] ? opciones[1].id : null);
    }
    return opciones;
  }
  function paqueteActual() {
    if (!hayPaquetes() || !paqueteElegido || paqueteElegido === 'unidad') return null;
    var p = null;
    paquetesDelProducto().forEach(function (o) { if (String(o.id) === String(paqueteElegido)) p = o; });
    return p;
  }

  /**
   * Si un order bump con condición corresponde a lo que la persona tiene
   * elegido AHORA en la ficha (ver Oferta.condicion_tipo en el backend).
   * El "carrito" acá es lo que está por comprar: el paquete marcado y la
   * cantidad del input. Sin condición se ofrece siempre, que es como se
   * comportaron todas las ofertas hasta ahora.
   */
  function bumpHabilitado(oferta) {
    var cond = oferta && oferta.condicion;
    if (!cond || !cond.tipo || cond.tipo === 'siempre') return true;
    var paquete = paqueteActual();
    if (cond.tipo === 'oferta') {
      if (!paquete) return false;
      var ids = cond.oferta_ids || [];
      for (var i = 0; i < ids.length; i++) if (Number(ids[i]) === Number(paquete.id)) return true;
      return false;
    }
    var umbral = Number(cond.valor) || 0;
    if (umbral < 1) return true;
    var input = document.querySelector('[data-gesicomm-cantidad-input]');
    var n = input && !hayPaquetes() ? parseInt(input.value, 10) : 1;
    n = n > 0 ? Math.min(n, 99) : 1;
    if (cond.tipo === 'cantidad_min') {
      return (paquete ? (Number(paquete.unidades) || 1) : 1) * n >= umbral;
    }
    if (cond.tipo === 'monto_min') {
      var precio = paquete
        ? (Number(paquete.precio_efectivo) || 0)
        : (Number(precioDe(productoActual, varianteElegida)) || 0) * n;
      return precio >= umbral;
    }
    // Condición que este runtime no sabe leer: no esconder la oferta.
    return true;
  }

  /**
   * Cada línea del resumen del pedido lleva su botón de quitar. El resumen
   * del checkout era de solo lectura: para sacar algo había que volver al
   * carrito, y quien se arrepentía en el último paso abandonaba la compra.
   *
   * El botón se inyecta si la plantilla no lo trae, que es el caso de TODAS
   * las tiendas ya publicadas: su HTML se generó antes de que esto
   * existiera y nadie lo va a reescribir a mano.
   */
  function prepararFilaDelPedido(fila, elemento) {
    fila.setAttribute('data-gesicomm-item-clave', elemento.id === null || elemento.id === undefined ? '' : String(elemento.id));
    var boton = fila.querySelector('[data-gesicomm-quitar]');
    if (!boton) {
      boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'gc-quitar-item';
      boton.setAttribute('data-gesicomm-quitar', '');
      boton.innerHTML = ICONO_QUITAR_ITEM;
      fila.appendChild(boton);
    }
    var rotulo = elemento.nombre ? ('Quitar ' + elemento.nombre + ' del pedido') : 'Quitar del pedido';
    boton.setAttribute('aria-label', rotulo);
    boton.setAttribute('title', rotulo);
  }

  /**
   * Repinta los bumps y limpia lo marcado que dejó de ofrecerse: si no, un
   * regalo "a partir del pack x2" seguía sumando al total después de
   * cambiar a x1, y el pedido salía con algo que ya no estaba a la vista.
   */
  function refrescarBumpsCondicionados() {
    if (!productoActual) return;
    var cambio = false;
    (productoActual.ofertas || []).forEach(function (o) {
      if (bumpsElegidos[o.id] && !bumpHabilitado(o)) { delete bumpsElegidos[o.id]; cambio = true; }
    });
    var listas = document.querySelectorAll('[data-gesicomm-lista="ofertas_bump"]');
    for (var i = 0; i < listas.length; i++) renderizarLista(listas[i]);
    return cambio;
  }

  // El precio grande de la ficha tiene que seguir al paquete elegido. Antes
  // solo se actualizaba el total del botón, así que la página mostraba
  // "Gs 169.000" arriba y "Comprar ahora · Gs 250.000" abajo: el cliente lo
  // lee como un error y desconfía. Solo toca los binds SUELTOS (los de
  // adentro de una lista son de esa lista y los pinta ella).
  function pintarPrecioElegido() {
    if (!productoActual || !hayPaquetes()) return;
    var paquete = paqueteActual();
    var valores = {
      precio: formatoPrecio(paquete ? paquete.precio_efectivo : precioDe(productoActual, varianteElegida)),
      precio_antes: paquete ? formatoPrecio(paquete.precio_antes) : '',
      por_unidad: paquete && Number(paquete.por_unidad) > 0 ? formatoPrecio(paquete.por_unidad) + ' c/u' : '',
    };
    for (var campo in valores) {
      if (!Object.prototype.hasOwnProperty.call(valores, campo)) continue;
      var els = document.querySelectorAll('[data-gesicomm-bind="' + campo + '"]');
      for (var i = 0; i < els.length; i++) {
        if (els[i].closest('[data-gesicomm-lista]')) continue;
        els[i].textContent = valores[campo];
        // Sin valor (1 unidad no tiene "antes") el elemento estorba.
        els[i].style.display = valores[campo] ? '' : 'none';
      }
    }
  }

  function pintarTotal() {
    var destinos = document.querySelectorAll('[data-gesicomm-total]');
    if (!productoActual) return;
    var input = document.querySelector('[data-gesicomm-cantidad-input]');
    var n = input && !hayPaquetes() ? parseInt(input.value, 10) : 1;
    var paquete = paqueteActual();
    var totalProducto = paquete
      ? (Number(paquete.precio_efectivo) || 0)
      : (Number(precioDe(productoActual, varianteElegida)) || 0) * (n > 0 ? Math.min(n, 99) : 1);
    var sumados = 0;
    var totalBumps = 0;
    (productoActual.ofertas || []).forEach(function (o) {
      if (bumpsElegidos[o.id]) { totalBumps += Number(o.precio_efectivo) || 0; sumados++; }
    });
    for (var i = 0; i < destinos.length; i++) {
      destinos[i].textContent = formatoPrecio(totalConDescuentoBoton(totalProducto, descuentoDeElemento(destinos[i])) + totalBumps);
    }
    pintarTotalBotonesCheckout(totalProducto, totalBumps);
    // El texto del botón nombra TODO lo que se compra: "Comprar Pack x2 + 1
    // oferta". Antes decía solo el paquete y el total incluía además los
    // order bumps marcados, así que el precio de arriba (Gs 250.000) y el
    // del botón (Gs 370.000) no coincidían y no había forma de saber por qué.
    var ctas = document.querySelectorAll('[data-gesicomm-cta]');
    for (var j = 0; j < ctas.length; j++) {
      var original = (productoActual && productoActual.cta_texto) || ctas[j].getAttribute('data-gesicomm-cta-original') || ctas[j].textContent || 'Comprar ahora';
      ctas[j].setAttribute('data-gesicomm-cta-original', original);
      var titulo = null;
      if (paquete) opcionesDePaquete().forEach(function (op) { if (String(op.id) === String(paquete.id)) titulo = op.titulo; });
      var texto = titulo ? 'Comprar ' + titulo : original;
      if (sumados) texto += ' + ' + sumados + (sumados === 1 ? ' oferta' : ' ofertas');
      ctas[j].textContent = texto;
    }
    pintarPrecioElegido();
    pintarTotalBarraCompra(totalProducto + totalBumps, sumados > 0);
  }

  // La barra fija de compra (abajo, en el celular) muestra lo mismo que el
  // botón: el total con los order bumps tildados. Con solo el precio del
  // producto decía Gs 420.000 mientras el botón decía Gs 445.000.
  function pintarTotalBarraCompra(total, conBumps) {
    if (!(total > 0)) return;
    var barras = document.querySelectorAll('.sticky-compra, [data-gesicomm-barra-compra]');
    for (var i = 0; i < barras.length; i++) {
      var precios = barras[i].querySelectorAll('[data-gesicomm-bind="precio"]');
      for (var j = 0; j < precios.length; j++) {
        precios[j].textContent = formatoPrecio(total);
        precios[j].style.display = '';
      }
      // El tachado es el "antes" del producto: con bumps sumados ya no se
      // compara con el total, así que se oculta mientras estén tildados.
      var antes = barras[i].querySelectorAll('[data-gesicomm-bind="precio_antes"]');
      for (var k = 0; k < antes.length; k++) {
        antes[k].style.visibility = conBumps ? 'hidden' : '';
      }
    }
  }

  // Sin pago anticipado el botón principal (el que trae data-gesicomm-total)
  // queda oculto, y marcar un order bump no cambiaba ningún precio a la vista.
  // El botón que ocupa su lugar (el primero que cobra contra entrega, ver
  // acomodarCompraSinAnticipado) muestra el mismo total en vivo:
  // "Pago contra entrega · Gs 445.000". Los demás botones no cambian.
  function pintarTotalBotonesCheckout(totalProducto, totalBumps) {
    var principalOculto = !!document.querySelector('[data-gesicomm-boton-principal-pago][data-gesicomm-pago-bloqueado]')
      || !document.querySelector('[data-gesicomm-boton-principal-pago]');
    var reemplazo = document.querySelector('[data-gesicomm-pago-promovido]')
      || document.querySelector('[data-gesicomm-accion-pago="checkout"]:not([data-gesicomm-pago-bloqueado])');
    var botones = document.querySelectorAll('[data-gesicomm-accion-pago="checkout"]');
    for (var i = 0; i < botones.length; i++) {
      var marca = botones[i].querySelector('[data-gesicomm-total-pago]');
      if (!principalOculto || botones[i] !== reemplazo || botones[i].querySelector('[data-gesicomm-total]') || !(totalProducto > 0)) {
        if (marca) marca.parentNode.removeChild(marca);
        continue;
      }
      if (!marca) {
        marca = document.createElement('span');
        marca.setAttribute('data-gesicomm-total-pago', '');
        botones[i].appendChild(marca);
      }
      marca.textContent = ' · ' + formatoPrecio(totalConDescuentoBoton(totalProducto, descuentoDeElemento(botones[i])) + totalBumps);
    }
  }

  function normalizarRating(valor, fallback) {
    var crudo = String(valor == null ? '' : valor).replace(',', '.').trim();
    // Sin dato no es un 0 (Number('') da 0): vale el respaldo.
    var n = crudo === '' ? NaN : Number(crudo);
    var base = Number.isFinite(n) ? n : Number(fallback);
    if (!Number.isFinite(base)) base = 5;
    return Math.max(1, Math.min(5, Math.round(base * 10) / 10));
  }

  function formatoRating(valor) {
    return normalizarRating(valor, 5).toLocaleString('es-PY', { maximumFractionDigits: 1 });
  }

  function estrellasHtml(rating) {
    var n = normalizarRating(rating, 5);
    var partes = [];
    for (var i = 1; i <= 5; i++) {
      var fill = Math.max(0, Math.min(100, (n - (i - 1)) * 100));
      // El relleno va escrito en cada estrella y no solo en la clase .gc-star:
      // el CSS de la ficha se guarda con la landing, y las guardadas antes de
      // que existiera esa regla mostraban siempre las cinco estrellas llenas.
      var relleno = fill.toFixed(2) + '%';
      partes.push('<span class="gc-star" style="--fill:' + relleno + ';display:inline-block;'
        + 'background:linear-gradient(90deg,currentColor ' + relleno + ',rgba(148,163,184,.45) ' + relleno + ');'
        + '-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent">★</span>');
    }
    return '<span class="gc-stars-meter" aria-hidden="true">' + partes.join('') + '</span>';
  }

  function aplicarBind(el, item, extra) {
    var campo = el.getAttribute('data-gesicomm-bind');
    var valor = null;
    var variante = extra && extra.variante;
    // item.vacios: textos de la ficha que el comercio borró a propósito en el
    // panel (ver presentacionComercial). Vacío = no se dibuja; sin esto cada
    // caso de abajo lo volvía a llenar con su texto de respaldo.
    var vacios = Array.isArray(item.vacios) ? item.vacios : [];
    function vaciado(c) { return vacios.indexOf(c) !== -1; }
    if (vaciado(campo)) {
      el.textContent = '';
      el.style.display = 'none';
      return;
    }
    switch (campo) {
      case 'nombre': valor = item.titulo_comercial || item.nombre; break;
      case 'descripcion': valor = item.mensaje_comercial || item.descripcion; break;
      // Texto principal de la ficha: el mensaje comercial de esta landing si
      // lo hay; si no, la descripción completa del producto, o la corta.
      case 'descripcion_ficha': valor = vaciado('mensaje_comercial') ? '' : (item.mensaje_comercial || item.descripcion_ficha || item.descripcion_larga || item.descripcion); break;
      case 'insignia_principal': valor = item.insignia_principal || item.categoria || ''; break;
      case 'resenas_texto': valor = item.resenas_texto || ''; break;
      case 'resenas_estrellas': valor = normalizarRating(item.resenas_calificacion, 5); break;
      case 'estrellas': valor = normalizarRating(item.calificacion || item.estrellas, 5); break;
      // El banner de portada no lleva botón si el comercio no le puso texto
      // (vacío = no se muestra); el "Comprar ahora" es solo para productos.
      case 'cta_texto': valor = item.cta_texto || (item.es_banner ? '' : 'Comprar ahora'); break;
      case 'agregar_carrito_texto': valor = item.agregar_carrito_texto || 'Agregar al carrito'; break;
      case 'beneficios_kicker': valor = item.beneficios_kicker || 'Por qué elegirlo'; break;
      case 'beneficios_titulo': valor = item.beneficios_titulo || 'Lo que vas a notar.'; break;
      case 'beneficios_subtitulo': valor = item.beneficios_subtitulo || ''; break;
      case 'urgencia_kicker': valor = item.urgencia_kicker || 'Oferta por tiempo limitado'; break;
      case 'urgencia_titulo': valor = item.urgencia_titulo || 'Reservá esta condición antes de que termine.'; break;
      case 'urgencia_texto': valor = item.urgencia_texto || 'Aprovechá antes de que vuelva a su precio normal.'; break;
      case 'urgencia_horas': valor = item.urgencia_horas || '1'; break;
      case 'urgencia_minutos': valor = item.urgencia_minutos || '59'; break;
      case 'urgencia_segundos': valor = item.urgencia_segundos || '58'; break;
      case 'opiniones_kicker': valor = item.opiniones_kicker || 'Opiniones'; break;
      case 'opiniones_titulo': valor = item.opiniones_titulo || 'Personas que ya lo probaron.'; break;
      case 'opiniones_subtitulo': valor = item.opiniones_subtitulo || ''; break;
      case 'preguntas_kicker': valor = item.preguntas_kicker || 'Resolvemos tus dudas'; break;
      case 'preguntas_titulo': valor = item.preguntas_titulo || 'Preguntas frecuentes'; break;
      case 'preguntas_subtitulo': valor = item.preguntas_subtitulo || ''; break;
      case 'precio':
        // Una venta cruzada de regalo vale 0 y formatoPrecio devuelve '' para
        // el 0 (ahí significa "sin precio cargado"). En la tarjeta del bump
        // eso dejaba el precio en blanco en vez de anunciar el regalo.
        valor = esRegaloRuntime(item)
          ? 'GRATIS'
          : formatoPrecio(item.precio_efectivo !== undefined ? item.precio_efectivo : precioDe(item, variante));
        break;
      case 'precio_unitario': valor = formatoPrecio(item.precio_unitario); break;
      case 'subtotal': valor = formatoPrecio(item.subtotal); break;
      case 'precio_antes': valor = formatoPrecio(item.precio_antes || item.precio_normal); break;
      case 'precio_separado': valor = formatoPrecio(item.precio_separado); break;
      case 'por_unidad': valor = Number(item.por_unidad) > 0 ? formatoPrecio(item.por_unidad) + ' c/u' : ''; break;
      case 'badge_precio':
        valor = vaciado('insignia_secundaria') ? '' : item.insignia_secundaria || (!(Number(item.ahorro) > 0) ? ''
          : (Number(item.precio_antes || 0) < 750000 && Number(item.descuento_pct) > 0
            ? 'Ahorrás ' + Number(item.descuento_pct).toLocaleString('es-PY', { maximumFractionDigits: 15 }) + '%'
            : 'Ahorrás ' + formatoPrecio(item.ahorro)));
        break;
      case 'descuento': valor = item.insignia_secundaria || item.insignia_principal || (Number(item.descuento_pct) > 0 ? '-' + Number(item.descuento_pct).toLocaleString('es-PY', { maximumFractionDigits: 15 }) + '%' : ''); break;
      case 'ahorro': valor = Number(item.ahorro) > 0 ? 'Ahorrás ' + formatoPrecio(item.ahorro) : ''; break;
      // Cómo se ve más grande el mismo ahorro ("regla del 100", J. Berger):
      // en productos baratos el %, en caros el monto. Umbral ≈ USD 100.
      case 'ahorro_texto':
        valor = !(Number(item.ahorro) > 0) ? ''
          : (Number(item.precio_antes || 0) < 750000 && Number(item.descuento_pct) > 0
            ? 'Ahorrás ' + Number(item.descuento_pct).toLocaleString('es-PY', { maximumFractionDigits: 15 }) + '%'
            : 'Ahorrás ' + formatoPrecio(item.ahorro));
        break;
      case 'stock': valor = item.stock === null || item.stock === undefined ? '' : String(item.stock); break;
      case 'incluye': valor = Array.isArray(item.productos_incluidos) ? item.productos_incluidos.join(', ') : ''; break;
      case 'imagen': valor = item.imagen || item.url_imagen || ''; break;
      case 'video': valor = item.video || item.video_url || (item.tipo_medio === 'video' ? item.imagen : ''); break;
      case 'url': valor = item.url || ''; break;
      case 'categoria_url': valor = item.categoria_url || ''; break;
      case 'enlace': valor = item.enlace || item.url || ''; break;
      default: valor = item[campo];
    }
    var vacio = valor === null || valor === undefined || valor === '';

    if (campo === 'resenas_estrellas' || campo === 'estrellas') {
      var rating = normalizarRating(valor, 5);
      el.style.display = '';
      el.setAttribute('aria-label', formatoRating(rating) + ' de 5 estrellas');
      el.innerHTML = estrellasHtml(rating);
      return;
    }

    if (campo === 'imagen') {
      var src = urlSegura(valor);
      if (el.tagName === 'IMG') {
        var mediaReco = el.closest && el.closest('.lv-reco-media, .lv-shop-media');
        if (mediaReco) mediaReco.classList.remove('is-missing-image');
        if (item.tipo_medio === 'video') { el.style.display = 'none'; return; }
        if (src) {
          el.style.display = '';
          el.src = src;
          if (!el.alt) el.alt = item.nombre || '';
          if (mediaReco && !el.getAttribute('data-gesicomm-img-fallback')) {
            el.setAttribute('data-gesicomm-img-fallback', '1');
            el.addEventListener('error', function () {
              var wrap = this.closest && this.closest('.lv-reco-media, .lv-shop-media');
              if (wrap) wrap.classList.add('is-missing-image');
              this.style.display = 'none';
            });
            el.addEventListener('load', function () {
              var wrap = this.closest && this.closest('.lv-reco-media, .lv-shop-media');
              if (wrap) wrap.classList.remove('is-missing-image');
              this.style.display = '';
            });
          }
          // Posición de recorte configurable (RF-GEN-02/banner): hoy solo la
          // trae el banner del Inicio; el resto de los "imagen" (producto,
          // catálogo) no tiene item.posicion y el estilo por defecto no cambia.
          if (item.posicion) el.style.objectPosition = item.posicion;
        } else {
          el.style.display = 'none';
          if (mediaReco) mediaReco.classList.add('is-missing-image');
        }
      } else if (src) {
        el.style.backgroundImage = 'url("' + src.replace(/"/g, '%22') + '")';
        if (item.posicion) el.style.backgroundPosition = item.posicion;
      }
      return;
    }
    if (campo === 'video') {
      var videoSrc = urlSegura(valor);
      if (el.tagName === 'VIDEO') {
        if (videoSrc && item.tipo_medio === 'video') {
          el.src = videoSrc;
          el.style.display = '';
          if (item.posicion) el.style.objectPosition = item.posicion;
          el.muted = true;
          el.setAttribute('muted', '');
          el.setAttribute('playsinline', '');
          var p = el.play && el.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          el.style.display = 'none';
        }
      }
      return;
    }
    if (campo === 'url' || campo === 'enlace' || campo === 'categoria_url') {
      if (el.tagName === 'A' && urlSegura(valor)) el.setAttribute('href', valor);
      if (campo === 'url' && item.id && !el.hasAttribute('data-gesicomm-ver') && !el.closest('.payment-actions, .contact-actions')) el.setAttribute('data-gesicomm-ver', item.id || '');
      return;
    }
    if (campo === 'icono') {
      var iconoTexto = String(valor || '').trim();
      el.textContent = '';
      if (!iconoTexto) { el.style.display = 'none'; return; }
      el.style.display = '';
      if (/^(fa[srbld]?\s|fa-)/i.test(iconoTexto) && /^[a-z0-9_\-\s]+$/i.test(iconoTexto)) {
        var icono = document.createElement('i');
        icono.className = iconoTexto;
        icono.setAttribute('aria-hidden', 'true');
        el.appendChild(icono);
      } else {
        el.textContent = iconoTexto;
      }
      return;
    }
    // Campos opcionales: si no hay dato, el elemento desaparece en vez de
    // quedar un "Gs " o una etiqueta vacía colgando en el diseño.
    if (vacio) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.textContent = String(valor);
  }

  function bindDentro(raiz, item, extra) {
    if (raiz.hasAttribute && raiz.hasAttribute('data-gesicomm-bind')) aplicarBind(raiz, item, extra);
    var els = raiz.querySelectorAll('[data-gesicomm-bind]');
    for (var i = 0; i < els.length; i++) {
      // Un bind que vive dentro de OTRA lista anidada es de esa lista.
      var lista = els[i].closest('[data-gesicomm-lista]');
      if (lista && lista !== raiz && raiz.contains(lista)) continue;
      aplicarBind(els[i], item, extra);
    }
    if (raiz.classList && raiz.classList.contains('home-combo-card')) prepararTarjetaCombo(raiz, item);
    if (raiz.classList && raiz.classList.contains('trust-card')) prepararBeneficioConfianza(raiz, item);
  }

  function configCombosInicio() {
    var c = inicioConfig().combos || {};
    return { modo: c.modo === 'manual' ? 'manual' : 'todos', items: Array.isArray(c.items) ? c.items : [],
      columnas: Math.max(1, Math.min(6, Math.floor(Number(c.columnas) || 3))), filas: Math.max(1, Math.min(8, Math.floor(Number(c.filas) || 1))),
      limite: Math.max(1, Math.min(48, Math.floor(Number(c.limite) || 3))),
      imagen_modo: 'portada', mostrar_incluidos: c.mostrar_incluidos !== false,
      mostrar_ahorro: c.mostrar_ahorro !== false, mostrar_descripcion: c.mostrar_descripcion !== false };
  }
  function prepararSeccionCombos() {
    var seccion = document.querySelector('[data-gesicomm-bloque="combos"]');
    if (!seccion) return;
    // Los diseños guardados pueden conservar tarjetas genéricas que ignoran
    // los controles de este bloque. Actualizar solo su plantilla de combos.
    var plantillasCombo = seccion.querySelectorAll('[data-gesicomm-lista="combos"] > template');
    for (var pc = 0; pc < plantillasCombo.length; pc++) {
      var tplCombo = plantillasCombo[pc];
      if (plantillas && plantillas.combo && !tplCombo.content.querySelector('.home-combo-card [data-combo="incluye"]')) {
        tplCombo.innerHTML = plantillas.combo;
        tplCombo.parentNode.classList.remove('product-grid', 'spotlight-grid', 'lv-shop-grid');
        tplCombo.parentNode.classList.add('home-combo-grid');
      }
    }
    seccion.classList.add('home-combos');
    var encabezadoCombos = seccion.querySelector('.section-heading');
    if (encabezadoCombos) {
      var textosCombos = encabezadoCombos.querySelector('div');
      if (textosCombos && !textosCombos.querySelector('.home-combos-eyebrow')) {
        var rotuloCombos = document.createElement('p'); rotuloCombos.className = 'home-combos-eyebrow'; textosCombos.insertBefore(rotuloCombos, textosCombos.firstChild);
      }
      if (textosCombos && !textosCombos.querySelector('p:not(.home-combos-eyebrow)')) textosCombos.appendChild(document.createElement('p'));
      if (!encabezadoCombos.querySelector('.home-combos-explore')) {
        var enlaceCombos = document.createElement('a'); enlaceCombos.className = 'home-combos-explore'; enlaceCombos.href = '/catalogo?tipo=combo'; enlaceCombos.setAttribute('data-gesicomm-link', 'catalogo'); encabezadoCombos.appendChild(enlaceCombos);
      }
    }
    if (!seccion.querySelector('.home-combos-note')) {
      var pieCombos = document.createElement('p'); pieCombos.className = 'home-combos-note'; seccion.appendChild(pieCombos);
    }
    var c = inicioConfig().combos || {}, cfg = configCombosInicio();
    [['kicker', '.home-combos-eyebrow', 'TODO EN UN COMBO'], ['titulo', '.section-heading h2', 'Juntos convienen más.'],
      ['descripcion', '.section-heading > div > p:not(.home-combos-eyebrow)', 'Elegí un combo listo para vos y descubrí todo lo que incluye.'],
      ['enlace_texto', '.home-combos-explore', 'Ver todos los combos'], ['pie', '.home-combos-note', 'Varios productos juntos en un solo pedido']].forEach(function (def) {
        var el = seccion.querySelector(def[1]); if (!el) return;
        var texto = typeof c[def[0]] === 'string' ? c[def[0]] : def[2];
        el.textContent = texto; el.hidden = !texto.trim();
      });
    var grid = seccion.querySelector('.home-combo-grid');
    if (grid) { grid.style.setProperty('--combo-columnas', String(cfg.columnas)); grid.style.setProperty('--combo-columnas-tablet', String(Math.min(2, cfg.columnas))); }
    var listas = seccion.querySelectorAll('[data-gesicomm-lista="combos"]');
    for (var i = 0; i < listas.length; i++) listas[i].setAttribute('data-gesicomm-limite', String(Math.min(cfg.limite, cfg.columnas * cfg.filas)));
  }
  function prepararTarjetaCombo(raiz, item) {
    var cfg = configCombosInicio();
    var componentes = Array.isArray(item.combo_incluye) && item.combo_incluye.length ? item.combo_incluye : (item.productos_incluidos || []).map(function (nombre) { return { nombre: nombre }; });
    function poner(clave, texto) {
      var el = raiz.querySelector('[data-combo="' + clave + '"]');
      if (el) { el.textContent = texto || ''; el.hidden = !texto; }
    }
    var unidades = componentes.reduce(function (s, p) { return s + (Number(p.cantidad_unidades) || Number(String(p.cantidad || '').replace(/^x/, '')) || 1); }, 0);
    poner('cantidad', unidades ? 'COMBO · ' + unidades + (unidades === 1 ? ' PRODUCTO' : ' PRODUCTOS') : 'COMBO');
    poner('etiqueta', item.etiqueta || 'Pack completo');
    var incluye = raiz.querySelector('[data-combo="incluye"]');
    incluye.textContent = '';
    componentes.forEach(function (p) {
      var li = document.createElement('li'); li.textContent = p.nombre + (p.cantidad ? ' · ' + p.cantidad : ''); incluye.appendChild(li);
    });
    raiz.querySelector('.home-combo-includes').hidden = !componentes.length || !cfg.mostrar_incluidos;
    var descripcion = raiz.querySelector('.home-combo-description');
    if (descripcion) { descripcion.textContent = item.descripcion || item.propuesta_valor || ''; descripcion.style.display = ''; descripcion.hidden = !cfg.mostrar_descripcion || !descripcion.textContent; }
    var fotos = raiz.querySelector('[data-combo="imagenes"]'); fotos.textContent = '';
    var tienePortada = !!urlSegura(item.imagen);
    var conImagen = tienePortada ? [{ nombre: item.nombre, imagen: item.imagen }] : componentes.slice(0, 4);
    if (!conImagen.length) conImagen = [{ nombre: item.nombre, imagen: item.imagen }];
    fotos.classList.toggle('has-many', conImagen.length > 2);
    fotos.classList.toggle('is-cover', tienePortada);
    var visual = raiz.querySelector('.home-combo-visual');
    if (visual) visual.classList.toggle('has-cover', tienePortada);
    conImagen.forEach(function (p, i) {
      if (i) { var mas = document.createElement('span'); mas.className = 'home-combo-plus'; mas.textContent = '+'; mas.setAttribute('aria-hidden', 'true'); fotos.appendChild(mas); }
      var tile = document.createElement('div'); tile.className = 'home-combo-tile';
      var src = urlSegura(p.imagen);
      if (src) { var img = document.createElement('img'); img.src = src; img.alt = p.nombre || item.nombre; img.loading = 'lazy'; tile.appendChild(img); }
      else { var nombre = document.createElement('span'); nombre.className = 'home-combo-image-fallback'; nombre.textContent = p.nombre || item.nombre; tile.appendChild(nombre); }
      fotos.appendChild(tile);
    });
    var antes = Number(item.precio_antes) || Number(item.precio_separado) || 0;
    var precio = Number(item.precio) || 0;
    var ahorro = precio > 0 && antes > precio ? antes - precio : 0;
    poner('antes', ahorro && cfg.mostrar_ahorro ? formatoPrecio(antes) : '');
    poner('ahorro', ahorro && cfg.mostrar_ahorro ? 'Ahorrás ' + formatoPrecio(ahorro) : '');
    poner('descuento', ahorro && cfg.mostrar_ahorro ? 'AHORRÁ ' + Math.round(ahorro * 100 / antes) + '%' : '');
  }

  function imagenesDeProducto(item) {
    var imgs = [];
    function agregar(url) {
      var segura = urlSegura(url);
      if (segura && imgs.indexOf(segura) === -1) imgs.push(segura);
    }
    agregar(item && (item.imagen || item.url_imagen));
    var galeria = item && item.imagenes_url;
    if (Array.isArray(galeria)) {
      for (var i = 0; i < galeria.length; i++) agregar(galeria[i]);
    }
    return imgs;
  }

  // Activo no alcanza: una fecha fija ya pasada tiene que dejar de aplicar
  // (si no, el contador queda clavado en 00h 00m 00s para siempre). Con
  // "renovar cada visita" no hay fecha que vencer, siempre vigente. Sin
  // fecha cargada todavía (demo, antes de confirmar) tampoco está vencida.
  function urgenciaVigente(config) {
    if (!config || !config.activo) return false;
    if (config.renovar_cada_visita) return true;
    var fin = Date.parse(config.fin_at);
    return !isFinite(fin) || fin > Date.now();
  }

  function actualizarOfertasVencidas() {
    var config = datos.venta && datos.venta.urgencia;
    var vencida = config && config.activo && !config.renovar_cada_visita && isFinite(Date.parse(config.fin_at)) && !urgenciaVigente(config);
    var ids = config && Array.isArray(config.productos) && config.productos.length ? config.productos : [config && (config.producto_id || config.content_id)].filter(Boolean);
    var items = productos.concat(conocidos || [], catalogoVista.items || [], productoActual ? [productoActual] : []);
    items.forEach(function (item) {
      if (!item) return;
      if (item.__ofertaFlashOriginal) Object.assign(item, item.__ofertaFlashOriginal);
      var aplica = !ids.length || ids.some(function (id) { return [item.id, item.content_id, (item.tipo || 'producto') + '-' + item.referencia_id].some(function (valor) { return String(id) === String(valor); }); });
      if (!vencida || !aplica) return;
      if (!item.__ofertaFlashOriginal) item.__ofertaFlashOriginal = { precio_antes: item.precio_antes, descuento_pct: item.descuento_pct, ahorro: item.ahorro, etiqueta: item.etiqueta, insignia_principal: item.insignia_principal, insignia_secundaria: item.insignia_secundaria };
      item.precio_antes = null;
      item.descuento_pct = 0;
      item.ahorro = 0;
      item.etiqueta = String(item.etiqueta || '').split(',').filter(function (t) { return t.trim().toLowerCase() !== 'oferta'; }).join(',');
      ['insignia_principal', 'insignia_secundaria'].forEach(function (campo) {
        if (/^(oferta|oferta flash|descuento|promoción|promocion|\d+%\s*(off|de descuento)?)$/i.test(String(item[campo] || '').trim())) item[campo] = '';
      });
    });
    if (vencida) document.querySelectorAll('.gc-card-countdown').forEach(function (el) { el.remove(); });
  }

  function productoAplicaUrgencia(item, config) {
    if (!item || !config || !config.activo || !urgenciaVigente(config)) return false;
    var ids = Array.isArray(config.productos) ? config.productos : [];
    if (ids.length) {
      for (var i = 0; i < ids.length; i++) {
        if (String(item.id) === String(ids[i]) || String(item.content_id || '') === String(ids[i])) return true;
      }
      return false;
    }
    var id = config.producto_id || config.content_id;
    if (!id) return true;
    return String(item.id) === String(id) || String(item.content_id || '') === String(id);
  }

  function prepararTarjetaProducto(raiz, item) {
    if (!raiz || !item) return;
    if (raiz.classList.contains('home-combo-card')) return;
    var contenido = raiz.querySelector('.product-content, .limited-offer-copy, .hero-card-copy');
    var esProductCard = !!(raiz.classList && raiz.classList.contains('product-card'));
    if (item.titulo_comercial || item.mensaje_comercial || item.insignia_principal || item.insignia_secundaria || item.cta_texto) {
      raiz.classList.add('has-commercial-presentation');
    }
    raiz.querySelectorAll('[data-gesicomm-bind="etiqueta"], .product-category').forEach(function (el) { el.style.setProperty('display', 'none', 'important'); });
    if (item.titulo_comercial) raiz.querySelectorAll('[data-gesicomm-bind="nombre"]').forEach(function (el) { el.textContent = item.titulo_comercial; });
    if (contenido) {
      var tituloCard = contenido.querySelector('[data-gesicomm-bind="nombre"]');
      if (!contenido.querySelector('.gc-product-availability')) {
        var disponibilidadCard = document.createElement('p');
        disponibilidadCard.className = 'gc-product-availability';
        disponibilidadCard.textContent = item.stock !== null && item.stock !== undefined && Number(item.stock) <= 0 ? 'Sin stock por ahora' : 'Disponible';
        if (tituloCard) tituloCard.insertAdjacentElement('afterend', disponibilidadCard);
        else contenido.prepend(disponibilidadCard);
      }
      var tieneDescripcionPropia = !!contenido.querySelector('[data-gesicomm-bind="descripcion"], .product-description');
      var textoComercial = item.mensaje_comercial || item.propuesta_valor || (!tieneDescripcionPropia ? item.descripcion : '');
      if (!esProductCard && textoComercial && !contenido.querySelector('.gc-commercial-copy')) {
        if (item.mensaje_comercial) {
          contenido.querySelectorAll('[data-gesicomm-bind="descripcion"]').forEach(function (el) { el.style.setProperty('display', 'none', 'important'); });
        }
        var mensaje = document.createElement('p');
        mensaje.className = 'gc-commercial-copy'; mensaje.textContent = textoComercial;
        var disponibilidadExistente = contenido.querySelector('.gc-product-availability');
        if (disponibilidadExistente) disponibilidadExistente.insertAdjacentElement('afterend', mensaje);
        else if (tituloCard) tituloCard.insertAdjacentElement('afterend', mensaje);
        else contenido.prepend(mensaje);
      }
      var antes = Number(item.precio_antes), precio = Number(item.precio);
      var ahorro = antes > precio && precio > 0 ? antes - precio : 0;
      if (ahorro) raiz.classList.add('has-card-offer');
      if (ahorro && !contenido.querySelector('[data-gesicomm-bind="precio_antes"], .price-old')) {
        var precioActual = contenido.querySelector('[data-gesicomm-bind="precio"], .price');
        var precioAnterior = document.createElement('span');
        precioAnterior.className = 'price-old gc-runtime-price-old';
        precioAnterior.textContent = formatoPrecio(antes);
        if (precioActual && precioActual.parentNode) precioActual.parentNode.insertBefore(precioAnterior, precioActual.nextSibling);
        else contenido.appendChild(precioAnterior);
      }
      var media = raiz.querySelector('.product-image, .product-media, .product__media, .card__media, .catalog-card__media, .media, .thumb, .image');
      if (media && !media.querySelector('.gc-card-media-badges')) {
        var textoBadge = '';
        if (ahorro) textoBadge = '-' + formatoDescuento(antes, precio) + '%';
        else if (item.etiqueta) textoBadge = String(item.etiqueta).split(',')[0].trim();
        else if (item.insignia_principal && item.insignia_principal !== 'Oferta') textoBadge = item.insignia_principal;
        if (textoBadge) {
          var mediaBadges = document.createElement('div');
          mediaBadges.className = 'gc-card-media-badges';
          var mediaBadge = document.createElement('span');
          mediaBadge.textContent = textoBadge;
          mediaBadges.appendChild(mediaBadge);
          media.appendChild(mediaBadges);
        }
      }
      var insignias = [item.insignia_principal || item.insignia_secundaria].filter(function (valor) {
        return valor && (valor !== 'Oferta' || ahorro > 0) && (valor !== 'Envío gratis' || item.envio_incluido);
      });
      // Las tarjetas ya tienen un badge dentro de la imagen. Agregar otro
      // contenedor antes de la foto crea una franja y duplica la insignia.
      if (!esProductCard && insignias.length && !raiz.querySelector('.gc-commercial-badges')) {
        raiz.querySelectorAll('.product-badge').forEach(function (el) { el.style.setProperty('display', 'none', 'important'); });
        var badges = document.createElement('div'); badges.className = 'gc-commercial-badges';
        insignias.forEach(function (valor) {
          var badge = document.createElement('span'); badge.textContent = valor === 'Oferta' ? 'Oferta · ' + formatoDescuento(antes, precio) + '% OFF' : valor;
          badges.appendChild(badge);
        });
        raiz.prepend(badges);
      }
      if (ahorro && !contenido.querySelector('.gc-commercial-saving')) {
        var saving = document.createElement('p'); saving.className = 'gc-commercial-saving'; saving.textContent = 'Ahorrás ' + formatoPrecio(ahorro);
        var footer = contenido.querySelector('.product-footer, .limited-offer-prices');
        var ctaFooter = footer && footer.querySelector('[data-gesicomm-comprar], [data-gesicomm-agregar], .button-primary');
        if (footer && ctaFooter) footer.insertBefore(saving, ctaFooter);
        else if (footer) footer.appendChild(saving);
        else contenido.appendChild(saving);
      }
      var urgencia = datos.venta && datos.venta.urgencia;
      // Con "renovar cada visita" ya no hace falta fin_at: finCountdown()
      // usa la duración por visita (con 2h de default) aunque no haya
      // ninguna fecha cargada.
      var urgenciaConDestino = urgencia && (urgencia.renovar_cada_visita || urgencia.fin_at);
      if (productoAplicaUrgencia(item, urgencia) && urgenciaConDestino && !contenido.querySelector('.gc-card-countdown')) {
        var cardCountdown = document.createElement('div');
        cardCountdown.className = 'gc-card-countdown';
        cardCountdown.setAttribute('data-gesicomm-countdown', '');
        var tituloCountdown = document.createElement('strong');
        tituloCountdown.textContent = urgencia.titulo || 'Esta oferta termina pronto';
        var textoCountdown = document.createElement('span');
        textoCountdown.textContent = urgencia.texto || 'Aprovechá antes de que vuelva a su precio normal.';
        var tiempoCountdown = document.createElement('em');
        tiempoCountdown.innerHTML = '<b data-gesicomm-countdown-parte="horas">--</b>h <b data-gesicomm-countdown-parte="minutos">--</b>m <b data-gesicomm-countdown-parte="segundos">--</b>s';
        cardCountdown.appendChild(tituloCountdown);
        cardCountdown.appendChild(textoCountdown);
        cardCountdown.appendChild(tiempoCountdown);
        var footerCountdown = contenido.querySelector('.product-footer, .limited-offer-prices');
        if (footerCountdown) footerCountdown.insertAdjacentElement('beforebegin', cardCountdown);
        else contenido.appendChild(cardCountdown);
      }
      if (item.cta_texto) {
        contenido.querySelectorAll('[data-gesicomm-comprar]').forEach(function (btn) { btn.textContent = item.cta_texto; });
      }
      if (esProductCard) {
        contenido.querySelectorAll('[data-gesicomm-comprar]').forEach(function (btn) {
          if (!btn.hasAttribute('data-gesicomm-metodo-pago')) {
            btn.textContent = 'Comprar ahora';
            btn.setAttribute('data-gesicomm-comprar-ver', '');
            raiz.classList.add('has-card-cta');
          }
        });
      }
      if (!esProductCard && (item.titulo_comercial || item.mensaje_comercial) && !contenido.querySelector('.gc-commercial-details')) {
        var detalles = document.createElement('button'); detalles.type = 'button'; detalles.className = 'gc-commercial-details';
        detalles.setAttribute('data-gesicomm-ver', item.id || ''); detalles.textContent = 'Ver producto →'; contenido.appendChild(detalles);
      }
    }
    if (item.envio_incluido && contenido && !contenido.querySelector('.gc-product-shipping')) {
      var envio = document.createElement('p');
      envio.className = 'gc-product-shipping';
      envio.textContent = 'Envío gratis';
      contenido.appendChild(envio);
    }
    if (raiz.hasAttribute('data-gesicomm-ver')) raiz.style.cursor = 'pointer';
    var imgs = imagenesDeProducto(item);
    if (imgs.length < 2) return;
    var img = raiz.matches && raiz.matches('img[data-gesicomm-bind="imagen"]')
      ? raiz
      : raiz.querySelector('img[data-gesicomm-bind="imagen"]');
    if (!img) return;
    img.setAttribute('data-gesicomm-carrusel', '');
    raiz.setAttribute('data-gesicomm-carrusel', '');
    var idx = 0;
    var timer = null;
    function mostrar(n) {
      idx = n % imgs.length;
      img.src = imgs[idx];
    }
    function iniciar() {
      if (timer) return;
      raiz.classList.add('is-previewing');
      mostrar(idx + 1);
      timer = setInterval(function () { mostrar(idx + 1); }, 900);
    }
    function parar() {
      if (timer) clearInterval(timer);
      timer = null;
      idx = 0;
      img.src = imgs[0];
      raiz.classList.remove('is-previewing');
    }
    raiz.addEventListener('mouseenter', iniciar);
    raiz.addEventListener('mouseleave', parar);
    raiz.addEventListener('focusin', iniciar);
    raiz.addEventListener('focusout', parar);
    raiz.addEventListener('touchstart', function () {
      iniciar();
      setTimeout(parar, 1800);
    }, false);
  }

  // Tarjeta de colección (.collection-card): al pasar el mouse, va mostrando
  // la imagen de cada producto de esa categoría, una por una.
  function prepararTarjetaColeccion(raiz, item) {
    if (!raiz || !item) return;
    var imgs = Array.isArray(item.imagenes) ? item.imagenes : [];
    if (imgs.length < 2) return;
    var idx = 0;
    var timer = null;
    function mostrar(n) {
      idx = n % imgs.length;
      raiz.style.backgroundImage = 'url("' + imgs[idx].replace(/"/g, '%22') + '")';
    }
    function iniciar() {
      if (timer) return;
      timer = setInterval(function () { mostrar(idx + 1); }, 900);
    }
    function parar() {
      if (timer) clearInterval(timer);
      timer = null;
      idx = 0;
      mostrar(0);
    }
    raiz.addEventListener('mouseenter', iniciar);
    raiz.addEventListener('mouseleave', parar);
    raiz.addEventListener('focusin', iniciar);
    raiz.addEventListener('focusout', parar);
  }

  // Countdown de oferta (data-gesicomm-countdown): el HTML trae la estructura,
  // no fechas ni JS propio. Si hay fecha real del producto, se usa esa; si no,
  // se muestra un countdown generado para mantener la estructura comercial de
  // la landing. Publicar con datos no confirmados se advierte en el editor.
  var COUNTDOWN_DEMO_MS = 2 * 60 * 60 * 1000;
  var countdownTimers = [];
  function dosDigitos(n) { return (n < 10 ? '0' : '') + n; }

  function countdownDemoMs(item) {
    if (!item) return COUNTDOWN_DEMO_MS;
    var horas = Math.max(0, parseInt(item.urgencia_horas, 10) || 0);
    var minutos = Math.max(0, Math.min(59, parseInt(item.urgencia_minutos, 10) || 0));
    var segundos = Math.max(0, Math.min(59, parseInt(item.urgencia_segundos, 10) || 0));
    var total = (horas * 3600 + minutos * 60 + segundos) * 1000;
    return total > 0 ? total : COUNTDOWN_DEMO_MS;
  }

  // Duración de cada ciclo renovable, con precisión de segundos.
  // Compatible con configuraciones antiguas que solo guardaban horas.
  function duracionUrgenciaMs(urgencia) {
    var horas = Math.max(0, parseInt(urgencia && urgencia.duracion_horas, 10) || 0);
    var minutos = Math.max(0, Math.min(59, parseInt(urgencia && urgencia.duracion_minutos, 10) || 0));
    var segundos = Math.max(0, Math.min(59, parseInt(urgencia && urgencia.duracion_segundos, 10) || 0));
    var total = (horas * 3600 + minutos * 60 + segundos) * 1000;
    return total > 0 ? total : COUNTDOWN_DEMO_MS;
  }

  // Ancla de la cuenta regresiva "por visita" (ver finCountdown): se fija la
  // primera vez que se calcula y se reutiliza mientras dure esta carga de
  // página, para que no se reinicie cada vez que se repinta la lista (tocar
  // una pestaña, paginar el catálogo). Una recarga real de página sí la
  // reinicia, porque este script se vuelve a ejecutar desde cero.
  var urgenciaDemoInicio = null;

  // onRenovar: solo para "renovar cada visita" — al llegar a cero, en vez
  // de quedar clavado en 00h 00m 00s hasta el próximo recargo de página,
  // arranca una vuelta nueva de la misma duración.
  function prepararCountdown(el, finMs, onRenovar) {
    var horas = el.querySelector('[data-gesicomm-countdown-parte="horas"]');
    var minutos = el.querySelector('[data-gesicomm-countdown-parte="minutos"]');
    var segundos = el.querySelector('[data-gesicomm-countdown-parte="segundos"]');
    if (el.__gesicommCountdownTimer) clearInterval(el.__gesicommCountdownTimer);
    el.style.display = '';
    function pintar() {
      var restante = finMs - Date.now();
      if (restante <= 0 && typeof onRenovar === 'function') {
        finMs = onRenovar();
        restante = finMs - Date.now();
      }
      el.__gesicommCountdownFin = finMs;
      el.setAttribute('data-gesicomm-countdown-fin', new Date(finMs).toISOString());
      el.setAttribute('data-gesicomm-countdown-vencido', restante <= 0 ? 'true' : 'false');
      var totalSeg = Math.max(0, Math.floor(restante / 1000));
      if (horas) horas.textContent = dosDigitos(Math.floor(totalSeg / 3600));
      if (minutos) minutos.textContent = dosDigitos(Math.floor((totalSeg % 3600) / 60));
      if (segundos) segundos.textContent = dosDigitos(totalSeg % 60);
      return restante > 0;
    }
    if (!pintar()) return;
    var timer = setInterval(function () { if (!pintar()) clearInterval(timer); }, 1000);
    el.__gesicommCountdownTimer = timer;
    countdownTimers.push(timer);
  }

  function finCountdown(urgencia, item) {
    if (urgencia && urgencia.activo) {
      var aplica = item
        ? productoAplicaUrgencia(item, urgencia)
        : true; // El reloj de la sección representa toda la oferta, aunque haya productos elegidos.
      if (aplica) {
        if (urgencia.renovar_cada_visita) {
          // El comercio eligió que la oferta se renueve sola: cuenta la
          // duración configurada desde que esta página se cargó, en vez de
          // depender de una fecha fija que termina vencida y se queda en 0
          // para siempre.
          if (!urgenciaDemoInicio) urgenciaDemoInicio = Date.now();
          return urgenciaDemoInicio + duracionUrgenciaMs(urgencia);
        }
        var real = Date.parse(urgencia.fin_at);
        if (isFinite(real)) return real; // Una fecha vencida termina en cero; no reinicia una demo de dos horas.
      } else if (item) {
        return NaN;
      }
    }
    return Date.now() + countdownDemoMs(item);
  }

  var vencimientoFlashTimer = null;
  function prepararCountdowns() {
    if (vencimientoFlashTimer) clearInterval(vencimientoFlashTimer);
    var configFlash = datos.venta && datos.venta.urgencia;
    // También vence en páginas que no incluyen un contador visible.
    if (configFlash && configFlash.activo && !configFlash.renovar_cada_visita && Date.parse(configFlash.fin_at) > Date.now()) {
      vencimientoFlashTimer = setInterval(function () {
        if (urgenciaVigente(configFlash)) return;
        clearInterval(vencimientoFlashTimer);
        actualizarOfertasVencidas();
        if (!paginado) aplicarLocal();
        renderizar();
        prepararCountdowns();
        aplicarBloquesInicio();
      }, 250);
    }
    countdownTimers.forEach(function (timer) { clearInterval(timer); });
    countdownTimers = [];
    var els = document.querySelectorAll('[data-gesicomm-countdown]');
    if (!els.length) return;
    var urgencia = datos.venta && datos.venta.urgencia;
    for (var i = 0; i < els.length; i++) {
      // La sección de ofertas flash envuelve su propia grilla con el mismo
      // data-gesicomm-lista para ocultarse entera cuando la selección queda
      // vacía (ver renderizarLista). Si también lleva data-gesicomm-countdown,
      // no la reaparezcamos acá: display='' pisaría ese ocultamiento y una
      // oferta vencida volvería a mostrarse con el reloj clavado en cero.
      if (els[i].hasAttribute('data-gesicomm-lista') && els[i].style.display === 'none') continue;
      var contItem = els[i].closest('[data-gesicomm-item]');
      var enFicha = !contItem && !!els[i].closest('[data-gesicomm-ficha-bloque="oferta_duracion"], [data-gesicomm-ficha-bloque="urgencia"], [data-gesicomm-ficha-bloque="precio"]');
      var item = contItem ? buscar(contItem.getAttribute('data-gesicomm-item')) : (enFicha ? productoActual : null);
      var duracionLocal = els[i].getAttribute('data-gesicomm-countdown-duracion');
      if (urgencia && urgencia.activo && !urgenciaVigente(urgencia)) {
        var idsFlash = urgencia.productos && urgencia.productos.length ? urgencia.productos : [urgencia.producto_id].filter(Boolean);
        if (!item || !idsFlash.length || idsFlash.some(function (id) { return String(item.id) === String(id) || String(item.content_id) === String(id); })) {
          els[i].style.display = 'none';
          continue;
        }
      }
      var finMs = finCountdown(urgencia, item);
      // Las fichas React declaran la misma duración que el editor de producto.
      if (duracionLocal != null && (!urgencia || !urgencia.activo || !isFinite(finMs))) finMs = Date.now() + Math.max(0, Number(duracionLocal) || 0) * 1000;
      var firma = JSON.stringify([urgencia || null, duracionLocal, item && item.id, item && item.urgencia_horas, item && item.urgencia_minutos, item && item.urgencia_segundos]);
      if (els[i].__gesicommCountdownFirma === firma && isFinite(els[i].__gesicommCountdownFin)) finMs = els[i].__gesicommCountdownFin;
      els[i].__gesicommCountdownFirma = firma;
      // El bloque de urgencia de la ficha lo prende o apaga el comercio desde
      // el editor: si la Oferta flash es de otros productos, usa la duración
      // cargada en la ficha en vez de desaparecer.
      if (!isFinite(finMs) && enFicha && item) finMs = Date.now() + countdownDemoMs(item);
      if (!isFinite(finMs)) { els[i].style.display = 'none'; continue; }
      var onRenovar = urgencia && urgencia.activo && urgencia.renovar_cada_visita
        ? function () { urgenciaDemoInicio = Date.now(); return urgenciaDemoInicio + duracionUrgenciaMs(urgencia); }
        : null;
      prepararCountdown(els[i], finMs, onRenovar);
    }
  }

  window.addEventListener('gesicomm:actualizar-countdowns', prepararCountdowns);

  function prepararCarruselOfertas() {
    document.querySelectorAll('[data-gesicomm-bloque="ofertas_urgencia"]').forEach(function (seccion) {
      var lista = seccion.querySelector('[data-gesicomm-lista="productos_ofertas"]');
      if (!lista) return;
      lista.setAttribute('data-gesicomm-flash-carrusel', '');
      lista.setAttribute('tabindex', '0');
      lista.setAttribute('aria-label', 'Carrusel de ofertas flash');
      var cantidadTarjetas = lista.querySelectorAll('[data-gesicomm-item]').length;
      // El panel acompaña a las tarjetas reales; seis o más conservan el
      // carrusel, sin reservar una fila completa cuando solo hay una o tres.
      seccion.style.setProperty('--gc-flash-tarjetas', String(Math.max(1, Math.min(6, cantidadTarjetas))));
      seccion.toggleAttribute('data-gesicomm-flash-compacto', cantidadTarjetas <= 2);
      var controles = seccion.querySelector('[data-gesicomm-flash-controles]');
      if (!controles) {
        controles = document.createElement('div');
        controles.setAttribute('data-gesicomm-flash-controles', '');
        [-1, 1].forEach(function (direccion) {
          var boton = document.createElement('button');
          boton.type = 'button';
          boton.textContent = direccion < 0 ? '‹' : '›';
          boton.setAttribute('aria-label', direccion < 0 ? 'Ofertas anteriores' : 'Ofertas siguientes');
          boton.addEventListener('click', function () {
            lista.scrollBy({ left: direccion * lista.clientWidth, behavior: 'smooth' });
          });
          controles.appendChild(boton);
        });
        (seccion.querySelector('.limited-offer-summary') || lista.parentNode).appendChild(controles);
      }
      var actualizarControles = function () {
        controles.hidden = lista.querySelectorAll('[data-gesicomm-item]').length < 2
          || (lista.clientWidth > 0 && lista.scrollWidth <= lista.clientWidth + 1);
      };
      actualizarControles();
      // Recalcular con el layout final y al pasar entre escritorio y celular.
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(actualizarControles);
      if (typeof ResizeObserver === 'function' && !lista.__gesicommFlashResize) {
        lista.__gesicommFlashResize = new ResizeObserver(actualizarControles);
        lista.__gesicommFlashResize.observe(lista);
      }
    });
  }

  function prepararHeroBanners() {
    // Quita ejemplos incluidos en bases anteriores guardadas: no son datos del comercio.
    var franjas = document.querySelectorAll('main[data-gesicomm-base="catalogo"] .store-benefits');
    Array.prototype.forEach.call(franjas, function (franja) {
      var texto = franja.textContent || '';
      if (texto.indexOf('Checkout simple') !== -1 || texto.indexOf('Procesado por Pago') !== -1 || texto.indexOf('Pago seguro') !== -1) franja.remove();
    });
    var shells = document.querySelectorAll('.hero-shell');
    Array.prototype.forEach.call(shells, function (shell) {
      var slides = shell.querySelectorAll('.hero-banners .hero-banner');
      if (shell.__gesicommHeroTimer) clearInterval(shell.__gesicommHeroTimer);
      shell.classList.toggle('has-banner', slides.length > 0);
      var hero = shell.closest('section.hero');
      Array.prototype.forEach.call(shell.querySelectorAll('.hero-fallback'), function (fallback) { fallback.remove(); });
      if (hero) hero.hidden = slides.length === 0;
      var controls = shell.querySelector('.hero-dots[data-gesicomm-slider]');
      if (controls) {
        controls.innerHTML = '';
        for (var n = 0; n < slides.length; n++) {
          var dot = document.createElement('button');
          dot.type = 'button';
          dot.setAttribute('aria-label', 'Ir al banner ' + (n + 1));
          controls.appendChild(dot);
        }
        controls.hidden = slides.length < 2;
      }
      var anterior = shell.querySelector('[data-gesicomm-banner-anterior]');
      var siguiente = shell.querySelector('[data-gesicomm-banner-siguiente]');
      if (anterior) anterior.hidden = slides.length < 2;
      if (siguiente) siguiente.hidden = slides.length < 2;
      if (!slides.length) return;
      var dots = shell.querySelectorAll('.hero-dots button, .hero-dots span');
      var actual = 0;
      var pintar = function (n) {
        actual = (n + slides.length) % slides.length;
        for (var i = 0; i < slides.length; i++) slides[i].classList.toggle('is-active', i === actual);
        for (var d = 0; d < dots.length; d++) {
          dots[d].classList.toggle('is-active', d === actual);
          dots[d].setAttribute('aria-pressed', String(d === actual));
        }
      };
      Array.prototype.forEach.call(dots, function (dot, indice) { dot.onclick = function () { pintar(indice); }; });
      if (anterior) anterior.onclick = function () { pintar(actual - 1); };
      if (siguiente) siguiente.onclick = function () { pintar(actual + 1); };
      Array.prototype.forEach.call(slides, function (slide) {
        var medio = slide.querySelector('img[src], video[src]');
        var texto = slide.querySelector('.hero-text');
        var tieneTexto = Array.prototype.some.call(slide.querySelectorAll('[data-gesicomm-bind="titulo"], [data-gesicomm-bind="subtitulo"], [data-gesicomm-bind="etiqueta"], [data-gesicomm-bind="cta_texto"]'), function (el) { return el.textContent.trim(); });
        var soloMedio = !!medio && !tieneTexto;
        slide.classList.toggle('has-media', !!medio);
        slide.classList.toggle('is-media-only', soloMedio);
        if (texto) texto.hidden = soloMedio;
        var cta = slide.querySelector('a[data-gesicomm-bind="enlace"]');
        var label = cta && cta.querySelector('[data-gesicomm-bind="cta_texto"]');
        if (cta && label) cta.hidden = soloMedio || !label.textContent.trim();
        if (medio && soloMedio && !slide.querySelector('.hero-media-link')) {
          var enlace = slide.querySelector('a[data-gesicomm-bind="enlace"]');
          if (enlace && enlace.getAttribute('href')) {
            var link = document.createElement('a');
            link.className = 'hero-media-link';
            link.href = enlace.getAttribute('href');
            link.setAttribute('aria-label', 'Ver promocion');
            slide.appendChild(link);
          }
        }
        if (!soloMedio) Array.prototype.forEach.call(slide.querySelectorAll('.hero-media-link'), function (link) { link.remove(); });
      });
      if (slides.length > 1) shell.__gesicommHeroTimer = setInterval(function () { pintar((actual + 1) % slides.length); }, 5000);
      pintar(0);
    });
  }

  function textoVenta(campo) {
    var venta = datos.venta || {};
    var urg = venta.urgencia || {};
    var marca = (venta.inicio && venta.inicio.marca) || (venta.inicio_comercial && venta.inicio_comercial.marca) || {};
    var testimonios = (venta.inicio && venta.inicio.testimonios) || (venta.inicio_comercial && venta.inicio_comercial.testimonios) || {};
    var checkoutReco = venta.checkout_recomendados || {};
    switch (campo) {
      // Llegan resueltos (ver textosRecomendados en datosRuntime.js): vacío
      // es vacío y no se dibuja. El respaldo es solo para datos sin la clave.
      case 'recomendados_kicker': return 'recomendados_kicker' in venta ? venta.recomendados_kicker : '';
      case 'recomendados_titulo': return 'recomendados_titulo' in venta ? venta.recomendados_titulo : 'Te puede gustar';
      case 'recomendados_subtitulo': return venta.recomendados_subtitulo || '';
      case 'recomendados_cta': return 'recomendados_cta' in venta ? venta.recomendados_cta : 'Agregar';
      case 'checkout_recomendados_kicker': return checkoutReco.mostrar && checkoutReco.mostrar.kicker === false ? '' : (checkoutReco.kicker || 'Antes de cerrar');
      case 'checkout_recomendados_titulo': return checkoutReco.mostrar && checkoutReco.mostrar.titulo === false ? '' : (checkoutReco.titulo || 'También te puede interesar');
      case 'checkout_recomendados_subtitulo': return checkoutReco.mostrar && checkoutReco.mostrar.subtitulo === false ? '' : (checkoutReco.subtitulo || '');
      case 'checkout_recomendados_cta': return checkoutReco.mostrar && checkoutReco.mostrar.cta === false ? '' : (checkoutReco.cta_texto || 'Agregar');
      case 'urgencia_titulo': return urg.titulo || 'Ofertas que terminan pronto';
      case 'urgencia_texto': return urg.texto || 'Aprovechá antes de que se agoten';
      case 'urgencia_cta': return urg.cta_texto || 'Ver todos';
      case 'marca_kicker': return marca.kicker || '';
      case 'marca_titulo': return marca.titulo || '';
      case 'marca_texto': return marca.texto || '';
      case 'testimonios_kicker': return testimonios.kicker || 'Opiniones';
      case 'testimonios_titulo': return testimonios.titulo || 'Clientes que ya compraron.';
      case 'testimonios_subtitulo': return testimonios.subtitulo || '';
      case 'productos_categoria_kicker': return productosCategoriaConfig().kicker || '';
      case 'productos_categoria_titulo': return productosCategoriaConfig().titulo || 'Productos seleccionados';
      case 'productos_categoria_subtitulo': return productosCategoriaConfig().subtitulo || '';
      default: return '';
    }
  }

  function pintarVenta() {
    var configuradas = document.querySelectorAll('[data-gesicomm-venta-configurada]');
    Array.prototype.forEach.call(configuradas, function (seccion) {
      var clave = seccion.getAttribute('data-gesicomm-venta-configurada');
      // "marca" vive en venta.inicio.marca (config del Inicio), el resto
      // (urgencia, etc.) directo en venta — ver inicioConfig().
      var config = (datos.venta && datos.venta[clave]) || (clave === 'marca' ? marcaConfig() : (clave === 'testimonios' ? testimoniosInicioConfig() : null));
      seccion.hidden = !config || config.activo !== true;
    });
    pintarTextosVenta(document);
  }
  // También lo llama cada lista al rearmarse: el botón de una tarjeta de
  // recomendados sale del <template> con su texto de fábrica y, si el
  // comercio lo vació u ocultó, tiene que desaparecer igual.
  function pintarTextosVenta(raiz) {
    var els = raiz.querySelectorAll('[data-gesicomm-venta]');
    for (var i = 0; i < els.length; i++) {
      var valor = textoVenta(els[i].getAttribute('data-gesicomm-venta'));
      if (!valor) { els[i].style.display = 'none'; continue; }
      els[i].style.display = '';
      els[i].textContent = valor;
    }
  }

  function datoAplicaAlProducto(config) {
    if (!config || !config.activo || !productoActual) return false;
    return productoAplicaUrgencia(productoActual, config);
  }

  // ─── Listas ───────────────────────────────────────────────────────────
  // "confianza" (sin sufijo) ya existe para la ficha de producto (beneficios
  // del producto en Fitness/Beauty/Bazar) — la zona de confianza del INICIO
  // es un dato distinto (venta.inicio.confianza), por eso lleva otro nombre
  // de lista acá adentro para no pisarse.
  var LISTAS_DE_DATOS = {
    categorias: 1, menu_categorias: 1, banners_inicio: 1, banners_intermedios: 1, secciones_inicio: 1,
    beneficios: 1, confianza: 1, preguntas: 1, combo_incluye: 1, estadisticas: 1, checkout_items: 1, checkout_bumps: 1,
    // botones_contacto_producto faltaba: el botón "Consultar por WhatsApp"
    // de la ficha se pintaba como tarjeta de producto (data-gesicomm-ver,
    // item "undefined") y al tocarlo navegaba en vez de abrir WhatsApp.
    botones_pago_producto: 1, botones_contacto_producto: 1, metodos_pago_producto: 1, incluye_pedido_producto: 1,
    payment_logos: 1, anuncios: 1, confianza_inicio: 1, marca_badges: 1, marca_medios: 1, testimonios_inicio: 1,
    videos_producto: 1,
  };
  var LISTA_PAQUETES = 'paquetes';

  function inicioConfig() {
    return (datos.venta && (datos.venta.inicio || datos.venta.inicio_comercial)) || {};
  }

  // El ancho real de la ventana
  // manda. En el editor esto ya alcanza porque el preview "Celular" renderiza
  // el iframe angosto de verdad (PhonePreviewShell en ConfigurarVentaCodigo),
  // no hace falta un flag forzado aparte.
  function esMobile() {
    try { return !!(window.matchMedia && window.matchMedia('(max-width: 760px)').matches); }
    catch (err) { return window.innerWidth <= 760; }
  }

  function encabezadoConfig() {
    var e = inicioConfig().encabezado || {};
    var tamano = e.logo_tamano == null || e.logo_tamano === '' ? NaN : Number(e.logo_tamano);
    var rotacion = Number(e.logo_rotacion);
    // "embebido" superpone el header a la FOTO del banner del Inicio — fuera
    // de esa página (categoría, producto, checkout) no hay banner detrás, así
    // que el header siempre va "normal" ahí, sin importar lo que se haya
    // elegido para el Inicio (si no, queda transparente flotando sobre
    // cualquier fondo, como vio el comercio al navegar a Categorías).
    var enInicio = datos.vista === 'inicio';
    // variante_mobile es un override opcional (RF-GEN-02): sin elegir nada
    // ahí, el mobile hereda la misma variante que escritorio.
    var variante = enInicio && e.variante === 'embebido' ? 'embebido' : 'normal';
    var varianteMobile = enInicio && esMobile() && (e.variante_mobile === 'embebido' || e.variante_mobile === 'normal') ? e.variante_mobile : variante;
    return {
      mostrar_logo: e.mostrar_logo !== false,
      mostrar_nombre: e.mostrar_nombre !== false,
      logo_tamano: isFinite(tamano) ? Math.max(28, Math.min(128, tamano)) : 76,
      logo_rotacion: isFinite(rotacion) ? Math.max(-180, Math.min(180, rotacion)) : 0,
      logo_posicion: e.logo_posicion === 'centro' ? 'centro' : 'izquierda',
      variante: varianteMobile,
    };
  }

  // La variante se aplica a los tres bloques a la vez (encabezado, barra de
  // anuncios y banner) porque en "embebido" se componen como una sola pieza
  // visual (header transparente superpuesto al banner) — no son estilos
  // independientes, por eso comparten el mismo dato (encabezadoConfig().variante).
  function aplicarEncabezadoInicio() {
    var cfg = encabezadoConfig();
    var headers = document.querySelectorAll('.commerce-header');
    var trust = document.querySelector('.trust-bar:not([hidden]), .announcement:not([hidden])');
    if (trust) {
      var barraConfig = inicioConfig().barra_anuncios;
      if (barraConfig && typeof barraConfig === 'object') {
        trust.setAttribute('data-anuncios-posicion', barraConfig.posicion === 'fija' ? 'fija' : 'fluida');
        trust.style.setProperty('--gc-anuncios-altura', Math.max(32, Math.min(96, Number(barraConfig.altura) || 38)) + 'px');
      } else {
        trust.removeAttribute('data-anuncios-posicion');
        trust.style.removeProperty('--gc-anuncios-altura');
      }
      var altoTrust = trust.getBoundingClientRect().height;
      if (altoTrust > 0) document.documentElement.style.setProperty('--gc-trust-bar-alto', altoTrust + 'px');
      document.documentElement.style.setProperty('--gc-anuncios-fijos-alto', barraConfig && barraConfig.posicion === 'fija' ? altoTrust + 'px' : '0px');
    } else {
      document.documentElement.style.setProperty('--gc-trust-bar-alto', '0px');
      document.documentElement.style.setProperty('--gc-anuncios-fijos-alto', '0px');
    }
    if (headers.length) {
      var altoHeaderBase = headers[0].getBoundingClientRect().height;
      if (altoHeaderBase > 0) document.documentElement.style.setProperty('--gc-header-alto', altoHeaderBase + 'px');
    }
    for (var i = 0; i < headers.length; i++) {
      headers[i].style.setProperty('--gc-logo-tamano', cfg.logo_tamano + 'px');
      headers[i].style.setProperty('--gc-logo-escala', String(cfg.logo_tamano / 76));
      headers[i].style.setProperty('--gc-logo-rotacion', cfg.logo_rotacion + 'deg');
      headers[i].classList.toggle('logo-centrado', cfg.logo_posicion === 'centro');
      headers[i].setAttribute('data-variante', cfg.variante);
      var logos = headers[i].querySelectorAll('[data-gesicomm-tienda="logo"]');
      for (var l = 0; l < logos.length; l++) {
        logos[l].style.display = cfg.mostrar_logo && logos[l].getAttribute('src') ? '' : 'none';
      }
      var nombres = headers[i].querySelectorAll('[data-gesicomm-tienda="nombre"]');
      for (var n = 0; n < nombres.length; n++) nombres[n].style.display = cfg.mostrar_nombre ? '' : 'none';
    }
    var otrosBloques = document.querySelectorAll('.trust-bar, .hero');
    for (var j = 0; j < otrosBloques.length; j++) {
      otrosBloques[j].setAttribute('data-variante', cfg.variante);
    }
    // Tamaño del banner (selector Pequeño/Mediano/Grande, ver TAMANOS_BANNER
    // en ConfigurarVentaCodigo.jsx). Sin elegir nada (null/valor viejo
    // inválido) NO se pone el atributo — así una landing vieja conserva su
    // alto fijo de siempre en vez de que le asumamos "mediano".
    var tamanoBanner = inicioConfig().banner_tamano;
    var tamanosValidos = { pequeno: 1, mediano: 1, grande: 1 };
    var heros = document.querySelectorAll('.hero');
    for (var h = 0; h < heros.length; h++) {
      if (tamanosValidos[tamanoBanner]) heros[h].setAttribute('data-tamano', tamanoBanner);
      else heros[h].removeAttribute('data-tamano');
    }
    // El embebido reserva, en el banner, el alto REAL del header (medido,
    // no un número fijo) — una tienda con nombre en una línea o en dos
    // necesita distinto espacio, y adivinarlo rompe apenas cambia el
    // contenido (ver el bug del header con bajada propia). Se mide después
    // de aplicar data-variante porque recién ahí el header pasa a
    // position:absolute y su alto real queda definido por su contenido.
    if (cfg.variante === 'embebido' && headers.length) {
      var altoHeader = headers[0].getBoundingClientRect().height;
      if (altoHeader > 0) document.documentElement.style.setProperty('--gc-header-embebido-alto', altoHeader + 'px');
    }
  }

  // ─── Zona de confianza, anuncios y "Nuestra marca" del Inicio ──────────
  var ANUNCIOS_DEFAULT = ['Envío a todo Paraguay', 'Pago seguro', 'Atención personalizada', 'Cambios y devoluciones'];
  var CONFIANZA_DEFAULT = [
    { icono: 'card', titulo: 'Opciones de pago', texto: 'Consultá los medios de pago disponibles para tu compra.' },
    { icono: 'rotate', titulo: 'Cambios y devoluciones', texto: 'Conocé las condiciones y los pasos para solicitar un cambio.' },
    { icono: 'truck', titulo: 'Envíos a tu zona', texto: 'Confirmá la cobertura, el costo y el plazo antes de pedir.' },
  ];

  // El runtime vive en un iframe aislado sin el set de íconos de React del
  // editor (lucide-react, ver iconosBeneficios.js) — por eso la clave
  // guardada (ej. "truck") se traduce a un glifo simple acá, mismo criterio
  // que el carrito (🛒) del header. Mismo catálogo que el selector de
  // íconos del editor (ConfigurarVentaCodigo.jsx, ICONOS_CONFIANZA) — una
  // clave nueva ahí necesita su glifo acá también.
  var EMOJI_CONFIANZA = {
    shield: '🛡️', card: '💳', truck: '🚚', rotate: '↺', badge: '✅', heart: '❤️',
    leaf: '🌿', headphones: '🎧', package: '📦', clock: '⏱️', gift: '🎁', star: '⭐',
    lock: '🔒', whatsapp: '💬', mail: '✉️', location: '📍', cash: '💵',
  };
  // Sin configurar todavía, la barra arranca con contenido de ejemplo. Una
  // lista vacía guardada, en cambio, significa "la saqué a propósito".
  // Ícono por defecto cuando el anuncio todavía no tiene uno elegido (texto
  // suelto guardado antes de que existiera el selector, o nunca tocado) —
  // cicla estos 4 en vez de repetir siempre el mismo.
  var ICONOS_ANUNCIOS_DEFAULT = ['✦', '✓', '◉', '↺'];
  function anunciosInicio() {
    var lista = inicioConfig().anuncios;
    var fuente = Array.isArray(lista) ? lista : ANUNCIOS_DEFAULT;
    var items = fuente.map(function (it, i) {
      var esObjeto = it && typeof it === 'object';
      var texto = esObjeto ? (it.texto || '') : (it || '');
      var claveIcono = esObjeto ? String(it.icono || '').trim() : '';
      var icono = claveIcono
        ? (Object.prototype.hasOwnProperty.call(EMOJI_CONFIANZA, claveIcono) ? EMOJI_CONFIANZA[claveIcono] : claveIcono)
        : ICONOS_ANUNCIOS_DEFAULT[i % ICONOS_ANUNCIOS_DEFAULT.length];
      return { texto: texto, icono: icono };
    });
    // El track se mueve hasta -50% (ver .trust-track). Con solo dos ciclos,
    // tres anuncios cortos no alcanzan a cubrir pantallas anchas y queda un
    // hueco visible. Se repiten ciclos completos en cantidad par para que la
    // mitad izquierda y la derecha sigan siendo idénticas.
    var salida = [];
    for (var r = 0; r < 6; r++) salida = salida.concat(items);
    return salida;
  }

  function confianzaInicio() {
    var lista = inicioConfig().confianza;
    var items = Array.isArray(lista) && lista.length ? lista : CONFIANZA_DEFAULT;
    return items.map(function (it) {
      var icono = String(it.icono || '').trim();
      return { icono: Object.prototype.hasOwnProperty.call(EMOJI_CONFIANZA, icono) ? EMOJI_CONFIANZA[icono] : icono, titulo: it.titulo || '', texto: it.texto || '' };
    });
  }

  function prepararBeneficioConfianza(raiz, item) {
    // La tarjeta todavía puede ser un clon separado del DOM al enlazar datos.
    var seccion = raiz.closest('.trust-section') || document.querySelector('.trust-section[data-gesicomm-bloque="confianza"]');
    if (!seccion) return;
    var estilo = inicioConfig().confianza_estilo;
    seccion.setAttribute('data-trust-style', ['tarjetas', 'destacada'].indexOf(estilo) !== -1 ? estilo : 'compacta');
    var icono = raiz.querySelector('.trust-card-icon');
    if (!icono) return;
    icono.textContent = item.icono || '';
    icono.hidden = !item.icono;
    icono.setAttribute('aria-hidden', 'true');
  }

  function marcaConfig() {
    return inicioConfig().marca || null;
  }

  function testimoniosInicioConfig() {
    // El "Mostrar" del bloque (ver aplicarBloquesInicio) ya decide si esta
    // sección aparece. Antes acá se la volvía a apagar si no había ningún
    // testimonio con nombre cargado — quedaba escondida aunque el comercio
    // la hubiera prendido, y solo reaparecía al cargar el primer testimonio.
    // El título/kicker por defecto ("Opiniones" / "Clientes que ya
    // compraron.") tiene que verse siempre, vacío, para que el comercio
    // sepa que ahí va a cargar sus testimonios.
    var cfg = inicioConfig().testimonios || null;
    if (!cfg) return null;
    return Object.assign({}, cfg, { activo: true });
  }

  function testimoniosInicio() {
    var cfg = testimoniosInicioConfig() || {};
    var lista = Array.isArray(cfg.items) ? cfg.items : [];
    return lista.map(function (o) {
      var n = normalizarRating(o.calificacion, 5);
      return {
        nombre: String(o.nombre || '').trim(),
        detalle: String(o.detalle || '').trim(),
        comentario: String(o.comentario || o.texto || '').trim(),
        imagen: urlSegura(o.foto || o.imagen || o.avatar || '') || '',
        calificacion: n,
        estrellas: n,
      };
    }).filter(function (o) { return o.nombre || o.comentario || o.imagen; }).slice(0, 8);
  }

  function productosCategoriaConfig() {
    return inicioConfig().productos_categoria || {};
  }

  // Productos elegidos a mano en el editor. Si el comercio todavía no
  // seleccionó ninguno, arranca mostrando todo el catálogo (en vez de nada)
  // para que el bloque no se vea vacío/roto en una landing nueva.
  function productosCategoriaBase() {
    var ids = productosCategoriaConfig().items;
    var mostrarCombos = productosCategoriaConfig().mostrar_combos !== false;
    var disponibles = productos.filter(function (p) {
      return p.mostrar_en_inicio !== false && (mostrarCombos || p.tipo !== 'combo');
    });
    if (!Array.isArray(ids) || !ids.length) {
      return disponibles;
    }
    var salida = [];
    for (var i = 0; i < ids.length; i++) {
      var item = buscar(ids[i]);
      if (item && disponibles.indexOf(item) !== -1 && salida.indexOf(item) === -1) salida.push(item);
    }
    if (mostrarCombos) disponibles.forEach(function (p) {
      if (p.tipo === 'combo' && salida.indexOf(p) === -1) salida.push(p);
    });
    return salida;
  }

  function categoriasProductosCategoria() {
    var base = productosCategoriaBase();
    var vistas = [];
    for (var i = 0; i < base.length; i++) {
      var cat = String(base[i].categoria || '').trim();
      if (cat && vistas.indexOf(cat) === -1) vistas.push(cat);
    }
    return vistas;
  }

  // Tab activa de la mini-vidriera de Productos por categoría — estado
  // propio, nunca el de `filtros`: esa es la categoría del catálogo
  // completo, no debe mezclarse con esta grilla chica del inicio.
  var pcCategoriaActiva = '';
  var pcSoloCombos = false;
  // Colección activa (etiqueta del producto en la landing, ver
  // OrganizadorProductos en el editor). Excluye a la categoría: es una
  // pestaña u otra.
  var pcColeccionActiva = '';
  var pcBusqueda = '';

  function urlContactoProducto(boton) {
    var tipo = String(boton && boton.tipo || 'whatsapp');
    var valor = valorWhatsappEditable(boton && boton.valor);
    if (tipo === 'checkout') return '/checkout';
    if (tipo === 'contacto') return '/contacto';
    if (tipo === 'url') return urlSegura(valor) || '#';
    var numero = String((datos.tienda && datos.tienda.whatsapp) || '').replace(/\D/g, '');
    if (!numero) return '#';
    var mensaje = mensajeWhatsapp(valor);
    return 'https://wa.me/' + numero + '?text=' + encodeURIComponent(mensaje);
  }

  // Textos que las plantillas base traen escritos en el HTML. No los eligió
  // el comercio: cuentan como vacío para que mande la plantilla de Mi Tienda
  // (de producto en la ficha, general en el inicio).
  var TEXTOS_WHATSAPP_DE_FABRICA = ['Hola! Quiero consultar por este producto.', 'Hola! Tengo una consulta'];

  function valorWhatsappEditable(valor) {
    var limpio = String(valor || '').trim();
    return TEXTOS_WHATSAPP_DE_FABRICA.indexOf(limpio) !== -1 ? '' : limpio;
  }

  function contactosProducto() {
    var lista = productoActual && Array.isArray(productoActual.botones_contacto) ? productoActual.botones_contacto : [];
    return lista.map(function (b) {
      var tipo = b.tipo || 'whatsapp';
      return {
        label: String(b.label || '').trim() || 'Consultar',
        tipo: tipo,
        valor: tipo === 'whatsapp' ? '' : valorWhatsappEditable(b.valor),
        url: urlContactoProducto(b),
        colores: b.colores || null,
      };
    }).filter(function (b) { return b.label; }).slice(0, 4);
  }

  function botonesPagoProducto() {
    var lista = productoActual && Array.isArray(productoActual.botones_pago) ? productoActual.botones_pago : [];
    return lista.map(function (b) {
      var tipo = b.tipo || 'checkout';
      var valor = b.valor || '';
      var label = String(b.label || '').trim() || 'Pagar';
      var descuento = descuentoBotonPct(b.descuento_pct);
      return {
        label: label,
        tipo: tipo,
        valor: valor,
        descuento_pct: descuento || '',
        descuento_label: descuento ? '-' + formatoPct(descuento) + '%' : '',
        url: urlContactoProducto(b),
        payment_method: tipo === 'checkout' ? 'efectivo' : '',
        colores: b.colores || null,
      };
    }).filter(function (b) { return b.label; }).slice(0, 4);
  }

  function metodoPagoOculto(texto) {
    var t = normalizar(texto);
    return t === 'pago contra entrega' || t === 'contra entrega' || t === 'pago al recibir'
      || t === 'transferencia bancaria' || t === 'transferencia';
  }

  function metodosPagoProducto() {
    var lista = productoActual && Array.isArray(productoActual.metodos_pago) ? productoActual.metodos_pago : [];
    return lista.map(function (m) { return { texto: String((m && (m.texto || m.label)) || '').trim() }; })
      .filter(function (m) { return m.texto && !metodoPagoOculto(m.texto); }).slice(0, 8);
  }

  function incluyePedidoProducto() {
    var lista = productoActual && Array.isArray(productoActual.incluye_pedido) ? productoActual.incluye_pedido : [];
    return lista.map(function (m) { return { texto: String((m && (m.texto || m.titulo)) || '').trim() }; })
      .filter(function (m) { return m.texto; }).slice(0, 8);
  }

  function opinionesProducto() {
    var lista = productoActual && Array.isArray(productoActual.opiniones) ? productoActual.opiniones : [];
    return lista.map(function (o) {
      var n = normalizarRating(o.calificacion, 5);
      return {
        nombre: String(o.nombre || '').trim(),
        comentario: String(o.comentario || '').trim(),
        detalle: String(o.detalle || '').trim(),
        imagen: urlSegura(o.foto || o.imagen || o.avatar || '') || '',
        calificacion: n,
        estrellas: n,
      };
    }).filter(function (o) { return o.nombre || o.comentario; }).slice(0, 6);
  }

  function productosCategoriaFiltrados() {
    var base = productosCategoriaBase();
    if (pcSoloCombos) base = base.filter(function (p) { return p.tipo === 'combo'; });
    if (pcCategoriaActiva) base = base.filter(function (p) { return String(p.categoria || '') === pcCategoriaActiva; });
    if (pcColeccionActiva) base = base.filter(function (p) { return productoPasaColeccionPc(p, pcColeccionActiva); });
    if (pcBusqueda) {
      base = base.filter(function (p) {
        return normalizar([
          p.nombre,
          p.categoria,
          p.marca,
          p.etiqueta,
          p.descripcion,
          p.descripcion_corta,
        ].filter(Boolean).join(' ')).indexOf(pcBusqueda) !== -1;
      });
    }
    var limite = Number(productosCategoriaConfig().limite);
    return base.slice(0, limite > 0 ? limite : 8);
  }

  // Reordena/oculta los bloques del body del Inicio según venta.inicio.bloques
  // (ver EditorBloquesInicio, frontend). Sin esa lista guardada todavía
  // (landing vieja, o recién creada) no toca nada: la página queda tal como
  // viene en el HTML — puramente aditivo, nunca rompe lo que ya había.
  function aplicarBloquesInicio() {
    var bloques = inicioConfig().bloques;
    if (!Array.isArray(bloques) || !bloques.length) return;
    // El editor incorpora este bloque nuevo a las configuraciones anteriores;
    // la publicación debe aplicar el mismo valor por defecto sin exigir guardar.
    if (document.querySelector('[data-gesicomm-bloque="combos"]') && !bloques.some(function (b) { return b.tipo === 'combos'; })) {
      bloques = bloques.slice();
      var posicionCombos = bloques.findIndex(function (b) { return b.tipo === 'productos_categoria'; }) + 1;
      bloques.splice(posicionCombos || 1, 0, { tipo: 'combos', visible: true });
    }
    var secciones = document.querySelectorAll('[data-gesicomm-bloque]');
    if (!secciones.length) return;
    // "anuncios" (la franja de arriba del todo) vive FUERA de .page-content
    // a propósito — es una tira fija por encima del header, no una fila más
    // del body. Se puede ocultar como cualquier bloque, pero no se reinserta
    // en .page-content: ahí quedaría abajo del header, que no es su lugar.
    var contenedor = document.querySelector('.page-content');
    var mapa = {};
    for (var i = 0; i < secciones.length; i++) mapa[secciones[i].getAttribute('data-gesicomm-bloque')] = secciones[i];
    if (!contenedor) {
      var padres = [];
      bloques.forEach(function (b) {
        var el = mapa[b.tipo];
        if (el && b.tipo !== 'anuncios' && padres.indexOf(el.parentNode) < 0) padres.push(el.parentNode);
      });
      padres.forEach(function (padre) {
        var ordenados = bloques.map(function (b) { return mapa[b.tipo]; }).filter(function (el) { return el && el.parentNode === padre && el.getAttribute('data-gesicomm-bloque') !== 'anuncios'; });
        var huecos = Array.from(padre.children).filter(function (el) { return ordenados.indexOf(el) >= 0; }).map(function (el) { var marca = document.createComment('bloque'); padre.replaceChild(marca, el); return marca; });
        huecos.forEach(function (marca, i) { padre.replaceChild(ordenados[i], marca); });
      });
    }
    var configurados = {};
    for (var b = 0; b < bloques.length; b++) {
      configurados[bloques[b].tipo] = 1;
      var el = mapa[bloques[b].tipo];
      if (!el) continue;
      // Solo suma un "oculto": si el bloque ya se escondió solo (sin banners
      // cargados, sin oferta con urgencia activa, lista vacía…) esto nunca lo
      // vuelve a mostrar. Cuando el ocultamiento sí vino del control manual,
      // lo marcamos para poder restaurarlo si el comercio vuelve a tildar
      // "Mostrar".
      if (bloques[b].visible === false) {
        el.setAttribute('data-gesicomm-oculto-manual', '1');
        el.hidden = true;
      } else if (el.getAttribute('data-gesicomm-oculto-manual') === '1') {
        el.hidden = false;
        el.removeAttribute('data-gesicomm-oculto-manual');
      }
      if (contenedor && el.parentNode === contenedor) contenedor.appendChild(el);
      // Los diseños libres pueden tener varios contenedores; conservá esa jerarquía.
    }
    // La lista configurada es la del Inicio: en categoría, checkout o ficha
    // un bloque propio de esa página (p. ej. agregado por MCP) no figura ahí
    // y no por eso está "oculto". Fuera del Inicio solo vale el ocultar manual.
    var enInicio = (datos.vista || 'inicio') === 'inicio';
    for (var tipo in mapa) {
      if (!enInicio) break;
      if (tipo === 'encabezado') continue;
      if (Object.prototype.hasOwnProperty.call(mapa, tipo) && !configurados[tipo]) mapa[tipo].hidden = true;
    }
    // La visibilidad final define el espacio que reservan el encabezado y la barra fija.
    aplicarEncabezadoInicio();
  }

  function pintarProductosCategoria() {
    var seccion = document.querySelector('[data-gesicomm-bloque="productos_categoria"]');
    if (seccion) {
      seccion.hidden = productosCategoriaBase().length === 0;
      var columnas = Math.max(1, Math.min(8, Math.floor(Number(productosCategoriaConfig().columnas) || 4)));
      seccion.style.setProperty('--pc-columnas', columnas);
      seccion.style.setProperty('--pc-columnas-tablet', Math.min(4, columnas));
      seccion.style.setProperty('--pc-columnas-mobile', Math.min(2, columnas));
      seccion.setAttribute('data-pc-compacto', columnas >= 6 ? 'true' : 'false');
      var carrusel = productosCategoriaConfig().formato === 'carrusel';
      seccion.setAttribute('data-pc-formato', carrusel ? 'carrusel' : 'filas');
      var listasProductos = seccion.querySelectorAll('[data-gesicomm-lista="productos_categoria"]');
      listasProductos.forEach(function (lista) {
        lista.setAttribute('tabindex', '0');
        lista.setAttribute('aria-label', carrusel ? 'Carrusel de productos seleccionados' : 'Productos seleccionados');
        var controles = lista.previousElementSibling;
        if (!controles || !controles.hasAttribute('data-gesicomm-pc-controles')) {
          controles = document.createElement('div');
          controles.setAttribute('data-gesicomm-pc-controles', '');
          [-1, 1].forEach(function (direccion) {
            var boton = document.createElement('button');
            boton.type = 'button';
            boton.setAttribute('aria-label', direccion < 0 ? 'Productos anteriores' : 'Productos siguientes');
            boton.textContent = direccion < 0 ? '‹' : '›';
            boton.addEventListener('click', function () {
              lista.scrollBy({ left: direccion * lista.clientWidth, behavior: 'smooth' });
            });
            controles.appendChild(boton);
          });
          lista.parentNode.insertBefore(controles, lista);
        }
        controles.hidden = !carrusel;
      });
    }
    var vacio = document.querySelector('[data-gesicomm-pc-vacio]');
    if (vacio) vacio.hidden = productosCategoriaBase().length === 0 || productosCategoriaFiltrados().length > 0;
    var cont = document.querySelector('[data-gesicomm-pc-tabs]');
    if (!cont) return;
    var cats = categoriasProductosCategoria();
    if (pcCategoriaActiva && cats.indexOf(pcCategoriaActiva) === -1) pcCategoriaActiva = '';
    // Colecciones primero (Ofertas, Novedades, "Ofertas del día"…): son lo
    // que el comercio armó a propósito; después las categorías.
    var colecciones = etiquetasDisponiblesCatalogo(productosCategoriaBase());
    if (pcColeccionActiva && !colecciones.some(function (c) { return normalizar(c) === normalizar(pcColeccionActiva); })) pcColeccionActiva = '';
    cont.textContent = '';
    var hayCombos = productosCategoriaBase().some(function (p) { return p.tipo === 'combo'; });
    if (!hayCombos) pcSoloCombos = false;
    cont.style.display = cats.length > 1 || colecciones.length || hayCombos ? '' : 'none';
    if (hayCombos) {
      var tabCombos = document.createElement('button');
      tabCombos.type = 'button';
      tabCombos.textContent = 'Combos';
      tabCombos.setAttribute('data-gesicomm-pc-combos', '');
      tabCombos.className = 'pc-tab';
      tabCombos.classList.toggle('is-active', pcSoloCombos);
      tabCombos.setAttribute('aria-pressed', pcSoloCombos ? 'true' : 'false');
      cont.appendChild(tabCombos);
    }
    for (var c = 0; c < colecciones.length; c++) {
      var tabCol = document.createElement('button');
      tabCol.type = 'button';
      tabCol.textContent = textoEtiquetaFiltro(colecciones[c]);
      tabCol.setAttribute('data-gesicomm-pc-coleccion', colecciones[c]);
      tabCol.className = 'pc-tab pc-tab--coleccion';
      var colActiva = normalizar(colecciones[c]) === normalizar(pcColeccionActiva);
      tabCol.classList.toggle('is-active', colActiva);
      tabCol.setAttribute('aria-pressed', colActiva ? 'true' : 'false');
      cont.appendChild(tabCol);
    }
    var opciones = [''].concat(cats.length > 1 ? cats : []);
    for (var i = 0; i < opciones.length; i++) {
      var boton = document.createElement('button');
      boton.type = 'button';
      boton.textContent = opciones[i] || 'Todos';
      boton.setAttribute('data-gesicomm-pc-categoria', opciones[i]);
      boton.className = 'pc-tab';
      var activo = !pcSoloCombos && opciones[i] === pcCategoriaActiva && !(opciones[i] === '' && pcColeccionActiva);
      boton.classList.toggle('is-active', activo);
      boton.setAttribute('aria-pressed', activo ? 'true' : 'false');
      if (opciones[i] === '') cont.insertBefore(boton, cont.firstChild);
      else cont.appendChild(boton);
    }
  }

  function repintarProductosCategoria() {
    var listas = document.querySelectorAll('[data-gesicomm-lista="productos_categoria"]');
    for (var i = 0; i < listas.length; i++) renderizarLista(listas[i]);
    pintarProductosCategoria();
    // renderizarLista reconstruye las tarjetas desde cero, así que cualquier
    // .gc-card-countdown que traían queda con el placeholder estático
    // "--h --m --s" hasta que algo vuelva a llamar a prepararCountdowns().
    // Sin esto, filtrar por categoría/colección/búsqueda congelaba el
    // contador para siempre (las tarjetas nuevas nunca se enganchaban).
    prepararCountdowns();
  }

  function categoriasDeProductos() {
    var porNombre = {};
    // Tienda grande: la landing trae solo una parte del catálogo, así que
    // las categorías (con su cantidad real y una foto) las manda el servidor
    // en datos.categorias. Deducirlas de los productos recibidos dejaría
    // afuera del menú a las que no cayeron en esa primera página. Los
    // productos de abajo solo suman fotos, nunca pisan la cantidad.
    (Array.isArray(datos.categorias) ? datos.categorias : []).forEach(function (c) {
      var nombreServidor = String((c && c.nombre) || '').trim();
      if (!nombreServidor) return;
      var fotoServidor = urlSegura(c.imagen || '');
      porNombre[nombreServidor] = {
        nombre: nombreServidor, categoria: nombreServidor, cantidad: Number(c.cantidad) || 0, cantidadDelServidor: true,
        imagen: fotoServidor || '', imagenes: fotoServidor ? [fotoServidor] : [], etiqueta: 'Categoria',
      };
    });
    productos.forEach(function (p) {
      if (datos.vista === 'inicio' && p.mostrar_en_inicio === false) return;
      var nombre = String(p.categoria || '').trim();
      if (!nombre) return;
      if (!porNombre[nombre]) porNombre[nombre] = { nombre: nombre, categoria: nombre, cantidad: 0, imagen: '', imagenes: [], etiqueta: 'Categoria' };
      if (!porNombre[nombre].cantidadDelServidor) porNombre[nombre].cantidad += 1;
      if (!porNombre[nombre].imagen && (p.imagen || p.url_imagen)) porNombre[nombre].imagen = p.imagen || p.url_imagen;
      var imgSegura = urlSegura(p.imagen || p.url_imagen);
      if (imgSegura && porNombre[nombre].imagenes.indexOf(imgSegura) === -1) porNombre[nombre].imagenes.push(imgSegura);
    });
    return Object.keys(porNombre).sort(function (a, b) { return a.localeCompare(b, 'es'); }).map(function (k) {
      var cat = porNombre[k];
      cat.cantidad_texto = cat.cantidad + (cat.cantidad === 1 ? ' producto' : ' productos');
      return cat;
    });
  }

  // Curaduría manual de categorías (panel "Secciones" del editor, ver
  // plantillaInicioEditor.js): data-gesicomm-categorias-curadas en el
  // propio elemento de la lista, JSON [{nombre, imagen?}]. Sin ese
  // atributo (o vacío/inválido) se sigue armando automático desde el
  // catálogo, como siempre. El conteo de productos SIEMPRE sale del
  // catálogo real, nunca de lo guardado: una curaduría vieja no debe
  // mostrar un número de productos desactualizado.
  function categoriasCuradasDe(el) {
    var raw = el && el.getAttribute && el.getAttribute('data-gesicomm-categorias-curadas');
    if (!raw) return null;
    var curadas;
    try { curadas = JSON.parse(raw); } catch (e) { return null; }
    if (!Array.isArray(curadas) || !curadas.length) return null;
    var auto = categoriasDeProductos();
    var porNombre = {};
    auto.forEach(function (c) { porNombre[c.nombre] = c; });
    return curadas.map(function (c) {
      var base = porNombre[c.nombre] || { nombre: c.nombre, categoria: c.nombre, cantidad: 0, cantidad_texto: '0 productos', imagen: '', etiqueta: 'Categoria' };
      return c.imagen ? Object.assign({}, base, { imagen: c.imagen }) : base;
    });
  }

  // Bloque "Colecciones" del Inicio (panel EditorColeccionesInicio): qué
  // tarjetas, cuáles, cuántas por fila y en total. Sin venta.inicio.colecciones
  // (landing que nunca lo configuró) devuelve null y el bloque queda como
  // siempre: categorías con el tope de su HTML.
  function coleccionesInicioConfig() {
    var c = inicioConfig().colecciones;
    return c && typeof c === 'object' ? c : null;
  }

  function coleccionesInicio(el) {
    var conf = coleccionesInicioConfig();
    if (!conf) return null;
    var elegidas = Array.isArray(conf.items) ? conf.items.filter(Boolean) : [];
    var base;
    if (conf.modo === 'colecciones') {
      var visibles = productos.filter(function (p) { return p.mostrar_en_inicio !== false; });
      var nombres = elegidas.length ? elegidas : etiquetasDisponiblesCatalogo(visibles);
      base = nombres.map(function (nombre) {
        var suyos = visibles.filter(function (p) { return productoPasaEtiqueta(p, nombre); });
        var imagenes = [];
        suyos.forEach(function (p) {
          var img = urlSegura(p.imagen || p.url_imagen);
          if (img && imagenes.indexOf(img) === -1) imagenes.push(img);
        });
        return {
          nombre: textoEtiquetaFiltro(nombre), coleccion: nombre, cantidad: suyos.length,
          cantidad_texto: suyos.length + (suyos.length === 1 ? ' producto' : ' productos'),
          imagen: imagenes[0] || '', imagenes: imagenes, etiqueta: 'Colección',
        };
      }).filter(function (c) { return c.cantidad > 0; });
    } else {
      base = categoriasCuradasDe(el) || categoriasDeProductos();
      if (elegidas.length) {
        var porNombre = {};
        categoriasDeProductos().forEach(function (c) { porNombre[c.nombre] = c; });
        base.forEach(function (c) { porNombre[c.nombre] = c; });
        base = elegidas.map(function (n) { return porNombre[n]; }).filter(Boolean);
      }
    }
    var limite = Number(conf.limite) > 0 ? Number(conf.limite) : 4;
    var imagenesPropias = conf.imagenes && conf.imagenes[conf.modo === 'colecciones' ? 'colecciones' : 'categorias'];
    return base.slice(0, limite).map(function (tarjeta) {
      var clave = tarjeta.coleccion || tarjeta.categoria || tarjeta.nombre;
      var propia = urlSegura(imagenesPropias && imagenesPropias[clave]);
      return propia ? Object.assign({}, tarjeta, { imagen: propia, imagenes: [propia] }) : tarjeta;
    });
  }

  // Columnas del bloque: solo con la config guardada (el CSS que las usa se
  // activa con data-col-columnas; sin él, la grilla es la del HTML).
  function prepararBloqueColecciones() {
    var bloque = document.querySelector('[data-gesicomm-bloque="colecciones"]');
    var conf = coleccionesInicioConfig();
    if (!bloque || !conf) return;
    // También funciona con plantillas guardadas antes de los binds de texto.
    var titulo = bloque.querySelector('[data-gesicomm-venta="colecciones_titulo"], .section-heading h2');
    var subtitulo = bloque.querySelector('[data-gesicomm-venta="colecciones_subtitulo"], .section-heading p');
    var tipografia = conf.tipografia || {};
    bloque.style.setProperty('--col-titulo-size', Math.max(20, Math.min(56, Number(tipografia.titulo) || 32)) + 'px');
    bloque.style.setProperty('--col-subtitulo-size', Math.max(14, Math.min(24, Number(tipografia.subtitulo) || 18)) + 'px');
    if (titulo && typeof conf.titulo === 'string') { titulo.textContent = conf.titulo; titulo.hidden = !conf.titulo.trim(); }
    if (subtitulo && typeof conf.subtitulo === 'string') { subtitulo.textContent = conf.subtitulo; subtitulo.hidden = !conf.subtitulo.trim(); }
    var columnas = Math.max(1, Math.min(6, Math.floor(Number(conf.columnas) || 4)));
    bloque.setAttribute('data-col-columnas', String(columnas));
    bloque.style.setProperty('--col-columnas', columnas);
    bloque.style.setProperty('--col-columnas-tablet', Math.min(3, columnas));
    bloque.style.setProperty('--col-columnas-mobile', Math.min(2, columnas));
  }

  function categoriasMenu() {
    var inicio = inicioConfig();
    if (inicio.menu_categorias === false) return [];
    var auto = categoriasDeProductos();
    var elegidas = Array.isArray(inicio.categorias) ? inicio.categorias : [];
    if (!elegidas.length) return auto.slice(0, 8);
    var porNombre = {};
    auto.forEach(function (c) { porNombre[c.nombre] = c; });
    return elegidas.map(function (nombre) { return porNombre[nombre]; }).filter(Boolean);
  }

  function categoriasParaHeader() {
    var porNombre = {};
    categoriasDeProductos().forEach(function (c) { porNombre[c.nombre] = c; });
    var extras = catalogoVista.categorias || [];
    for (var i = 0; i < extras.length; i++) {
      var nombre = String(extras[i] || '').trim();
      if (!nombre || porNombre[nombre]) continue;
      porNombre[nombre] = { nombre: nombre, categoria: nombre, cantidad: 0, cantidad_texto: '', imagen: '', etiqueta: 'Categoria' };
    }
    return Object.keys(porNombre).sort(function (a, b) { return a.localeCompare(b, 'es'); }).map(function (k) { return porNombre[k]; });
  }

  function cerrarMenuCategorias() {
    var panel = document.querySelector('[data-gesicomm-menu-categorias]');
    var toggle = document.querySelector('[data-gesicomm-categorias-toggle]');
    if (panel) panel.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  function prepararMenuCategoriasHeader() {
    var panel = document.querySelector('[data-gesicomm-menu-categorias]');
    var toggle = document.querySelector('[data-gesicomm-categorias-toggle]');
    if (!panel || !toggle) return;
    var lista = panel.querySelector('.category-menu-list') || panel;
    var categorias = categoriasParaHeader();
    lista.textContent = '';
    if (!categorias.length) {
      toggle.style.display = 'none';
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      return;
    }
    toggle.style.display = '';
    for (var i = 0; i < categorias.length; i++) {
      var cat = categorias[i];
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'category-menu-item';
      item.setAttribute('data-gesicomm-categoria-ir', cat.nombre);
      var nombre = document.createElement('span');
      nombre.textContent = cat.nombre;
      item.appendChild(nombre);
      if (cat.cantidad_texto) {
        var cantidad = document.createElement('small');
        cantidad.textContent = cat.cantidad_texto;
        item.appendChild(cantidad);
      }
      lista.appendChild(item);
    }
    panel.hidden = toggle.getAttribute('aria-expanded') !== 'true';
  }

  // El menú es SOLO lo que el comercio cargó en "Menú principal" (Inicio →
  // Bloques). El runtime no agrega links por su cuenta: antes completaba con
  // una lista fija (Descuentos, Nosotros, Contacto) fuera del Inicio, y un
  // link que el comercio había quitado le volvía a aparecer en la ficha, el
  // catálogo y el checkout, sin tener dónde sacarlo.
  function menuPrincipal() {
    var links = inicioConfig().menu_links;
    if (!Array.isArray(links)) return [];
    return links.filter(function (item) {
      return item && item.visible !== false && item.texto && item.destino;
    });
  }

  function esLinkInicio(item) {
    var destino = String(item && item.destino || '');
    return destino === '/' || destino === '#inicio' || destino === '';
  }

  function vistaHeaderActual() {
    var vista = String(datos.vista || '').toLowerCase();
    var ruta = '';
    try { ruta = String(window.location && window.location.pathname || '').toLowerCase(); } catch (e) { ruta = ''; }
    if (vista === 'checkout' || document.querySelector('.lv-checkout-page') || /\/checkout\/?$/.test(ruta)) return 'checkout';
    if (vista === 'catalogo' || vista === 'categoria' || vista === 'productos' || document.querySelector('.lv-shop-page') || /\/(catalogo|productos|categoria)(\/|$)/.test(ruta)) return 'catalogo';
    if (vista === 'producto' || document.querySelector('[data-gesicomm-producto-detalle]')) return 'catalogo';
    return 'inicio';
  }

  function linkMenuActivo(item, vista) {
    var destino = String(item && item.destino || '');
    if (vista === 'checkout') return destino === '/checkout';
    if (vista === 'catalogo') return destino === '/catalogo' || destino === '/productos';
    return esLinkInicio(item);
  }

  function hrefMenuActivo(a, vista) {
    if (!a) return false;
    var href = String(a.getAttribute('href') || '');
    if (a.hasAttribute('data-gesicomm-link')) {
      var link = a.getAttribute('data-gesicomm-link');
      if (vista === 'checkout') return link === 'checkout';
      if (vista === 'catalogo') return link === 'catalogo' && !/[?&](etiqueta|badge)=/i.test(href);
    }
    if (vista === 'checkout') return /\/checkout\/?$/.test(href);
    if (vista === 'catalogo') return /\/(catalogo|productos)(\/|$)/.test(href) && !/[?&](etiqueta|badge)=/i.test(href);
    return href === '#inicio' || href === '/' || a.hasAttribute('data-gesicomm-inicio');
  }

  function prepararMenuPrincipalHeader() {
    var contenedores = document.querySelectorAll('#nav-links, [data-gesicomm-menu-principal]');
    if (!contenedores.length) return;
    var links = menuPrincipal();
    var configurado = links.length > 0;
    var vista = vistaHeaderActual();
    // Un link a una sección del Inicio (#ofertas, #marca) no lleva a ningún
    // lado desde otra vista: ahí no se muestra.
    if (vista !== 'inicio') {
      links = links.filter(function (item) {
        var destino = String(item && item.destino || '');
        return !destino || destino.charAt(0) !== '#' || destino === '#inicio';
      });
    }
    // Lo único que se garantiza es "Inicio": sin él, desde la ficha o el
    // checkout no habría cómo volver.
    if (!links.some(esLinkInicio)) links = [{ texto: 'Inicio', destino: '/' }].concat(links);
    for (var c = 0; c < contenedores.length; c++) {
      var cont = contenedores[c];
      // Sin menú configurado solo se toca el header de la tienda: un <nav>
      // escrito a mano en el HTML del comercio se queda con sus links.
      if (!configurado && !cont.closest('.commerce-header')) continue;
      cont.textContent = '';
      for (var i = 0; i < links.length; i++) {
        var item = links[i];
        var a = document.createElement('a');
        a.href = urlSegura(item.destino) || '#inicio';
        a.textContent = item.texto;
        if (esLinkInicio(item)) a.setAttribute('data-gesicomm-inicio', '');
        if (/^\/catalogo(?:[?#]|$)/.test(item.destino) || item.destino === '/productos') a.setAttribute('data-gesicomm-link', 'catalogo');
        if (item.destino === '/checkout') a.setAttribute('data-gesicomm-link', 'checkout');
        if (item.destino === '/contacto') a.setAttribute('data-gesicomm-link', 'contacto');
        if (linkMenuActivo(item, vista)) a.className = 'active';
        cont.appendChild(a);
      }
      cont.style.display = '';
    }
  }

  function bannersInicio() {
    var banners = inicioConfig().banners || [];
    if (!Array.isArray(banners)) return [];
    var mobile = esMobile();
    return banners.filter(function (b) {
      if (mobile && b && b.activo_mobile === false) return false;
      return b && b.activo !== false && (b.titulo || b.subtitulo || b.imagen);
    }).map(function (b) {
      // imagen_mobile es un override opcional (RF-GEN-02): el resto del
      // contenido del banner (texto, enlace, CTA) es el mismo en los dos anchos.
      var imagen = (mobile && b.imagen_mobile) || b.imagen || '';
      // Igual que la imagen: sin posicion_mobile propia, hereda la de
      // escritorio (fallback explícito, no un valor fijo "center center").
      var posicion = (mobile && b.posicion_mobile) || b.posicion_desktop || 'center center';
      return {
        id: b.id || b.titulo,
        titulo: b.titulo || '',
        subtitulo: b.subtitulo || '',
        etiqueta: b.etiqueta || '',
        cta_texto: b.cta_texto || '',
        es_banner: true,
        enlace: b.enlace || '#productos',
        imagen: imagen,
        posicion: posicion,
        tipo_medio: b.tipo_medio || (/(\.mp4|\.webm|\.ogg|\.mov|\.m4v)(\?|$)/i.test(imagen) ? 'video' : 'imagen'),
      };
    });
  }

  function bannersIntermedios() {
    var banners = inicioConfig().banners_intermedios || [];
    if (!Array.isArray(banners)) return [];
    return banners.filter(function (b) {
      return b && b.activo !== false && (b.titulo || b.subtitulo || b.imagen);
    }).map(function (b) {
      return {
        id: b.id || b.titulo,
        titulo: b.titulo || '',
        subtitulo: b.subtitulo || '',
        etiqueta: b.etiqueta || '',
        cta_texto: b.cta_texto || 'Ver ofertas',
        enlace: b.enlace || '#ofertas',
        imagen: b.imagen || '',
        tipo_medio: b.tipo_medio || (/(\.mp4|\.webm|\.ogg|\.mov|\.m4v)(\?|$)/i.test(b.imagen || '') ? 'video' : 'imagen'),
      };
    });
  }

  function seccionesInicio() {
    var secciones = inicioConfig().secciones || [];
    if (!Array.isArray(secciones)) return [];
    return secciones.filter(function (s) { return s && s.activo !== false && s.titulo; }).map(function (s) {
      return {
        id: s.id || s.titulo,
        tipo: s.tipo || 'categoria',
        tipo_label: ({ categoria: 'Categoría', ofertas: 'Ofertas', mas_vendidos: 'Más vendidos', novedades: 'Nuevos ingresos', manual: 'Colección' }[s.tipo || 'categoria']) || 'Sección',
        titulo: s.titulo || '',
        subtitulo: s.subtitulo || '',
        categoria: s.categoria || '',
        productos: Array.isArray(s.productos) ? s.productos : [],
        limite: Number(s.limite) > 0 ? Number(s.limite) : 4,
      };
    });
  }

  function seccionDeElemento(el) {
    var cont = el && el.closest && el.closest('[data-gesicomm-seccion-id]');
    var id = cont && cont.getAttribute('data-gesicomm-seccion-id');
    var secciones = seccionesInicio();
    for (var i = 0; i < secciones.length; i++) if (String(secciones[i].id) === String(id)) return secciones[i];
    return null;
  }

  function productosDeSeccion(el) {
    var seccion = seccionDeElemento(el);
    if (!seccion) return [];
    var visibles = productos.filter(function (p) { return p.mostrar_en_inicio !== false; });
    var base = [];
    if (seccion.tipo === 'categoria') {
      base = visibles.filter(function (p) { return String(p.categoria || '') === String(seccion.categoria || ''); });
    } else if (seccion.tipo === 'ofertas') {
      base = visibles.filter(function (p) { return tieneOfertaVisible(p) || tieneEtiqueta(p, 'Oferta'); });
    } else if (seccion.tipo === 'novedades') {
      var conEtiquetaNovedad = visibles.filter(function (p) { return tieneEtiqueta(p, 'Novedades'); });
      base = (conEtiquetaNovedad.length ? conEtiquetaNovedad : visibles.slice()).sort(function (a, b) {
        var ta = a.creado ? new Date(a.creado).getTime() : 0;
        var tb = b.creado ? new Date(b.creado).getTime() : 0;
        return tb - ta;
      });
    } else if (seccion.tipo === 'manual' || seccion.tipo === 'mas_vendidos') {
      var ids = seccion.productos || [];
      if (ids.length) {
        for (var i = 0; i < ids.length; i++) {
          var item = buscar(ids[i]);
          if (item && item.mostrar_en_inicio !== false && base.indexOf(item) === -1) base.push(item);
        }
      } else if (seccion.tipo === 'mas_vendidos') {
        base = visibles.filter(function (p) { return tieneEtiqueta(p, 'Más vendidos'); });
        if (!base.length) base = productosDestacados();
      } else {
        base = productosDestacados();
      }
    }
    return base.slice(0, seccion.limite || 4);
  }

  function fuenteDeLista(nombre, el) {
    var base;
    switch (nombre) {
      case 'catalogo': return catalogoVista.items;
      case 'checkout_items': base = (datos.carrito && datos.carrito.items) || []; break;
      case 'checkout_bumps': base = datos.checkout_bumps || []; break;
      case 'checkout_recomendados': base = datos.checkout_recomendados || []; break;
      case 'categorias': {
        // Ya resuelto y con su propio total: no pasa por el límite del HTML.
        var delBloque = el.closest && el.closest('[data-gesicomm-bloque="colecciones"]') ? coleccionesInicio(el) : null;
        if (delBloque) { prepararBloqueColecciones(); return delBloque; }
        base = categoriasCuradasDe(el) || categoriasDeProductos();
        break;
      }
      case 'menu_categorias': base = categoriasMenu(); break;
      case 'banners_inicio': base = bannersInicio(); break;
      case 'banners_intermedios': base = bannersIntermedios(); break;
      case 'secciones_inicio': base = seccionesInicio(); break;
      case 'productos_seccion': return productosDeSeccion(el);
      case 'productos': base = productos; break;
      case 'productos_destacados': base = productosDestacados(); break;
      case 'productos_manual': return productosCuradosDe(el); // ya resuelto y filtrado: no pasa por el límite/categoría genéricos de abajo
      case 'productos_categoria': return productosCategoriaFiltrados(); // ídem: límite y tab propios, no los genéricos de abajo
      case 'anuncios': base = anunciosInicio(); break;
      case 'confianza_inicio': base = confianzaInicio(); break;
      case 'marca_badges': base = (marcaConfig() && marcaConfig().badges || []).map(function (texto) { return { texto: texto }; }); break;
      // `imagen`/`tipo_medio`: mismo contrato que un banner, así aplicarBind
      // decide sola si pintar <img> o <video> (ver aaplicarBind, campo "video").
      case 'marca_medios':
        base = (marcaConfig() && marcaConfig().medios || []).map(function (m) { return { imagen: m.url, tipo_medio: m.tipo }; });
        if (!base.length) {
          var respaldoMarca = (datos.tienda && datos.tienda.logo) || ((productos[0] || {}).imagen || '');
          if (respaldoMarca) base = [{ imagen: respaldoMarca, tipo_medio: 'imagen' }];
        }
        break;
      case 'testimonios_inicio': base = testimoniosInicio(); break;
      case 'productos_ofertas': base = productosOfertaLimitada(); break;
      case 'productos_novedades':
        base = productos.filter(function (p) { return tieneEtiqueta(p, 'Novedades'); });
        if (!base.length) base = productos.slice();
        base = base.sort(function (a, b) {
          var ta = a.creado ? new Date(a.creado).getTime() : 0;
          var tb = b.creado ? new Date(b.creado).getTime() : 0;
          return tb - ta;
        });
        break;
      case 'combos': base = productos.filter(function (p) { return p.tipo === 'combo'; }); break;
      // (solo ficha) los combos que traen el producto que se está viendo.
      case 'combos_producto':
        base = productoActual ? productos.filter(function (p) {
          return p.tipo === 'combo' && Array.isArray(p.combo_productos)
            && p.combo_productos.indexOf(Number(productoActual.referencia_id)) !== -1;
        }) : [];
        break;
      case 'solo_productos': base = productos.filter(function (p) { return p.tipo === 'producto'; }); break;
      case 'recomendados': base = datos.recomendados || []; break;
      case 'ofertas': base = productoActual ? (productoActual.ofertas || []) : []; break;
      case 'ofertas_upsell':
        // Los upsells ya no son un bloque de ficha. Gesicomm los muestra como
        // una etapa del checkout, después de que el cliente completa sus datos.
        return [];
      case 'ofertas_bump':
      case 'ofertas_pack':
        var estrategia = { ofertas_bump: 'order_bump', ofertas_pack: 'normal' }[nombre];
        base = (productoActual ? (productoActual.ofertas || []) : []).filter(function (o) {
          if (o.estrategia !== estrategia) return false;
          // Un bump puede estar condicionado al paquete/cantidad elegidos.
          return nombre !== 'ofertas_bump' || bumpHabilitado(o);
        });
        break;
      case 'variantes': base = productoActual ? (productoActual.variantes || []) : []; break;
      // (solo ficha) contenido del producto cargado en Productos → Vista del producto.
      case 'beneficios': base = productoActual ? (productoActual.beneficios || []) : []; break;
      case 'confianza': base = productoActual ? (productoActual.confianza || []) : []; break;
      case 'preguntas': base = productoActual ? (productoActual.preguntas || []) : []; break;
      // (solo ficha de un combo) cada producto que trae, con su precio suelto.
      case 'combo_incluye': base = productoActual ? (productoActual.combo_incluye || []) : []; break;
      // (solo ficha) 1 unidad + los paquetes: el selector de cantidad/precio.
      case 'paquetes': base = paquetesDelProducto().length ? opcionesDePaquete() : []; break;
      case 'imagenes': base = productoActual ? (productoActual.imagenes_url || []) : []; break;
      case 'botones_pago_producto': base = botonesPagoProducto(); break;
      case 'metodos_pago_producto': base = metodosPagoProducto(); break;
      case 'payment_logos': base = productoActual ? (productoActual.payment_logos || []) : []; break;
      case 'incluye_pedido_producto': base = incluyePedidoProducto(); break;
      case 'botones_contacto_producto': base = contactosProducto(); break;
      case 'opiniones_producto': base = opinionesProducto(); break;
      // (solo ficha) videos y GIFs del producto, fuera de la galería de fotos.
      case 'videos_producto': base = productoActual ? (productoActual.videos_producto || []) : []; break;
      // Prueba social cuantitativa cargada en "Configurar venta" (venta.prueba_social.items):
      // en modo "demo" son valores de ejemplo de la IA, en "confirmado" son los reales del
      // comercio — el runtime los pinta igual en los dos casos, la diferencia es de negocio.
      case 'estadisticas':
        base = datoAplicaAlProducto(datos.venta && datos.venta.prueba_social) ? (datos.venta.prueba_social.items || []) : [];
        break;
      default: base = [];
    }
    if (datos.vista !== 'producto' && ['productos', 'combos', 'solo_productos', 'productos_ofertas', 'productos_novedades', 'productos_seccion'].indexOf(nombre) !== -1) {
      base = base.filter(function (p) { return p.mostrar_en_inicio !== false; });
    }
    var categoria = el.getAttribute('data-gesicomm-categoria');
    if (categoria && nombre.indexOf('ofertas') !== 0 && !LISTAS_DE_DATOS[nombre] && nombre !== 'variantes' && nombre !== 'imagenes') {
      var catNorm = normalizar(categoria).trim().replace(/[^a-z0-9]+/g, ' ').trim();
      base = base.filter(function (p) {
        var pCatRaw = typeof p.categoria === 'object' && p.categoria ? (p.categoria.nombre || '') : String(p.categoria || '');
        var pSlugRaw = typeof p.categoria === 'object' && p.categoria ? (p.categoria.slug || '') : '';
        var pNorm = normalizar(pCatRaw).trim().replace(/[^a-z0-9]+/g, ' ').trim();
        var pSlugNorm = normalizar(pSlugRaw).trim().replace(/[^a-z0-9]+/g, ' ').trim();
        if (pNorm === catNorm || (pSlugNorm && pSlugNorm === catNorm)) return true;
        if (pNorm && catNorm && (catNorm.indexOf(pNorm) !== -1 || pNorm.indexOf(catNorm) !== -1)) return true;
        return false;
      });
    }
    var esFlash = nombre === 'productos_ofertas' && el.closest('[data-gesicomm-bloque="ofertas_urgencia"]');
    var esCombosInicio = nombre === 'combos' && el.closest('[data-gesicomm-bloque="combos"]');
    var configCombos = esCombosInicio ? configCombosInicio() : null;
    if (configCombos && configCombos.modo === 'manual') {
      function posicionCombo(p) { var idx = configCombos.items.indexOf(p.id); return idx >= 0 ? idx : configCombos.items.indexOf('combo-' + p.referencia_id); }
      base = base.filter(function (p) { return posicionCombo(p) >= 0; }).sort(function (a, b) { return posicionCombo(a) - posicionCombo(b); });
    }
    var limite = configCombos ? Math.min(configCombos.limite, configCombos.columnas * configCombos.filas) : esFlash ? 48 : parseInt(el.getAttribute('data-gesicomm-limite'), 10);
    if (limite > 0) base = base.slice(0, limite);
    return base;
  }

  function renderizarLista(el) {
    var nombre = el.getAttribute('data-gesicomm-lista');
    function limpiarHardcodeAnuncios() {
      if (nombre !== 'anuncios') return;
      var bloque = el.closest('[data-gesicomm-bloque="anuncios"]');
      if (bloque) {
        var hijosBloque = Array.prototype.slice.call(bloque.childNodes);
        hijosBloque.forEach(function (nodo) {
          if (nodo === el || (nodo.contains && nodo.contains(el))) return;
          if (nodo.nodeType === 3 && !String(nodo.textContent || '').trim()) return;
          nodo.parentNode.removeChild(nodo);
        });
      }
      var hijosLista = Array.prototype.slice.call(el.childNodes);
      hijosLista.forEach(function (nodo) {
        if (nodo.nodeType === 1 && nodo.tagName === 'TEMPLATE') return;
        if (nodo.nodeType === 1 && nodo.hasAttribute('data-gesicomm-generado')) return;
        if (nodo.nodeType === 3 && !String(nodo.textContent || '').trim()) return;
        nodo.parentNode.removeChild(nodo);
      });
    }
    // El <template> de ESTA lista, no el de una lista anidada: una sección
    // puede envolver a la grilla con el mismo data-gesicomm-lista solo para
    // ocultarse entera cuando no hay datos.
    var tpl = null;
    var candidatos = el.querySelectorAll('template');
    for (var c0 = 0; c0 < candidatos.length; c0++) {
      if (candidatos[c0].parentNode && candidatos[c0].parentNode.closest('[data-gesicomm-lista]') === el) { tpl = candidatos[c0]; break; }
    }
    if (!tpl) {
      limpiarHardcodeAnuncios();
      // Envoltorio: sin molde propio, solo se muestra u oculta.
      var hay = fuenteDeLista(nombre, el).length > 0;
      el.style.display = hay || el.getAttribute('data-gesicomm-si-vacio') === 'mostrar' ? '' : 'none';
      return;
    }
    limpiarHardcodeAnuncios();
    // Re-render: se borra lo que generó la pasada anterior. En anuncios,
    // también se limpia texto estático para que una barra vieja hardcodeada
    // no reaparezca por encima de la configuración real.
    var viejos = el.querySelectorAll('[data-gesicomm-generado]');
    for (var v = 0; v < viejos.length; v++) viejos[v].parentNode.removeChild(viejos[v]);

    var elementos = fuenteDeLista(nombre, el);
    if (!elementos.length) {
      if (nombre === 'productos_seccion') {
        var secVacia = el.closest('[data-gesicomm-seccion-id]');
        if (secVacia) secVacia.style.display = 'none';
      }
      if (el.getAttribute('data-gesicomm-si-vacio') !== 'mostrar') el.style.display = 'none';
      return;
    }
    el.style.display = '';
    if (nombre === 'productos_seccion') {
      var secLlena = el.closest('[data-gesicomm-seccion-id]');
      if (secLlena) secLlena.style.display = '';
    }

    var frag = document.createDocumentFragment();
    elementos.forEach(function (elemento, idx) {
      var clon = tpl.content.cloneNode(true);
      var hijos = [];
      for (var c = 0; c < clon.childNodes.length; c++) {
        if (clon.childNodes[c].nodeType === 1) hijos.push(clon.childNodes[c]);
      }
      hijos.forEach(function (h) {
        h.setAttribute('data-gesicomm-generado', '');
        if (nombre.indexOf('ofertas') === 0) {
          h.setAttribute('data-gesicomm-oferta-id', elemento.id);
          bindDentro(h, elemento);
          // Casilla de order bump: conserva lo marcado al repintar.
          var casilla = h.matches && h.matches('input[data-gesicomm-bump]') ? h : h.querySelector('input[data-gesicomm-bump]');
          if (casilla) {
            casilla.checked = !!bumpsElegidos[elemento.id];
            h.classList.toggle('is-checked', casilla.checked);
          }
        } else if (nombre === 'variantes') {
          h.setAttribute('data-gesicomm-variante-id', elemento.id);
          if (elemento.stock !== null && elemento.stock !== undefined && Number(elemento.stock) <= 0) h.setAttribute('data-agotado', '');
          var elegida = !!varianteElegida && String(varianteElegida.id) === String(elemento.id);
          if (elegida) h.classList.add('is-selected');
          h.setAttribute('aria-pressed', elegida ? 'true' : 'false');
          bindDentro(h, { nombre: elemento.nombre, precio: elemento.precio_efectivo, stock: elemento.stock });
        } else if (nombre === LISTA_PAQUETES) {
          var elegido = String(elemento.id) === String(paqueteElegido || 'unidad');
          h.setAttribute('data-gesicomm-paquete', elemento.id);
          h.setAttribute('role', 'radio');
          h.setAttribute('aria-checked', elegido ? 'true' : 'false');
          h.classList.toggle('is-selected', elegido);
          h.classList.toggle('is-destacado', !!elemento.destacado);
          bindDentro(h, elemento);
        } else if (LISTAS_DE_DATOS[nombre]) {
          // No son productos: no se compran ni se abren (salvo un producto
          // del combo que esté en la landing, que abre su ficha).
          if (elemento.content_id) h.setAttribute('data-gesicomm-item', elemento.content_id);
          if (nombre === 'categorias' && elemento.coleccion) h.setAttribute('data-gesicomm-coleccion-ir', elemento.coleccion);
          else if (nombre === 'categorias') h.setAttribute('data-gesicomm-categoria-ir', elemento.nombre);
          if (nombre === 'menu_categorias') h.setAttribute('data-gesicomm-categoria-ir', elemento.nombre);
          if (nombre === 'secciones_inicio') h.setAttribute('data-gesicomm-seccion-id', elemento.id);
          if (nombre === 'checkout_bumps') {
            // Misma tarjeta que el bump de la ficha; acá la casilla refleja
            // si la oferta ya está en el pedido.
            h.setAttribute('data-gesicomm-oferta-id', elemento.id);
            h.setAttribute('data-gesicomm-bump-producto', elemento.content_id || '');
            var casillaCheckout = h.matches && h.matches('input[data-gesicomm-bump]') ? h : h.querySelector('input[data-gesicomm-bump]');
            if (casillaCheckout) casillaCheckout.checked = !!elemento.en_pedido;
            h.classList.toggle('is-checked', !!elemento.en_pedido);
          }
          if (nombre === 'checkout_items') prepararFilaDelPedido(h, elemento);
          if (nombre === 'categorias') prepararTarjetaColeccion(h, elemento);
          if (nombre === 'botones_pago_producto') {
            h.setAttribute('data-gesicomm-accion-pago', elemento.tipo || 'checkout');
            h.setAttribute('data-gesicomm-valor-pago', elemento.valor || '');
            if (elemento.payment_method) h.setAttribute('data-gesicomm-metodo-pago', elemento.payment_method);
            if (elemento.descuento_pct) h.setAttribute('data-gesicomm-descuento-pct', elemento.descuento_pct);
            aplicarColoresBoton(h, elemento.colores);
          }
          if (nombre === 'botones_contacto_producto') {
            h.setAttribute('data-gesicomm-accion-contacto', elemento.tipo || 'whatsapp');
            h.setAttribute('data-gesicomm-valor-contacto', elemento.valor || '');
            aplicarColoresBoton(h, elemento.colores);
          }
          bindDentro(h, elemento);
        } else if (nombre === 'imagenes') {
          bindDentro(h, { imagen: elemento, nombre: (productoActual && productoActual.nombre) || '' });
          h.setAttribute('data-gesicomm-imagen-idx', String(idx));
          if (idx === 0) {
            h.classList.add('is-selected');
            h.setAttribute('aria-current', 'true');
          }
        } else {
          h.setAttribute('data-gesicomm-item', elemento.id);
          if (!h.hasAttribute('data-gesicomm-ver')
            && !h.hasAttribute('data-gesicomm-comprar')
            && !h.hasAttribute('data-gesicomm-agregar')
            && !h.hasAttribute('data-gesicomm-checkout')) {
            h.setAttribute('data-gesicomm-ver', '');
          }
          if (elemento.agotado) h.setAttribute('data-agotado', '');
          bindDentro(h, elemento);
          prepararTarjetaProducto(h, elemento);
        }
      });
      frag.appendChild(clon);
    });
    tpl.parentNode.insertBefore(frag, tpl);
    pintarTextosVenta(el);
    var anidadas = el.querySelectorAll('[data-gesicomm-generado] [data-gesicomm-lista]');
    for (var n = 0; n < anidadas.length; n++) renderizarLista(anidadas[n]);
    if (nombre === 'checkout_recomendados') {
      el.scrollLeft = 0;
      prepararCarruselRecomendados(el);
    }
  }

  // Una lista vacía se oculta sola, pero su título vive AFUERA del elemento
  // con data-gesicomm-lista, así que quedaba "Elegí tu oferta" o "Agregá a
  // tu compra" flotando sin nada debajo en los productos sin ofertas. Acá se
  // oculta la sección entera, pero solo si su ÚNICO contenido son listas que
  // quedaron vacías: si tiene texto propio, un botón de compra o un bind
  // suelto, la sección se respeta porque está mostrando algo.
  function ocultarSeccionesVacias() {
    var secciones = document.querySelectorAll('section, article, aside');
    for (var i = 0; i < secciones.length; i++) {
      var sec = secciones[i];
      var listas = sec.querySelectorAll('[data-gesicomm-lista]');
      if (!listas.length) continue;
      var algunaConDatos = false;
      for (var j = 0; j < listas.length; j++) {
        if (listas[j].style.display !== 'none') { algunaConDatos = true; break; }
      }
      if (algunaConDatos) { sec.style.display = ''; continue; }
      // ¿Hay algo vivo fuera de esas listas? (un CTA, un dato del producto)
      var vivos = sec.querySelectorAll('[data-gesicomm-comprar], [data-gesicomm-agregar], [data-gesicomm-bind], [data-gesicomm-venta], [data-gesicomm-form], [data-gesicomm-whatsapp]');
      var hayVivoAfuera = false;
      for (var k = 0; k < vivos.length; k++) {
        if (!vivos[k].closest('[data-gesicomm-lista]')) { hayVivoAfuera = true; break; }
      }
      sec.style.display = hayVivoAfuera ? '' : 'none';
    }
  }

  // El bloque de "Oferta por tiempo limitado" y sus partes. Van juntos: sin
  // oferta real no hay encabezado, ni título, ni texto, ni contador.
  var BLOQUES_OFERTA = { oferta: 1, oferta_encabezado: 1, oferta_nombre: 1, oferta_texto: 1, oferta_duracion: 1, urgencia: 1 };

  function aplicarVisibilidadFicha() {
    if (!productoActual) return;
    var bloques = productoActual.ficha_bloques || {};
    // Sin oferta configurada no hay nada que anunciar. El bloque trae textos
    // de ejemplo y un contador generado para que el comercio lo vea y lo
    // edite en el panel; en la tienda publicada eso es una instrucción
    // interna ("La fecha real se configura en Gesicomm") y un reloj
    // inventado corriendo frente al comprador. En el editor se sigue
    // mostrando: si no, no habría cómo darle estilo ni configurarlo.
    var sinOferta = !bloquesEditor() && !productoAplicaUrgencia(productoActual, datos.venta && datos.venta.urgencia);
    var els = document.querySelectorAll('[data-gesicomm-ficha-bloque]');
    for (var i = 0; i < els.length; i++) {
      var clave = els[i].getAttribute('data-gesicomm-ficha-bloque');
      // Atributo y no style.display: el display lo manejan también las
      // listas vacías y data-gesicomm-si; pisarlo con '' re-mostraba los
      // logos de pago apagados o la lista de métodos vacía.
      els[i].toggleAttribute('data-gesicomm-ficha-oculto', bloques[clave] === false || (sinOferta && !!BLOQUES_OFERTA[clave]));
    }
  }

  var fichaOrdenParents = [];
  function registrarOrdenOriginalFicha(parent) {
    if (!parent || parent.__gesicommFichaOrdenOriginal) return;
    parent.__gesicommFichaOrdenOriginal = Array.prototype.slice.call(parent.children);
    fichaOrdenParents.push(parent);
  }

  function restaurarOrdenDe(parent) {
    var original = parent && parent.__gesicommFichaOrdenOriginal;
    if (!original) return;
    for (var j = 0; j < original.length; j++) {
      if (original[j] && original[j].parentNode === parent) parent.appendChild(original[j]);
    }
  }

  function restaurarOrdenOriginalFicha() {
    for (var i = 0; i < fichaOrdenParents.length; i++) restaurarOrdenDe(fichaOrdenParents[i]);
  }

  // Lo que se elige antes de comprar (variantes, order bumps, paquetes) no es
  // un bloque del editor, pero va pegado a los botones de compra: si el
  // comercio sube "Botones de contacto y pago", sube con ellos.
  var ACOMPANAN_COMPRA = '[data-gesicomm-lista="variantes"],[data-gesicomm-lista="ofertas_bump"],.bump-incluye,[data-gesicomm-lista="paquetes"]';
  function claveFichaDeNodo(nodo, enInfo) {
    if (!nodo || !nodo.getAttribute) return '';
    var clave = nodo.getAttribute('data-gesicomm-ficha-bloque') || '';
    if (!clave && enInfo && nodo.matches && nodo.matches(ACOMPANAN_COMPRA)) clave = 'contacto_pago';
    return clave;
  }

  // Reordena los bloques de la ficha DENTRO de su contenedor (la columna del
  // producto, o las secciones de abajo). Antes los bloques se mandaban al
  // final del contenedor: en el body quedaban debajo del footer.
  // - Secciones (body): cada bloque toma el lugar de otro bloque y todo lo
  //   que no es bloque (encabezado de la tienda, la ficha, combos, footer)
  //   queda donde estaba.
  // - Columna del producto: lo que no es bloque viaja con el bloque que tiene
  //   arriba ("Por separado" con el precio, "Este combo trae" con la
  //   descripción); lo que se elige antes de comprar, con la compra.
  function ordenarHijosFicha(parent, orden, enInfo) {
    if (!parent || !orden || !orden.length) return;
    registrarOrdenOriginalFicha(parent);
    // Si el comercio no cambió el orden de los bloques de ESTE contenedor
    // (por ejemplo, solo movió secciones de abajo), queda como viene.
    var original = parent.__gesicommFichaOrdenOriginal;
    var ultimo = -1;
    var tocado = false;
    for (var o = 0; o < original.length && !tocado; o++) {
      var posOriginal = orden.indexOf(claveFichaDeNodo(original[o], false));
      if (posOriginal < 0) continue;
      if (posOriginal < ultimo) tocado = true;
      ultimo = posOriginal;
    }
    if (!tocado) {
      restaurarOrdenDe(parent);
      return;
    }
    var hijos = Array.prototype.slice.call(parent.children);
    var nuevos;
    if (enInfo) {
      var grupos = [{ pos: -1, i: -1, nodos: [] }];
      for (var i = 0; i < hijos.length; i++) {
        var clave = claveFichaDeNodo(hijos[i], true);
        var pos = clave ? orden.indexOf(clave) : -1;
        if (pos >= 0) grupos.push({ pos: pos, i: i, nodos: [hijos[i]] });
        else grupos[grupos.length - 1].nodos.push(hijos[i]);
      }
      // Estable: los nodos de un mismo bloque conservan su orden entre sí.
      grupos.sort(function (a, b) { return a.pos - b.pos || a.i - b.i; });
      nuevos = [];
      for (var g = 0; g < grupos.length; g++) nuevos = nuevos.concat(grupos[g].nodos);
    } else {
      var lugares = [];
      var bloques = [];
      for (var j = 0; j < hijos.length; j++) {
        var claveSec = claveFichaDeNodo(hijos[j], false);
        var posSec = claveSec ? orden.indexOf(claveSec) : -1;
        if (posSec < 0) continue;
        lugares.push(j);
        bloques.push({ nodo: hijos[j], pos: posSec, i: j });
      }
      bloques.sort(function (a, b) { return a.pos - b.pos || a.i - b.i; });
      nuevos = hijos.slice();
      for (var k = 0; k < bloques.length; k++) nuevos[lugares[k]] = bloques[k].nodo;
    }
    var cambia = false;
    for (var m = 0; m < hijos.length; m++) if (nuevos[m] !== hijos[m]) cambia = true;
    if (!cambia) return;
    for (var n = 0; n < nuevos.length; n++) parent.appendChild(nuevos[n]);
  }

  // El orden que el comercio armó arrastrando los bloques en el panel. Vale
  // en celular y en computadora (antes solo en celular: en la vista previa
  // de escritorio arrastrar no cambiaba nada). Vacío = nunca se reordenó:
  // la ficha queda como viene en su HTML.
  function aplicarOrdenMobileFicha() {
    if (!productoActual) return;
    var orden = Array.isArray(productoActual.ficha_orden_mobile) ? productoActual.ficha_orden_mobile : [];
    if (!orden.length) {
      restaurarOrdenOriginalFicha();
      return;
    }
    ordenarHijosFicha(document.querySelector('.pdp-info'), orden, true);
    ordenarHijosFicha(document.body, orden, false);
  }

  // Colores propios de cada botón de la ficha (normal y al pasar el mouse),
  // elegidos en el editor. Van como variables CSS en el botón; sin color
  // elegido, el botón queda con el del diseño.
  var COLORES_BOTON = [['fondo', '--gc-btn-fondo'], ['texto', '--gc-btn-texto'], ['fondo_hover', '--gc-btn-fondo-hover'], ['texto_hover', '--gc-btn-texto-hover']];
  function colorBoton(v) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : ''; }
  function asegurarEstiloColoresBoton() {
    if (document.getElementById('gc-botones-colores')) return;
    var tag = document.createElement('style');
    tag.id = 'gc-botones-colores';
    tag.textContent = '[data-gc-btn-fondo]{background:var(--gc-btn-fondo) !important;border-color:var(--gc-btn-fondo) !important}'
      + '[data-gc-btn-texto],[data-gc-btn-texto] *{color:var(--gc-btn-texto) !important}'
      + '[data-gc-btn-fondo],[data-gc-btn-texto],[data-gc-btn-fondo-hover],[data-gc-btn-texto-hover]{transition:background-color .15s,color .15s,border-color .15s}'
      + '[data-gc-btn-fondo-hover]:hover{background:var(--gc-btn-fondo-hover) !important;border-color:var(--gc-btn-fondo-hover) !important}'
      + '[data-gc-btn-texto-hover]:hover,[data-gc-btn-texto-hover]:hover *{color:var(--gc-btn-texto-hover) !important}';
    document.head.appendChild(tag);
  }
  function aplicarColoresBoton(h, colores) {
    var c = colores && typeof colores === 'object' ? colores : {};
    for (var i = 0; i < COLORES_BOTON.length; i++) {
      var clave = COLORES_BOTON[i][0], variable = COLORES_BOTON[i][1], color = colorBoton(c[clave]);
      var marca = 'data-gc-btn-' + clave.replace('_', '-');
      if (color) { h.style.setProperty(variable, color); h.setAttribute(marca, ''); }
      else { h.style.removeProperty(variable); h.removeAttribute(marca); }
    }
    if (colorBoton(c.fondo) || colorBoton(c.texto) || colorBoton(c.fondo_hover) || colorBoton(c.texto_hover)) asegurarEstiloColoresBoton();
  }

  // Videos y GIFs del producto (Productos → Vista producto → Videos y GIFs).
  // Si la ficha del comercio no declara data-gesicomm-lista="videos_producto"
  // (las fichas propias o hechas con IA antes de que existiera), la sección
  // se agrega sola debajo de la ficha. Sin videos, la lista vacía la oculta.
  var VIDEOS_PRODUCTO_HTML = '<section id="videos-producto" class="gc-videos-producto" data-gesicomm-lista="videos_producto" data-gesicomm-generado-runtime>'
    + '<div class="gc-videos-producto-grid" data-gesicomm-lista="videos_producto"><template>'
    + '<figure class="gc-video-producto"><img data-gesicomm-bind="imagen" alt="" loading="lazy">'
    + '<video data-gesicomm-bind="video" controls muted loop playsinline preload="metadata"></video>'
    + '<figcaption data-gesicomm-bind="titulo"></figcaption></figure>'
    + '</template></div></section>';
  function asegurarSeccionVideos() {
    if (datos.vista !== 'producto' || !productoActual) return;
    if (!(productoActual.videos_producto || []).length) return;
    if (document.querySelector('[data-gesicomm-lista="videos_producto"]')) return;
    if (!document.getElementById('gc-videos-producto-css')) {
      var css = document.createElement('style');
      css.id = 'gc-videos-producto-css';
      css.textContent = '.gc-videos-producto{width:100%;max-width:1200px;margin:0 auto;padding:32px 20px;box-sizing:border-box}'
        + '.gc-videos-producto-grid{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));justify-items:center}'
        + '.gc-video-producto{margin:0;width:100%;max-width:720px}'
        + '.gc-video-producto img,.gc-video-producto video{display:block;width:100%;height:auto;max-height:80vh;object-fit:contain;border-radius:12px;background:rgba(0,0,0,.04)}'
        + '.gc-video-producto figcaption{margin-top:10px;font-size:16px;line-height:1.5;text-align:center}';
      document.head.appendChild(css);
    }
    var tmp = document.createElement('div');
    tmp.innerHTML = VIDEOS_PRODUCTO_HTML;
    var seccion = tmp.firstChild;
    var ficha = document.querySelector('[data-gesicomm-imagen-principal]');
    var main = ficha && ficha.closest ? ficha.closest('main') : null;
    var ancla = main || document.getElementById('relacionados') || document.querySelector('footer');
    if (ancla === main && main && main.parentNode) main.parentNode.insertBefore(seccion, main.nextSibling);
    else if (ancla && ancla.parentNode) ancla.parentNode.insertBefore(seccion, ancla);
    else document.body.appendChild(seccion);
  }

  function renderizar() {
    prepararSeccionCombos();
    asegurarSeccionVideos();
    window.__gcCodigoBloques?.preparar(productoActual);
    actualizarOfertasVencidas();
    var listas = document.querySelectorAll('[data-gesicomm-lista]');
    for (var i = 0; i < listas.length; i++) renderizarLista(listas[i]);
    ocultarSeccionesVacias();
    // data-gesicomm-si="campo": el bloque se ve solo si el producto de la
    // ficha tiene ese dato (ej. "Por separado: …" solo en combos).
    if (productoActual) productoActual.tiene_paquetes = paquetesDelProducto().length > 0 && !!document.querySelector('[data-gesicomm-lista="paquetes"]');
    var inversos = document.querySelectorAll('[data-gesicomm-sin]');
    for (var r = 0; r < inversos.length; r++) {
      var datoInv = productoActual ? productoActual[inversos[r].getAttribute('data-gesicomm-sin')] : null;
      var hayInv = Array.isArray(datoInv) ? datoInv.length > 0 : !!datoInv;
      inversos[r].style.display = hayInv ? 'none' : '';
    }
    var condicionales = document.querySelectorAll('[data-gesicomm-si]');
    for (var q = 0; q < condicionales.length; q++) {
      var dato = productoActual ? productoActual[condicionales[q].getAttribute('data-gesicomm-si')] : null;
      var hayDato = Array.isArray(dato) ? dato.length > 0 : (dato !== null && dato !== undefined && dato !== '' && dato !== 0 && dato !== false);
      condicionales[q].style.display = hayDato ? '' : 'none';
    }
    aplicarVisibilidadFicha();
    aplicarOrdenMobileFicha();
    // Binds sueltos (fuera de listas): el producto de la ficha, o el que
    // declare data-gesicomm-item="content_id" en un ancestro. Eso último es
    // lo que hace posible un bloque "producto protagonista" en el INICIO
    // (hero con la foto y el precio de un producto), donde no hay ficha
    // abierta y antes esos binds quedaban vacíos — una <img> sin src.
    var sueltos = document.querySelectorAll('[data-gesicomm-bind]');
    for (var j = 0; j < sueltos.length; j++) {
      // Lo de una tarjeta generada ya lo pintó su lista. El rótulo y título
      // de sección (Beneficios, Opiniones, Preguntas) viven dentro del
      // envoltorio con data-gesicomm-lista pero son de la ficha: van acá.
      if (sueltos[j].closest('[data-gesicomm-generado]')) continue;
      var contItem = sueltos[j].closest('[data-gesicomm-item]');
      var itemSuelto = contItem ? buscar(contItem.getAttribute('data-gesicomm-item')) : productoActual;
      if (!itemSuelto) continue;
      aplicarBind(sueltos[j], itemSuelto, itemSuelto === productoActual ? { variante: varianteElegida } : undefined);
    }
    aplicarVisibilidadFicha();
    aplicarOrdenMobileFicha();
    // La sección "Detalles · Todo lo que tenés que saber" ya no es parte de
    // la ficha: repetía la descripción que va arriba, junto al nombre, y no
    // es un bloque del editor. La plantilla no la trae más, pero las tiendas
    // que guardaron su copia de la ficha la siguen teniendo en el HTML: se
    // oculta acá, junto con los links del menú que apuntaban a ella.
    var descripciones = document.querySelectorAll('section.description');
    for (var d = 0; d < descripciones.length; d++) {
      if (!descripciones[d].querySelector('.description-body[data-gesicomm-bind]')) continue;
      descripciones[d].style.display = 'none';
      if (descripciones[d].id === 'descripcion') {
        var enlacesDetalle = document.querySelectorAll('a[href="#descripcion"]');
        for (var e = 0; e < enlacesDetalle.length; e++) enlacesDetalle[e].style.display = 'none';
      }
    }
    pintarControlesCatalogo();
    pintarCheckout();
    pintarGeografia();
    prepararDescuentoBotonPrincipal();
    aplicarPagoAnticipado();
    pintarTotal();
    var marcas = document.querySelectorAll('[data-gesicomm-tienda]');
    for (var k = 0; k < marcas.length; k++) {
      var campo = marcas[k].getAttribute('data-gesicomm-tienda');
      var val = datos.tienda ? datos.tienda[campo] : '';
      if (campo === 'logo') {
        var src = urlSegura(val);
        if (src && marcas[k].tagName === 'IMG') {
          marcas[k].src = src;
          marcas[k].style.display = '';
        } else {
          marcas[k].removeAttribute('src');
          marcas[k].style.display = 'none';
        }
      } else if (val) {
        marcas[k].textContent = String(val);
      } else {
        marcas[k].style.display = 'none';
      }
    }
    var categoriaEls = document.querySelectorAll('[data-gesicomm-categoria]:not([data-gesicomm-lista])');
    for (var ce = 0; ce < categoriaEls.length; ce++) {
      var campoCat = categoriaEls[ce].getAttribute('data-gesicomm-categoria');
      if (campoCat !== 'nombre' && campoCat !== 'descripcion' && campoCat !== 'slug') continue;
      var valCat = datos.categoria ? datos.categoria[campoCat] : '';
      categoriaEls[ce].textContent = valCat || '';
      categoriaEls[ce].style.display = valCat ? '' : 'none';
    }
    pintarRedes();
    pintarContactoFlotante();
    aplicarEncabezadoInicio();
    prepararMenuPrincipalHeader();
    prepararMenuCategoriasHeader();
    prepararMenuMovilHeader();
    pintarCarritoHeader();
    prepararCarruselRecomendados(document.querySelector('[data-gesicomm-reco-carrusel]'));
    window.__gcCodigoBloques?.montar(productoActual);
  }

  function actualizarDatos(nuevosDatos) {
    if (!nuevosDatos || typeof nuevosDatos !== 'object') return;
    var tipoAnterior = datos.filtro && datos.filtro.tipo || '';
    var tipoNuevo = nuevosDatos.filtro && nuevosDatos.filtro.tipo || '';
    if (tipoAnterior !== tipoNuevo) { filtros.tipo = ['combo', 'producto'].indexOf(tipoNuevo) !== -1 ? tipoNuevo : ''; filtros.pagina = 1; }
    var mismaVista = String((datos && datos.vista) || '') === String(nuevosDatos.vista || '');
    var conservarScroll = mismaVista ? (window.pageYOffset || document.documentElement.scrollTop || 0) : null;
    var raiz = document.documentElement;
    var overflowAnchorPrevio = raiz.style.overflowAnchor;
    if (mismaVista) raiz.style.overflowAnchor = 'none';
    datos = nuevosDatos;
    productos = Array.isArray(datos.productos) ? datos.productos : [];
    productoActual = datos.producto || null;
    metaCatalogo = datos.catalogo || {};
    paginado = !!metaCatalogo.paginado;
    porPagina = tamanoPagina();
    filtros.categoria = datos.categoria && datos.categoria.nombre ? datos.categoria.nombre : filtros.categoria;
    paginasTienda = datos.paginas || {};
    catalogoVista = {
      items: productos.slice(),
      pagina: 1,
      totalPaginas: 1,
      total: metaCatalogo.total || productos.length,
      categorias: [],
      marcas: [],
      etiquetas: [],
      cargando: false,
    };
    conocidos = productos.slice();
    if (!paginado) aplicarLocal();
    renderizar();
    prepararCountdowns();
    prepararHeroBanners();
    pintarVenta();
    prepararEnlacesTienda();
    prepararFiltrosCatalogo();
    prepararMenuPrincipalHeader();
    prepararMenuCategoriasHeader();
    pintarProductosCategoria();
    prepararCarruselOfertas();
    aplicarBloquesInicio();
    if (nuevosDatos.editor_seleccion) resaltar(nuevosDatos.editor_seleccion, false);
    else if (zonaResaltada && estiloResaltado) {
      clearTimeout(resaltadoTimer);
      zonaResaltada.style.outline = estiloResaltado.outline;
      zonaResaltada.style.outlineOffset = estiloResaltado.offset;
      zonaResaltada = null;
      estiloResaltado = null;
    }
    if (paginado && document.querySelector('[data-gesicomm-lista="catalogo"]')) pedirPagina('reemplazar');
    if (conservarScroll !== null) {
      try { window.scrollTo(0, conservarScroll); } catch (err) { /* noop */ }
      setTimeout(function () {
        try { window.scrollTo(0, conservarScroll); } catch (err) { /* noop */ }
        raiz.style.overflowAnchor = overflowAnchorPrevio;
      }, 0);
    }
    if (window.Gesicomm) {
      window.Gesicomm.datos = datos;
      window.Gesicomm.vista = datos.vista || 'inicio';
      window.Gesicomm.tienda = datos.tienda || {};
      window.Gesicomm.productos = productos;
      window.Gesicomm.catalogo = catalogoVista;
      window.Gesicomm.carrito = datos.carrito || { items: [], cantidad: 0, subtotal: 0, total: 0 };
      window.Gesicomm.producto = productoActual;
      window.Gesicomm.recomendados = datos.recomendados || [];
    }
  }

  // ─── Redes de la tienda (data-gesicomm-redes) ─────────────────────────
  // Salen de Mi Tienda / onboarding: la landing no las vuelve a pedir. Un
  // link por red cargada, con la clase "gc-red gc-red--instagram" para que
  // el diseño los estile; sin ninguna, el contenedor se oculta.
  var REDES = [
    ['whatsapp', 'WhatsApp', function (v) { var n = v.replace(/\D/g, '').replace(/^0/, '595'); return n ? 'https://wa.me/' + n : ''; }],
    ['instagram', 'Instagram', function (v) { return 'https://instagram.com/' + v.replace(/^@/, ''); }],
    ['facebook', 'Facebook', function (v) { return 'https://facebook.com/' + v.replace(/^@/, ''); }],
    ['tiktok', 'TikTok', function (v) { return 'https://tiktok.com/@' + v.replace(/^@/, ''); }],
    ['youtube', 'YouTube', function (v) { return 'https://youtube.com/@' + v.replace(/^@/, ''); }],
    ['twitter', 'X', function (v) { return 'https://x.com/' + v.replace(/^@/, ''); }],
  ];
  var ICONOS_RED = {
    whatsapp: '<path d="M3 21l1.3-4.2A8.5 8.5 0 1 1 8 19.7L3 21z"></path><path d="M8.7 9.3c0 3.4 2.9 6.2 6.2 6.2.6 0 .9-.3.9-.9v-1c0-.3-.2-.5-.5-.6l-1.8-.5c-.3-.1-.5 0-.7.2l-.4.5a5 5 0 0 1-2.4-2.4l.5-.4c.2-.2.3-.4.2-.7l-.5-1.8c-.1-.3-.3-.5-.6-.5h-1c-.6 0-.9.4-.9.9z"></path>',
    instagram: '<rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>',
    facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>',
    tiktok: '<path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"></path>',
    youtube: '<rect x="2" y="5" width="20" height="14" rx="4"></rect><path d="M10 9.5v5l4.5-2.5-4.5-2.5z" fill="currentColor" stroke="none"></path>',
    twitter: '<path d="M4 4l7.5 9.5L4.5 20H7l5.8-6.4L17.5 20H20l-8-10L19 4h-2.5l-5.2 5.8L7 4H4z" fill="currentColor" stroke="none"></path>',
    email: '<path d="M4 4h16v16H4z"></path><path d="m22 6-10 7L2 6"></path>',
    telefono: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.32 1.77.6 2.61a2 2 0 0 1-.45 2.11L8 9.7a16 16 0 0 0 6.3 6.3l1.26-1.26a2 2 0 0 1 2.11-.45c.84.28 1.71.48 2.61.6A2 2 0 0 1 22 16.92z"></path>',
  };
  function urlRed(red, valor) {
    var v = String(valor || '').trim();
    if (!v) return '';
    if (/^https:\/\/[^\s"'<>]+$/i.test(v)) return v;
    // WhatsApp se reduce a dígitos. Un usuario (@tienda) nunca lleva ":" ni
    // espacios: lo que los tenga y no sea https se descarta.
    if (red[0] !== 'whatsapp' && /[:\s"'<>]/.test(v)) return '';
    return red[2](v);
  }
  function pintarRedes() {
    var contenedores = document.querySelectorAll('[data-gesicomm-redes]');
    if (!contenedores.length) return;
    var tienda = datos.tienda || {};
    for (var i = 0; i < contenedores.length; i++) {
      var c = contenedores[i];
      while (c.firstChild) c.removeChild(c.firstChild);
      var hay = 0;
      for (var r = 0; r < REDES.length; r++) {
        var href = urlRed(REDES[r], tienda[REDES[r][0]]);
        if (!href) continue;
        // El WhatsApp del pie llevaba el chat vacío: el cliente abría la
        // conversación sin nada escrito y le aparecía el borrador que
        // hubiera quedado de antes. Ahora va con el mismo mensaje que el
        // botón de consulta, que es el que configuró el comercio.
        if (REDES[r][0] === 'whatsapp') {
          href += (href.indexOf('?') === -1 ? '?' : '&') + 'text=' + encodeURIComponent(mensajeWhatsapp());
        }
        var a = document.createElement('a');
        a.className = 'gc-red gc-red--' + REDES[r][0];
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.title = REDES[r][1];
        a.setAttribute('aria-label', REDES[r][1]);
        a.innerHTML = '<svg class="gc-red__icon" xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONOS_RED[REDES[r][0]] || '') + '</svg><span class="gc-red__label">' + REDES[r][1] + '</span>';
        c.appendChild(a);
        hay++;
      }
      c.style.display = hay ? '' : 'none';
    }
  }

  function canalContactoPreferido() {
    var tienda = datos.tienda || {};
    var preferido = String(tienda.canal_contacto || 'whatsapp').toLowerCase();
    var orden = [preferido, 'whatsapp', 'telefono', 'instagram', 'email'];
    for (var i = 0; i < orden.length; i++) {
      var canal = orden[i];
      if (canal === 'email' && tienda.email) return ['email', 'Email', 'mailto:' + tienda.email];
      if (canal === 'telefono' && tienda.telefono) return ['telefono', 'Teléfono', 'tel:' + String(tienda.telefono).replace(/\D/g, '')];
      if (canal === 'instagram' && tienda.instagram) {
        var instagramHref = urlRed(REDES[1], tienda.instagram);
        if (instagramHref) return ['instagram', 'Instagram', instagramHref];
      }
      if (canal === 'whatsapp' && tienda.whatsapp) {
        var href = urlRed(REDES[0], tienda.whatsapp);
        if (href) href += (href.indexOf('?') === -1 ? '?' : '&') + 'text=' + encodeURIComponent(mensajeWhatsapp());
        return ['whatsapp', 'WhatsApp', href];
      }
    }
    return null;
  }

  function pintarContactoFlotante() {
    var actual = document.querySelector('[data-gesicomm-contacto-flotante]');
    var canal = canalContactoPreferido();
    if (!canal) {
      if (actual) actual.remove();
      return;
    }
    if (!actual) {
      actual = document.createElement('a');
      actual.setAttribute('data-gesicomm-contacto-flotante', '');
      actual.className = 'gc-contact-float';
      document.body.appendChild(actual);
    }
    actual.className = 'gc-contact-float gc-contact-float--' + canal[0];
    actual.href = canal[2] || '#contacto';
    if (canal[2]) {
      actual.target = '_blank';
      actual.rel = 'noopener noreferrer';
    } else {
      actual.removeAttribute('target');
      actual.removeAttribute('rel');
    }
    actual.title = canal[1];
    actual.setAttribute('aria-label', canal[1]);
    actual.innerHTML = '<svg class="gc-contact-float__icon" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONOS_RED[canal[0]] || ICONOS_RED.whatsapp) + '</svg><span class="gc-contact-float__label">' + canal[1] + '</span>';
  }

  // ─── Catálogo: filtros, páginas y pedidos al servidor ─────────────────
  function etiquetasDe(item) {
    return String(item.etiqueta || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean);
  }

  function tieneEtiqueta(item, etiqueta) {
    var buscada = normalizar(etiqueta);
    return etiquetasDe(item).some(function (t) { return normalizar(t) === buscada; });
  }

  function agregarEtiquetaUnica(lista, etiqueta) {
    var limpia = String(etiqueta || '').trim();
    if (!limpia) return;
    for (var i = 0; i < lista.length; i++) if (normalizar(lista[i]) === normalizar(limpia)) return;
    lista.push(limpia);
  }

  function etiquetasDisponiblesCatalogo(lista) {
    var etiquetas = [];
    (lista || []).forEach(function (p) {
      etiquetasDe(p).forEach(function (t) { agregarEtiquetaUnica(etiquetas, t); });
      if (tieneOfertaVisible(p)) agregarEtiquetaUnica(etiquetas, 'Oferta');
    });
    var orden = { oferta: 0, novedades: 1, 'mas vendidos': 2 };
    return etiquetas.sort(function (a, b) {
      var na = normalizar(a);
      var nb = normalizar(b);
      var oa = Object.prototype.hasOwnProperty.call(orden, na) ? orden[na] : 20;
      var ob = Object.prototype.hasOwnProperty.call(orden, nb) ? orden[nb] : 20;
      return oa === ob ? String(a).localeCompare(String(b), 'es') : oa - ob;
    });
  }

  function textoEtiquetaFiltro(etiqueta) {
    var n = normalizar(etiqueta);
    if (n === 'oferta') return 'Ofertas';
    if (n === 'novedades') return 'Novedades';
    if (n === 'mas vendidos') return 'Más vendidos';
    return etiqueta;
  }

  // "Oferta" para los filtros: descuento real en el precio, o una oferta que
  // el cliente ve en la ficha (un paquete o un order bump). El upsell no
  // cuenta: aparece recién en el carrito.
  function tieneOfertaVisible(item) {
    return Number(item.descuento_pct) > 0
      || Number(item.precio_antes) > Number(item.precio)
      || (Array.isArray(item.ofertas) && item.ofertas.some(function (o) { return o && (o.estrategia === 'normal' || o.estrategia === 'order_bump'); }));
  }

  function productoPasaEtiqueta(item, etiqueta) {
    if (!etiqueta) return true;
    if (normalizar(etiqueta) === 'oferta') return tieneOfertaVisible(item) || tieneEtiqueta(item, etiqueta);
    return tieneEtiqueta(item, etiqueta);
  }

  // Igual que productoPasaEtiqueta, pero sin el fallback por tag manual para
  // "Oferta": la pestaña "Ofertas" de la sección de productos del Inicio
  // exige una oferta real (descuento, paquete u order bump). El catálogo general y
  // su filtro por etiqueta siguen aceptando el tag manual —
  // productoPasaEtiqueta no cambia ahí— porque ahí es una colección que el
  // comercio arma a propósito, no una promesa de "termina pronto".
  function productoPasaColeccionPc(item, etiqueta) {
    if (!etiqueta) return true;
    if (normalizar(etiqueta) === 'oferta') return tieneOfertaVisible(item);
    return tieneEtiqueta(item, etiqueta);
  }

  function prepararFiltrosCatalogo() {
    var lista = document.querySelector('[data-gesicomm-lista="catalogo"]');
    if (!lista) return;
    // Los botones Todos / Productos / Combos reemplazan al selector antiguo,
    // incluso cuando el HTML guardado todavía lo contiene.
    document.querySelectorAll('select[data-gesicomm-filtro="tipo"]').forEach(function (select) {
      var etiqueta = select.closest('label');
      if (etiqueta && etiqueta.querySelectorAll('input, select, textarea').length === 1) etiqueta.remove();
      else select.remove();
    });
    // También se agrega a los catálogos guardados antes de existir este filtro.
    if (!document.querySelector('.gc-catalog-types')) {
      var tiposCatalogo = document.createElement('div');
      tiposCatalogo.className = 'gc-catalog-types';
      tiposCatalogo.setAttribute('role', 'group');
      tiposCatalogo.setAttribute('aria-label', 'Mostrar en el catálogo');
      [['', 'Todos'], ['producto', 'Productos'], ['combo', 'Combos']].forEach(function (opcion) {
        var botonTipo = document.createElement('button');
        botonTipo.type = 'button';
        botonTipo.textContent = opcion[1];
        botonTipo.setAttribute('data-gesicomm-filtro-tipo', opcion[0]);
        tiposCatalogo.appendChild(botonTipo);
      });
      var resultadosTipo = document.querySelector('.lv-results') || lista.parentNode;
      resultadosTipo.insertBefore(tiposCatalogo, resultadosTipo.firstChild);
    }
    // Busca una barra ya creada por una pasada anterior (gc-catalog-controls)
    // o una propia del template del comercio (catalog-toolbar); si no existe
    // ninguna, recién ahí crea una — si no, cada repintado (cada tecla que
    // se tipea en el editor) apilaba una barra vacía nueva arriba de la
    // grilla, porque la creada acá nunca tenía la clase que este mismo
    // selector buscaba.
    var barra = document.querySelector('.catalog-toolbar, .gc-catalog-controls');
    if (!barra) {
      barra = document.createElement('div');
      lista.parentNode.insertBefore(barra, lista);
    }
    barra.classList.add('gc-catalog-controls');
    var opciones = [
      ['categoria', 'Categoría', 'Todas las categorías'], ['disponibilidad', 'Disponibilidad', 'Toda disponibilidad'],
      ['orden', 'Ordenar', 'Destacados'],
    ];
    opciones.forEach(function (def) {
      if (document.querySelector('[data-gesicomm-filtro="' + def[0] + '"]')) return;
      var select = document.createElement('select');
      select.className = 'catalog-select';
      select.setAttribute('aria-label', def[1]);
      select.setAttribute('data-gesicomm-filtro', def[0]);
      var valores = def[0] === 'orden' ? [['', def[2]], ['min-max', 'Menor precio'], ['max-min', 'Mayor precio'], ['az', 'A → Z'], ['za', 'Z → A']]
        : def[0] === 'disponibilidad' ? [['todos', def[2]], ['en_stock', 'En stock'], ['agotado', 'Agotados']] : [['', def[2]]];
      valores.forEach(function (v) { var o = document.createElement('option'); o.value = v[0]; o.textContent = v[1]; select.appendChild(o); });
      barra.appendChild(select);
    });
    [['buscador', 'Buscar productos'], ['precioMin', 'Precio mínimo'], ['precioMax', 'Precio máximo']].forEach(function (def) {
      var selector = def[0] === 'buscador' ? '[data-gesicomm-buscar]' : '[data-gesicomm-filtro="' + def[0] + '"]';
      if (document.querySelector(selector)) return;
      var input = document.createElement('input');
      input.className = 'catalog-search';
      input.type = def[0] === 'buscador' ? 'search' : 'number';
      if (input.type === 'number') { input.min = '0'; input.step = '1'; }
      input.placeholder = def[1]; input.setAttribute('aria-label', def[1]);
      input.setAttribute(def[0] === 'buscador' ? 'data-gesicomm-buscar' : 'data-gesicomm-filtro', def[0] === 'buscador' ? '' : def[0]);
      barra.appendChild(input);
    });
    var configuracion = (datos.venta && datos.venta.catalogo_filtros) || {};
    var controles = document.querySelectorAll('[data-gesicomm-buscar], [data-gesicomm-filtro]');
    for (var i = 0; i < controles.length; i++) {
      var campo = controles[i].hasAttribute('data-gesicomm-buscar') ? 'buscador' : controles[i].getAttribute('data-gesicomm-filtro');
      if (controles[i].tagName === 'SELECT' && ['categoria', 'marca', 'etiqueta'].indexOf(campo) !== -1 && controles[i].options.length) controles[i].options[0].value = '';
      if (campo === 'precioMin' || campo === 'precioMax') campo = 'precio';
      if (campo === 'soloDescuento') campo = 'promociones';
      var objetivo = controles[i].closest('[data-gesicomm-control]') || controles[i];
      objetivo.style.display = configuracion[campo] === false ? 'none' : '';
    }
  }

  function cerrarBuscadorHeader() {
    var wrap = document.querySelector('.commerce-header .search-wrap');
    var panel = document.querySelector('#gesicomm-search-panel, .commerce-header .search-box');
    var toggle = document.querySelector('[data-gesicomm-search-toggle]');
    var resultados = document.querySelector('[data-gesicomm-search-results]');
    if (wrap) wrap.classList.remove('is-open');
    if (!panel) return;
    panel.hidden = true;
    if (resultados) resultados.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  function cerrarMenuMovilHeader() {
    var nav = document.querySelector('.commerce-header .header-nav');
    var toggle = document.querySelector('.commerce-header .menu-toggle');
    var header = document.querySelector('.commerce-header');
    if (nav) nav.classList.remove('is-open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    if (header) header.classList.remove('menu-open');
  }

  function prepararMenuMovilHeader() {
    var header = document.querySelector('.commerce-header');
    var toggle = header && header.querySelector('.menu-toggle');
    var nav = header && header.querySelector('.header-nav');
    if (!header || !toggle || !nav || toggle.getAttribute('data-gesicomm-menu-ready') === 'true') return;
    toggle.setAttribute('data-gesicomm-menu-ready', 'true');
    toggle.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      var abierto = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', abierto);
      header.classList.toggle('menu-open', abierto);
      toggle.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    }, true);
  }

  function panelResultadosHeader(wrap) {
    var panel = wrap && wrap.querySelector('[data-gesicomm-search-results]');
    if (!panel && wrap) {
      panel = document.createElement('div');
      panel.className = 'search-results';
      panel.setAttribute('data-gesicomm-search-results', '');
      panel.setAttribute('role', 'listbox');
      panel.hidden = true;
      wrap.appendChild(panel);
    }
    return panel;
  }

  // Búsqueda del encabezado. Con el catálogo paginado el navegador tiene
  // solo una parte de los productos: buscar ahí daría "no existe" para un
  // producto que sí se vende. La búsqueda la resuelve el servidor (el
  // contenedor la pide, igual que las páginas del catálogo); mientras llega
  // la respuesta se muestra lo que ya hay en memoria.
  var pedidoBusquedaHeader = 0;
  var busquedaServidor = null; // { termino, items } de la última respuesta
  var temporizadorBusquedaHeader = null;
  function pedirBusquedaHeader(campo) {
    clearTimeout(temporizadorBusquedaHeader);
    if (!paginado) return;
    var texto = String(campo.value || '').trim().slice(0, 80);
    if (normalizar(texto).length < 2) return;
    temporizadorBusquedaHeader = setTimeout(function () {
      pedidoBusquedaHeader += 1;
      enviar({ tipo: 'gesicomm:buscar', id: pedidoBusquedaHeader, busqueda: texto });
    }, 300);
  }

  function resultadosBusquedaHeader(q) {
    var termino = normalizar(q).trim();
    if (paginado && busquedaServidor && busquedaServidor.termino === termino) return busquedaServidor.items;
    var vistos = {};
    var base = conocidos.concat(productos);
    var salida = [];
    for (var i = 0; i < base.length; i++) {
      var p = base[i];
      if (!p || !p.id || vistos[p.id]) continue;
      vistos[p.id] = true;
      if (termino.length >= 2) {
        var texto = normalizar((p.nombre || '') + ' ' + (p.categoria || '') + ' ' + (p.marca || '') + ' ' + (p.etiqueta || ''));
        if (texto.indexOf(termino) === -1) continue;
      }
      salida.push(p);
      if (salida.length >= 6) break;
    }
    return salida;
  }

  function pintarResultadosHeader(input) {
    var wrap = input && input.closest ? input.closest('.commerce-header .search-wrap') : null;
    var panel = panelResultadosHeader(wrap);
    if (!panel) return;
    var items = resultadosBusquedaHeader(input.value || '');
    panel.textContent = '';
    if (!items.length) { panel.hidden = true; return; }
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-result-item';
      btn.setAttribute('data-gesicomm-search-result', item.id);
      var img = document.createElement('img');
      img.className = 'search-result-thumb';
      img.alt = '';
      var src = urlSegura(item.imagen || item.url_imagen || '');
      if (src) img.src = src;
      var copy = document.createElement('span');
      var nombre = document.createElement('strong');
      nombre.className = 'search-result-name';
      nombre.textContent = item.nombre || 'Producto';
      var meta = document.createElement('span');
      meta.className = 'search-result-meta';
      meta.textContent = [formatoPrecio(precioDe(item, null)), item.categoria || ''].filter(Boolean).join(' · ');
      copy.appendChild(nombre);
      copy.appendChild(meta);
      btn.appendChild(img);
      btn.appendChild(copy);
      panel.appendChild(btn);
    }
    panel.hidden = false;
  }

  function prepararBuscadorHeader() {
    var wrap = document.querySelector('.commerce-header .search-wrap');
    var toggle = wrap && wrap.querySelector('[data-gesicomm-search-toggle]');
    var panel = wrap && (wrap.querySelector('#gesicomm-search-panel') || wrap.querySelector('.search-box'));
    // Diseños guardados pueden traer solo el formulario, sin el botón que
    // lo despliega. Se recupera el control sin reemplazar el HTML de la tienda.
    if (wrap && panel && !toggle) {
      toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'search-toggle';
      toggle.setAttribute('data-gesicomm-search-toggle', '');
      toggle.setAttribute('aria-label', 'Buscar');
      if (!panel.id) panel.id = 'gesicomm-search-panel';
      toggle.setAttribute('aria-controls', panel.id);
      wrap.insertBefore(toggle, panel);
    }
    if (!toggle || !panel || toggle.getAttribute('data-gesicomm-search-ready') === 'true') return;
    toggle.setAttribute('data-gesicomm-search-ready', 'true');
    if (!panel.querySelector('[data-gesicomm-search-close]')) {
      var cerrar = document.createElement('button');
      cerrar.type = 'button';
      cerrar.setAttribute('data-gesicomm-search-close', '');
      cerrar.setAttribute('aria-label', 'Cerrar búsqueda');
      cerrar.textContent = '×';
      panel.appendChild(cerrar);
    }
    var resultadosIniciales = panelResultadosHeader(wrap);
    if (wrap) wrap.classList.remove('is-open');
    panel.hidden = true;
    if (resultadosIniciales) resultadosIniciales.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      var abrir = panel.hidden === true;
      panel.hidden = !abrir;
      if (wrap) wrap.classList.toggle('is-open', abrir);
      toggle.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      if (abrir) {
        var input = panel.querySelector('[data-gesicomm-buscar], input[type="search"]');
        if (input && input.focus) input.focus();
        if (input) pintarResultadosHeader(input);
      } else {
        var resultados = panelResultadosHeader(wrap);
        if (resultados) resultados.hidden = true;
      }
    }, true);
  }

  function pintarCarritoHeader() {
    var resumen = datos.carrito || { cantidad: 0 };
    var cantidad = Math.max(0, Number(resumen.cantidad) || 0);
    var botones = document.querySelectorAll('.commerce-header [data-gesicomm-carrito]');
    for (var i = 0; i < botones.length; i++) {
      var badge = botones[i].querySelector('[data-gesicomm-cart-badge]');
      if (!badge) {
        badge = document.createElement('span');
        badge.setAttribute('data-gesicomm-cart-badge', '');
        botones[i].appendChild(badge);
      }
      badge.textContent = cantidad > 99 ? '99+' : String(cantidad);
      badge.hidden = cantidad <= 0;
      botones[i].setAttribute('aria-label', cantidad > 0 ? 'Abrir carrito, ' + cantidad + ' productos' : 'Abrir carrito');
    }
  }

  function categoriaFiltroEfectiva() {
    return filtros.categoria || '';
  }

  function actualizarTituloCategoria() {
    var titulo = filtros.categoria || (datos.vista === 'categoria' && datos.categoria && datos.categoria.nombre) || 'Todos los productos';
    var nodos = document.querySelectorAll('[data-gesicomm-categoria="nombre"]');
    for (var i = 0; i < nodos.length; i++) nodos[i].textContent = titulo;
  }
  function ordenar(lista) {
    var por = {
      'min-max': function (a, b) { return (a.precio || 0) - (b.precio || 0); },
      'max-min': function (a, b) { return (b.precio || 0) - (a.precio || 0); },
      az: function (a, b) { return String(a.nombre).localeCompare(String(b.nombre), 'es'); },
      za: function (a, b) { return String(b.nombre).localeCompare(String(a.nombre), 'es'); },
    }[filtros.orden];
    return por ? lista.slice().sort(por) : lista;
  }

  function aplicarLocal() {
    actualizarOfertasVencidas();
    var q = normalizar(filtros.busqueda.trim());
    var categoriaActiva = categoriaFiltroEfectiva();
    var lista = productos.filter(function (p) {
      if (filtros.tipo && p.tipo !== filtros.tipo) return false;
      if (datos.vista === 'inicio' && p.mostrar_en_inicio === false) return false;
      if (categoriaActiva && p.categoria !== categoriaActiva) return false;
      if (filtros.marca && p.marca !== filtros.marca) return false;
      if (filtros.etiqueta && !productoPasaEtiqueta(p, filtros.etiqueta)) return false;
      if (filtros.precioMin !== '' && Number(p.precio) < Number(filtros.precioMin)) return false;
      if (filtros.precioMax !== '' && Number(p.precio) > Number(filtros.precioMax)) return false;
      if (filtros.disponibilidad === 'en_stock' && p.stock != null && Number(p.stock) <= 0) return false;
      if (filtros.disponibilidad === 'agotado' && !(p.stock != null && Number(p.stock) <= 0)) return false;
      if (filtros.soloDescuento === 'true' && !(Number(p.descuento_pct) > 0 || (Number(p.precio_antes) > Number(p.precio)))) return false;
      if (q && normalizar(p.nombre + ' ' + (p.categoria || '') + ' ' + (p.marca || '') + ' ' + (p.etiqueta || '')).indexOf(q) === -1) return false;
      return true;
    });
    var cats = [];
    productos.forEach(function (p) { if (p.categoria && cats.indexOf(p.categoria) === -1) cats.push(p.categoria); });
    var ordenados = ordenar(lista);
    catalogoVista.total = lista.length;
    if (vistaListado()) {
      var paginasLocales = Math.max(1, Math.ceil(ordenados.length / porPagina));
      filtros.pagina = Math.max(1, Math.min(Number(filtros.pagina) || 1, paginasLocales));
      catalogoVista.items = ordenados.slice((filtros.pagina - 1) * porPagina, filtros.pagina * porPagina);
      catalogoVista.pagina = filtros.pagina;
      catalogoVista.totalPaginas = paginasLocales;
    } else {
      catalogoVista.items = ordenados;
      catalogoVista.pagina = 1;
      catalogoVista.totalPaginas = 1;
    }
    catalogoVista.categorias = cats.sort();
    catalogoVista.marcas = productos.map(function (p) { return p.marca; }).filter(function (m, i, todos) { return m && todos.indexOf(m) === i; }).sort();
    catalogoVista.etiquetas = etiquetasDisponiblesCatalogo(productos);
  }

  function pedirPagina(modo) {
    pedidoCatalogo += 1;
    catalogoVista.cargando = true;
    pintarControlesCatalogo();
    enviar({
      tipo: 'gesicomm:catalogo',
      id: pedidoCatalogo,
      modo: modo,
      pagina: filtros.pagina,
      porPagina: porPagina,
      categoria: categoriaFiltroEfectiva(),
      marca: filtros.marca,
      etiqueta: filtros.etiqueta,
      precioMin: filtros.precioMin,
      precioMax: filtros.precioMax,
      disponibilidad: filtros.disponibilidad,
      soloDescuento: filtros.soloDescuento === 'true',
      soloInicio: datos.vista === 'inicio',
      filtroTipo: filtros.tipo,
      orden: filtros.orden,
      busqueda: filtros.busqueda.trim(),
    });
  }

  function actualizarCatalogo(modo) {
    if (paginado) { pedirPagina(modo || 'reemplazar'); return; }
    aplicarLocal();
    repintarCatalogo();
  }

  function repintarCatalogo() {
    var listas = document.querySelectorAll('[data-gesicomm-lista="catalogo"]');
    for (var i = 0; i < listas.length; i++) renderizarLista(listas[i]);
    pintarControlesCatalogo();
    actualizarTituloCategoria();
    prepararMenuCategoriasHeader();
    // Mismo motivo que en repintarProductosCategoria: paginar, filtrar u
    // ordenar el catálogo reconstruye las tarjetas y con ellas cualquier
    // .gc-card-countdown, que si no se re-engancha queda en --h --m --s.
    prepararCountdowns();
  }

  function textoSelectCatalogo(select) {
    if (!select) return '';
    var opcion = select.options && select.options[select.selectedIndex];
    return opcion ? opcion.textContent : '';
  }

  function opcionesSelectCatalogo(select) {
    var opciones = [];
    if (!select || !select.options) return opciones;
    for (var i = 0; i < select.options.length; i++) opciones.push({ valor: select.options[i].value, texto: select.options[i].textContent });
    return opciones;
  }

  function prepararDropdownsCatalogo() {
    var selects = document.querySelectorAll('select[data-gesicomm-filtro="categoria"], select[data-gesicomm-filtro="orden"]');
    for (var i = 0; i < selects.length; i++) {
      var select = selects[i];
      var wrap = select.nextElementSibling && select.nextElementSibling.getAttribute('data-gesicomm-select-ui') === 'true' ? select.nextElementSibling : null;
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'gc-select-ui';
        wrap.setAttribute('data-gesicomm-select-ui', 'true');
        var boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'gc-select-ui-button';
        boton.setAttribute('aria-haspopup', 'listbox');
        boton.setAttribute('aria-expanded', 'false');
        var lista = document.createElement('div');
        lista.className = 'gc-select-ui-menu';
        lista.setAttribute('role', 'listbox');
        lista.hidden = true;
        wrap.appendChild(boton);
        wrap.appendChild(lista);
        select.parentNode.insertBefore(wrap, select.nextSibling);
        select.style.position = 'absolute';
        select.style.opacity = '0';
        select.style.pointerEvents = 'none';
        select.style.width = '1px';
        select.style.height = '1px';
      }
      var btn = wrap.querySelector('.gc-select-ui-button');
      var menu = wrap.querySelector('.gc-select-ui-menu');
      btn.textContent = textoSelectCatalogo(select);
      menu.textContent = '';
      opcionesSelectCatalogo(select).forEach(function (op) {
        var item = document.createElement('button');
        item.type = 'button';
        item.className = 'gc-select-ui-option';
        item.textContent = op.texto;
        item.setAttribute('data-gesicomm-select-value', op.valor);
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', op.valor === select.value ? 'true' : 'false');
        menu.appendChild(item);
      });
    }
  }

  function pintarFiltrosRapidosEtiquetas() {
    var contenedores = document.querySelectorAll('[data-gesicomm-filtros-etiquetas], .lv-quick-filters');
    if (!contenedores.length) return;
    var etiquetas = catalogoVista.etiquetas || [];
    for (var c = 0; c < contenedores.length; c++) {
      var cont = contenedores[c];
      cont.textContent = '';
      cont.style.display = etiquetas.length ? '' : 'none';
      for (var i = 0; i < etiquetas.length; i++) {
        var etiqueta = etiquetas[i];
        var boton = document.createElement('button');
        boton.type = 'button';
        boton.textContent = textoEtiquetaFiltro(etiqueta);
        boton.setAttribute('data-gesicomm-filtro-etiqueta', etiqueta);
        cont.appendChild(boton);
      }
    }
  }

  // Selector "Mostrar 25 / 50 / 75 / 100" del catálogo y de la categoría.
  // Lo pone el runtime y no la plantilla: cada landing guarda su propia copia
  // del HTML de estas vistas, así que un control agregado solo a la plantilla
  // base no les llegaría a las tiendas que ya existen. Si el HTML del comercio
  // tampoco trae paginación, se le agrega: un listado sin páginas carga todo
  // el catálogo de una.
  function prepararTamanoPagina() {
    if (!vistaListado()) return;
    var lista = document.querySelector('[data-gesicomm-lista="catalogo"]');
    if (!lista) return;
    var select = document.querySelector('select[data-gesicomm-filtro="porPagina"]');
    if (!select) {
      var ancla = document.querySelector('[data-gesicomm-pagina="anterior"]') || document.querySelector('[data-gesicomm-paginacion]')
        || document.querySelector('[data-gesicomm-cargar-mas]');
      if (!ancla) {
        var barra = document.createElement('div');
        barra.className = 'gc-pages';
        barra.setAttribute('data-gesicomm-generado', '');
        [['anterior', 'Anterior'], ['', ''], ['siguiente', 'Siguiente']].forEach(function (def) {
          var nodo = document.createElement(def[0] ? 'button' : 'span');
          if (def[0]) { nodo.type = 'button'; nodo.textContent = def[1]; nodo.setAttribute('data-gesicomm-pagina', def[0]); }
          else nodo.setAttribute('data-gesicomm-paginacion', '');
          barra.appendChild(nodo);
        });
        lista.parentNode.insertBefore(barra, lista.nextSibling);
        ancla = barra.firstChild;
      }
      var envoltorio = document.createElement('label');
      envoltorio.className = 'gc-page-size';
      envoltorio.setAttribute('data-gesicomm-generado', '');
      select = document.createElement('select');
      select.setAttribute('data-gesicomm-filtro', 'porPagina');
      select.setAttribute('aria-label', 'Productos por página');
      TAMANOS_PAGINA.forEach(function (n) {
        var opcion = document.createElement('option');
        opcion.value = String(n);
        opcion.textContent = 'Mostrar ' + n;
        select.appendChild(opcion);
      });
      envoltorio.appendChild(select);
      ancla.parentNode.insertBefore(envoltorio, ancla);
    }
    select.value = String(porPagina);
    select.disabled = !!catalogoVista.cargando;
    // Con menos productos que el tamaño más chico no hay nada que elegir.
    (select.closest('.gc-page-size') || select).style.display = catalogoVista.total > TAMANOS_PAGINA[0] ? '' : 'none';
  }

  function prepararPresentacionCatalogo() {
    var pagina = document.querySelector('.lv-shop-page');
    var resultados = pagina && pagina.querySelector('.lv-results');
    if (!pagina || !resultados || pagina.querySelector('[data-gesicomm-catalogo-tools]')) return;
    var tools = document.createElement('div');
    tools.className = 'gc-catalog-tools';
    tools.setAttribute('data-gesicomm-catalogo-tools', '');
    var intro = document.createElement('div');
    var heading = document.createElement('h2');
    heading.className = 'gc-catalog-heading';
    heading.textContent = 'Productos';
    intro.appendChild(heading);
    var contador = resultados.querySelector('[data-gesicomm-total]');
    if (contador) {
      contador.classList.add('gc-catalog-count');
      contador.setAttribute('aria-live', 'polite');
      intro.appendChild(contador);
    }
    tools.appendChild(intro);
    var acciones = document.createElement('div');
    acciones.className = 'gc-catalog-actions';
    var meta = resultados.querySelector('.lv-results-meta');
    var limpiar = meta && meta.querySelector('a');
    if (limpiar) {
      limpiar.classList.add('gc-catalog-clear');
      acciones.appendChild(limpiar);
    }
    if (meta && !meta.children.length) meta.remove();
    var filtrosPanel = pagina.querySelector('.lv-filters');
    if (filtrosPanel) {
      if (!filtrosPanel.id) filtrosPanel.id = 'gesicomm-catalogo-filtros';
      var filtrosBoton = document.createElement('button');
      filtrosBoton.type = 'button';
      filtrosBoton.className = 'gc-catalog-filter-toggle';
      filtrosBoton.textContent = 'Filtros';
      filtrosBoton.setAttribute('aria-controls', filtrosPanel.id);
      filtrosBoton.setAttribute('aria-expanded', 'false');
      filtrosBoton.addEventListener('click', function () {
        var abrir = pagina.getAttribute('data-catalogo-filtros') !== 'abiertos';
        pagina.setAttribute('data-catalogo-filtros', abrir ? 'abiertos' : 'cerrados');
        filtrosBoton.setAttribute('aria-expanded', abrir ? 'true' : 'false');
        if (abrir) {
          var campo = filtrosPanel.querySelector('.gc-select-ui-button') || filtrosPanel.querySelector('input, select, button');
          if (campo) campo.focus();
          filtrosPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
      acciones.appendChild(filtrosBoton);
      filtrosPanel.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        pagina.setAttribute('data-catalogo-filtros', 'cerrados');
        filtrosBoton.setAttribute('aria-expanded', 'false');
        filtrosBoton.focus();
      });
    }
    var vistas = document.createElement('div');
    vistas.className = 'gc-catalog-views';
    vistas.setAttribute('role', 'group');
    vistas.setAttribute('aria-label', 'Visualización de productos');
    var iconos = {
      grilla: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      lista: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
    };
    ['grilla', 'lista'].forEach(function (vista) {
      var boton = document.createElement('button');
      boton.type = 'button';
      boton.setAttribute('data-gesicomm-catalogo-vista', vista);
      boton.setAttribute('aria-label', vista === 'grilla' ? 'Ver en cuadrícula' : 'Ver en lista');
      boton.title = boton.getAttribute('aria-label');
      boton.setAttribute('aria-pressed', vista === 'grilla' ? 'true' : 'false');
      boton.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' + iconos[vista] + '</svg>';
      boton.addEventListener('click', function () {
        pagina.setAttribute('data-catalogo-vista', vista);
        var botones = vistas.querySelectorAll('button');
        for (var i = 0; i < botones.length; i++) {
          botones[i].setAttribute('aria-pressed', botones[i] === boton ? 'true' : 'false');
        }
      });
      vistas.appendChild(boton);
    });
    acciones.appendChild(vistas);
    tools.appendChild(acciones);
    resultados.insertBefore(tools, resultados.firstChild);
  }

  function pintarControlesCatalogo() {
    var v = catalogoVista;
    var i;
    prepararTamanoPagina();
    prepararPresentacionCatalogo();
    var totales = document.querySelectorAll('[data-gesicomm-total]');
    for (i = 0; i < totales.length; i++) {
      totales[i].textContent = v.total === 1 ? '1 producto disponible' : v.total + ' productos disponibles';
    }
    var infos = document.querySelectorAll('[data-gesicomm-paginacion]');
    for (i = 0; i < infos.length; i++) {
      infos[i].textContent = v.totalPaginas > 1 ? 'Página ' + v.pagina + ' de ' + v.totalPaginas : '';
      infos[i].style.display = v.totalPaginas > 1 ? '' : 'none';
    }
    var botones = document.querySelectorAll('[data-gesicomm-pagina]');
    for (i = 0; i < botones.length; i++) {
      var dir = botones[i].getAttribute('data-gesicomm-pagina');
      var fuera = dir === 'anterior' ? v.pagina <= 1 : v.pagina >= v.totalPaginas;
      botones[i].disabled = fuera || v.cargando;
      botones[i].style.display = v.totalPaginas > 1 ? '' : 'none';
    }
    var mas = document.querySelectorAll('[data-gesicomm-cargar-mas]');
    for (i = 0; i < mas.length; i++) {
      mas[i].style.display = v.pagina < v.totalPaginas ? '' : 'none';
      mas[i].disabled = v.cargando;
    }
    var cargando = document.querySelectorAll('[data-gesicomm-cargando]');
    for (i = 0; i < cargando.length; i++) cargando[i].style.display = v.cargando ? '' : 'none';
    pintarFiltrosRapidosEtiquetas();
    var filtrosEtiqueta = document.querySelectorAll('[data-gesicomm-filtro-etiqueta]');
    for (i = 0; i < filtrosEtiqueta.length; i++) {
      var activa = normalizar(filtrosEtiqueta[i].getAttribute('data-gesicomm-filtro-etiqueta')) === normalizar(filtros.etiqueta);
      filtrosEtiqueta[i].classList.toggle('is-active', activa);
      filtrosEtiqueta[i].setAttribute('aria-pressed', activa ? 'true' : 'false');
    }
    var vacios = document.querySelectorAll('[data-gesicomm-sin-resultados]');
    for (i = 0; i < vacios.length; i++) vacios[i].style.display = !v.cargando && !v.items.length ? '' : 'none';
    var selects = document.querySelectorAll('select[data-gesicomm-filtro="categoria"], select[data-gesicomm-filtro="marca"], select[data-gesicomm-filtro="etiqueta"]');
    for (i = 0; i < selects.length; i++) {
      var sel = selects[i];
      var viejas = sel.querySelectorAll('option[data-gesicomm-generado]');
      for (var o = 0; o < viejas.length; o++) sel.removeChild(viejas[o]);
      var campo = sel.getAttribute('data-gesicomm-filtro');
      (campo === 'marca' ? v.marcas : campo === 'etiqueta' ? v.etiquetas : v.categorias).forEach(function (cat) {
        var op = document.createElement('option');
        op.value = cat;
        op.textContent = cat;
        op.setAttribute('data-gesicomm-generado', '');
        sel.appendChild(op);
      });
      sel.disabled = false;
      sel.title = '';
      sel.value = filtros[campo];
    }
    var tipos = document.querySelectorAll('select[data-gesicomm-filtro="tipo"]');
    for (i = 0; i < tipos.length; i++) tipos[i].value = filtros.tipo;
    var botonesTipo = document.querySelectorAll('[data-gesicomm-filtro-tipo]');
    for (i = 0; i < botonesTipo.length; i++) {
      var tipoActivo = botonesTipo[i].getAttribute('data-gesicomm-filtro-tipo') === filtros.tipo;
      botonesTipo[i].setAttribute('aria-pressed', tipoActivo ? 'true' : 'false');
    }
    prepararDropdownsCatalogo();
  }

  // Qué dice el bloque del pedido en cada estado en que el pedido ya existe.
  var TEXTOS_ESTADO_CHECKOUT = {
    confirmado: { rotulo: 'Pedido recibido', titulo: '¡Gracias por tu compra!', ayuda: 'La tienda se va a comunicar con vos para coordinar la entrega.' },
    pago_pendiente: { rotulo: 'Pago pendiente', titulo: 'Tu pedido quedó registrado', ayuda: 'No se te cobró nada. Escribile a la tienda para coordinar el pago.' },
    redirigiendo: { rotulo: 'Pago seguro', titulo: 'Te llevamos al pago', ayuda: '' },
  };
  function pintarCheckout() {
    var resumen = datos.carrito || { cantidad: 0, subtotal: 0, total: 0, items: [] };
    var estado = datos.checkout_estado || null;
    // El descuento del cupón es una validación client-side (preview); el
    // backend vuelve a aplicarlo recién al confirmar el pedido con el mismo
    // código, igual que en el carrito de CartDrawer.
    var totalConCupon = Number(resumen.total) || 0;
    if (cuponAplicado) totalConCupon = Math.max(0, totalConCupon - (Number(cuponAplicado.descuento) || 0));
    var campos = document.querySelectorAll('[data-gesicomm-checkout]');
    var i;
    for (i = 0; i < campos.length; i++) {
      var campo = campos[i].getAttribute('data-gesicomm-checkout');
      var valor = '';
      if (campo === 'cantidad') valor = String(resumen.cantidad || 0);
      else if (campo === 'subtotal') valor = formatoPrecio(resumen.subtotal);
      else if (campo === 'total') valor = formatoPrecio(totalConCupon);
      else if (campo === 'estado') valor = estado ? estado.estado || '' : '';
      else if (campo === 'mensaje') valor = estado ? estado.mensaje || '' : '';
      else if (campo.indexOf('estado_') === 0) valor = (TEXTOS_ESTADO_CHECKOUT[estado ? estado.estado : ''] || {})[campo.slice(7)] || '';
      campos[i].textContent = valor;
      campos[i].style.display = valor ? '' : 'none';
    }
    pintarCupon();
    // El pedido ya existe y el carrito quedó vacío en tres casos: confirmado,
    // pago anticipado que no se pudo abrir, y yendo al pago. En los tres se
    // muestra el bloque del pedido; antes solo en el primero, y en los otros
    // dos el cliente veía "Tu pedido todavía no tiene productos" justo
    // después de comprar.
    var confirmado = !!(estado && TEXTOS_ESTADO_CHECKOUT[estado.estado]);
    var vacios = document.querySelectorAll('[data-gesicomm-checkout-vacio]');
    for (i = 0; i < vacios.length; i++) vacios[i].style.display = confirmado || (resumen.items && resumen.items.length) ? 'none' : '';
    var confirmados = document.querySelectorAll('[data-gesicomm-checkout-confirmado]');
    for (i = 0; i < confirmados.length; i++) {
      var bloque = confirmados[i];
      bloque.style.display = confirmado ? '' : 'none';
      var seguimiento = bloque.querySelector('[data-gesicomm-seguimiento-pedido]');
      var enlace = estado && estado.seguimiento_url;
      var seguro = confirmado && typeof enlace === 'string'
        && /^https:\/\//i.test(enlace) && /\/seguimiento-pedido#\d+\.\d+\.[\w-]+$/.test(enlace);
      if (seguro && !seguimiento) {
        seguimiento = document.createElement('a');
        seguimiento.setAttribute('data-gesicomm-seguimiento-pedido', '');
        seguimiento.className = 'lv-primary';
        seguimiento.textContent = 'Seguir mi pedido';
        seguimiento.target = '_blank';
        seguimiento.rel = 'noopener noreferrer';
        bloque.appendChild(seguimiento);
      }
      if (seguimiento) {
        seguimiento.hidden = !seguro;
        if (seguro) seguimiento.href = enlace;
        else seguimiento.removeAttribute('href');
      }
    }
    var llenos = document.querySelectorAll('[data-gesicomm-checkout-con-items]');
    for (i = 0; i < llenos.length; i++) llenos[i].style.display = resumen.items && resumen.items.length ? '' : 'none';
    var forms = document.querySelectorAll('form[data-gesicomm-checkout-form]');
    for (i = 0; i < forms.length; i++) {
      var botones = forms[i].querySelectorAll('button, input[type="submit"]');
      for (var b = 0; b < botones.length; b++) botones[b].disabled = !!(estado && estado.estado === 'enviando') || !(resumen.items && resumen.items.length);
    }
  }

  function pintarCupon() {
    var hiddenInput = document.querySelector('form[data-gesicomm-checkout-form] input[name="cupon_codigo"]');
    if (hiddenInput) hiddenInput.value = cuponAplicado ? cuponAplicado.codigo : '';
    var bloqueAplicado = document.querySelector('[data-gesicomm-cupon-aplicado]');
    var bloqueForm = document.querySelector('[data-gesicomm-cupon-form]');
    if (bloqueAplicado) bloqueAplicado.hidden = !cuponAplicado;
    if (bloqueForm) bloqueForm.hidden = !!cuponAplicado;
    if (cuponAplicado) {
      var bindCodigo = document.querySelector('[data-gesicomm-cupon-bind="codigo"]');
      var bindPorcentaje = document.querySelector('[data-gesicomm-cupon-bind="porcentaje"]');
      if (bindCodigo) bindCodigo.textContent = cuponAplicado.codigo;
      if (bindPorcentaje) bindPorcentaje.textContent = String(cuponAplicado.descuento_porcentaje || 0);
    }
    var filaDescuento = document.querySelector('[data-gesicomm-cupon-descuento]');
    if (filaDescuento) {
      filaDescuento.hidden = !cuponAplicado;
      if (cuponAplicado) {
        var bindMonto = filaDescuento.querySelector('[data-gesicomm-cupon-bind="monto"]');
        if (bindMonto) bindMonto.textContent = '− ' + formatoPrecio(cuponAplicado.descuento);
      }
    }
    var errorEl = document.querySelector('[data-gesicomm-cupon-error]');
    if (errorEl) { errorEl.textContent = cuponError || ''; errorEl.style.display = cuponError ? '' : 'none'; }
    var botonAplicar = document.querySelector('[data-gesicomm-cupon-aplicar]');
    if (botonAplicar) { botonAplicar.disabled = cuponValidando; botonAplicar.textContent = cuponValidando ? 'Validando...' : 'Aplicar'; }
  }

  function aplicarCupon() {
    var input = document.querySelector('[data-gesicomm-cupon-input]');
    var codigo = input ? String(input.value || '').trim() : '';
    if (!codigo || cuponValidando) return;
    cuponValidando = true;
    cuponError = '';
    pintarCupon();
    pedidoCupon += 1;
    enviar({ tipo: 'gesicomm:cupon', id: pedidoCupon, codigo: codigo });
  }

  function quitarCupon() {
    cuponAplicado = null;
    cuponError = '';
    var input = document.querySelector('[data-gesicomm-cupon-input]');
    if (input) input.value = '';
    pintarCheckout();
  }

  // Departamento + Ciudad del checkout propio: <select data-gesicomm-geografia="departamento">
  // y <select data-gesicomm-geografia="ciudad">, poblados con el catálogo real
  // de Paraguay que manda el contenedor en datos.geografia (GET /api/l/geografia,
  // el mismo catálogo que usa Courier → Nuevo pedido). Se pintan UNA sola vez
  // (dataset.gesicommPintado): son <select> con su propio estado, no una lista
  // que se vuelve a dibujar en cada render — repintar perdería lo elegido.
  function pintarGeografia() {
    var selDepto = document.querySelector('[data-gesicomm-geografia="departamento"]');
    var selCiudad = document.querySelector('[data-gesicomm-geografia="ciudad"]');
    if (!selDepto && !selCiudad) return;
    var geo = Array.isArray(datos.geografia) ? datos.geografia : [];
    if (!geo.length) return; // todavía no llegó: se reintenta en el próximo render

    function opciones(select, etiquetaVacia) {
      select.innerHTML = '';
      var vacia = document.createElement('option');
      vacia.value = '';
      vacia.textContent = etiquetaVacia;
      select.appendChild(vacia);
    }
    function pintarCiudades(nombreDepto) {
      if (!selCiudad) return;
      var previo = selCiudad.value;
      opciones(selCiudad, 'Ciudad');
      var depto = nombreDepto ? geo.find(function (d) { return d.nombre === nombreDepto; }) : null;
      var ciudades = depto
        ? (depto.ciudades || []).slice()
        : geo.reduce(function (acc, d) { return acc.concat(d.ciudades || []); }, []).sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
      for (var i = 0; i < ciudades.length; i++) {
        var op = document.createElement('option');
        op.value = ciudades[i].nombre;
        op.textContent = ciudades[i].nombre;
        selCiudad.appendChild(op);
      }
      if (ciudades.some(function (c) { return c.nombre === previo; })) selCiudad.value = previo;
    }
    if (selDepto && !selDepto.dataset.gesicommPintado) {
      selDepto.dataset.gesicommPintado = '1';
      opciones(selDepto, 'Departamento');
      for (var i = 0; i < geo.length; i++) {
        var op = document.createElement('option');
        op.value = geo[i].nombre;
        op.textContent = geo[i].nombre;
        selDepto.appendChild(op);
      }
      selDepto.addEventListener('change', function () { pintarCiudades(selDepto.value); });
    }
    if (selCiudad && !selCiudad.dataset.gesicommPintado) {
      selCiudad.dataset.gesicommPintado = '1';
      pintarCiudades(selDepto ? selDepto.value : '');
    }
  }

  // "Ver dónde aparece" del paso de venta: el contenedor pide resaltar una
  // lista (ofertas, recomendados, catálogo…) y acá se la lleva a la vista.
  // scrollIntoView NO se usa en el runtime: el navegador propaga ese scroll
  // a los documentos de afuera (el editor que contiene el iframe), moviendo
  // incluso contenedores con overflow:hidden y la ventana entera. Esto solo
  // desplaza la ventana del propio iframe.
  function desplazarA(el, bloque, suave) {
    if (!el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect();
    var alto = window.innerHeight || document.documentElement.clientHeight;
    var y = window.pageYOffset + r.top;
    if (bloque === 'center') y -= Math.max(0, (alto - r.height) / 2);
    try { window.scrollTo({ top: Math.max(0, y), behavior: suave ? 'smooth' : 'auto' }); }
    catch (err) { window.scrollTo(0, Math.max(0, y)); }
  }

  // ─── Bloques de Inicio y de la ficha en el editor ────────────────────────
  // datos.editor_bloques = { clave: 'N · Título' } llega solo desde el panel
  // (nunca en la tienda publicada). Al pasar el mouse se marca el bloque y se
  // rotula con el mismo número y nombre que tiene en "Vista producto"; un clic
  // sobre una zona sin acción propia (texto, fondo, foto) pide abrirlo allá.
  // Los botones y enlaces siguen haciendo lo suyo, para poder probar la ficha.
  var bloqueMarcado = null;
  var rotuloBloque = null;
  function bloquesEditor() {
    if (datos.vista === 'inicio') return datos.editor_bloques_inicio || null;
    return datos.editor_bloques && typeof datos.editor_bloques === 'object' ? datos.editor_bloques : null;
  }
  function atributoBloqueEditor() {
    return datos.vista === 'inicio' ? 'data-gesicomm-bloque' : 'data-gesicomm-ficha-bloque';
  }
  function bloqueEditorDe(nodo) {
    var mapa = bloquesEditor();
    if (!mapa || !nodo || !nodo.closest) return null;
    var atributo = atributoBloqueEditor();
    for (var el = nodo.closest('[' + atributo + ']'); el; el = el.parentElement && el.parentElement.closest('[' + atributo + ']')) {
      if (mapa[el.getAttribute(atributo)]) return el;
    }
    return null;
  }
  function desmarcarBloqueEditor() {
    if (bloqueMarcado) {
      bloqueMarcado.style.outline = bloqueMarcado.__gesicommOutline || '';
      bloqueMarcado.style.outlineOffset = bloqueMarcado.__gesicommOutlineOffset || '';
      bloqueMarcado.style.cursor = bloqueMarcado.__gesicommCursor || '';
    }
    bloqueMarcado = null;
    if (rotuloBloque) rotuloBloque.style.display = 'none';
  }
  function marcarBloqueEditor(el) {
    if (el === bloqueMarcado) return;
    desmarcarBloqueEditor();
    if (!el) return;
    bloqueMarcado = el;
    el.__gesicommOutline = el.style.outline;
    el.__gesicommOutlineOffset = el.style.outlineOffset;
    el.__gesicommCursor = el.style.cursor;
    el.style.outline = '2px solid #2563eb';
    el.style.outlineOffset = '-2px';
    if (!rotuloBloque) {
      // <span>, no <div>: la base de la tienda estira a todo el ancho los
      // div que cuelgan directo del body.
      rotuloBloque = document.createElement('span');
      rotuloBloque.setAttribute('data-gesicomm-rotulo-bloque', '');
      rotuloBloque.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;background:#2563eb;color:#fff;'
        + 'font:700 12px/1.2 system-ui,sans-serif;padding:5px 9px;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.25);'
        + 'display:block;white-space:nowrap;max-width:90vw;overflow:hidden;text-overflow:ellipsis';
      document.body.appendChild(rotuloBloque);
    }
    rotuloBloque.textContent = bloquesEditor()[el.getAttribute(atributoBloqueEditor())] + ' · clic para editar';
    var r = el.getBoundingClientRect();
    var alto = window.innerHeight || document.documentElement.clientHeight;
    rotuloBloque.style.display = '';
    rotuloBloque.style.left = Math.max(4, r.left) + 'px';
    // Arriba del bloque; si no entra (bloque pegado al borde), adentro.
    rotuloBloque.style.top = Math.min(alto - 30, r.top >= 30 ? r.top - 28 : Math.max(4, r.top + 4)) + 'px';
  }
  var ZONAS_CON_ACCION = 'a,button,input,select,textarea,label,summary,video,[role="button"],[data-gesicomm-ver],[data-gesicomm-comprar],'
    + '[data-gesicomm-agregar],[data-gesicomm-variante-id],[data-gesicomm-paquete],[data-gesicomm-imagen-idx],[data-gesicomm-accion-pago],[data-gesicomm-accion-contacto]';
  document.addEventListener('mouseover', function (e) {
    if (!bloquesEditor()) return;
    marcarBloqueEditor(bloqueEditorDe(e.target));
  });
  document.addEventListener('mouseleave', desmarcarBloqueEditor);
  window.addEventListener('scroll', desmarcarBloqueEditor, true);
  document.addEventListener('click', function (e) {
    var bloque = bloqueEditorDe(e.target);
    if (!bloque) return;
    // En Inicio el lienzo selecciona secciones; la navegación queda para Vista previa.
    if (datos.vista === 'inicio') { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.target.closest && e.target.closest(ZONAS_CON_ACCION)) return;
    enviar({ tipo: 'gesicomm:bloque', clave: bloque.getAttribute(atributoBloqueEditor()) });
  }, true);

  var resaltadoTimer = null;
  var zonaResaltada = null;
  var estiloResaltado = null;
  function resaltar(lista, desplazar) {
    if (!/^[a-z_]+$/.test(String(lista || ''))) return;
    var el = document.querySelector('[data-gesicomm-lista="' + lista + '"]')
      || document.querySelector('[data-gesicomm-ficha-bloque="' + lista + '"]')
      || document.querySelector('[data-gesicomm-bloque="' + lista + '"]')
      || document.querySelector('[data-combo-bloque="' + lista + '"], [data-combo-sub-bloque="' + lista + '"]');
    if (!el || el.style.display === 'none') return;
    // Salto directo, no 'smooth': la animación no siempre termina (iframe
    // recién cargado, ventana sin foco) y la zona quedaba fuera de la vista.
    // El CSS del comercio suele tener scroll-behavior: smooth en <html>, así
    // que se apaga un instante para que el salto sea real.
    var raiz = document.documentElement;
    var comportamiento = raiz.style.scrollBehavior;
    raiz.style.scrollBehavior = 'auto';
    if (desplazar !== false) desplazarA(el, 'center', false);
    raiz.style.scrollBehavior = comportamiento;
    clearTimeout(resaltadoTimer);
    if (zonaResaltada && estiloResaltado) {
      zonaResaltada.style.outline = estiloResaltado.outline;
      zonaResaltada.style.outlineOffset = estiloResaltado.offset;
    }
    zonaResaltada = el;
    estiloResaltado = { outline: el.style.outline, offset: el.style.outlineOffset };
    el.style.outline = '1px solid #2563eb';
    el.style.outlineOffset = '-1px';
    if (!datos.editor_seleccion) resaltadoTimer = setTimeout(function () {
      el.style.outline = estiloResaltado.outline;
      el.style.outlineOffset = estiloResaltado.offset;
    }, 2600);
  }

  window.addEventListener('message', function (e) {
    // Solo el contenedor habla con el runtime.
    if (e.source !== parent) return;
    var d = e.data || {};
    if (d.tipo === 'gesicomm:resaltar') { resaltar(d.lista, d.desplazar); return; }
    if (d.tipo === 'gesicomm:datos') { actualizarDatos(d.datos); return; }
    if (d.tipo === 'gesicomm:buscar-respuesta') {
      // Respuesta vieja (el visitante ya siguió escribiendo) o fallida: se
      // conserva lo que se estaba mostrando.
      if (d.id !== pedidoBusquedaHeader || d.error) return;
      var encontrados = (Array.isArray(d.productos) ? d.productos : []).slice(0, 6);
      recordar(encontrados);
      busquedaServidor = { termino: normalizar(d.busqueda || '').trim(), items: encontrados };
      var campoHeader = document.querySelector('.commerce-header .search-wrap [data-gesicomm-buscar]');
      if (campoHeader && normalizar(campoHeader.value || '').trim() === busquedaServidor.termino) pintarResultadosHeader(campoHeader);
      return;
    }
    if (d.tipo === 'gesicomm:cupon-respuesta') {
      if (d.id !== pedidoCupon) return;
      cuponValidando = false;
      if (d.error) {
        cuponAplicado = null;
        cuponError = d.mensaje || 'No pudimos aplicar ese cupón.';
      } else {
        cuponAplicado = { codigo: d.codigo || '', descuento: Number(d.descuento) || 0, descuento_porcentaje: Number(d.descuento_porcentaje) || 0 };
        cuponError = '';
      }
      pintarCheckout();
      return;
    }
    if (d.tipo !== 'gesicomm:catalogo-respuesta' || d.id !== pedidoCatalogo) return;
    catalogoVista.cargando = false;
    if (d.error) {
      toast('No se pudo cargar el catálogo. Probá de nuevo.');
      pintarControlesCatalogo();
      return;
    }
    var nuevos = Array.isArray(d.productos) ? d.productos : [];
    recordar(nuevos);
    catalogoVista.items = d.modo === 'agregar' ? catalogoVista.items.concat(nuevos) : nuevos;
    catalogoVista.pagina = d.pagina || filtros.pagina;
    catalogoVista.totalPaginas = d.totalPaginas || 1;
    catalogoVista.total = d.total != null ? d.total : catalogoVista.items.length;
    if (Array.isArray(d.categorias) && d.categorias.length) catalogoVista.categorias = d.categorias;
    if (Array.isArray(d.marcas)) catalogoVista.marcas = d.marcas;
    if (Array.isArray(d.etiquetas)) {
      catalogoVista.etiquetas = d.etiquetas.slice();
      etiquetasDisponiblesCatalogo(catalogoVista.items).forEach(function (et) { agregarEtiquetaUnica(catalogoVista.etiquetas, et); });
      catalogoVista.etiquetas = etiquetasDisponiblesCatalogo(catalogoVista.etiquetas.map(function (et) { return { etiqueta: et }; }));
    }
    repintarCatalogo();
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.matches && e.target.matches('[data-gesicomm-cantidad-input]')) {
      refrescarBumpsCondicionados();
      pintarTotal();
    }
    var pcBuscador = e.target && e.target.closest ? e.target.closest('[data-gesicomm-pc-buscar]') : null;
    if (pcBuscador) {
      pcBusqueda = normalizar(String(pcBuscador.value || '').slice(0, 80));
      repintarProductosCategoria();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      cerrarBuscadorHeader();
      cerrarMenuMovilHeader();
      cerrarMenuCategorias();
      var menusSelect = document.querySelectorAll('.gc-select-ui-menu');
      for (var i = 0; i < menusSelect.length; i++) menusSelect[i].hidden = true;
      var botonesSelect = document.querySelectorAll('.gc-select-ui-button');
      for (var b = 0; b < botonesSelect.length; b++) botonesSelect[b].setAttribute('aria-expanded', 'false');
    }
    if (e.key === 'Enter' && e.target && e.target.matches && e.target.matches('[data-gesicomm-cupon-input]')) {
      e.preventDefault();
      aplicarCupon();
    }
  });

  var temporizadorBusqueda = null;
  document.addEventListener('input', function (e) {
    var campo = e.target && e.target.closest ? e.target.closest('[data-gesicomm-buscar], input[data-gesicomm-filtro="precioMin"], input[data-gesicomm-filtro="precioMax"]') : null;
    if (!campo) return;
    var clave = campo.hasAttribute('data-gesicomm-buscar') ? 'busqueda' : campo.getAttribute('data-gesicomm-filtro');
    filtros[clave] = String(campo.value || '').slice(0, 80);
    if (campo.closest && campo.closest('.commerce-header .search-wrap')) {
      pintarResultadosHeader(campo);
      pedirBusquedaHeader(campo);
      return;
    }
    clearTimeout(temporizadorBusqueda);
    temporizadorBusqueda = setTimeout(function () {
      filtros.pagina = 1;
      actualizarCatalogo('reemplazar');
    }, 350);
  });

  document.addEventListener('change', function (e) {
    // Cambió el medio de pago: la cédula y el correo pasan a ser (o dejan de
    // ser) obligatorios.
    if (e.target && (e.target.name === 'payment_method' || e.target.name === 'quiere_factura')) {
      prepararCamposCheckout();
      limpiarErroresCheckout(e);
    }
    if (e.target && e.target.name === 'payment_method') {
      cuponAplicado = null;
      cuponError = '';
      pedidoCupon += 1;
      cuponValidando = false;
      pintarCupon();
      enviar({ tipo: 'gesicomm:metodo-pago', metodo: e.target.value });
    }
    // Order bump: marcar la casilla lo deja listo para sumarse al comprar.
    var bump = e.target && e.target.matches && e.target.matches('input[data-gesicomm-bump]') ? e.target : null;
    if (bump) {
      var cont = bump.closest('[data-gesicomm-oferta-id]');
      var idBump = cont ? cont.getAttribute('data-gesicomm-oferta-id') : null;
      if (!idBump) return;
      // En el checkout no hay "Comprar" después: la casilla suma o quita la
      // oferta del pedido en el momento, y el contenedor repinta el resumen.
      if (cont.hasAttribute('data-gesicomm-bump-producto')) {
        cont.classList.toggle('is-checked', bump.checked);
        enviar(bump.checked
          ? { tipo: 'gesicomm:checkout', producto: cont.getAttribute('data-gesicomm-bump-producto') || '', cantidad: 1, variante: null, oferta: idBump, abrir: false }
          : { tipo: 'gesicomm:quitar-oferta', oferta: idBump });
        enviar({ tipo: 'gesicomm:evento', nombre: bump.checked ? 'OrderBumpMarcado' : 'OrderBumpDesmarcado', datos: { oferta: idBump } });
        return;
      }
      if (bump.checked) bumpsElegidos[idBump] = true; else delete bumpsElegidos[idBump];
      cont.classList.toggle('is-checked', bump.checked);
      pintarTotal();
      // Sin toast: la tarjeta marcada y el total del botón ya lo confirman,
      // y el aviso flotante tapaba justo el botón de comprar.
      enviar({ tipo: 'gesicomm:evento', nombre: bump.checked ? 'OrderBumpMarcado' : 'OrderBumpDesmarcado', datos: { oferta: idBump } });
      return;
    }
    var sel = e.target && e.target.closest ? e.target.closest('[data-gesicomm-filtro]') : null;
    if (!sel) return;
    var campo = sel.getAttribute('data-gesicomm-filtro');
    if (campo === 'porPagina') {
      var tamanoElegido = Number(sel.value);
      if (TAMANOS_PAGINA.indexOf(tamanoElegido) === -1 || tamanoElegido === porPagina) return;
      clearTimeout(temporizadorBusqueda);
      porPaginaElegida = tamanoElegido;
      porPagina = tamanoElegido;
      filtros.pagina = 1;
      actualizarCatalogo('reemplazar');
      irAlCatalogo();
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(filtros, campo) || campo === 'pagina') return;
    clearTimeout(temporizadorBusqueda);
    filtros[campo] = sel.type === 'checkbox' ? (sel.checked ? 'true' : '') : String(sel.value || '');
    filtros.pagina = 1;
    actualizarCatalogo('reemplazar');
  });

  function irAlCatalogo() {
    var lista = document.querySelector('[data-gesicomm-lista="catalogo"]');
    if (lista) desplazarA(lista, 'start', true);
  }

  function filtrarCategoriaVisual(categoria) {
    filtros.categoria = String(categoria || '');
    filtros.pagina = 1;
    var selects = document.querySelectorAll('select[data-gesicomm-filtro="categoria"]');
    for (var i = 0; i < selects.length; i++) selects[i].value = filtros.categoria;
    actualizarCatalogo('reemplazar');
    irAlCatalogo();
  }

  // ─── Acciones ─────────────────────────────────────────────────────────
  function itemDeContexto(el, valorAtributo) {
    if (valorAtributo) return buscar(valorAtributo);
    var cont = el.closest('[data-gesicomm-item]');
    if (cont) return buscar(cont.getAttribute('data-gesicomm-item'));
    return productoActual;
  }

  function cantidadElegida(el) {
    var attr = parseInt(el.getAttribute('data-gesicomm-cantidad'), 10);
    if (attr > 0) return attr;
    var input = document.querySelector('[data-gesicomm-cantidad-input]');
    var n = input ? parseInt(input.value, 10) : 1;
    return n > 0 ? Math.min(n, 99) : 1;
  }

  function comprar(item, opciones) {
    opciones = opciones || {};
    if (!item) { toast('Este producto ya no está disponible.'); return; }
    if (item.agotado) { toast('Sin stock por ahora.'); return; }
    var variante = opciones.variante || null;
    // tiene_variantes: los productos de una página pedida al servidor vienen
    // livianos, sin la lista de variantes — solo el aviso de que existen.
    var tieneVariantes = (item.variantes && item.variantes.length > 0) || !!item.tiene_variantes;
    // Un paquete elegido en el selector también necesita talle/color.
    if (tieneVariantes && !variante && (!opciones.oferta || opciones.conBumps)) {
      // Desde una grilla no hay dónde elegir talle/color: se lleva a la
      // ficha, igual que el catálogo de los templates.
      if (!productoActual || productoActual.id !== item.id) { verProducto(item); return; }
      toast('Elegí una opción antes de comprar.');
      var lista = document.querySelector('[data-gesicomm-lista="variantes"]');
      if (lista) desplazarA(lista, 'center', true);
      return;
    }
    // Order bumps marcados en esta ficha: van al carrito junto con el
    // producto, antes de abrirlo, así el carrito ya los muestra.
    var bumps = [];
    if ((!opciones.oferta || opciones.conBumps) && productoActual && item.id === productoActual.id) {
      (productoActual.ofertas || []).forEach(function (o) { if (bumpsElegidos[o.id]) bumps.push(o); });
    }
    bumps.forEach(function (o) {
      enviar({ tipo: 'gesicomm:checkout', producto: item.id, cantidad: 1, variante: null, oferta: o.id, abrir: false });
    });
    var mensajeCheckout = {
      tipo: 'gesicomm:checkout',
      producto: item.id,
      cantidad: opciones.cantidad || 1,
      variante: variante ? variante.id : null,
      oferta: opciones.oferta ? opciones.oferta.id : null,
      abrir: opciones.abrir !== false,
    };
    if (opciones.payment_method) mensajeCheckout.payment_method = opciones.payment_method;
    if (opciones.checkout_directo) mensajeCheckout.checkout_directo = true;
    if (descuentoBotonPct(opciones.descuento_boton_pct) > 0) mensajeCheckout.descuento_boton_pct = descuentoBotonPct(opciones.descuento_boton_pct);
    enviar(mensajeCheckout);
    if (opciones.abrir === false) toast(bumps.length ? 'Agregado al carrito, con tu oferta' : 'Agregado al carrito');
  }

  function verProducto(item) {
    if (!item) return;
    enviar({ tipo: 'gesicomm:navegar', destino: 'producto', producto: item.id });
  }

  function elegirVariante(id) {
    if (!productoActual) return;
    var vs = productoActual.variantes || [];
    for (var i = 0; i < vs.length; i++) if (String(vs[i].id) === String(id)) varianteElegida = vs[i];
    // renderizar() repinta los botones con la marca de elegida y el precio
    // de la variante en los binds sueltos de la ficha.
    renderizar();
  }

  function whatsapp(texto) {
    var numero = String((datos.tienda && datos.tienda.whatsapp) || '').replace(/\D/g, '');
    enviar({ tipo: 'gesicomm:evento', nombre: 'Contact', datos: { canal: 'whatsapp' } });
    if (!numero) { toast('La tienda todavía no cargó su WhatsApp.'); return; }
    window.open('https://wa.me/' + numero + (texto ? '?text=' + encodeURIComponent(texto) : ''), '_blank', 'noopener');
  }

  function controlesCarruselRecomendados(carrusel) {
    var seccion = carrusel && carrusel.closest ? carrusel.closest('.lv-checkout-reco') : null;
    return {
      grupo: seccion ? seccion.querySelector('.lv-reco-controls') : null,
      prev: seccion ? seccion.querySelector('[data-gesicomm-reco-prev]') : null,
      next: seccion ? seccion.querySelector('[data-gesicomm-reco-next]') : null,
    };
  }

  function posicionesCarruselRecomendados(carrusel) {
    if (!carrusel) return [];
    var maxScroll = Math.max(0, carrusel.scrollWidth - carrusel.clientWidth);
    var tarjetas = Array.prototype.slice.call(carrusel.querySelectorAll('.lv-reco-card'));
    var base = tarjetas.length ? tarjetas[0].offsetLeft : 0;
    var posiciones = [];
    tarjetas.forEach(function (tarjeta) {
      var pos = Math.min(maxScroll, Math.max(0, Math.round(tarjeta.offsetLeft - base)));
      if (posiciones.indexOf(pos) === -1) posiciones.push(pos);
    });
    if (!posiciones.length) posiciones.push(0);
    posiciones.sort(function (a, b) { return a - b; });
    return posiciones;
  }

  function indiceCarruselRecomendados(carrusel, posiciones) {
    var actual = carrusel ? carrusel.scrollLeft : 0;
    var indice = 0;
    var distancia = Infinity;
    for (var i = 0; i < posiciones.length; i++) {
      var d = Math.abs(posiciones[i] - actual);
      if (d < distancia) { distancia = d; indice = i; }
    }
    return indice;
  }

  function actualizarCarruselRecomendados(carrusel) {
    carrusel = carrusel || document.querySelector('[data-gesicomm-reco-carrusel]');
    if (!carrusel) return;
    var controles = controlesCarruselRecomendados(carrusel);
    var maxScroll = Math.max(0, carrusel.scrollWidth - carrusel.clientWidth);
    var posiciones = posicionesCarruselRecomendados(carrusel);
    var puedeMoverse = maxScroll > 1 && posiciones.length > 1;
    if (controles.grupo) controles.grupo.hidden = !puedeMoverse;
    if (!puedeMoverse) {
      if (controles.prev) controles.prev.disabled = true;
      if (controles.next) controles.next.disabled = true;
      return;
    }
    if (controles.prev) controles.prev.disabled = false;
    if (controles.next) controles.next.disabled = false;
  }

  function prepararCarruselRecomendados(carrusel) {
    if (!carrusel) return;
    if (!carrusel.__gesicommRecoCarrusel) {
      carrusel.__gesicommRecoCarrusel = { raf: 0 };
      carrusel.addEventListener('scroll', function () {
        if (carrusel.__gesicommRecoCarrusel.raf) window.cancelAnimationFrame(carrusel.__gesicommRecoCarrusel.raf);
        carrusel.__gesicommRecoCarrusel.raf = window.requestAnimationFrame(function () {
          actualizarCarruselRecomendados(carrusel);
        });
      }, { passive: true });
      window.addEventListener('resize', function () {
        window.requestAnimationFrame(function () {
          var posiciones = posicionesCarruselRecomendados(carrusel);
          var indice = indiceCarruselRecomendados(carrusel, posiciones);
          carrusel.scrollLeft = posiciones[indice] || 0;
          actualizarCarruselRecomendados(carrusel);
        });
      });
    }
    window.requestAnimationFrame(function () { actualizarCarruselRecomendados(carrusel); });
    window.setTimeout(function () { actualizarCarruselRecomendados(carrusel); }, 80);
    window.setTimeout(function () { actualizarCarruselRecomendados(carrusel); }, 320);
  }

  function moverCarruselRecomendados(direccion) {
    var carrusel = document.querySelector('[data-gesicomm-reco-carrusel]');
    if (!carrusel) return;
    var posiciones = posicionesCarruselRecomendados(carrusel);
    if (posiciones.length <= 1) { actualizarCarruselRecomendados(carrusel); return; }
    var indice = indiceCarruselRecomendados(carrusel, posiciones);
    var destino = (indice + direccion + posiciones.length) % posiciones.length;
    carrusel.scrollTo({ left: posiciones[destino], behavior: 'smooth' });
    window.setTimeout(function () { actualizarCarruselRecomendados(carrusel); }, 260);
  }

  function seleccionarImagenGaleria(el) {
    if (!el) return;
    var principal = document.querySelector('[data-gesicomm-imagen-principal]');
    var img = el.tagName === 'IMG' ? el : el.querySelector('img');
    if (!principal || !img || !img.src) return;
    principal.src = img.src;
    principal.removeAttribute('srcset');
    if (img.alt) principal.alt = img.alt;
    var lista = el.closest('[data-gesicomm-lista="imagenes"]') || document;
    var thumbs = lista.querySelectorAll('[data-gesicomm-imagen-idx]');
    for (var i = 0; i < thumbs.length; i++) {
      var activa = thumbs[i] === el;
      thumbs[i].classList.toggle('is-selected', activa);
      if (activa) thumbs[i].setAttribute('aria-current', 'true');
      else thumbs[i].removeAttribute('aria-current');
    }
  }

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var el;

    // Va primero: el pago anticipado no se ejecuta, aunque algo
    // haya dejado el botón a la vista.
    if ((el = t.closest('[data-gesicomm-pago-bloqueado]'))) {
      e.preventDefault();
      return;
    }

    // Quitar una línea del resumen del pedido. Va antes que
    // data-gesicomm-carrito: el botón vive dentro de la fila, y si esa fila
    // fuera clickeable el carrito se abriría en vez de borrar.
    if ((el = t.closest('[data-gesicomm-quitar]'))) {
      e.preventDefault();
      e.stopPropagation();
      var fila = el.closest('[data-gesicomm-item-clave]');
      var clave = fila ? fila.getAttribute('data-gesicomm-item-clave') : '';
      if (!clave) return;
      enviar({ tipo: 'gesicomm:quitar-item', item: clave });
      return;
    }

    if ((el = t.closest('[data-gesicomm-carrito]'))) {
      e.preventDefault();
      enviar({ tipo: 'gesicomm:carrito' });
      return;
    }
    if ((el = t.closest('[data-gesicomm-search-close]'))) {
      e.preventDefault();
      cerrarBuscadorHeader();
      return;
    }
    if ((el = t.closest('[data-gesicomm-checkout-ir]'))) {
      e.preventDefault();
      enviar({ tipo: 'gesicomm:navegar', destino: 'checkout' });
      return;
    }
    if ((el = t.closest('[data-gesicomm-reco-prev]'))) {
      e.preventDefault();
      moverCarruselRecomendados(-1);
      return;
    }
    if ((el = t.closest('[data-gesicomm-reco-next]'))) {
      e.preventDefault();
      moverCarruselRecomendados(1);
      return;
    }
    if ((el = t.closest('[data-gesicomm-carrusel-prev], [data-gesicomm-slider-prev]'))) {
      e.preventDefault();
      var wrapPrev = el.closest('[data-gesicomm-carrusel-wrap], .carousel-container, .slider-wrap, .bento-carousel, section') || el.parentElement;
      var trackPrev = wrapPrev ? wrapPrev.querySelector('[data-gesicomm-carrusel], [data-gesicomm-slider], [data-gesicomm-lista], .carousel-track, .slider-track') : null;
      if (trackPrev) trackPrev.scrollBy({ left: -(trackPrev.clientWidth * 0.75), behavior: 'smooth' });
      return;
    }
    if ((el = t.closest('[data-gesicomm-carrusel-next], [data-gesicomm-slider-next]'))) {
      e.preventDefault();
      var wrapNext = el.closest('[data-gesicomm-carrusel-wrap], .carousel-container, .slider-wrap, .bento-carousel, section') || el.parentElement;
      var trackNext = wrapNext ? wrapNext.querySelector('[data-gesicomm-carrusel], [data-gesicomm-slider], [data-gesicomm-lista], .carousel-track, .slider-track') : null;
      if (trackNext) trackNext.scrollBy({ left: (trackNext.clientWidth * 0.75), behavior: 'smooth' });
      return;
    }
    if ((el = t.closest('[data-gesicomm-cupon-aplicar]'))) {
      e.preventDefault();
      aplicarCupon();
      return;
    }
    if ((el = t.closest('[data-gesicomm-cupon-quitar]'))) {
      e.preventDefault();
      quitarCupon();
      return;
    }
    if ((el = t.closest('[data-gesicomm-contacto-flotante]'))) {
      var seccionContacto = document.getElementById('contacto') || document.querySelector('[data-gesicomm-bloque="contacto"]');
      enviar({ tipo: 'gesicomm:evento', nombre: 'Contact', datos: { canal: (datos.tienda && datos.tienda.canal_contacto) || 'whatsapp' } });
      var hrefContacto = el.getAttribute('href') || '';
      if (!hrefContacto || hrefContacto === '#contacto') {
        e.preventDefault();
        if (seccionContacto) {
          try { seccionContacto.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { seccionContacto.scrollIntoView(); }
        }
        return;
      }
    }
    if ((el = t.closest('[data-gesicomm-categorias-toggle]'))) {
      e.preventDefault();
      var panelCategorias = document.querySelector('[data-gesicomm-menu-categorias]');
      if (!panelCategorias) return;
      var abierto = panelCategorias.hidden === true;
      panelCategorias.hidden = !abierto;
      el.setAttribute('aria-expanded', abierto ? 'true' : 'false');
      return;
    }
    if ((el = t.closest('[data-gesicomm-search-result]'))) {
      e.preventDefault();
      verProducto(buscar(el.getAttribute('data-gesicomm-search-result')));
      cerrarBuscadorHeader();
      return;
    }
    if ((el = t.closest('[data-gesicomm-pc-combos]'))) {
      e.preventDefault();
      pcSoloCombos = true;
      pcCategoriaActiva = '';
      pcColeccionActiva = '';
      repintarProductosCategoria();
      return;
    }
    if ((el = t.closest('[data-gesicomm-pc-categoria]'))) {
      e.preventDefault();
      pcSoloCombos = false;
      pcCategoriaActiva = el.getAttribute('data-gesicomm-pc-categoria') || '';
      pcColeccionActiva = '';
      repintarProductosCategoria();
      return;
    }
    if ((el = t.closest('[data-gesicomm-pc-coleccion]'))) {
      e.preventDefault();
      pcSoloCombos = false;
      pcColeccionActiva = el.getAttribute('data-gesicomm-pc-coleccion') || '';
      pcCategoriaActiva = '';
      repintarProductosCategoria();
      return;
    }
    if (!t.closest('.category-menu-wrap')) cerrarMenuCategorias();
    if (!t.closest('.search-wrap')) cerrarBuscadorHeader();
    if (t.closest('.commerce-header.menu-open') && !t.closest('.header-nav') && !t.closest('.menu-toggle')) cerrarMenuMovilHeader();
    if (t.closest('#nav-links a')) {
      var headerNavAbierto = document.querySelector('.header-nav');
      var toggleHeader = document.querySelector('.menu-toggle');
      if (headerNavAbierto) headerNavAbierto.classList.remove('is-open');
      if (toggleHeader) toggleHeader.setAttribute('aria-expanded', 'false');
      var headerAbierto = document.querySelector('.commerce-header');
      if (headerAbierto) headerAbierto.classList.remove('menu-open');
    }

    if ((el = t.closest('[data-gesicomm-select-ui] .gc-select-ui-button'))) {
      e.preventDefault();
      var wrapSelect = el.closest('[data-gesicomm-select-ui]');
      var menuSelect = wrapSelect && wrapSelect.querySelector('.gc-select-ui-menu');
      var abrirSelect = menuSelect && menuSelect.hidden;
      var abiertos = document.querySelectorAll('.gc-select-ui-menu');
      for (var as = 0; as < abiertos.length; as++) abiertos[as].hidden = true;
      var botonesSelect = document.querySelectorAll('.gc-select-ui-button');
      for (var bs = 0; bs < botonesSelect.length; bs++) botonesSelect[bs].setAttribute('aria-expanded', 'false');
      if (menuSelect) { menuSelect.hidden = !abrirSelect; el.setAttribute('aria-expanded', abrirSelect ? 'true' : 'false'); }
      return;
    }
    if ((el = t.closest('[data-gesicomm-select-ui] [data-gesicomm-select-value]'))) {
      e.preventDefault();
      var wrapOpcion = el.closest('[data-gesicomm-select-ui]');
      var selectOriginal = wrapOpcion && wrapOpcion.previousElementSibling;
      if (selectOriginal && selectOriginal.matches && selectOriginal.matches('select[data-gesicomm-filtro]')) {
        selectOriginal.value = el.getAttribute('data-gesicomm-select-value');
        selectOriginal.dispatchEvent(new window.Event('change', { bubbles: true }));
      }
      var menuOpcion = wrapOpcion && wrapOpcion.querySelector('.gc-select-ui-menu');
      var botonOpcion = wrapOpcion && wrapOpcion.querySelector('.gc-select-ui-button');
      if (menuOpcion) menuOpcion.hidden = true;
      if (botonOpcion) botonOpcion.setAttribute('aria-expanded', 'false');
      return;
    }
    if (!t.closest('[data-gesicomm-select-ui]')) {
      var menusSelectClick = document.querySelectorAll('.gc-select-ui-menu');
      for (var ms = 0; ms < menusSelectClick.length; ms++) menusSelectClick[ms].hidden = true;
      var botonesCerrar = document.querySelectorAll('.gc-select-ui-button');
      for (var bc = 0; bc < botonesCerrar.length; bc++) botonesCerrar[bc].setAttribute('aria-expanded', 'false');
    }

    if ((el = t.closest('[data-gesicomm-filtro-tipo]'))) {
      e.preventDefault();
      filtros.tipo = el.getAttribute('data-gesicomm-filtro-tipo') || '';
      filtros.pagina = 1;
      actualizarCatalogo('reemplazar');
      return;
    }

    if ((el = t.closest('[data-gesicomm-filtro-etiqueta], [data-gesicomm-etiqueta-ir], [data-gesicomm-ofertas-ir]'))) {
      e.preventDefault();
      var etiquetaRapida = el.getAttribute('data-gesicomm-filtro-etiqueta')
        || el.getAttribute('data-gesicomm-etiqueta-ir')
        || (el.hasAttribute('data-gesicomm-ofertas-ir') ? 'Oferta' : '');
      if (!etiquetaRapida && el.getAttribute('data-gesicomm-filtro-etiqueta') === '') etiquetaRapida = '';
      if (!document.querySelector('[data-gesicomm-lista="catalogo"]')) {
        enviar({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'catalogo', filtro: { etiqueta: etiquetaRapida || 'Oferta', categoria: '' } });
        return;
      }
      filtros.etiqueta = normalizar(filtros.etiqueta) === normalizar(etiquetaRapida) ? '' : etiquetaRapida;
      filtros.pagina = 1;
      actualizarCatalogo('reemplazar');
      return;
    }

    // El documento tiene <base target="_top"> (para que un link externo no
    // meta la web dentro de sí misma), así que un href="#productos" navegaría
    // la ventana de afuera en vez de scrollear acá adentro.
    var ancla = t.closest('a[href^="#"]');
    if (ancla && !ancla.hasAttribute('data-gesicomm-ver') && !ancla.hasAttribute('data-gesicomm-comprar')) {
      var hash = ancla.getAttribute('href');
      e.preventDefault();
      if (hash.length > 1) {
        var destino = document.getElementById(decodeURIComponent(hash.slice(1)));
        if (destino) desplazarA(destino, 'start', true);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (hash === '#inicio') enviar({ tipo: 'gesicomm:navegar', destino: 'inicio' });
      if (hash === '#categorias' || hash === '#productos-categoria') enviar({ tipo: 'gesicomm:navegar', destino: 'categoria' });
      if (hash === '#checkout') enviar({ tipo: 'gesicomm:navegar', destino: 'checkout' });
      // Sin return: el mismo link puede tener además un data-gesicomm-evento.
    }

    if ((el = t.closest('[data-gesicomm-coleccion-ir]'))) {
      e.preventDefault();
      enviar({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'catalogo', filtro: { etiqueta: el.getAttribute('data-gesicomm-coleccion-ir'), categoria: '' } });
      return;
    }
    if ((el = t.closest('[data-gesicomm-categoria-ir]'))) {
      e.preventDefault();
      cerrarMenuCategorias();
      enviar({ tipo: 'gesicomm:navegar', destino: 'categoria', categoria: el.getAttribute('data-gesicomm-categoria-ir') });
      return;
    }
    if ((el = t.closest('[data-gesicomm-link]'))) {
      var paginaTienda = paginaDeEnlace(el);
      if (paginaTienda) {
        // Navega el contenedor (sin recargar la app); en el preview del
        // editor, avisa qué página abriría en vez de sacarte del editor.
        e.preventDefault();
        var filtroLink = {};
        try {
          var rawHref = el.getAttribute('href') || '';
          var baseRef = (typeof datos.pagina_url === 'string' && datos.pagina_url) || 'https://gesicomm.local';
          var baseValidaRef = /^https?:\/\//i.test(baseRef) ? baseRef : 'https://gesicomm.local';
          var urlLink = new URL(rawHref, baseValidaRef);
          if (['combo', 'producto'].indexOf(urlLink.searchParams.get('tipo')) !== -1) filtroLink.tipo = urlLink.searchParams.get('tipo');
          if (urlLink.searchParams.get('etiqueta')) filtroLink.etiqueta = urlLink.searchParams.get('etiqueta');
          if (urlLink.searchParams.get('badge')) filtroLink.etiqueta = urlLink.searchParams.get('badge');
          if (urlLink.searchParams.get('categoria')) filtroLink.categoria = urlLink.searchParams.get('categoria');
          else if (filtroLink.etiqueta) filtroLink.categoria = '';
          if (urlLink.searchParams.get('busqueda') || urlLink.searchParams.get('q')) filtroLink.busqueda = urlLink.searchParams.get('busqueda') || urlLink.searchParams.get('q');
        } catch (err) { /* href relativo raro: navega sin filtro extra */ }
        if (el.getAttribute('data-gesicomm-filtro-etiqueta')) {
          filtroLink.etiqueta = el.getAttribute('data-gesicomm-filtro-etiqueta');
        }
        if (paginaTienda === 'catalogo' && !filtroLink.etiqueta && (el.closest('[data-gesicomm-bloque="ofertas_urgencia"]') || el.hasAttribute('data-gesicomm-ofertas-ir'))) {
          filtroLink.etiqueta = 'Oferta';
          filtroLink.categoria = '';
        }
        enviar({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: paginaTienda, filtro: filtroLink });
        return;
      }
    }
    var enlaceCategoria = t.closest('a[href]');
    var categoriaHref = enlaceCategoria ? categoriaDeEnlace(enlaceCategoria) : null;
    if (categoriaHref) {
      e.preventDefault();
      enviar({ tipo: 'gesicomm:navegar', destino: 'categoria', categoria: categoriaHref });
      return;
    }
    if ((el = t.closest('[data-gesicomm-pagina]'))) {
      e.preventDefault();
      if (catalogoVista.cargando) return;
      var destinoPagina = filtros.pagina + (el.getAttribute('data-gesicomm-pagina') === 'anterior' ? -1 : 1);
      if (destinoPagina < 1 || destinoPagina > catalogoVista.totalPaginas) return;
      filtros.pagina = destinoPagina;
      actualizarCatalogo('reemplazar');
      irAlCatalogo();
      return;
    }
    if ((el = t.closest('[data-gesicomm-cargar-mas]'))) {
      e.preventDefault();
      if (catalogoVista.cargando || filtros.pagina >= catalogoVista.totalPaginas) return;
      filtros.pagina += 1;
      // Sin servidor (preview del editor) no hay a quién pedirle la página:
      // se pasa a la siguiente con lo que ya está en memoria.
      if (!paginado) { actualizarCatalogo('reemplazar'); return; }
      pedirPagina('agregar');
      return;
    }
    if ((el = t.closest('[data-gesicomm-checkout]'))) {
      e.preventDefault();
      var crudo = el.getAttribute('data-gesicomm-checkout');
      var encontrado = buscar(crudo);
      if (encontrado) {
        comprar(encontrado, { cantidad: cantidadElegida(el), variante: varianteElegida });
      } else {
        // Sin datos inyectados (Page Builder) el contenedor resuelve el id
        // contra su propio catálogo, como hacía el puente original.
        enviar({ tipo: 'gesicomm:checkout', producto: String(crudo || ''), cantidad: cantidadElegida(el), abrir: true });
      }
      return;
    }
    if ((el = t.closest('[data-gesicomm-oferta-id]')) && t.closest('[data-gesicomm-oferta]')) {
      e.preventDefault();
      var ofertaId = el.getAttribute('data-gesicomm-oferta-id');
      var oferta = null;
      (productoActual && productoActual.ofertas || []).forEach(function (o) { if (String(o.id) === ofertaId) oferta = o; });
      comprar(productoActual, { oferta: oferta, variante: varianteElegida });
      return;
    }
    if ((el = t.closest('[data-gesicomm-paquete]'))) {
      e.preventDefault();
      paqueteElegido = el.getAttribute('data-gesicomm-paquete');
      var listaPaq = document.querySelectorAll('[data-gesicomm-lista="paquetes"]');
      for (var lp = 0; lp < listaPaq.length; lp++) renderizarLista(listaPaq[lp]);
      // El paquete elegido puede habilitar o apagar un bump condicionado.
      refrescarBumpsCondicionados();
      pintarTotal();
      var elegidoPaq = paqueteActual();
      // Para medir qué paquete se elige y cuál termina en compra.
      enviar({ tipo: 'gesicomm:evento', nombre: 'PaqueteElegido', datos: { oferta: elegidoPaq ? elegidoPaq.id : null, unidades: elegidoPaq ? elegidoPaq.unidades || null : 1 } });
      return;
    }
    if ((el = t.closest('[data-gesicomm-accion-pago]'))) {
      e.preventDefault();
      var accionPago = el.getAttribute('data-gesicomm-accion-pago') || 'checkout';
      var valorPago = el.getAttribute('data-gesicomm-valor-pago') || '';
      if (accionPago === 'whatsapp') { whatsapp(mensajeWhatsapp(valorPago)); return; }
      if (accionPago === 'contacto') { enviar({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'contacto', filtro: {} }); return; }
      if (accionPago === 'url') {
        var seguraPago = urlSegura(valorPago);
        if (seguraPago) window.open(seguraPago, '_blank', 'noopener');
        return;
      }
      // Mismo pedido que el botón principal de la ficha: con paquetes elegidos
      // va el paquete (y los order bumps); antes este botón mandaba siempre
      // 1 unidad suelta y el pack elegido se perdía.
      var paqPago = paqueteActual();
      comprar(productoActual, paqPago
        ? { oferta: paqPago, variante: varianteElegida, conBumps: true, payment_method: 'efectivo', descuento_boton_pct: descuentoDeElemento(el) }
        : { cantidad: hayPaquetes() ? 1 : cantidadElegida(el), variante: varianteElegida, payment_method: 'efectivo', descuento_boton_pct: descuentoDeElemento(el) });
      return;
    }
    if ((el = t.closest('[data-gesicomm-accion-contacto]'))) {
      e.preventDefault();
      var accionContacto = el.getAttribute('data-gesicomm-accion-contacto') || 'whatsapp';
      var valorContacto = el.getAttribute('data-gesicomm-valor-contacto') || '';
      if (accionContacto === 'contacto') { enviar({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'contacto', filtro: {} }); return; }
      if (accionContacto === 'url') {
        var seguraContacto = urlSegura(valorContacto);
        if (seguraContacto) window.open(seguraContacto, '_blank', 'noopener');
        return;
      }
      whatsapp(mensajeWhatsapp(valorContacto));
      return;
    }
    if ((el = t.closest('[data-gesicomm-variante-id]'))) {
      e.preventDefault();
      if (el.hasAttribute('data-agotado')) { toast('Esa opción no tiene stock.'); return; }
      elegirVariante(el.getAttribute('data-gesicomm-variante-id'));
      return;
    }
    if ((el = t.closest('[data-gesicomm-comprar]'))) {
      e.preventDefault();
      var itemComprar = itemDeContexto(el, el.getAttribute('data-gesicomm-comprar'));
      var paqC = itemComprar === productoActual ? paqueteActual() : null;
      if (el.hasAttribute('data-gesicomm-comprar-ver') && itemComprar && itemComprar !== productoActual && !paqC) {
        comprar(itemComprar, { cantidad: cantidadElegida(el), variante: varianteElegida, abrir: false, payment_method: el.getAttribute('data-gesicomm-metodo-pago') || null, descuento_boton_pct: descuentoDeElemento(el) });
        verProducto(itemComprar);
        return;
      }
      comprar(itemComprar, paqC
        ? { oferta: paqC, variante: varianteElegida, conBumps: true, checkout_directo: el.hasAttribute('data-gesicomm-boton-principal-pago'), payment_method: el.getAttribute('data-gesicomm-metodo-pago') || null, descuento_boton_pct: descuentoDeElemento(el) }
        : { cantidad: hayPaquetes() && itemComprar === productoActual ? 1 : cantidadElegida(el), variante: varianteElegida, checkout_directo: el.hasAttribute('data-gesicomm-boton-principal-pago'), payment_method: el.getAttribute('data-gesicomm-metodo-pago') || null, descuento_boton_pct: descuentoDeElemento(el) });
      return;
    }
    if ((el = t.closest('[data-gesicomm-agregar]'))) {
      e.preventDefault();
      var itemAgregar = itemDeContexto(el, el.getAttribute('data-gesicomm-agregar'));
      var paqA = itemAgregar === productoActual ? paqueteActual() : null;
      comprar(itemAgregar, paqA
        ? { oferta: paqA, variante: varianteElegida, conBumps: true, abrir: false }
        : { cantidad: hayPaquetes() && itemAgregar === productoActual ? 1 : cantidadElegida(el), variante: varianteElegida, abrir: false });
      return;
    }
    if ((el = t.closest('[data-gesicomm-ver]'))) {
      e.preventDefault();
      verProducto(itemDeContexto(el, el.getAttribute('data-gesicomm-ver')));
      return;
    }
    if ((el = t.closest('[data-gesicomm-inicio]'))) {
      e.preventDefault();
      enviar({ tipo: 'gesicomm:navegar', destino: 'inicio' });
      return;
    }
    if ((el = t.closest('[data-gesicomm-imagen-idx]'))) {
      e.preventDefault();
      seleccionarImagenGaleria(el);
      return;
    }
    if ((el = t.closest('[data-gesicomm-whatsapp]'))) {
      e.preventDefault();
      var texto = valorWhatsappEditable(el.getAttribute('data-gesicomm-whatsapp'));
      whatsapp(mensajeWhatsapp(texto));
      return;
    }
    if ((el = t.closest('[data-gesicomm-evento]'))) {
      enviar({ tipo: 'gesicomm:evento', nombre: el.getAttribute('data-gesicomm-evento'), datos: { producto: productoActual ? productoActual.id : null } });
    }
  });

  document.addEventListener('pointerover', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var el = t.closest('[data-gesicomm-imagen-idx]');
    if (el) seleccionarImagenGaleria(el);
  });

  document.addEventListener('submit', function (e) {
    // Un buscador dentro de un <form>: Enter no tiene que recargar nada.
    if (e.target && e.target.querySelector && e.target.querySelector('[data-gesicomm-buscar]')) {
      e.preventDefault();
      var buscadorSubmit = e.target.querySelector('[data-gesicomm-buscar]');
      filtros.busqueda = String(buscadorSubmit.value || '').slice(0, 80);
      filtros.pagina = 1;
      if (document.querySelector('[data-gesicomm-lista="catalogo"]')) {
        actualizarCatalogo('reemplazar');
        irAlCatalogo();
      } else {
        enviar({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'catalogo', filtro: { busqueda: filtros.busqueda } });
      }
      return;
    }
    var checkoutForm = e.target && e.target.closest ? e.target.closest('form[data-gesicomm-checkout-form]') : null;
    if (checkoutForm) {
      e.preventDefault();
      prepararCamposCheckout();
      limpiarErroresCheckout(e);
      if (!checkoutForm.reportValidity()) return;
      var camposCheckout = {};
      var controles = checkoutForm.querySelectorAll('input[name], textarea[name], select[name]');
      for (var ci = 0; ci < controles.length; ci++) {
        var control = controles[ci];
        if ((control.type === 'checkbox' || control.type === 'radio') && !control.checked) continue;
        camposCheckout[control.name] = control.type === 'checkbox' ? control.checked : String(control.value || '').slice(0, 500);
      }
      enviar({ tipo: 'gesicomm:confirmar-checkout', campos: camposCheckout });
      return;
    }
    var form = e.target && e.target.closest ? e.target.closest('form[data-gesicomm-form]') : null;
    if (!form) return;
    e.preventDefault();
    var campos = {};
    var inputs = form.querySelectorAll('input[name], textarea[name], select[name]');
    for (var i = 0; i < inputs.length; i++) campos[inputs[i].name] = String(inputs[i].value || '').slice(0, 500);
    enviar({ tipo: 'gesicomm:evento', nombre: 'Lead', datos: { formulario: form.getAttribute('data-gesicomm-form') } });
    var lineas = ['Hola! Te escribo desde la web.'];
    if (campos.nombre || campos.name) lineas.push('Nombre: ' + (campos.nombre || campos.name));
    if (campos.telefono) lineas.push('Teléfono: ' + campos.telefono);
    if (campos.email) lineas.push('Email: ' + campos.email);
    if (productoActual) lineas.push('Producto: ' + productoActual.nombre);
    if (campos.mensaje || campos.message) lineas.push(campos.mensaje || campos.message);
    whatsapp(lineas.join('\n'));
    var ok = form.querySelector('[data-gesicomm-form-ok]');
    if (ok) ok.style.display = '';
    form.reset();
  });

  // Los botones flotantes del contenedor (carrito) viven fuera del iframe:
  // su "right: 18px" se mide desde el borde de la ventana, mientras que el de
  // WhatsApp (adentro) se mide desde el borde del contenido, sin la barra de
  // desplazamiento. Avisamos cuánto ocupa esa barra para que el contenedor
  // los ponga en la misma columna. En celulares la barra no ocupa lugar (0).
  var anchoBarraAvisado = -1;
  function avisarBarraScroll() {
    var ancho = Math.max(0, Math.round(window.innerWidth - document.documentElement.clientWidth));
    if (ancho === anchoBarraAvisado) return;
    anchoBarraAvisado = ancho;
    enviar({ tipo: 'gesicomm:barra-scroll', ancho: ancho });
  }
  avisarBarraScroll();
  window.addEventListener('load', avisarBarraScroll);
  window.addEventListener('resize', avisarBarraScroll);
  // La barra aparece cuando el contenido crece (catálogo, ficha que se pinta).
  if (typeof ResizeObserver === 'function' && document.body) {
    try { new ResizeObserver(avisarBarraScroll).observe(document.body); } catch (e) { /* sin observer: alcanza con load/resize */ }
  }

  var resizeFichaTimer = null;
  window.addEventListener('resize', function () {
    if (resizeFichaTimer) clearTimeout(resizeFichaTimer);
    resizeFichaTimer = setTimeout(function () {
      aplicarOrdenMobileFicha();
      // Re-aplica los overrides de mobile (variante del encabezado, imagen
      // del banner) si alguien cruza el breakpoint de 760px sin recargar
      // (rotar el celular, achicar la ventana) — mismo criterio que la ficha.
      aplicarEncabezadoInicio();
      var listasBanner = document.querySelectorAll('[data-gesicomm-lista="banners_inicio"]');
      for (var i = 0; i < listasBanner.length; i++) renderizarLista(listasBanner[i]);
      // renderizarLista reemplaza los nodos .hero-banner por otros nuevos sin
      // is-active (ver pintar() en prepararHeroBanners) — sin esto el slide
      // quedaba con visibility:hidden para siempre después de cruzar el
      // breakpoint una vez.
      if (listasBanner.length) prepararHeroBanners();
    }, 120);
  });

  window.Gesicomm = {
    datos: datos,
    vista: datos.vista || 'inicio',
    tienda: datos.tienda || {},
    productos: productos,
    catalogo: catalogoVista,
    carrito: datos.carrito || { items: [], cantidad: 0, subtotal: 0, total: 0 },
    producto: productoActual,
    recomendados: datos.recomendados || [],
    formatoPrecio: formatoPrecio,
    buscar: buscar,
    comprar: function (id, opciones) { comprar(typeof id === 'object' ? id : buscar(id), opciones); },
    agregar: function (id, opciones) { var o = opciones || {}; o.abrir = false; comprar(typeof id === 'object' ? id : buscar(id), o); },
    verProducto: function (id) { verProducto(typeof id === 'object' ? id : buscar(id)); },
    irInicio: function () { enviar({ tipo: 'gesicomm:navegar', destino: 'inicio' }); },
    irCheckout: function () { enviar({ tipo: 'gesicomm:navegar', destino: 'checkout' }); },
    irCategoria: function (categoria) { enviar({ tipo: 'gesicomm:navegar', destino: 'categoria', categoria: categoria }); },
    elegirVariante: elegirVariante,
    whatsapp: whatsapp,
    evento: function (nombre, extra) { enviar({ tipo: 'gesicomm:evento', nombre: String(nombre || ''), datos: extra || {} }); },
    renderizar: renderizar,
    toast: toast,
  };

  prepararFiltrosCatalogo();
  if (!paginado) aplicarLocal();
  renderizar();
  prepararCountdowns();
  prepararHeroBanners();
  pintarVenta();
  prepararEnlacesTienda();
  prepararBuscadorHeader();
  prepararMenuPrincipalHeader();
  prepararMenuCategoriasHeader();
  pintarProductosCategoria();
  prepararCarruselOfertas();
  aplicarBloquesInicio();
  // Catálogo grande: se pide la página 1 con el formato del servidor para
  // tener el total, las páginas y las categorías de TODO el catálogo (la
  // respuesta inicial solo trae los primeros productos).
  if (paginado && document.querySelector('[data-gesicomm-lista="catalogo"]')) pedirPagina('reemplazar');
}
