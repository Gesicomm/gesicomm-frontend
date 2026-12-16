import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { registrarEventoLanding } from '../../services/landingPublicaService';
import { esperarCookiesFacebook, generarEventId, inicializarPixel, trackearEvento } from '../../lib/metaPixel';

/**
 * Píxel y PageView de una página pública de la tienda: uno por cada ruta que
 * se ve, con el mismo event_id al Pixel y a la Conversions API.
 *
 * Lo usan todas las páginas de la tienda (inicio, ficha, catálogo, contacto,
 * legales): el PageView automático de Meta está apagado (ver metaPixel.js),
 * así que la página que no lo use no manda ninguno. Tampoco cargaba el píxel
 * para quien entraba directo al catálogo desde un anuncio.
 *
 * @param {string|undefined} slug
 * @param {object|null} data - respuesta pública de la landing, con meta.pixel_id.
 * @param {boolean} listo - true cuando la página ya se está mostrando.
 */
export function usePixelTienda(slug, data, listo) {
  const { pathname } = useLocation();
  const pixelId = data?.meta?.pixel_id || null;
  const enviadoRef = useRef(null);

  useEffect(() => {
    if (!listo) return;
    if (pixelId) inicializarPixel(pixelId, { trackPageView: false });
    const clave = `${slug || 'home'}:${pathname}`;
    if (enviadoRef.current === clave) return;
    enviadoRef.current = clave;
    const eventId = generarEventId();
    const urlOrigen = window.location.href;
    trackearEvento('PageView', eventId, {});
    // Es el primer evento de la visita: se espera a que el Pixel cree _fbp
    // para que la Conversions API lo reciba con el mismo navegador.
    esperarCookiesFacebook().then(({ fbc, fbp }) => registrarEventoLanding(slug, {
      event_name: 'PageView',
      event_id: eventId,
      event_source_url: urlOrigen,
      fbc,
      fbp,
    }));
  }, [listo, slug, pathname, pixelId]);
}
