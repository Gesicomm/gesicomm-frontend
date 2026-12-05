export function precioOfertaCheckout(oferta) {
  return Number(
    oferta?.precio_efectivo
    ?? oferta?.precio_order_bump
    ?? oferta?.precio_normal
    ?? oferta?.precio
    ?? 0
  ) || 0;
}

export function precioVentaProducto(producto) {
  return Number(
    producto?.precio_efectivo
    ?? producto?.precio_usuario
    ?? producto?.precio_base
    ?? producto?.precio
    ?? producto?.precio_normal
    ?? 0
  ) || 0;
}

export function precioNormalOfertaCheckout(oferta) {
  const complementario = oferta?.producto_complementario || oferta?.productos_incluidos?.[0] || null;
  const precioComplementario = precioVentaProducto(complementario);
  const precioOferta = Number(oferta?.precio_normal ?? oferta?.precio ?? 0) || 0;
  return ['order_bump', 'upsell'].includes(oferta?.estrategia) && precioComplementario > 0
    ? precioComplementario
    : precioOferta;
}

export function detalleOfertaCheckout(oferta) {
  const complementario = oferta?.producto_complementario || oferta?.productos_incluidos?.[0] || null;
  const imagen = oferta?.imagen || oferta?.imagen_url || complementario?.imagen || null;
  const precioNormal = precioNormalOfertaCheckout(oferta);
  const precioFinal = precioOfertaCheckout(oferta);
  return { complementario, imagen, precioNormal, precioFinal };
}

/**
 * Si la oferta se suma de regalo. Un 0 en el precio de checkout es un
 * precio real ("llevate la melatonina gratis a partir del pack x2"); lo que
 * significa "sin promo, se cobra el normal" es NULL, no 0 (ver
 * Oferta.precio_order_bump). Antes el 0 se descartaba como campo vacío y
 * los comercios cargaban 1 Gs para zafar.
 */
export function esRegaloCheckout(oferta) {
  if (!oferta || !['order_bump', 'upsell'].includes(oferta.estrategia)) return false;
  const precio = oferta.precio_efectivo ?? oferta.precio_order_bump;
  return precio !== null && precio !== undefined && Number(precio) === 0;
}

export function ofertaCheckoutPublicable(oferta) {
  if (!oferta || !['order_bump', 'upsell'].includes(oferta.estrategia)) return false;
  const detalle = detalleOfertaCheckout(oferta);
  return Boolean(
    detalle.complementario
    // Gratis vale; lo que no se puede publicar es una tarjeta sin ningún
    // número que mostrar (ni lo que cuesta ni lo que valdría).
    && detalle.precioFinal >= 0
    && (detalle.precioFinal > 0 || detalle.precioNormal > 0)
    && (detalle.precioNormal <= 0 || detalle.precioFinal <= detalle.precioNormal)
  );
}

/**
 * Unidades del producto ancla que aporta una línea del carrito. Una línea
 * suelta son sus unidades; una línea que es un pack aporta las unidades del
 * pack por cada vez que se agregó ("2 × Pack x3" = 6).
 */
function unidadesDeLinea(linea, catalogoItem) {
  const cantidad = Number(linea?.cantidad) || 0;
  if (!linea?.ofertaId) return cantidad;
  const oferta = (catalogoItem?.ofertas || []).find(o => Number(o.id) === Number(linea.ofertaId));
  return cantidad * (Number(oferta?.unidades) || 1);
}

/**
 * Si el carrito cumple la condición para que esta venta cruzada se ofrezca
 * (ver Oferta.condicion_tipo en el backend).
 *
 * Antes un order bump colgaba solo del producto ancla, así que se ofrecía
 * con cualquiera de sus presentaciones y el comercio no podía decir "el
 * regalo va recién a partir del pack x2". Sin condición se comporta como
 * siempre, que es lo que tienen todas las ofertas ya creadas.
 *
 * @param {object} oferta        oferta del DTO público (con `condicion`)
 * @param {Array}  itemsCarrito  TODAS las líneas del carrito
 * @param {object} catalogoItem  el item del catálogo dueño de la oferta
 */
