import { useEffect, useState } from 'react';
import { obtenerDeliveryCiudadesPublica } from '../../services/landingPublicaService';

/**
 * Ciudades de envío para el carrito/checkout.
 *
 * El backend ya no las manda dentro de la landing ni del catálogo (pesaban
 * más que todo el resto de la respuesta): se piden recién cuando `activo`
 * — el carrito tiene algo o el checkout está abierto.
 *
 * Si `recibidas` ya trae ciudades (un backend viejo que todavía las manda,
 * o el editor con datos de ejemplo), se usan esas y no se pide nada. Por eso
 * el frontend se puede desplegar antes que el backend.
 */
export default function useDeliveryCiudades(recibidas, activo, items = SIN_ITEMS) {
  const tieneRecibidas = Array.isArray(recibidas) && recibidas.length > 0;
  // Las ciudades dependen de qué hay en el carrito (si todo es de un proveedor
  // que entrega con su delivery, son las suyas): se vuelven a pedir si cambia.
  const clave = (items || [])
    .map((it) => `${it?.contentId || it?.content_id || ''}:${it?.ofertaId || it?.oferta_id || ''}`)
    .sort()
    .join('|');
  const [pedidas, setPedidas] = useState(null);

  useEffect(() => {
    if (tieneRecibidas || !activo || pedidas?.clave === clave) return undefined;
    let cancelado = false;
    obtenerDeliveryCiudadesPublica(items || [])
      .then((lista) => { if (!cancelado) setPedidas({ clave, lista }); })
      .catch(() => {}); // sin ciudades el checkout ya avisa "Elegí tu ciudad"; reintenta en el próximo cambio de `activo`
    return () => { cancelado = true; };
    // `items` se resume en `clave`: no hace falta otra dependencia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tieneRecibidas, activo, clave, pedidas]);

  if (tieneRecibidas) return recibidas;
  return pedidas?.lista || SIN_CIUDADES;
}

const SIN_ITEMS = [];

const SIN_CIUDADES = [];