export function ofertaAplicaAlCarrito(oferta, itemsCarrito = [], catalogoItem = null) {
  const condicion = oferta?.condicion;
  if (!condicion || !condicion.tipo || condicion.tipo === 'siempre') return true;

  // Solo cuenta lo que hay en el carrito DEL producto de esta oferta: un
  // bump de la freidora no se gana con el monto de otro producto.
  const contentId = catalogoItem?.content_id;
  const lineas = itemsCarrito.filter(l => contentId == null || l?.contentId === contentId);
  if (!lineas.length) return false;

  if (condicion.tipo === 'oferta') {
    const disparadoras = (condicion.oferta_ids || []).map(Number);
    if (!disparadoras.length) return false;
    return lineas.some(l => l?.ofertaId && disparadoras.includes(Number(l.ofertaId)));
  }

  const umbral = Number(condicion.valor) || 0;
  if (umbral < 1) return true;

  if (condicion.tipo === 'cantidad_min') {
    return lineas.reduce((total, l) => total + unidadesDeLinea(l, catalogoItem), 0) >= umbral;
  }
  if (condicion.tipo === 'monto_min') {
    return lineas.reduce((total, l) => total + (Number(l?.precio) || 0) * (Number(l?.cantidad) || 0), 0) >= umbral;
  }
  // Tipo desconocido (DTO más nuevo que este frontend): no esconder la
  // oferta por algo que no sabemos leer.
  return true;
}

export function ordenarOfertasCheckout(ofertas = [], idsConfigurados = new Set()) {
  return [...ofertas].sort((a, b) => {
    const aConfigurada = idsConfigurados.has(Number(a.id)) ? 1 : 0;
    const bConfigurada = idsConfigurados.has(Number(b.id)) ? 1 : 0;
    return bConfigurada - aConfigurada;
  });
}

/**
 * Cross-sell del carrito: otros productos del catálogo de la landing, a su
 * precio normal (no es una oferta). Solo los que se pueden sumar con un
 * toque — con imagen, precio, stock y sin variantes que elegir (esos
 * necesitan pasar por su ficha). Primero los de la misma categoría que lo
 * que ya está en el carrito.
 *
 * @param {Array} catalogo       items públicos de la landing (catalogo_items)
 * @param {Array} itemsCarrito   valores del Map del carrito ({ contentId })
 */
export function calcularCrossSells(catalogo = [], itemsCarrito = [], max = 3) {
  if (!itemsCarrito.length || !catalogo.length) return [];
  const enCarrito = new Set(itemsCarrito.map(it => it.contentId));
  // Lo que ya se ofrece como bump/upsell de algo del carrito no se repite
  // acá a precio lleno: se vería el mismo producto a dos precios. El DTO
  // del complemento no trae id, así que se compara por nombre.
  const nombreClave = n => String(n || '').trim().toLowerCase();
  const enOfertas = new Set(
    itemsCarrito.flatMap(it => {
      const ofertas = catalogo.find(i => i.content_id === it.contentId)?.ofertas || [];
      return ofertas.flatMap(o => [o.producto_complementario, ...(o.productos_incluidos || [])])
        .filter(Boolean)
        .map(c => nombreClave(c.nombre));
    })
  );
  const categorias = new Set(
    itemsCarrito
      .map(it => catalogo.find(i => i.content_id === it.contentId)?.categoria)
      .filter(Boolean)
  );
  return catalogo
    .filter(i => !enCarrito.has(i.content_id)
      && !enOfertas.has(nombreClave(i.nombre))
      && Number(i.precio) > 0
      && i.imagen
      && !(i.variantes?.length)
      && (i.stock == null || i.stock > 0))
    .sort((a, b) => (categorias.has(b.categoria) ? 1 : 0) - (categorias.has(a.categoria) ? 1 : 0))
    .slice(0, max);
}
