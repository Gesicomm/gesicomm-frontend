import { instalarCodigoBloquesFicha } from './runtimeBloquesFicha';
/**
 * Arma el documento HTML completo del modo "Lienzo en blanco" a partir de
 * los tres campos que escribe el comercio (HTML / CSS / JS).
 *
 * Este documento SIEMPRE se pinta dentro de un <iframe sandbox> sin
 * allow-same-origin (ver CodigoPreview.jsx). Ese sandbox es la contención
 * real del JavaScript del comercio:
 *
 *   - el origen del iframe es opaco → el script no ve document.cookie de
 *     la tienda, ni su localStorage, ni el DOM de la app de Gesicomm;
 *   - sin allow-same-origin cualquier llamada al backend sale con
 *     Origin: null y muere en CORS;
 *   - el <meta http-equiv="Content-Security-Policy"> de acá abajo corta
 *     además connect-src y form-action, así que ni siquiera puede mandar
 *     lo que el visitante escriba a un servidor de afuera.
 *
 * La sanitización del servidor (backend landingCodigo.service.js) es la
 * otra mitad: acá se renderiza, allá se decide qué se guarda. El preview
 * del editor usa esta misma función con el borrador SIN guardar, así que
 * lo que se ve mientras se escribe es exactamente lo que se va a publicar
 * (salvo lo que el guardado le quite).
 */

import { runtimeGesicomm } from './runtimeGesicomm';
import { protegerObservadoresCodigo } from './protegerObservadoresCodigo';
import { CATALOGO_TIENDA_CSS } from './catalogoTiendaCodigo';
import { CONFIANZA_INICIO_CSS } from './confianzaInicioCodigo';
import { COMBOS_INICIO_CSS, COMBO_INICIO_TARJETA_HTML } from './combosInicioCodigo';
import { conMarcaTienda, cssMarcaTienda } from './marcaTiendaCodigo';
import { typographyCss, hrefsFuentesTypography } from '../../lib/typography';
import { CREDITO_GESICOM_CONTENIDO, CREDITO_GESICOM_CSS, actualizarCreditosGesicom, adaptarLogosGesicom } from '../landing/storeCredit';

// El sandbox del iframe. allow-same-origin NO va acá y no debe agregarse:
// combinado con allow-scripts anula el aislamiento por completo.
export const SANDBOX_CODIGO = [
  'allow-scripts',
  'allow-forms',
  'allow-modals',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-top-navigation-by-user-activation',
].join(' ');

const CSP = [
  "default-src 'none'",
  "img-src https: http: data: blob:",
  "media-src https: http: data: blob:",
  "font-src https: data:",
  "style-src 'unsafe-inline' https:",
  "script-src 'unsafe-inline'",
  "frame-src https:",
  // El código del comercio no llama a ningún servidor: sin esto, un
  // formulario o un script podría mandarse los datos del visitante afuera.
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

// Los separadores de línea se construyen por código y no como escape
// en un literal: más de una herramienta los "normaliza" al carácter real
// y el regex queda roto.
const SEPARADOR_LINEA = new RegExp(String.fromCharCode(0x2028), 'g');
const SEPARADOR_PARRAFO = new RegExp(String.fromCharCode(0x2029), 'g');

/**
 * JSON seguro para meter dentro de un <script>: `<` escapado corta
 * cualquier `</script>` que venga en un nombre o descripción de producto,
 * y U+2028/U+2029 rompen el parseo de JS aunque sean JSON válido.
 */
function jsonEnScript(valor) {
  return JSON.stringify(valor ?? {})
    .replace(/</g, '\\u003c')
    .replace(SEPARADOR_LINEA, '\\u2028')
    .replace(SEPARADOR_PARRAFO, '\\u2029');
}

/** Evita que un `</script>` dentro del JS del comercio cierre el <script> del documento. */
function escaparCierreScript(js) {
  return String(js || '').replace(/<\/(script)/gi, '<\\/$1');
}

/** Ídem para el <style>: un `</style>` en el CSS abriría la puerta a inyectar marcado. */
function escaparCierreStyle(css) {
  return String(css || '').replace(/<\/(style)/gi, '<\\/$1');
}

function linksFuentes(fonts) {
  const urls = Array.isArray(fonts) ? fonts : [];
  const limpias = [];
  const vistos = new Set();
  for (const valor of urls) {
    try {
      const url = new URL(String(valor || '').trim());
      if (url.protocol !== 'https:' || url.hostname !== 'fonts.googleapis.com' || !url.pathname.startsWith('/css2')) continue;
      const href = url.toString();
      if (vistos.has(href)) continue;
      vistos.add(href);
      limpias.push(href);
      if (limpias.length >= 4) break;
    } catch {
      // URL inválida: se ignora.
    }
  }
  if (!limpias.length) return '';
  const stylesheets = limpias.map(href => `<link rel="stylesheet" href="${href}">`).join('\n');
  return [
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    stylesheets,
  ].join('\n');
}

/**
 * Las secciones de Gesicom (productos/contacto) van ANTES del último
 * <footer> de la landing, no pegadas al final del body: ahí quedaban debajo
 * del pie, como un bloque suelto con otro estilo. Sin footer propio, al final
 * (en ese caso las extras ya traen el footer legal de Gesicom).
 */
function cuerpoConExtras(html, extrasHtml) {
  const cuerpo = String(html || '');
  if (!extrasHtml) return cuerpo;
  const i = cuerpo.search(/<footer(?:\s|>)(?![\s\S]*<footer(?:\s|>))/i);
  return i === -1
    ? `${cuerpo}\n${extrasHtml}`
    : `${cuerpo.slice(0, i)}${extrasHtml}\n${cuerpo.slice(i)}`;
}

const SYSTEM_CSS = `
/* Contrato de marca: las landings IA usan --gc-* y Mi Tienda inyecta
   --tienda-*. Esta capa se aplica al final para que la marca configurada
   gane aunque el CSS generado haya dejado defaults fijos. */
:root {
  --gc-primario: var(--tienda-primario, #18a66b);
  --gc-secundario: var(--tienda-secundario, #ffb547);
  --gc-fondo: var(--tienda-fondo, #ffffff);
  --gc-texto: var(--tienda-texto, #10202f);
  --gc-texto-suave: var(--tienda-texto-suave, #506172);
  --gc-superficie: var(--tienda-superficie, #ffffff);
  --gc-texto-sobre-primario: var(--tienda-texto-sobre-primario, #ffffff);
  --navy: var(--gc-texto, var(--tienda-texto, #062b4f));
  --navy-deep: color-mix(in srgb, var(--navy) 78%, #000);
  --blue: var(--tienda-primario, #075da0);
  --blue-bright: color-mix(in srgb, var(--blue) 82%, #fff);
  --orange: var(--tienda-secundario, #ef5b3f);
  --line: var(--tienda-linea, #d7e6ef);
  --muted: var(--tienda-texto-suave, #5f7890);
  --sky: color-mix(in srgb, var(--tienda-primario, #075da0) 8%, var(--tienda-superficie, #fff));
}

/* El HTML generado por IA a veces deja body o un wrapper raiz con ancho fijo
   (1024px/1200px). En el preview de escritorio eso produce una franja blanca
   horrible a la derecha aunque la landing deberia ocupar todo el viewport. */
html,
body {
  width: auto !important;
  min-width: 100% !important;
  max-width: none !important;
}
/* clip y no hidden: hidden en html+body convierte al body en contenedor de
   scroll y rompe todo position:sticky de la página (la galería de la ficha
   no acompañaba el scroll de la columna de compra). hidden queda de respaldo
   para navegadores sin overflow:clip. */
html,
body {
  overflow-x: hidden;
  overflow-x: clip;
}
body {
  overflow-anchor: none;
  background: var(--gc-fondo, var(--tienda-fondo, #ffffff));
  color: var(--gc-texto, var(--tienda-texto, #10202f));
}
html[data-gesicomm-preview-device="mobile"] {
  scrollbar-gutter: auto;
  scrollbar-width: none;
}
html[data-gesicomm-preview-device="mobile"]::-webkit-scrollbar,
html[data-gesicomm-preview-device="mobile"] body::-webkit-scrollbar,
html[data-gesicomm-preview-device="mobile"] *::-webkit-scrollbar {
  width: 0 !important;
  height: 0 !important;
  display: none !important;
}

:where(.storefront, main[data-gesicomm-base]) {
  background: var(--gc-fondo, var(--tienda-fondo, #ffffff)) !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.storefront .page-content, .page-content) {
  width: 100% !important;
  max-width: none !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
  background: transparent !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
/* Inicio amplio, también en diseños ya guardados: margen pequeño y adaptable. */
:where(.storefront) .page-content {
  box-sizing: border-box !important;
  padding-inline: clamp(16px, 2vw, 40px) !important;
}
/* La selección mantiene un marco de lectura cómodo aunque page-content
   ocupe todo el viewport. También alcanza el HTML de tiendas ya guardadas. */
[data-gesicomm-bloque="productos_categoria"],
[data-gesicomm-bloque="colecciones"] {
  box-sizing: border-box !important;
  width: 100% !important;
  min-width: 0 !important;
  max-width: none !important;
  margin-inline: auto !important;
}
/* Las vitrinas de código libre también pueden vivir fuera de page-content.
   El marco pertenece a la sección: queda visible incluso al deslizar el carrusel. */
section:has([data-gesicomm-lista^="productos"], [data-gesicomm-lista="solo_productos"]):not([data-gesicomm-bloque="ofertas_urgencia"]) {
  box-sizing: border-box !important;
  min-width: 0 !important;
  padding-inline: 16px !important;
}
/* page-content ya aporta su margen: no sumarlo por segunda vez. */
:where(.storefront) .page-content > section:has([data-gesicomm-lista^="productos"], [data-gesicomm-lista="solo_productos"]):not([data-gesicomm-bloque="ofertas_urgencia"]) {
  padding-inline: 0 !important;
}
section:not([data-gesicomm-bloque="ofertas_urgencia"]) > :is([data-gesicomm-lista^="productos"], [data-gesicomm-lista="solo_productos"]) {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  margin-inline: 0 !important;
}
[data-gesicomm-bloque="productos_categoria"] [data-gesicomm-lista="productos_categoria"] {
  display: grid !important;
  grid-template-columns: repeat(var(--pc-columnas, 4), minmax(0, 1fr)) !important;
  gap: 16px !important;
  --pc-visibles: var(--pc-columnas, 4);
}
@media (max-width: 1100px) {
  [data-gesicomm-bloque="productos_categoria"] [data-gesicomm-lista="productos_categoria"] {
    grid-template-columns: repeat(var(--pc-columnas-tablet, 4), minmax(0, 1fr)) !important;
    --pc-visibles: var(--pc-columnas-tablet, 4);
  }
}
@media (max-width: 760px) {
  [data-gesicomm-bloque="productos_categoria"] [data-gesicomm-lista="productos_categoria"] {
    grid-template-columns: repeat(var(--pc-columnas-mobile, 2), minmax(0, 1fr)) !important;
    --pc-visibles: var(--pc-columnas-mobile, 2);
  }
}
[data-gesicomm-bloque="productos_categoria"][data-pc-formato="carrusel"] [data-gesicomm-lista="productos_categoria"] {
  grid-template-columns: none !important;
  grid-auto-flow: column !important;
  grid-auto-columns: calc((100% - (var(--pc-visibles) - 1) * 16px) / var(--pc-visibles)) !important;
  overflow-x: auto !important;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
  padding-bottom: 12px;
}
[data-pc-formato="carrusel"] [data-gesicomm-lista="productos_categoria"] > * {
  min-width: 0;
  scroll-snap-align: start;
}
[data-gesicomm-pc-controles] {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-bottom: 12px;
}
[data-gesicomm-pc-controles][hidden] { display: none !important; }
/* Bloque "Colecciones" con tarjetas por fila elegidas en el editor
   (prepararBloqueColecciones, runtime). Sin data-col-columnas queda la
   grilla del HTML de la tienda. */
[data-gesicomm-bloque="colecciones"][data-col-columnas] [data-gesicomm-lista="categorias"] {
  display: grid !important;
  grid-template-columns: repeat(var(--col-columnas, 4), minmax(0, 1fr)) !important;
}
[data-gesicomm-bloque="colecciones"][data-col-columnas] [data-gesicomm-lista="categorias"] > * {
  display: flex !important;
}
@media (max-width: 1100px) {
  [data-gesicomm-bloque="colecciones"][data-col-columnas] [data-gesicomm-lista="categorias"] {
    grid-template-columns: repeat(var(--col-columnas-tablet, 3), minmax(0, 1fr)) !important;
  }
}
@media (max-width: 760px) {
  [data-gesicomm-bloque="colecciones"][data-col-columnas] [data-gesicomm-lista="categorias"] {
    grid-template-columns: repeat(var(--col-columnas-mobile, 2), minmax(0, 1fr)) !important;
  }
}
[data-gesicomm-pc-controles] button {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid currentColor;
  background: var(--gc-fondo, var(--tienda-fondo, #fff));
  color: var(--gc-texto, var(--tienda-texto, #10202f));
  font-size: 24px;
  cursor: pointer;
}
/* La cantidad total la limita el runtime; ninguna plantilla debe esconder
   las filas siguientes en móvil. */
[data-gesicomm-lista="productos_categoria"] > .product-card {
  display: flex !important;
}
@media (min-width: 1101px) {
  [data-pc-compacto="true"] [data-gesicomm-lista] .product-card > .product-image {
    height: 140px !important;
    min-height: 140px !important;
  }
  [data-pc-compacto="true"] [data-gesicomm-lista] .product-card > .product-content {
    padding: 10px !important;
    gap: 8px;
  }
  [data-pc-compacto="true"] [data-gesicomm-lista] .product-card h3 {
    font-size: 13px !important;
  }
  [data-pc-compacto="true"] [data-gesicomm-lista] .product-card .product-footer .price {
    font-size: 17px !important;
    line-height: 1.2 !important;
    overflow-wrap: anywhere;
  }
  [data-pc-compacto="true"] [data-gesicomm-lista] .product-card .button-primary {
    padding-inline: 6px !important;
    font-size: 12px !important;
  }
}
:where(main.container[data-gesicomm-base="producto"], main[data-gesicomm-base="producto_unico"], main[data-gesicomm-base="combos"], .lv-page) {
  width: 100% !important;
  max-width: none !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
}
/* gesicomm-gallery-lateral: ficha de producto con miniaturas al costado de la imagen principal. */
:where([data-gesicomm-base="producto"] .gallery) {
  display: grid !important;
  grid-template-columns: 84px minmax(0, 1fr) !important;
  gap: 14px !important;
  align-items: start !important;
}
:where([data-gesicomm-base="producto"] .gallery-main) {
  grid-column: 2 !important;
  grid-row: 1 !important;
  min-width: 0 !important;
  max-width: 100% !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
}
:where([data-gesicomm-base="producto"] .pdp, [data-gesicomm-base="producto"] .gallery) {
  min-width: 0 !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
}
:where([data-gesicomm-base="producto"] .gallery-main img[data-gesicomm-imagen-principal], [data-gesicomm-base="producto"] [data-gesicomm-imagen-principal]) {
  width: 100% !important;
  height: 100% !important;
  min-width: 0 !important;
  min-height: 0 !important;
  max-width: 100% !important;
  max-height: 100% !important;
  object-fit: contain !important;
  object-position: center !important;
}
html[data-gesicomm-preview-device="desktop"] :where([data-gesicomm-base="producto"] .gallery-main) {
  height: min(560px, calc(100vh - 150px)) !important;
  min-height: 360px !important;
  aspect-ratio: auto !important;
}
:where([data-gesicomm-base="producto"] .thumbs) {
  grid-column: 1 !important;
  grid-row: 1 !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 10px !important;
  max-height: min(620px, calc(100vh - 128px)) !important;
  overflow-x: hidden !important;
  overflow-y: auto !important;
  padding: 2px 4px 2px 0 !important;
  scrollbar-width: thin !important;
}
:where([data-gesicomm-base="producto"] .thumb) {
  flex: 0 0 76px !important;
  width: 76px !important;
  height: 76px !important;
  border-color: transparent !important;
  transition: border-color .15s ease, box-shadow .15s ease, transform .15s ease !important;
}
:where([data-gesicomm-base="producto"] .thumb:hover, [data-gesicomm-base="producto"] .thumb.is-selected) {
  border-color: var(--gc-primario, var(--brand, #075da0)) !important;
  box-shadow: 0 8px 20px rgba(15, 23, 42, .10) !important;
}
@media (max-width: 960px) {
  :where([data-gesicomm-base="producto"] .gallery) {
    grid-template-columns: 72px minmax(0, 1fr) !important;
    gap: 12px !important;
  }
  :where([data-gesicomm-base="producto"] .thumbs) {
    max-height: min(420px, 72vw) !important;
  }
  :where([data-gesicomm-base="producto"] .thumb) {
    flex-basis: 64px !important;
    width: 64px !important;
    height: 64px !important;
  }
}
@media (max-width: 720px) {
  :where([data-gesicomm-base="producto"] .gallery) {
    grid-template-columns: 1fr !important;
  }
  :where([data-gesicomm-base="producto"] .gallery-main) {
    grid-column: 1 !important;
    grid-row: 1 !important;
  }
  html[data-gesicomm-preview-device="desktop"] :where([data-gesicomm-base="producto"] .gallery-main) {
    height: auto !important;
    min-height: 0 !important;
    aspect-ratio: 1 / 1 !important;
  }
  :where([data-gesicomm-base="producto"] .thumbs) {
    grid-column: 1 !important;
    grid-row: 2 !important;
    flex-direction: row !important;
    max-height: none !important;
    overflow-x: auto !important;
    overflow-y: hidden !important;
    padding: 2px 0 4px !important;
  }
}
:where(.section-heading h1, .section-heading h2, .section-title h1, .section-title h2, .dynamic-head h1, .dynamic-head h2, .pc-head h1, .pc-head h2) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.section-heading p, .section-title p, .dynamic-head p, .pc-head p, .pc-search span) {
  color: var(--gc-texto-suave, var(--tienda-texto-suave, #506172)) !important;
}
/* Colecciones: texto legible y tamaños por bloque, también en diseños guardados. */
[data-gesicomm-bloque="colecciones"] .section-heading h2 {
  font-family: var(--store-font-heading, inherit);
  font-size: var(--col-titulo-size, 32px);
  font-weight: 700;
  line-height: 1.2;
  margin: 0 0 12px;
  overflow-wrap: anywhere;
}
[data-gesicomm-bloque="colecciones"] .section-heading p:not(.eyebrow) {
  font-family: var(--store-font-body, inherit);
  font-size: var(--col-subtitulo-size, 18px);
  line-height: 1.6;
  font-weight: 400;
  margin: 0;
  max-width: 65ch;
  overflow-wrap: anywhere;
}
/* El rótulo de Productos tiene jerarquía propia. */
[data-gesicomm-bloque="productos_categoria"] [data-gesicomm-venta="productos_categoria_kicker"] {
  margin: 0 0 8px;
  color: var(--tienda-destacado, var(--gc-secundario, var(--gc-primario, #075da0))) !important;
  font-size: 14px;
  font-weight: 850;
  line-height: 1.4;
  letter-spacing: .1em;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}
:where(.pc-tabs button, .pc-tabs [role="tab"], .pc-tab, .category-filter, .category-chip) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  background: var(--gc-superficie, var(--tienda-superficie, #ffffff)) !important;
  border-color: var(--tienda-linea, var(--line, #d7e6ef)) !important;
}
:where(.pc-tabs button.is-active, .pc-tabs button[aria-selected="true"], .pc-tab.is-active, .category-filter.is-active, .category-chip.is-active) {
  color: var(--gc-texto-sobre-primario, var(--tienda-texto-sobre-primario, #fff)) !important;
  background: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
  border-color: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
}
:where(.pc-search input, .storefront input[type="search"]) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  background: var(--gc-superficie, var(--tienda-superficie, #ffffff)) !important;
  border-color: var(--tienda-linea, var(--line, #d7e6ef)) !important;
  caret-color: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
}
:where(.pc-search input, .storefront input[type="search"])::placeholder {
  color: var(--gc-texto-suave, var(--tienda-texto-suave, #506172)) !important;
}
:where(.trust-section:not([data-trust-style]), .benefit-strip, .category-strip, .countdown-section) {
  background: var(--gc-superficie, var(--tienda-superficie, #ffffff)) !important;
  border-color: var(--tienda-linea, var(--line, #d7e6ef)) !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.trust-card h3, .benefit-strip strong, .category-card, .countdown-copy h2) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.trust-card p, .benefit-strip span, .countdown-copy p) {
  color: var(--gc-texto-suave, var(--tienda-texto-suave, #506172)) !important;
}
:where(.trust-section:not([data-trust-style]) .trust-card-icon, .benefit-strip svg, .countdown-copy > svg) {
  color: var(--gc-texto-sobre-primario, var(--tienda-texto-sobre-primario, #fff)) !important;
  background: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
}
:where(.hero-text .button-primary, .mid-banner .button-secondary, .promo-banner-home a, .promo-banner button, .light-button) {
  color: var(--gc-texto-sobre-primario, var(--tienda-texto-sobre-primario, #fff)) !important;
  background: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
  border-color: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
  text-shadow: none !important;
}
:where(.hero-text .button-primary:hover, .mid-banner .button-secondary:hover, .promo-banner-home a:hover, .promo-banner button:hover, .light-button:hover) {
  filter: brightness(1.08);
}

:where(.trust-bar, .announcement, .site-footer, footer) {
  background: var(--tienda-banda, var(--gc-primario, var(--tienda-primario, #062b4f))) !important;
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
}
:where(.trust-bar, .announcement) {
  padding-top: env(safe-area-inset-top, 0px) !important;
}
[data-anuncios-posicion] {
  box-sizing: border-box !important;
  min-height: calc(var(--gc-anuncios-altura, 38px) + env(safe-area-inset-top, 0px)) !important;
  display: flex;
  align-items: center;
}
[data-anuncios-posicion="fluida"] { position: relative !important; top: auto !important; }
[data-anuncios-posicion="fija"] { position: sticky !important; top: 0 !important; z-index: 60 !important; }
[data-anuncios-posicion][hidden] { display: none !important; }
[data-anuncios-posicion] :where(.trust-track, .announcement-track) {
  display: flex;
  align-items: center;
}
[data-anuncios-posicion] :where(.trust-item, .announcement-track > span) {
  display: flex !important;
  align-items: center !important;
  gap: 12px !important;
  padding: 4px 28px !important;
  min-width: max-content !important;
  font-size: clamp(16px, calc(var(--gc-anuncios-altura, 38px) * .25), 22px) !important;
  line-height: 1.5 !important;
  white-space: nowrap;
}
[data-anuncios-posicion] .trust-item :where(strong, span:not(.trust-icon)) {
  font-size: inherit !important;
  line-height: inherit !important;
  margin-top: 0 !important;
}
[data-anuncios-posicion] .trust-item > div {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
}
[data-anuncios-posicion] :where(.trust-icon, .trust-item svg) {
  flex-shrink: 0 !important;
  font-size: 1.2em !important;
  width: 1.2em !important;
  height: 1.2em !important;
  line-height: 1 !important;
}
html:has([data-anuncios-posicion="fija"]:not([hidden])) :where(.commerce-header:not([data-variante="embebido"]), .site-header) {
  top: var(--gc-anuncios-fijos-alto, 0px) !important;
}
:where(.footer-brand p, .footer-note, footer a, .site-footer, .footer-links a) {
  color: color-mix(in srgb, var(--tienda-banda-texto, #fff) 94%, transparent) !important;
}
:where(.trust-bar .trust-item, .announcement span, .trust-bar .trust-item span) {
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
}
:where(.site-footer, .gcx-footer) {
  width: 100% !important;
  min-width: 0 !important;
  padding: clamp(34px, 5vw, 56px) 0 0 !important;
  background: var(--tienda-banda, var(--gc-primario, var(--tienda-primario, #062b4f))) !important;
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
  font-size: clamp(15px, 1.18vw, 17px) !important;
  font-weight: 650 !important;
  line-height: 1.62 !important;
}
:where(.site-footer .container, .site-footer .footer-row, .gcx-footer-top, .gcx-footer-bottom) {
  width: 100% !important;
  max-width: none !important;
  margin-inline: 0 !important;
  padding-inline: clamp(20px, 4vw, 36px) !important;
  box-sizing: border-box !important;
}
:where(.site-footer .footer-top, .site-footer .footer-row, .gcx-footer-top) {
  display: grid !important;
  grid-template-columns: minmax(0, 1.3fr) minmax(180px, .9fr) minmax(200px, 1fr) !important;
  gap: clamp(26px, 5vw, 56px) !important;
  align-items: start !important;
  padding-top: 0 !important;
  padding-bottom: clamp(30px, 4vw, 44px) !important;
}
:where(.site-footer .footer-brand, .site-footer .footer-col, .gcx-footer-brand, .gcx-footer-col) {
  display: flex !important;
  min-width: 0 !important;
  flex-direction: column !important;
  gap: clamp(12px, 2vw, 18px) !important;
}
:where(.site-footer .footer-brand-name, .gcx-footer-name) {
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
  font-size: clamp(22px, 2.5vw, 30px) !important;
  font-weight: 900 !important;
  line-height: 1.08 !important;
  overflow-wrap: anywhere !important;
}
:where(.site-footer .footer-col > strong, .gcx-footer-col h3) {
  margin: 0 !important;
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
  font-size: clamp(14px, 1.1vw, 16px) !important;
  font-weight: 900 !important;
  letter-spacing: .06em !important;
  text-transform: uppercase !important;
}
:where(.site-footer .footer-links, .site-footer .footer-datos, .gcx-footer-col ul, .gcx-footer-datos) {
  display: grid !important;
  gap: 10px !important;
  margin: 0 !important;
  padding: 0 !important;
  list-style: none !important;
}
:where(.site-footer .footer-links a, .site-footer .footer-datos, .site-footer .footer-datos a, .gcx-footer a, .gcx-footer-datos li) {
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
  font-size: clamp(15px, 1.12vw, 16px) !important;
  font-weight: 700 !important;
  overflow-wrap: anywhere !important;
  text-decoration: none !important;
}
:where(.gcx-footer-datos span) {
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
  font-weight: 900 !important;
}
/* "Atiende:", "WhatsApp:", "Tel:"… El ::before va AFUERA del :where(): adentro
   es un selector inválido y el navegador descartaba la regla sin avisar, así
   que el color de estos rótulos quedaba a merced del CSS guardado de cada
   vista (azul oscuro sobre pie negro en una, blanco en otra). */
:where(.site-footer .footer-dato)::before {
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
  font-weight: 900 !important;
  opacity: 1 !important;
}
:where(.site-footer .footer-redes, .gcx-footer-social-row) {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 10px !important;
  align-items: center !important;
}
:where(.site-footer .footer-redes .gc-red, .gcx-footer-social) {
  width: 38px !important;
  height: 38px !important;
  min-width: 38px !important;
  min-height: 38px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 0 !important;
  border: 1.5px solid color-mix(in srgb, #fff 76%, transparent) !important;
  border-radius: 999px !important;
  color: var(--tienda-banda, var(--gc-primario, var(--tienda-primario, #062b4f))) !important;
  background: #fff !important;
}
:where(.site-footer .footer-redes .gc-red__label) {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important;
}
:where(.site-footer .footer-bottom, .gcx-footer-bottom) {
  border-top: 1px solid color-mix(in srgb, var(--tienda-banda-texto, #fff) 16%, transparent) !important;
  padding-block: 16px max(20px, env(safe-area-inset-bottom, 0px)) !important;
  text-align: center !important;
}
:where(.site-footer .footer-bottom, .site-footer .footer-bottom a, .gcx-footer-bottom, .gcx-footer-bottom a) {
  color: color-mix(in srgb, var(--tienda-banda-texto, #fff) 96%, transparent) !important;
  font-size: clamp(14px, 1vw, 15px) !important;
  font-weight: 700 !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-summary, .lv-checkout-page .lv-summary) {
  min-width: 0 !important;
  overflow: hidden !important;
}
:where(.lv-shell[data-gesicomm-base="checkout"]) {
  --max: 1280px !important;
}
:where(.lv-shell[data-gesicomm-base="checkout"] .commerce-header .container) {
  width: 100% !important;
  max-width: none !important;
  padding-left: 28px !important;
  padding-right: 28px !important;
}
:where(.lv-shell[data-gesicomm-base="checkout"] .lv-page) {
  width: min(calc(100% - 48px), 1280px) !important;
  max-width: 1280px !important;
  margin-left: auto !important;
  margin-right: auto !important;
  padding: 34px 0 58px !important;
  box-sizing: border-box !important;
}
:where(.lv-shell[data-gesicomm-base="checkout"] .lv-checkout-head, .lv-shell[data-gesicomm-base="checkout"] .lv-checkout-grid, .lv-shell[data-gesicomm-base="checkout"] .lv-checkout-reco, .lv-shell[data-gesicomm-base="checkout"] .lv-empty-checkout) {
  width: 100% !important;
  max-width: 100% !important;
  margin-left: auto !important;
  margin-right: auto !important;
  box-sizing: border-box !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-grid {
  grid-template-columns: minmax(0, 1.85fr) minmax(320px, .95fr) !important;
  gap: 24px !important;
  align-items: start !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-panel {
  background: color-mix(in srgb, var(--lv-surface, var(--gc-superficie, #fff)) 88%, transparent) !important;
  border-color: color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 74%, transparent) !important;
  border-radius: 8px !important;
  box-shadow: 0 12px 28px rgba(15, 23, 42, .07) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-summary {
  position: sticky !important;
  top: 86px !important;
  padding: 16px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-form {
  padding: 16px !important;
  gap: 12px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-field {
  gap: 5px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-field span {
  font-size: 12px !important;
  letter-spacing: .01em !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-field :is(input, select, textarea) {
  min-height: 46px !important;
  padding: 10px 12px !important;
  background: color-mix(in srgb, var(--lv-soft, var(--gc-fondo, #f6f8f4)) 52%, var(--lv-surface, var(--gc-superficie, #fff))) !important;
  border-color: color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 72%, transparent) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-field textarea {
  min-height: 54px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-pay-options {
  grid-template-columns: 1fr 1fr !important;
  gap: 8px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-pay-option {
  padding: 11px 12px !important;
  border-width: 1px !important;
  border-radius: 8px !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-items, .lv-checkout-page .lv-items) {
  min-width: 0 !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-item, .lv-checkout-page .lv-item) {
  min-width: 0 !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-item > div, .lv-checkout-page .lv-item > div) {
  min-width: 0 !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-item strong, .lv-checkout-page .lv-item strong) {
  overflow-wrap: anywhere !important;
  word-break: normal !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-item small:empty, .lv-checkout-page .lv-item small:empty) {
  display: none !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-item > div > span, .lv-checkout-page .lv-item > div > span) {
  display: inline-flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 4px !important;
  margin-top: 5px !important;
  line-height: 1.25 !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-item > div > span span, .lv-checkout-page .lv-item > div > span span) {
  display: inline !important;
  margin-top: 0 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-summary h2 {
  margin-bottom: 14px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-items {
  gap: 8px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item {
  padding-top: 12px !important;
  padding-bottom: 12px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-cupon {
  margin-top: 16px !important;
  padding-top: 14px !important;
  border-top: 1px solid color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 48%, transparent) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-submit {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 10px !important;
  min-height: 48px !important;
  border-radius: 8px !important;
  font-size: 15px !important;
  font-weight: 950 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-submit strong {
  color: inherit !important;
  font-size: 15px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-submit-label--contra,
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-submit-note--contra {
  display: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-form:has(input[name="payment_method"][value="contra_entrega"]:checked) .lv-submit-label--online,
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-form:has(input[name="payment_method"][value="contra_entrega"]:checked) .lv-submit-note--online {
  display: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-form:has(input[name="payment_method"][value="contra_entrega"]:checked) .lv-submit-label--contra,
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-form:has(input[name="payment_method"][value="contra_entrega"]:checked) .lv-submit-note--contra {
  display: inline !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-submit-note {
  margin: -2px 0 0 !important;
  color: var(--lv-muted, var(--gc-muted, #64748b)) !important;
  font-size: 12px !important;
  text-align: center !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-total {
  gap: 9px !important;
  margin-top: 16px !important;
  padding-top: 16px !important;
  border-top: 1px solid color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 64%, transparent) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-total-row:last-child {
  margin-top: 4px !important;
  padding-top: 10px !important;
  border-top: 1px solid color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 64%, transparent) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-total-row strong {
  font-size: 28px !important;
  line-height: 1 !important;
}
:where(main[data-gesicomm-base="checkout"] .lv-item img:not([src]), main[data-gesicomm-base="checkout"] .lv-item img[src=""], .lv-checkout-page .lv-item img:not([src]), .lv-checkout-page .lv-item img[src=""]) {
  display: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-reco {
  margin-top: 22px !important;
  min-width: 0 !important;
  max-width: 100% !important;
  overflow: hidden !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-reco h2 {
  font-size: clamp(30px, 3.2vw, 42px) !important;
  line-height: 1.03 !important;
  letter-spacing: 0 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-subtitle {
  max-width: 620px !important;
  margin: 8px 0 0 !important;
  color: var(--lv-muted, var(--gc-muted, #64748b)) !important;
  font-size: 14px !important;
  line-height: 1.45 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-reco-head {
  min-width: 0 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-controls {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  flex: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-controls[hidden] {
  display: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-arrow {
  display: inline-grid !important;
  place-items: center !important;
  width: 38px !important;
  height: 38px !important;
  border: 1px solid color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 68%, transparent) !important;
  border-radius: 999px !important;
  background: color-mix(in srgb, var(--lv-surface, var(--gc-superficie, #fff)) 88%, transparent) !important;
  color: var(--gc-texto, #0f172a) !important;
  font-size: 25px !important;
  line-height: 1 !important;
  cursor: pointer !important;
  box-shadow: 0 8px 18px rgba(15, 23, 42, .08) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-arrow:disabled {
  opacity: .42 !important;
  cursor: default !important;
  transform: none !important;
  box-shadow: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-list {
  display: flex !important;
  grid-template-columns: none !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  gap: 14px !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  overscroll-behavior-x: contain !important;
  scroll-snap-type: x mandatory !important;
  scroll-behavior: smooth !important;
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
  padding: 0 !important;
  margin: 0 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-list::-webkit-scrollbar {
  display: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-card {
  display: grid !important;
  grid-template-rows: auto 1fr !important;
  grid-template-columns: none !important;
  gap: 12px !important;
  flex: 0 0 calc((100% - 42px) / 4) !important;
  max-width: calc((100% - 42px) / 4) !important;
  min-width: 0 !important;
  padding: 10px !important;
  border-radius: 8px !important;
  border-color: color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 74%, transparent) !important;
  box-shadow: 0 12px 28px rgba(15, 23, 42, .07) !important;
  scroll-snap-align: start !important;
  scroll-snap-stop: always !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-media {
  width: 100% !important;
  height: auto !important;
  aspect-ratio: 1 / 1 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-media.is-missing-image {
  border: 1px dashed color-mix(in srgb, var(--lv-line, var(--gc-linea, #d7e6ef)) 75%, transparent) !important;
  background: linear-gradient(135deg, color-mix(in srgb, var(--lv-soft, var(--gc-fondo, #f6f8f4)) 84%, var(--lv-surface, var(--gc-superficie, #fff))), color-mix(in srgb, var(--lv-surface, var(--gc-superficie, #fff)) 92%, var(--gc-primario, #18a66b))) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-media.is-missing-image img {
  display: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-media.is-missing-image::before {
  content: "Sin imagen" !important;
  display: grid !important;
  place-items: center !important;
  width: calc(100% - 28px) !important;
  height: calc(100% - 28px) !important;
  border-radius: 7px !important;
  color: var(--lv-muted, var(--gc-muted, #64748b)) !important;
  font-size: 12px !important;
  font-weight: 850 !important;
  text-transform: uppercase !important;
  background: color-mix(in srgb, var(--lv-surface, var(--gc-superficie, #fff)) 62%, transparent) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-title {
  font-size: 14px !important;
  line-height: 1.25 !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-price {
  font-size: 17px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-card .lv-primary {
  justify-self: stretch !important;
  width: 100% !important;
  min-height: 40px !important;
  margin-top: 4px !important;
  padding: 10px 14px !important;
}
@media (max-width: 1100px) {
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-card {
    flex-basis: calc((100% - 28px) / 3) !important;
    max-width: calc((100% - 28px) / 3) !important;
  }
}
@media (max-width: 760px) {
  :where(.site-footer, .gcx-footer) {
    padding-top: 32px !important;
  }
  :where(.site-footer .footer-top, .site-footer .footer-row, .gcx-footer-top) {
    grid-template-columns: 1fr !important;
    gap: 24px !important;
    padding-bottom: 30px !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-grid {
    grid-template-columns: minmax(0, 1fr) !important;
    gap: 18px !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-summary {
    position: static !important;
    padding: 16px !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-pay-options {
    grid-template-columns: 1fr !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-card {
    flex-basis: calc((100% - 14px) / 2) !important;
    max-width: calc((100% - 14px) / 2) !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-summary h2 {
    margin-bottom: 14px !important;
    font-size: 22px !important;
    line-height: 1.15 !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item {
    grid-template-columns: 62px minmax(0, 1fr) auto !important;
    grid-template-areas:
      "thumb info price" !important;
    gap: 12px !important;
    align-items: center !important;
    padding: 16px 0 !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item img {
    grid-area: thumb !important;
    width: 62px !important;
    height: 62px !important;
    object-fit: contain !important;
    background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item > div {
    grid-area: info !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item b {
    grid-area: price !important;
    justify-self: end !important;
    align-self: center !important;
    margin-top: 0 !important;
    font-size: 14px !important;
    line-height: 1.2 !important;
    white-space: nowrap !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item strong {
    font-size: 13px !important;
    line-height: 1.28 !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item:has(img:not([src])),
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item:has(img[src=""]) {
    grid-template-columns: minmax(0, 1fr) auto !important;
    grid-template-areas:
      "info price" !important;
  }
  @media (max-width: 390px) {
    :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item {
      grid-template-columns: 58px minmax(0, 1fr) !important;
      grid-template-areas:
        "thumb info"
        "thumb price" !important;
      align-items: start !important;
    }
    :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-item b {
      justify-self: start !important;
      align-self: start !important;
    }
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-total-row {
    align-items: baseline !important;
    gap: 16px !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-total-row strong {
    font-size: 22px !important;
    line-height: 1.15 !important;
    text-align: right !important;
  }
}
@media (max-width: 920px) {
  :where(.lv-shell[data-gesicomm-base="checkout"] .lv-page) {
    width: min(calc(100% - 32px), 1280px) !important;
    padding-top: 24px !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-grid {
    grid-template-columns: 1fr !important;
    gap: 18px !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-summary {
    position: static !important;
  }
}
@media (max-width: 560px) {
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-reco-head {
    gap: 12px !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-reco h2 {
    font-size: clamp(28px, 9vw, 36px) !important;
  }
  :where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-reco-card {
    flex-basis: 82% !important;
    max-width: 82% !important;
  }
}
:where(.trust-item strong, .announcement strong) {
  color: var(--tienda-banda-texto, var(--gc-texto-sobre-primario, #fff)) !important;
}
:where(.trust-icon, .trust-item svg) {
  color: var(--tienda-banda-acento, var(--tienda-secundario, var(--gc-secundario, #93c5fd))) !important;
}
:where(.site-header, .commerce-header:not([data-variante="embebido"])) {
  background: color-mix(in srgb, var(--gc-superficie, var(--tienda-superficie, #fff)) 92%, transparent) !important;
  border-color: var(--tienda-linea, var(--gc-primario, #d7e6ef)) !important;
}
/* Alto fijo: el control "Tamaño del logo" solo escala la imagen. Si el logo
   se agranda, sobresale visualmente sin empujar ni deformar el encabezado. */
:where(.commerce-header) {
  overflow: visible !important;
}
:where(.commerce-header .header-main) {
  height: 96px !important;
  min-height: 96px !important;
  overflow: visible !important;
}
/* Variante "embebido" (ver estilosInicioCodigo.js): el header va transparente
   y superpuesto a la foto del banner, así que acá NO se fuerza el fondo/texto
   de marca de arriba — se fuerza blanco, que es lo que se lee sobre una foto. */
:where(.commerce-header[data-variante="embebido"]) {
  background: transparent !important;
  border-color: transparent !important;
  top: var(--gc-trust-bar-alto, 38px) !important;
}
:where(.commerce-header[data-variante="embebido"] .brand, .commerce-header[data-variante="embebido"] .brand-mark, .commerce-header[data-variante="embebido"] [data-gesicomm-tienda="nombre"], .commerce-header[data-variante="embebido"] .cart-button, .commerce-header[data-variante="embebido"] .cart-button strong, .commerce-header[data-variante="embebido"] .menu-toggle) {
  color: #fff !important;
}
:where(.commerce-header:not([data-variante="embebido"]) .brand, .commerce-header:not([data-variante="embebido"]) .brand-mark, .commerce-header:not([data-variante="embebido"]) [data-gesicomm-tienda="nombre"], .commerce-header:not([data-variante="embebido"]) .cart-button, .commerce-header:not([data-variante="embebido"]) .cart-button strong, .commerce-header:not([data-variante="embebido"]) .menu-toggle) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
/* width: auto — el header se hereda del inicio, pero el CSS de cada vista se
   suma al del inicio. Una ficha guardada con la plantilla vieja trae
   ".brand-mark { width: 36px }" (ahí era un ícono cuadrado): el contenedor
   del logo quedaba en 36px y el logo se montaba sobre el menú, solo en esa
   vista. */
:where(.commerce-header .brand, .commerce-header .brand-mark) {
  width: auto !important;
  gap: clamp(10px, 1vw, 14px) !important;
  height: 76px !important;
  min-height: 76px !important;
  overflow: visible !important;
}
:where(.commerce-header.logo-centrado .brand, .commerce-header.logo-centrado .brand-mark) {
  flex-direction: column !important;
  justify-content: center !important;
  gap: 4px !important;
  text-align: center !important;
}
/* El tamaño controla el alto; el ancho conserva la proporción del archivo.
   Un logo horizontal no debe reducirse a un ícono cuadrado. */
.commerce-header img.brand-logo,
.commerce-header img[data-gesicomm-tienda="logo"] {
  width: auto !important;
  height: var(--gc-logo-tamano, 76px) !important;
  max-width: min(calc(var(--gc-logo-tamano, 76px) * 3), 24vw) !important;
  max-height: none !important;
  object-fit: contain !important;
  transform: rotate(var(--gc-logo-rotacion, 0deg)) !important;
  transform-origin: center !important;
  will-change: transform !important;
}
:where(.commerce-header [data-gesicomm-tienda="nombre"]) {
  margin-left: clamp(18px, 1.4vw, 24px) !important;
  font-size: 20px !important;
  font-weight: 900 !important;
  line-height: 1 !important;
}
:where(.commerce-header.logo-centrado [data-gesicomm-tienda="nombre"]) {
  margin-left: 0 !important;
}
:where(.commerce-header:not([data-variante="embebido"]) .nav-links, .commerce-header:not([data-variante="embebido"]) .nav-links a, .commerce-header:not([data-variante="embebido"]) .main-nav a, .commerce-header:not([data-variante="embebido"]) .header-nav a) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.commerce-header .nav-links, .commerce-header .main-nav, .commerce-header .header-nav) {
  gap: clamp(24px, 2vw, 34px) !important;
}
:where(.commerce-header .nav-links a, .commerce-header .main-nav a, .commerce-header .header-nav a) {
  font-size: clamp(13px, .82vw, 15px) !important;
  font-weight: 900 !important;
  line-height: 1.12 !important;
  letter-spacing: 0 !important;
}
:where(.commerce-header:not([data-variante="embebido"]) .nav-links a:hover, .commerce-header:not([data-variante="embebido"]) .nav-links a.active, .commerce-header:not([data-variante="embebido"]) .nav-links a[aria-current="page"], .commerce-header:not([data-variante="embebido"]) .main-nav a:hover, .commerce-header:not([data-variante="embebido"]) .main-nav a.active, .commerce-header:not([data-variante="embebido"]) .main-nav a[aria-current="page"], .commerce-header:not([data-variante="embebido"]) .header-nav a:hover, .commerce-header:not([data-variante="embebido"]) .header-nav a.active, .commerce-header:not([data-variante="embebido"]) .header-nav a[aria-current="page"]) {
  color: var(--tienda-destacado, var(--gc-secundario, var(--tienda-secundario, #93c5fd))) !important;
  border-color: currentColor !important;
  text-decoration-color: currentColor !important;
  border-bottom-width: 3px !important;
}
.commerce-header:not([data-variante="embebido"]) .nav-links,
.commerce-header:not([data-variante="embebido"]) .nav-links a,
.commerce-header:not([data-variante="embebido"]) .main-nav a,
.commerce-header:not([data-variante="embebido"]) .header-nav a {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
.commerce-header:not([data-variante="embebido"]) .nav-links a:hover,
.commerce-header:not([data-variante="embebido"]) .nav-links a.active,
.commerce-header:not([data-variante="embebido"]) .nav-links a[aria-current="page"],
.commerce-header:not([data-variante="embebido"]) .main-nav a:hover,
.commerce-header:not([data-variante="embebido"]) .main-nav a.active,
.commerce-header:not([data-variante="embebido"]) .main-nav a[aria-current="page"],
.commerce-header:not([data-variante="embebido"]) .header-nav a:hover,
.commerce-header:not([data-variante="embebido"]) .header-nav a.active,
.commerce-header:not([data-variante="embebido"]) .header-nav a[aria-current="page"] {
  color: var(--tienda-destacado, var(--gc-secundario, var(--tienda-secundario, #93c5fd))) !important;
  border-color: currentColor !important;
  text-decoration-color: currentColor !important;
}
.commerce-header[data-variante="embebido"] .nav-links,
.commerce-header[data-variante="embebido"] .nav-links a,
.commerce-header[data-variante="embebido"] .main-nav a,
.commerce-header[data-variante="embebido"] .header-nav a {
  color: #fff !important;
}
.commerce-header[data-variante="embebido"] .nav-links a:hover,
.commerce-header[data-variante="embebido"] .nav-links a.active,
.commerce-header[data-variante="embebido"] .nav-links a[aria-current="page"] {
  color: #fff !important;
  border-color: currentColor !important;
  text-decoration-color: currentColor !important;
}
:where(.commerce-header:not([data-variante="embebido"]) .cart-button svg, .commerce-header:not([data-variante="embebido"]) .cart-button i) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.commerce-header[data-variante="embebido"] .cart-button svg, .commerce-header[data-variante="embebido"] .cart-button i) {
  color: #fff !important;
}
body > :where(header, main, footer, section, article, aside, nav, div):not(.container) {
  min-width: 100% !important;
}

/* El panel "Secciones" (ver plantillaInicioEditor.js) oculta una sección
   poniéndole el atributo hidden en vez de borrarla, para poder restaurarla
   después. El HTML5 [hidden] ya trae display:none por defecto, pero una
   regla de layout del propio comercio (display:grid/flex en esa misma
   sección) le gana por venir de un <style> de autor posterior — este
   !important se aplica último (SYSTEM_CSS va al final) y gana siempre. */
main > section[hidden] {
  display: none !important;
}
/* Bloque de la ficha apagado con "Mostrar" en Vista producto (runtime,
   aplicarVisibilidadFicha). */
[data-gesicomm-ficha-oculto] {
  display: none !important;
}

/* Valores por defecto sin especificidad: las miniaturas de una ficha deben
   conservar las dimensiones de su diseño, también en landings ya guardadas. */
:where(img[data-gesicomm-bind="imagen"]) {
  display: block;
  width: 100%;
  height: auto;
}
/* Las fotos reales del catálogo no son banners decorativos: si el CSS de IA
   las fuerza a cover se cortan botellas, pulseras, cajas y combos. */
img[data-gesicomm-bind="imagen"]:not(:where([data-gesicomm-lista="banners_inicio"] *, .hero-banner *, .promo-banner *)),
[data-gesicomm-lista] img[data-gesicomm-bind="imagen"]:not(:where([data-gesicomm-lista="banners_inicio"] *, .hero-banner *, .promo-banner *)) {
  max-width: 100% !important;
  object-fit: contain !important;
  object-position: center !important;
  background: #fff !important;
}
/* Un banner usa el area completa; su CSS puede elegir otro ajuste o fondo. */
:where([data-gesicomm-lista="banners_inicio"], .hero-banner, .promo-banner) img[data-gesicomm-bind="imagen"] {
  object-fit: cover;
  background: transparent;
}
/* En Inicio, el banner configurado ocupa todo el area y su copy sale del panel
   de venta. Tambien neutraliza bases viejas guardadas con fondo azul fijo. */
main[data-gesicomm-base="catalogo"] :where(.hero-shell) {
  background: transparent !important;
}
main[data-gesicomm-base="catalogo"] :where(.hero:has([data-gesicomm-lista="banners_inicio"]:empty), .hero-shell:has([data-gesicomm-lista="banners_inicio"]:empty)) {
  display: none !important;
}
main[data-gesicomm-base="catalogo"] :where([data-gesicomm-lista="banners_inicio"] .hero-banner) {
  background: transparent !important;
  color: #fff !important;
}
main[data-gesicomm-base="catalogo"] :where([data-gesicomm-lista="banners_inicio"] .hero-banner::after, [data-gesicomm-lista="banners_inicio"] .hero-banner.is-media-only::before) {
  display: none !important;
  content: none !important;
  background: none !important;
}
main[data-gesicomm-base="catalogo"] :where([data-gesicomm-lista="banners_inicio"] .hero-text) {
  position: relative;
  z-index: 2;
}
main[data-gesicomm-base="catalogo"] :where([data-gesicomm-lista="banners_inicio"] .hero-banner > img, [data-gesicomm-lista="banners_inicio"] .hero-banner > video) {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
  background: transparent !important;
}
/* El contenido del combo comparte espacio con la foto, no con una imagen
   del ancho de toda la tarjeta. Mantiene legibles nombres y precios largos. */
:where(.incluye-card) { min-width: 0; }
:where(.incluye-card > img, .trae-lista img) { flex-shrink: 0; }
:where(.incluye-card > div) { flex: 1; min-width: 0; overflow-wrap: anywhere; }
:where(.description-body) { line-height: 1.7; overflow-wrap: anywhere; }
[data-gesicomm-lista],
[data-gesicomm-generado] {
  overflow-anchor: none;
}
.gc-catalog-controls { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 22px; }
/* Paginación y selector "Mostrar 25/50/75/100" que agrega el runtime
   (prepararTamanoPagina) en catálogo y categoría. */
:where(.gc-pages) { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 10px; margin-top: 22px; }
:where(.gc-pages button, .gc-page-size select) {
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid var(--tienda-linea, var(--line, #d7e6ef));
  border-radius: 8px;
  background-color: var(--gc-superficie, var(--tienda-superficie, #fff));
  color: var(--gc-texto, var(--tienda-texto, #10202f));
  font: inherit;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}
:where(.gc-pages button:disabled, .gc-page-size select:disabled) { opacity: .45; cursor: not-allowed; }
:where(.gc-page-size) { display: inline-flex; align-items: center; margin: 0; }
.gc-catalog-controls > :where(input, select) {
  flex: 1 1 210px; min-width: min(210px, 100%); max-width: 100%; min-height: 44px; padding: 10px 12px;
  color: inherit; background: var(--gc-superficie); border: 1px solid color-mix(in srgb, currentColor 25%, transparent); border-radius: 12px;
}
.gc-catalog-controls > [data-gesicomm-buscar] { flex-basis: 100%; }
:where(.lv-shell:has(.lv-shop-page), .lv-shop-page) {
  background: var(--gc-fondo, var(--tienda-fondo, #ffffff)) !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.lv-shop-page) {
  --shop-text: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  --shop-muted: var(--gc-texto-suave, var(--tienda-texto-suave, #506172)) !important;
  --shop-soft: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 8%, var(--gc-fondo, var(--tienda-fondo, #ffffff))) !important;
  --shop-surface: var(--gc-superficie, var(--tienda-superficie, #ffffff)) !important;
  --shop-line: var(--tienda-linea, var(--line, #d7e6ef)) !important;
  --shop-accent: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
}
:where(.lv-shop-page .lv-kicker) {
  color: var(--tienda-destacado, var(--gc-primario, #075da0)) !important;
}
:where(.lv-shop-page .lv-title, .lv-shop-page .lv-shop-title, .lv-shop-page .lv-filters h2, .lv-shop-page .lv-filter-head, .lv-shop-page .lv-check, .lv-shop-page .lv-shop-price, .lv-shop-page .lv-clear, .lv-shop-page .lv-results-meta a) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.lv-shop-page .lv-copy, .lv-shop-page .lv-shop-breadcrumb, .lv-shop-page .lv-filter-field, .lv-shop-page .lv-results-meta, .lv-shop-page .lv-shop-category, .lv-shop-page .lv-shop-description, .lv-shop-page .lv-shop-old, .lv-shop-page .lv-stock-note) {
  color: var(--gc-texto-suave, var(--tienda-texto-suave, #506172)) !important;
}
:where(.lv-shop-page .lv-filters, .lv-shop-page .lv-shop-media, .lv-shop-page .lv-empty, .lv-shop-page .lv-filter-field input, .lv-shop-page .lv-filter-field select, .lv-shop-page .lv-search input, .lv-shop-page .lv-sort select, .lv-shop-page .gc-select-ui-button, .lv-shop-page .gc-select-ui-menu, .lv-shop-page .lv-quick-filters a, .lv-shop-page .lv-quick-filters button, .lv-shop-page .lv-pages button) {
  background: var(--gc-superficie, var(--tienda-superficie, #ffffff)) !important;
  border-color: var(--tienda-linea, var(--line, #d7e6ef)) !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.lv-shop-page .lv-shop-card) {
  background: transparent !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
:where(.lv-shop-page .gc-select-ui-option) {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  background: transparent !important;
}
:where(.lv-shop-page .gc-select-ui-option:hover, .lv-shop-page .gc-select-ui-option[aria-selected="true"], .lv-shop-page .lv-quick-filters a:hover, .lv-shop-page .lv-quick-filters button:hover, .lv-shop-page .lv-quick-filters .is-active) {
  color: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
  background: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 12%, var(--gc-superficie, #ffffff)) !important;
  border-color: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
}
:where(.lv-shop-page .lv-primary, .lv-shop-card .lv-primary) {
  color: var(--gc-texto-sobre-primario, var(--tienda-texto-sobre-primario, #fff)) !important;
  background: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
}
:where(.gc-product-shipping) { margin: 8px 0 0; font-size: .8rem; font-weight: 500; color: inherit; opacity: .85; }
.gc-card-media-badges {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: calc(100% - 20px);
  pointer-events: none;
}
.gc-card-media-badges span {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 5px 9px;
  color: var(--gc-texto-sobre-primario, #fff);
  background: var(--gc-primario, var(--tienda-primario, #075da0));
  border-radius: 999px;
  box-shadow: 0 8px 18px rgba(8, 41, 71, .16);
  font: 900 11px/1 system-ui, sans-serif;
  text-transform: uppercase;
}
.gc-commercial-badges { display:flex; flex-wrap:wrap; gap:6px; padding:12px 14px; position:relative; z-index:1; }
.gc-commercial-badges span { background:var(--gc-primario,#155e63); color:white; border-radius:999px; padding:6px 10px; font:700 12px/1.3 system-ui,sans-serif; }
.gc-commercial-badges span + span { background:transparent; color:inherit; border:1px solid currentColor; }
.gc-commercial-copy { margin:8px 0 14px; font:400 14px/1.6 system-ui,sans-serif; color:inherit; opacity:.85; }
.gc-commercial-saving { margin:12px 0 0; font:700 14px/1.5 system-ui,sans-serif; color:inherit; }
.gc-commercial-details { display:inline-flex; margin:14px 0 0; padding:0; border:0; background:transparent; color:inherit; font:700 14px/1.5 system-ui,sans-serif; cursor:pointer; }
.gc-card-countdown {
  display: grid;
  gap: 5px;
  margin: 10px 0 12px;
  padding: 10px 12px;
  color: #fff;
  background: linear-gradient(135deg, #b80f45, #f15d3d);
  border-radius: 14px;
  box-shadow: 0 12px 26px rgba(184, 15, 69, .22);
}
.gc-card-countdown strong {
  font: 900 13px/1.2 system-ui, sans-serif;
}
.gc-card-countdown span {
  font: 650 11px/1.35 system-ui, sans-serif;
  opacity: .9;
}
.gc-card-countdown em {
  width: fit-content;
  padding: 5px 8px;
  color: #7a092b;
  background: #fff;
  border-radius: 999px;
  font: 900 12px/1 system-ui, sans-serif;
  font-style: normal;
  letter-spacing: .02em;
}
/* Oferta flash: cabecera compacta, tarjetas verticales y navegación discreta.
   Se aplica también al HTML y CSS de páginas ya guardadas. */
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] {
  --flash-card: var(--gc-superficie, var(--tienda-superficie, #fff));
  --flash-ink: var(--gc-texto, var(--tienda-texto, #10202f));
  --flash-muted: var(--gc-texto-suave, var(--tienda-texto-suave, #65717d));
  --flash-line: color-mix(in srgb, var(--flash-ink) 10%, transparent);
  --flash-soft: color-mix(in srgb, var(--gc-primario, #00b844) 5%, var(--flash-card));
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-card {
  display: grid;
  box-sizing: border-box;
  width: min(100%, max(360px, calc(var(--gc-flash-tarjetas, 6) * clamp(232px, 20vw, 280px) + (var(--gc-flash-tarjetas, 6) - 1) * 16px + 50px)));
  min-width: 0;
  max-width: 100%;
  margin-inline: auto;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto auto auto;
  grid-template-areas: "summary" "products" "see";
  gap: 20px;
  padding: 24px;
  color: var(--flash-ink);
  background: var(--flash-soft);
  border: 1px solid var(--flash-line);
  border-radius: 20px;
  box-shadow: none;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-summary {
  grid-area: summary;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 6px 24px;
  align-items: center;
  min-width: 0;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-summary h2 {
  grid-column: 1;
  margin: 0;
  color: var(--flash-ink);
  font-size: clamp(20px, 1.7vw, 26px);
  font-weight: 750;
  line-height: 1.2;
  letter-spacing: -.035em;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-summary h2 > span[aria-hidden] { display: none; }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-summary p {
  grid-column: 1;
  margin: 0;
  color: var(--flash-muted);
  font-size: 13px;
  line-height: 1.5;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .countdown {
  grid-column: 2;
  grid-row: 1 / span 2;
  display: flex;
  align-items: center;
  gap: 5px;
  width: auto;
  margin: 0;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .countdown-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: auto;
  height: auto;
  min-width: 46px;
  padding: 7px 9px;
  color: var(--flash-ink);
  background: var(--flash-card);
  border: 1px solid var(--flash-line);
  border-radius: 9px;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .countdown-box b {
  font-size: 21px;
  font-weight: 750;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.03em;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .countdown-box small {
  margin-top: 5px;
  color: var(--flash-muted);
  font-size: 8px;
  font-weight: 650;
  line-height: 1;
  letter-spacing: .07em;
  text-transform: uppercase;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .countdown-separator {
  align-self: center;
  margin: -10px 0 0;
  color: var(--flash-muted);
  font-size: 15px;
}
[data-gesicomm-flash-controles] {
  grid-column: 3;
  grid-row: 1 / span 2;
  display: flex;
  gap: 8px;
  margin: 0;
  color: var(--flash-ink);
}
[data-gesicomm-flash-controles][hidden] { display: none !important; }
[data-gesicomm-flash-controles] button {
  display: grid;
  place-items: center;
  width: 34px; height: 34px;
  padding: 0;
  border: 1px solid var(--flash-line);
  border-radius: 50%;
  color: inherit;
  background: var(--flash-card);
  font: 400 24px/1 system-ui, sans-serif;
  cursor: pointer;
  transition: background .18s ease, box-shadow .18s ease;
}
[data-gesicomm-flash-controles] button:hover { background: var(--flash-soft); box-shadow: 0 2px 8px #00000008; }
[data-gesicomm-bloque="ofertas_urgencia"] [data-gesicomm-flash-carrusel] {
  grid-area: products;
  display: flex !important;
  flex-wrap: nowrap !important;
  gap: 16px !important;
  width: 100%; min-width: 0; max-width: 100%;
  overflow-x: auto !important;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
  align-items: stretch;
  padding: 2px 0 6px;
}
[data-gesicomm-flash-carrusel]::-webkit-scrollbar { display: none; width: 0; height: 0; }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-product {
  position: relative;
  display: flex !important;
  flex-direction: column;
  flex: 0 0 clamp(232px, 20vw, 280px) !important;
  scroll-snap-align: start;
  gap: 0;
  min-width: 0 !important;
  max-width: 100%;
  padding: 0;
  overflow: hidden;
  color: var(--flash-ink);
  background: var(--flash-card);
  border: 1px solid var(--flash-line);
  border-radius: 14px;
  box-shadow: 0 2px 4px #00000003;
  transition: border-color .18s ease, box-shadow .18s ease;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-product:hover {
  border-color: color-mix(in srgb, var(--gc-primario, #00b844) 35%, var(--flash-line));
  box-shadow: 0 5px 18px #00000008;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-image {
  display: grid;
  place-items: center;
  flex: none;
  width: 100%;
  height: 174px;
  position: relative;
  padding: 22px;
  background: #fff;
  border: 0;
  border-radius: 0;
  box-sizing: border-box;
  overflow: hidden;
  cursor: pointer;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] [data-gesicomm-flash-carrusel] .limited-offer-product .limited-offer-image img[data-gesicomm-bind] {
  display: block;
  position: absolute;
  inset: 18px;
  width: calc(100% - 36px) !important;
  height: calc(100% - 36px) !important;
  max-height: calc(100% - 36px) !important;
  object-fit: contain !important;
  transition: transform .25s ease;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-product:hover .limited-offer-image img { transform: scale(1.035); }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
  padding: 16px;
  border-top: 1px solid var(--flash-line);
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-copy h3 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  height: 38px;
  margin: 0;
  color: var(--flash-ink);
  font-size: 14px;
  font-weight: 650;
  line-height: 19px;
  letter-spacing: -.015em;
  cursor: pointer;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] :is(.gc-commercial-copy, .gc-card-countdown, .gc-commercial-details, .gc-product-shipping) { display: none !important; }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .gc-commercial-badges {
  position: absolute;
  inset: 10px auto auto 10px;
  z-index: 2;
  max-width: calc(100% - 20px);
  pointer-events: none;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] :is(.limited-offer-badge, .gc-commercial-badges span) {
  padding: 4px 7px;
  border: 0;
  border-radius: 6px;
  color: var(--gc-texto-sobre-primario, #fff);
  background: var(--gc-primario, #00b844);
  font-size: 10px;
  font-weight: 750;
  line-height: 1.2;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-prices {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: flex-start;
  gap: 3px 8px;
  padding: 0;
  margin: 0;
  min-height: 25px;
  background: transparent;
  border: 0;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-prices span {
  color: var(--flash-ink);
  font-size: 21px;
  font-weight: 750;
  line-height: 1.2;
  letter-spacing: -.035em;
  font-variant-numeric: tabular-nums;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-prices s { color: var(--flash-muted); font-size: 11px; font-weight: 400; }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-prices s:empty { display: none; }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .gc-commercial-saving {
  width: fit-content;
  margin: -3px 0 2px;
  padding: 0;
  color: var(--flash-muted);
  background: transparent;
  border: 0;
  border-radius: 0;
  font: 500 11px/1.4 system-ui, sans-serif;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .button-primary {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%; max-width: none;
  min-height: 39px;
  margin-top: auto;
  padding: 9px 8px;
  border: 0;
  border-radius: 8px;
  color: var(--gc-texto-sobre-primario, #fff);
  background: var(--gc-primario, #00b844);
  box-shadow: none;
  font-size: 11px;
  font-weight: 650;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .button-primary:hover { filter: brightness(.96); }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-see-all {
  grid-area: see;
  justify-self: end;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  margin: -6px 0 0;
  padding: 0;
  color: var(--flash-ink);
  background: transparent;
  border: 0;
  border-radius: 0;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-see-all:hover { text-decoration: underline; }
section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] :is(button, a):focus-visible {
  outline: 2px solid var(--gc-primario, #00b844);
  outline-offset: 3px;
}
section.limited-offer[data-gesicomm-flash-compacto] .limited-offer-summary {
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 6px 12px;
}
section.limited-offer[data-gesicomm-flash-compacto] .limited-offer-summary h2,
section.limited-offer[data-gesicomm-flash-compacto] .limited-offer-summary p { grid-column: 1 / -1; }
section.limited-offer[data-gesicomm-flash-compacto] .countdown { grid-column: 1; grid-row: 3; margin-top: 8px; }
section.limited-offer[data-gesicomm-flash-compacto] [data-gesicomm-flash-controles] { grid-column: 2; grid-row: 3; align-self: end; }

@media (max-width: 820px) {
  section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-summary { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; }
  section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-summary h2,
  section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-summary p { grid-column: 1 / -1; }
  section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .countdown { grid-column: 1; grid-row: 3; margin-top: 8px; }
  [data-gesicomm-flash-controles] { grid-column: 2; grid-row: 3; align-self: end; padding-bottom: 7px; }
}
@media (max-width: 480px) {
  section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-card { padding: 18px 14px; gap: 16px; border-radius: 16px; }
  section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-product { flex-basis: 83% !important; }
  section.limited-offer[data-gesicomm-bloque="ofertas_urgencia"] .limited-offer-image { height: 160px; }
}
@media (prefers-reduced-motion: reduce) {
  [data-gesicomm-flash-carrusel] *, [data-gesicomm-flash-controles] button { transition: none !important; }
}
[data-gesicomm-lista]:not([data-gesicomm-lista="banners_inicio"]) :where(.card__media, .product-image, .product-media, .product__media, .catalog-card__media, .combo__media, .pack__media, .media, .thumb, .image) {
  overflow: hidden !important;
  background: #fff !important;
}
[data-gesicomm-lista]:not([data-gesicomm-lista="banners_inicio"]) :where(.card__media, .product-image, .product-media, .product__media, .catalog-card__media, .combo__media, .pack__media, .media, .thumb, .image) img[data-gesicomm-bind="imagen"] {
  height: 100% !important;
}
/* El carrusel cambia entre fotos horizontales y verticales. La foto queda
   dentro de su área y nunca invade el nombre, los incluidos o el precio. */
[data-gesicomm-lista] .product-card > .product-image {
  flex-shrink: 0;
  min-width: 0;
  min-height: 0;
  isolation: isolate;
}
[data-gesicomm-lista] .product-image img[data-gesicomm-bind="imagen"] {
  min-width: 0;
  min-height: 0;
  max-height: 100% !important;
  mix-blend-mode: normal !important;
}
:where([data-gesicomm-lista] .product-card) {
  display: flex !important;
  flex-direction: column !important;
  overflow: hidden !important;
  background: var(--gc-superficie, var(--tienda-superficie, #ffffff)) !important;
  border-color: var(--tienda-linea, var(--line, #d7e6ef)) !important;
  border-radius: 12px !important;
  box-shadow: 0 14px 34px color-mix(in srgb, var(--gc-fondo, #0f172a) 52%, transparent) !important;
  transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease !important;
}
:where([data-gesicomm-lista] .product-card:hover) {
  transform: translateY(-3px);
  border-color: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 42%, var(--tienda-linea, var(--line, #d7e6ef))) !important;
  box-shadow: 0 24px 56px color-mix(in srgb, var(--gc-fondo, #0f172a) 56%, transparent) !important;
}
/* Sin stock se comunica con el texto de disponibilidad. Atenuar la tarjeta
   completa también lava fotos, precios y promociones de las bases guardadas. */
[data-gesicomm-lista] .product-card[data-agotado] {
  opacity: 1 !important;
}
:where([data-gesicomm-lista] .product-card > .product-image) {
  position: relative !important;
  display: grid !important;
  place-items: center !important;
  min-height: 190px !important;
  background: color-mix(in srgb, var(--gc-texto, var(--tienda-texto, #10202f)) 4%, var(--gc-superficie, #ffffff)) !important;
  border-bottom: 1px solid color-mix(in srgb, var(--tienda-linea, var(--line, #d7e6ef)) 72%, transparent) !important;
}
[data-gesicomm-lista] .product-card > .product-content {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 16px !important;
  overflow-wrap: anywhere;
  position: relative;
  isolation: isolate;
  background: var(--gc-superficie, var(--tienda-superficie, #ffffff));
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
[data-gesicomm-lista] .product-card > .product-content h3 {
  min-height: 2.55em;
  margin: 0 !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  font-size: clamp(15px, 1.2vw, 17px);
  line-height: 1.28;
  font-weight: 850;
}
:where([data-gesicomm-lista] .product-card .product-category, [data-gesicomm-lista] .product-card .product-description, [data-gesicomm-lista] .product-card .gc-commercial-copy) {
  margin: 0 !important;
  color: var(--gc-texto-suave, var(--tienda-texto-suave, #506172)) !important;
  line-height: 1.45;
  font-weight: 500 !important;
}
:where([data-gesicomm-lista] .product-card .product-description, [data-gesicomm-lista] .product-card .gc-commercial-copy) {
  display: -webkit-box;
  min-height: 2.8em;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: 13px !important;
}
:where([data-gesicomm-lista] .product-card .gc-product-availability) {
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  margin: 0 !important;
  color: #0f9f6e !important;
  font-size: 12px !important;
  font-weight: 850 !important;
}
:where([data-gesicomm-lista] .product-card .gc-product-availability)::before {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: currentColor;
  content: "";
}
[data-gesicomm-lista] .product-card .product-footer {
  flex-wrap: wrap;
}
[data-gesicomm-lista] .product-card .product-footer > * {
  min-width: 0;
  max-width: 100%;
}
/* Tarjetas de producto en Inicio/Ficha: el precio y la CTA siguen Mi Tienda,
   pero sin bandas duras que rompan la superficie de la card. */
:where([data-gesicomm-lista] .product-card .product-footer) {
  display: grid !important;
  grid-template-columns: minmax(0, 1fr) !important;
  align-items: end !important;
  margin-top: auto !important;
  padding: 0 !important;
  gap: 11px !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  background: transparent !important;
}
:where([data-gesicomm-lista] .product-card .product-prices) {
  display: flex !important;
  order: 1 !important;
  width: 100% !important;
  flex-direction: row !important;
  flex-wrap: wrap !important;
  align-items: baseline !important;
  gap: 8px !important;
  margin: 0 !important;
}
:where([data-gesicomm-lista] .product-card .product-footer .price) {
  display: inline-flex !important;
  width: fit-content !important;
  max-width: 100% !important;
  min-height: 0 !important;
  align-items: center !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  background: transparent !important;
  font-size: clamp(19px, 1.55vw, 25px) !important;
  line-height: 1 !important;
  font-weight: 900 !important;
}
[data-gesicomm-base="producto"] .pdp-prices .price-old {
  font-size: clamp(22px, 2vw, 28px);
  font-weight: 700;
  line-height: 1.2;
  text-decoration-thickness: 2px;
}
:where([data-gesicomm-lista] .product-card .product-footer .price-old) {
  color: var(--gc-texto-suave, var(--tienda-texto-suave, #506172)) !important;
  font-size: 12px !important;
  order: -1 !important;
  flex-basis: 100% !important;
}
:where([data-gesicomm-lista] .product-card .product-footer .gc-commercial-saving) {
  order: 2 !important;
  flex: 1 0 100% !important;
  margin: -4px 0 0 !important;
  color: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
  font-size: 12px !important;
  font-weight: 900 !important;
  line-height: 1.25 !important;
}
:where([data-gesicomm-lista] .product-card .product-footer .button-primary, [data-gesicomm-lista] .product-card .product-footer [data-gesicomm-comprar]) {
  display: flex !important;
  order: 3 !important;
  width: 100% !important;
  min-height: 42px !important;
  max-height: none !important;
  align-items: center !important;
  justify-content: center !important;
  border-radius: 10px !important;
  color: var(--gc-texto-sobre-primario, var(--tienda-texto-sobre-primario, #fff)) !important;
  background: linear-gradient(135deg, color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 82%, #0b2447), var(--gc-primario, var(--tienda-primario, #075da0))) !important;
  border-color: var(--gc-primario, var(--tienda-primario, #075da0)) !important;
  opacity: 1 !important;
  visibility: visible !important;
  font-size: 13px !important;
  font-weight: 950 !important;
  box-shadow: 0 10px 24px color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 22%, transparent) !important;
  transition: transform .18s ease, background .18s ease, box-shadow .18s ease !important;
}
:where([data-gesicomm-lista] .product-card .product-footer .button-primary:hover) {
  color: var(--gc-texto-sobre-primario, var(--tienda-texto-sobre-primario, #fff)) !important;
  background: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 84%, #ffffff) !important;
  border-color: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 84%, #ffffff) !important;
  box-shadow: 0 14px 30px color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #075da0)) 28%, transparent) !important;
  transform: translateY(-1px);
}
/* Un solo combo relacionado aprovecha el ancho de la ficha. Con varios
   combos se conserva la grilla; en celular sigue la tarjeta vertical. */
@media (min-width: 701px) {
  .product-grid[data-gesicomm-lista="combos_producto"]:has(> .product-card:only-of-type) {
    grid-template-columns: minmax(0, 1fr);
  }
  .product-grid[data-gesicomm-lista="combos_producto"] > .product-card:only-of-type {
    display: grid;
    grid-template-columns: minmax(240px, .8fr) minmax(0, 1.2fr);
  }
  .product-grid[data-gesicomm-lista="combos_producto"] > .product-card:only-of-type > .product-image {
    height: 260px;
  }
}
/* Las redes las crea el runtime (pintarRedes) DESPUÉS de que el modelo
   escribió su CSS, así que nunca tienen estilo propio y salían como el link
   azul subrayado del navegador, en medio de un pie prolijo. Esto es solo un
   piso digno: va con :where() para tener especificidad cero, así cualquier
   regla que la IA escriba para .gc-red le gana sin pelear. */
:where(.gc-red) {
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
  color: inherit;
  text-decoration: none;
  transition: transform .16s ease, border-color .16s ease, background .16s ease, color .16s ease;
}
:where(.gc-red__icon) {
  display: block;
}
:where(.gc-red__label) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
:where(.gc-red:hover) {
  border-color: currentColor;
  transform: translateY(-1px);
  background: color-mix(in srgb, currentColor 10%, transparent);
}
:where(.gc-contact-float) {
  position: fixed;
  right: max(18px, env(safe-area-inset-right));
  /* +78px: deja lugar al botón flotante del carrito (.lp-cart-fab, 58px de
     alto a 28px del borde), que vive fuera del iframe y pisaba este botón
     al compartir la misma esquina. */
  bottom: calc(max(18px, env(safe-area-inset-bottom)) + 78px);
  z-index: 2147483000;
  width: 54px;
  height: 54px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--tienda-primario, #16a34a);
  color: #fff;
  border: 1px solid color-mix(in srgb, #fff 22%, transparent);
  box-shadow: 0 14px 34px rgba(15, 23, 42, .28);
  text-decoration: none;
  transition: transform .16s ease, box-shadow .16s ease, filter .16s ease;
}
@media (max-width: 780px) {
  :where(.gc-contact-float) { right: 18px; width: 54px; height: 54px; bottom: calc(max(18px, env(safe-area-inset-bottom)) + 144px); }
}
:where(.gc-contact-float:hover) {
  transform: translateY(-2px);
  filter: brightness(1.04);
  box-shadow: 0 18px 42px rgba(15, 23, 42, .34);
}
:where(.gc-contact-float__icon) {
  display: block;
}
:where(.gc-contact-float__label) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
:where(.gc-contact-float--whatsapp) {
  background: #fff;
  color: #16a34a !important;
  border-color: color-mix(in srgb, #16a34a 24%, #fff);
}
:where(.gc-contact-float--instagram) { background: #c13584; }
:where(.gc-contact-float--email) { background: #2563eb; }
:where(.gc-contact-float--telefono) { background: #0f766e; }

:where([data-gesicomm-item][data-gesicomm-ver], [data-gesicomm-ver]) {
  cursor: pointer;
}
:where(img[data-gesicomm-carrusel]) {
  transition: transform .22s ease, filter .22s ease;
}
:where([data-gesicomm-carrusel].is-previewing) :where(img[data-gesicomm-carrusel]),
:where([data-gesicomm-item][data-gesicomm-ver]:hover) :where(img[data-gesicomm-carrusel]),
:where([data-gesicomm-item][data-gesicomm-ver]:focus-within) :where(img[data-gesicomm-carrusel]) {
  transform: scale(1.035);
  filter: saturate(1.05);
}

/* Header publico: el buscador solo se abre al tocar la lupa y el acceso
   "Todas las categorias" se retira tambien en landings ya guardadas. */
:where(.commerce-header .category-menu-wrap) {
  display: none !important;
}
:where(.commerce-header .header-actions) {
  align-items: center !important;
}
.commerce-header .header-main {
  position: relative !important;
}
/* El panel se ancla al borde inferior de toda la fila del encabezado. */
.commerce-header .header-actions {
  position: static !important;
}
.commerce-header .search-toggle, .commerce-header .cart-button {
  width: 44px !important;
  min-width: 44px !important;
  height: 44px !important;
  min-height: 44px !important;
  display: inline-grid !important;
  place-items: center !important;
  padding: 0 !important;
}
/* El hamburguesa es mobile-only (ver @media 600px más abajo, donde recibe su
   propio tamaño + el ícono dibujado con ::before) — a diferencia de la lupa
   y el carrito, acá no se fuerza "display" para todos los anchos: si no,
   queda visible (aunque vacío) también en escritorio. */
:where(.commerce-header .menu-toggle) {
  display: none !important;
}
.commerce-header .search-wrap {
  position: static !important;
  display: inline-flex !important;
  flex: 0 0 auto !important;
  min-width: 0 !important;
  align-items: center !important;
}
.commerce-header .search-toggle {
  position: relative !important;
  color: currentColor !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 10px !important;
  font-size: 0 !important;
}
/* Una lupa dibujada localmente también funciona en HTML guardado que depende
   de una fuente de iconos o de un script externo bloqueado por el iframe. */
.commerce-header .search-toggle::before,
.commerce-header .search-box button[type="submit"]::before {
  display: block !important;
  width: 20px !important;
  height: 20px !important;
  background: currentColor !important;
  content: "" !important;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7' fill='none' stroke='black' stroke-width='2'/%3E%3Cpath d='M20 20l-4.5-4.5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7' fill='none' stroke='black' stroke-width='2'/%3E%3Cpath d='M20 20l-4.5-4.5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
}
.commerce-header .search-toggle > *,
.commerce-header .search-box button[type="submit"] > * {
  display: none !important;
}
.commerce-header .search-toggle:hover, .commerce-header .search-toggle[aria-expanded="true"] {
  color: var(--tienda-destacado, var(--gc-primario, currentColor)) !important;
  background: color-mix(in srgb, currentColor 10%, transparent) !important;
}
/* Oculto por defecto sin depender del atributo [hidden] del HTML guardado:
   landings ya publicadas antes de este cambio pueden no tenerlo, y eso
   pintaba el buscador superpuesto al header hasta que corria el JS. */
.commerce-header .search-box,
.commerce-header form.search-box,
.commerce-header .search-wrap:not(.is-open) .search-box,
.commerce-header .search-wrap .search-box[hidden],
.commerce-header #gesicomm-search-panel.search-box {
  display: none !important;
}
.commerce-header .search-wrap.is-open .search-box:not([hidden]),
.commerce-header .search-wrap.is-open form.search-box:not([hidden]),
.commerce-header .search-wrap.is-open #gesicomm-search-panel.search-box:not([hidden]) {
  position: absolute !important;
  top: calc(100% + 10px) !important;
  right: 28px !important;
  left: auto !important;
  bottom: auto !important;
  transform: none !important;
  z-index: 70 !important;
  width: min(360px, calc(100vw - 40px)) !important;
  min-height: 42px !important;
  display: flex !important;
  overflow: hidden !important;
  background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
  border: 1px solid color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #0d6efd)) 42%, var(--tienda-linea, #e4eaf0)) !important;
  border-radius: 10px !important;
  box-shadow: 0 18px 45px color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #082947)) 22%, transparent) !important;
}
.commerce-header .search-box input {
  min-width: 0 !important;
  flex: 1 1 auto !important;
  color: var(--gc-texto, var(--tienda-texto, #071a33)) !important;
  background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
  caret-color: var(--gc-primario, var(--tienda-primario, #0d6efd)) !important;
}
.commerce-header .search-box input::placeholder {
  color: var(--gc-texto-suave, var(--tienda-texto-suave, #64748b)) !important;
}
.commerce-header .search-box button {
  flex: 0 0 50px !important;
  color: var(--gc-texto-sobre-primario, var(--tienda-texto-sobre-primario, #fff)) !important;
  background: var(--gc-primario, var(--tienda-primario, #0d6efd)) !important;
}
.commerce-header .search-box button[type="submit"] {
  display: grid !important;
  place-items: center !important;
  font-size: 0 !important;
}
.commerce-header .search-box [data-gesicomm-search-close] {
  display: none !important;
}
.commerce-header .search-wrap.is-open {
  z-index: 80 !important;
}
.commerce-header [data-gesicomm-search-results] {
  position: absolute !important;
  top: calc(100% + 60px) !important;
  right: 28px !important;
  z-index: 69 !important;
  width: min(360px, calc(100vw - 40px)) !important;
  max-height: min(360px, calc(100vh - 120px)) !important;
  overflow: auto !important;
  padding: 8px !important;
  background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
  border: 1px solid color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #0d6efd)) 28%, var(--tienda-linea, #e4eaf0)) !important;
  border-radius: 12px !important;
  box-shadow: 0 18px 45px color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #082947)) 20%, transparent) !important;
}
.commerce-header [data-gesicomm-search-results][hidden] {
  display: none !important;
}
.commerce-header [data-gesicomm-search-results]:empty {
  display: none !important;
}
.commerce-header .search-result-item {
  display: grid !important;
  grid-template-columns: 46px minmax(0, 1fr) !important;
  align-items: center !important;
  gap: 10px !important;
  width: 100% !important;
  min-height: 58px !important;
  padding: 7px !important;
  border: 0 !important;
  border-radius: 9px !important;
  background: transparent !important;
  color: var(--tienda-primario-texto, var(--gc-texto, #071a33)) !important;
  text-align: left !important;
  cursor: pointer !important;
}
.commerce-header .search-result-item:hover, .commerce-header .search-result-item:focus-visible {
  background: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #0d6efd)) 11%, var(--gc-superficie, #fff)) !important;
  outline: none !important;
}
.commerce-header .search-result-thumb {
  width: 46px !important;
  height: 46px !important;
  border: 1px solid color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #0d6efd)) 24%, var(--tienda-linea, #e4eaf0)) !important;
  border-radius: 8px !important;
  object-fit: cover !important;
  background: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #0d6efd)) 6%, var(--gc-superficie, #fff)) !important;
}
.commerce-header .search-result-name {
  display: block !important;
  overflow: hidden !important;
  color: var(--tienda-primario-texto, var(--gc-texto, #071a33)) !important;
  font-size: 13px !important;
  font-weight: 900 !important;
  line-height: 1.25 !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
.commerce-header .search-result-meta {
  display: block !important;
  margin-top: 3px !important;
  color: var(--tienda-destacado, var(--tienda-primario-texto, var(--gc-texto-suave, #64748b))) !important;
  font-size: 12px !important;
  font-weight: 800 !important;
}
:where(.commerce-header .cart-button) {
  position: relative !important;
  border: 0 !important;
  background: transparent !important;
}
:where(.commerce-header [data-gesicomm-cart-badge]) {
  position: absolute !important;
  top: 4px !important;
  right: 2px !important;
  display: grid !important;
  min-width: 17px !important;
  height: 17px !important;
  padding: 0 5px !important;
  place-items: center !important;
  border-radius: 999px !important;
  color: var(--tienda-texto-sobre-destacado, var(--gc-texto-sobre-primario, #fff)) !important;
  background: var(--tienda-destacado, var(--gc-secundario, var(--gc-primario, #0d6efd))) !important;
  font-size: 10px !important;
  font-weight: 900 !important;
  line-height: 1 !important;
}
:where(.commerce-header [data-gesicomm-cart-badge][hidden]) {
  display: none !important;
}

@media (max-width: 920px) {
  .commerce-header.menu-open::before {
    position: fixed !important;
    inset: 0 !important;
    z-index: 990 !important;
    background: rgba(2, 6, 23, .46) !important;
    content: "" !important;
  }
  .commerce-header .header-nav {
    position: fixed !important;
    left: 0 !important;
    top: 0 !important;
    bottom: 0 !important;
    right: auto !important;
    width: min(84vw, 320px) !important;
    max-width: calc(100vw - 54px) !important;
    max-height: none !important;
    min-height: 100vh !important;
    display: flex !important;
    flex-basis: auto !important;
    order: initial !important;
    flex-direction: column !important;
    align-items: stretch !important;
    justify-content: flex-start !important;
    gap: 0 !important;
    overflow-y: auto !important;
    padding: calc(env(safe-area-inset-top, 0px) + 18px) 18px 22px !important;
    background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
    border: 0 !important;
    border-right: 1px solid var(--tienda-linea, var(--line, #e4eaf0)) !important;
    border-radius: 0 !important;
    box-shadow: 0 24px 60px rgba(8, 41, 71, .24) !important;
    transform: translateX(-105%) !important;
    transition: transform .22s ease !important;
    z-index: 1000 !important;
  }
  .commerce-header .header-nav.is-open {
    transform: translateX(0) !important;
  }
  .commerce-header .header-nav .nav-links,
  .commerce-header .header-nav #nav-links {
    width: 100% !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
    gap: 0 !important;
  }
  .commerce-header .header-nav .nav-links a,
  .commerce-header .header-nav #nav-links a {
    width: 100% !important;
    padding: 14px 12px !important;
    border-bottom: 1px solid var(--tienda-linea, var(--line, #e4eaf0)) !important;
    white-space: normal !important;
  }
  .commerce-header[data-variante="embebido"] .header-nav {
    background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
  }
  .commerce-header[data-variante="embebido"] .header-nav a,
  .commerce-header[data-variante="embebido"] .header-nav .nav-links a,
  .commerce-header[data-variante="embebido"] .header-nav #nav-links a {
    color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  }
}

@media (max-width: 600px) {
  :where(.commerce-header .container) {
    padding-left: 12px !important;
    padding-right: 10px !important;
  }
  :where(.commerce-header .header-main) {
    height: 58px !important;
    min-height: 58px !important;
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) auto !important;
    flex-wrap: nowrap !important;
    align-items: center !important;
    gap: 6px !important;
    padding-top: 0 !important;
    padding-bottom: 0 !important;
  }
  :where(.commerce-header .brand-column) {
    flex: 1 1 auto !important;
    min-width: 0 !important;
    height: 42px !important;
    display: flex !important;
    align-items: flex-start !important;
    justify-content: center !important;
    align-self: center !important;
    padding: 0 !important;
  }
  :where(.commerce-header .brand, .commerce-header .brand-mark) {
    min-width: 0 !important;
    max-width: 100% !important;
    height: 42px !important;
    min-height: 42px !important;
    align-items: center !important;
    gap: 6px !important;
  }
  .commerce-header img.brand-logo,
  .commerce-header img[data-gesicomm-tienda="logo"] {
    width: auto !important;
    height: min(var(--gc-logo-tamano, 76px), 42px) !important;
    max-width: min(calc(var(--gc-logo-tamano, 76px) * 3), 34vw) !important;
  }
  :where(.commerce-header [data-gesicomm-tienda="nombre"]) {
    margin-left: 8px !important;
    font-size: clamp(18px, 5.1vw, 20px) !important;
    line-height: 1 !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    white-space: nowrap !important;
  }
  :where(.commerce-header .header-actions) {
    flex: 0 0 auto !important;
    height: 40px !important;
    display: grid !important;
    grid-auto-flow: column !important;
    grid-auto-columns: 36px !important;
    gap: 2px !important;
    margin-left: auto !important;
    align-items: center !important;
    justify-items: center !important;
    align-self: center !important;
  }
  .commerce-header .search-wrap {
    position: relative !important;
    width: 36px !important;
    height: 40px !important;
    display: grid !important;
    place-items: center !important;
    align-self: center !important;
  }
  .commerce-header .search-toggle, .commerce-header .cart-button, .commerce-header .menu-toggle {
    flex: 0 0 36px !important;
    align-self: center !important;
    display: grid !important;
    place-items: center !important;
    justify-content: center !important;
    position: relative !important;
    width: 36px !important;
    min-width: 36px !important;
    height: 40px !important;
    min-height: 40px !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    vertical-align: middle !important;
    line-height: 1 !important;
    overflow: visible !important;
    -webkit-appearance: none !important;
    appearance: none !important;
  }
  .commerce-header .search-toggle {
    font-size: 0 !important;
  }
  .commerce-header .search-toggle::before {
    display: block !important;
    position: absolute !important;
    left: 50% !important;
    top: 50% !important;
    transform: translate(-50%, -50%) !important;
    width: 18px !important;
    height: 18px !important;
    background: currentColor !important;
    content: "" !important;
    -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7' fill='none' stroke='black' stroke-width='2'/%3E%3Cpath d='M20 20l-4.5-4.5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7' fill='none' stroke='black' stroke-width='2'/%3E%3Cpath d='M20 20l-4.5-4.5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
  }
  :where(.commerce-header .cart-button) {
    gap: 0 !important;
    font-size: 0 !important;
  }
  :where(.commerce-header .cart-button > span[aria-hidden="true"]) {
    display: none !important;
  }
  :where(.commerce-header .cart-button)::before {
    display: block !important;
    position: absolute !important;
    left: 50% !important;
    top: 50% !important;
    transform: translate(-50%, -50%) !important;
    width: 20px !important;
    height: 20px !important;
    background: currentColor !important;
    content: "" !important;
    -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 6h15l-1.5 8.5H8L6 3H3' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='9' cy='20' r='1.7'/%3E%3Ccircle cx='18' cy='20' r='1.7'/%3E%3C/svg%3E") center / contain no-repeat !important;
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 6h15l-1.5 8.5H8L6 3H3' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='9' cy='20' r='1.7'/%3E%3Ccircle cx='18' cy='20' r='1.7'/%3E%3C/svg%3E") center / contain no-repeat !important;
  }
  :where(.commerce-header .cart-button strong) {
    display: none !important;
  }
  :where(.commerce-header .menu-toggle) {
    width: 36px !important;
    min-width: 36px !important;
    height: 40px !important;
    min-height: 40px !important;
    display: inline-grid !important;
    place-items: center !important;
    padding: 0 !important;
    background: transparent !important;
    border: 0 !important;
    border-radius: 10px !important;
    color: currentColor !important;
    font-size: 0 !important;
    line-height: 1 !important;
  }
  :where(.commerce-header .menu-toggle)::before {
    display: block !important;
    position: absolute !important;
    left: 50% !important;
    top: 50% !important;
    transform: translate(-50%, -50%) !important;
    width: 20px !important;
    height: 20px !important;
    background: currentColor !important;
    box-shadow: none !important;
    content: "" !important;
    -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 7h16M4 12h16M4 17h16' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 7h16M4 12h16M4 17h16' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
  }
  :where(.commerce-header .menu-toggle[aria-expanded="true"])::before {
    width: 20px !important;
    height: 20px !important;
    background: linear-gradient(45deg, transparent calc(50% - 1px), currentColor 0 calc(50% + 1px), transparent 0), linear-gradient(-45deg, transparent calc(50% - 1px), currentColor 0 calc(50% + 1px), transparent 0) !important;
    box-shadow: none !important;
    -webkit-mask: none !important;
    mask: none !important;
  }
  :where(.commerce-header.menu-open)::before {
    position: fixed !important;
    inset: 0 !important;
    z-index: 990 !important;
    background: rgba(2, 6, 23, .46) !important;
    content: "" !important;
  }
  :where(.commerce-header .header-nav) {
    position: fixed !important;
    left: 0 !important;
    top: 0 !important;
    bottom: 0 !important;
    right: auto !important;
    width: min(86vw, 340px) !important;
    max-height: none !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
    gap: 0 !important;
    overflow-y: auto !important;
    padding: calc(env(safe-area-inset-top, 0px) + 18px) 18px 22px !important;
    background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
    border: 0 !important;
    border-right: 1px solid var(--tienda-linea, var(--line, #e4eaf0)) !important;
    border-radius: 0 !important;
    box-shadow: 0 24px 60px rgba(8, 41, 71, .22) !important;
    transform: translateX(-105%) !important;
    transition: transform .22s ease !important;
    z-index: 1000 !important;
  }
  :where(.commerce-header .header-nav.is-open) {
    transform: translateX(0) !important;
  }
  .commerce-header .search-wrap.is-open .search-box:not([hidden]),
  .commerce-header .search-wrap.is-open form.search-box:not([hidden]),
  .commerce-header .search-wrap.is-open #gesicomm-search-panel.search-box:not([hidden]) {
    position: fixed !important;
    top: calc(env(safe-area-inset-top, 0px) + var(--gc-trust-bar-alto, 0px) + var(--gc-header-alto, 64px) + 8px) !important;
    right: 12px !important;
    bottom: auto !important;
    left: 12px !important;
    width: auto !important;
    min-height: 52px !important;
    z-index: 95 !important;
    border-radius: 14px !important;
  }
  .commerce-header .search-wrap.is-open::before {
    position: fixed !important;
    inset: 0 !important;
    z-index: 90 !important;
    background: rgba(2, 6, 23, .48) !important;
    content: "" !important;
  }
  .commerce-header .search-box [data-gesicomm-search-close] {
    display: grid !important;
    flex: 0 0 44px !important;
    width: 44px !important;
    place-items: center !important;
    color: var(--gc-texto, #10202f) !important;
    background: transparent !important;
    border: 0 !important;
    font-size: 20px !important;
  }
  .commerce-header .search-wrap.is-open [data-gesicomm-search-results] {
    position: fixed !important;
    left: 12px !important;
    right: 12px !important;
    top: calc(env(safe-area-inset-top, 0px) + var(--gc-trust-bar-alto, 0px) + var(--gc-header-alto, 64px) + 70px) !important;
    width: auto !important;
    max-height: min(56vh, 430px) !important;
    z-index: 94 !important;
    border-radius: 14px !important;
  }
}

/* Colecciones: tarjetas mas altas y con lectura clara sobre imagen. */
:where(.storefront .collection-grid, .collection-grid) {
  gap: clamp(16px, 2vw, 24px) !important;
}
:where(.storefront .collection-card, .collection-card, .collection) {
  min-height: clamp(260px, 26vw, 360px) !important;
  padding: clamp(18px, 2.2vw, 28px) !important;
  overflow: hidden !important;
  border-radius: 10px !important;
  background-color: color-mix(in srgb, var(--gc-primario, var(--tienda-primario, #0d1b2a)) 85%, #000) !important;
  background-size: cover !important;
  background-position: center !important;
  box-shadow:
    inset 0 -145px 95px color-mix(in srgb, #000 62%, transparent),
    0 18px 36px color-mix(in srgb, var(--gc-fondo, #000) 22%, transparent) !important;
}
:where(.storefront .collection-card h3, .collection-card h3, .collection strong) {
  color: #fff !important;
  font-size: clamp(1rem, 1.15vw, 1.25rem) !important;
  line-height: 1.15 !important;
  text-shadow: 0 2px 12px rgba(0,0,0,.45) !important;
}
:where(.storefront .collection-card p, .collection-card p, .collection span) {
  color: color-mix(in srgb, #fff 88%, transparent) !important;
  font-weight: 800 !important;
  text-shadow: 0 2px 12px rgba(0,0,0,.45) !important;
}
/* En una sola columna (mobile real, viewport angosto) la tarjeta queda muy
   ancha y baja en proporcion a su alto: "cover" la usa para tapar todo el
   ancho y termina recortando la foto en un primer plano feo. Subiendo el
   alto minimo (mas vertical, como ya se ve en el preview del editor) el
   recorte de "cover" es mucho mas suave y el producto entra casi entero. */
@media (max-width: 720px) {
  :where(.storefront .collection-card, .collection-card, .collection) {
    min-height: min(88vw, 340px) !important;
  }
}
:where(.trust-track, .announcement-track) {
  width: max-content !important;
  min-width: max-content !important;
}
:where(.trust-item, .announcement span) {
  flex: 0 0 auto !important;
}

@media (max-width: 720px) {
  html[data-gesicomm-preview-device="mobile"] body:has(main[data-gesicomm-base="producto"]) {
    padding-bottom: calc(92px + env(safe-area-inset-bottom, 0px)) !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] {
    width: 100% !important;
    max-width: 100% !important;
    padding-inline: 16px !important;
    overflow-x: clip !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav {
    position: fixed !important;
    inset: 0 auto 0 0 !important;
    width: min(84vw, 328px) !important;
    max-width: calc(100vw - 40px) !important;
    min-height: 100dvh !important;
    height: 100dvh !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
    justify-content: flex-start !important;
    padding-top: calc(env(safe-area-inset-top, 0px) + 58px) !important;
    background: var(--gc-fondo, var(--tienda-fondo, #ffffff)) !important;
    color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
    border: 0 !important;
    border-right: 1px solid var(--tienda-linea, var(--line, #e4eaf0)) !important;
    border-radius: 0 !important;
    box-shadow: 16px 0 42px color-mix(in srgb, var(--gc-texto, #10202f) 20%, transparent) !important;
    overflow-y: auto !important;
    scrollbar-width: none !important;
    transform: translateX(-105%) !important;
    z-index: 1000 !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav::-webkit-scrollbar {
    width: 0 !important;
    height: 0 !important;
    display: none !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav.is-open {
    transform: translateX(0) !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav *,
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav :where(a, button) {
    color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav .nav-links,
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav #nav-links {
    position: static !important;
    inset: auto !important;
    transform: none !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
    gap: 0 !important;
    width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    background: transparent !important;
    border: 0 !important;
    box-shadow: none !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav a,
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav button,
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav .nav-cta {
    display: flex !important;
    align-items: center !important;
    justify-content: flex-start !important;
    width: 100% !important;
    min-height: 44px !important;
    padding: 12px 10px !important;
    color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
    background: transparent !important;
    border: 0 !important;
    border-bottom: 1px solid var(--tienda-linea, var(--line, #e4eaf0)) !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    font-size: 14px !important;
    font-weight: 800 !important;
    line-height: 1.25 !important;
    text-align: left !important;
    white-space: normal !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav a:hover,
  html[data-gesicomm-preview-device="mobile"] .commerce-header .header-nav button:hover {
    color: var(--gc-primario, var(--tienda-primario, #0d6efd)) !important;
    background: color-mix(in srgb, var(--gc-primario, #0d6efd) 12%, var(--gc-fondo, #fff)) !important;
  }
  html[data-gesicomm-preview-device="mobile"] .commerce-header.menu-open .menu-toggle,
  html[data-gesicomm-preview-device="mobile"] .commerce-header .menu-toggle[aria-expanded="true"] {
    position: fixed !important;
    top: calc(env(safe-area-inset-top, 0px) + 10px) !important;
    left: min(calc(84vw - 50px), 278px) !important;
    z-index: 1001 !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    width: 40px !important;
    height: 40px !important;
    color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
    background: var(--gc-superficie, var(--tienda-superficie, var(--gc-fondo, #ffffff))) !important;
    border: 1px solid var(--tienda-linea, var(--line, #d7e0ea)) !important;
    border-radius: 12px !important;
    box-shadow: 0 10px 24px color-mix(in srgb, var(--gc-texto, #10202f) 18%, transparent) !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) !important;
    gap: 24px !important;
    padding: 16px 0 96px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .gallery {
    position: static !important;
    top: auto !important;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    gap: 10px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .gallery-main {
    width: 100% !important;
    min-height: 220px !important;
    max-height: 340px !important;
    aspect-ratio: 1 / 1 !important;
    padding: 14px !important;
    background: var(--gc-superficie, var(--tienda-superficie, #fff)) !important;
    border: 1px solid var(--tienda-linea, var(--line, #e4eaf0)) !important;
    border-radius: 14px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .gallery-main img {
    width: 100% !important;
    height: 100% !important;
    object-fit: contain !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-info {
    min-width: 0 !important;
    color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-info .eyebrow {
    margin-bottom: 14px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-info h1 {
    margin: 0 0 14px !important;
    font-size: clamp(1.62rem, 7.2vw, 2rem) !important;
    line-height: 1.14 !important;
    letter-spacing: -.025em !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-promesa {
    margin: 0 0 12px !important;
    font-size: 1rem !important;
    line-height: 1.45 !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-lead {
    margin-bottom: 16px !important;
    font-size: .96rem !important;
    line-height: 1.55 !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-prices {
    gap: 8px 10px !important;
    margin: 2px 0 22px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-prices .price {
    font-size: 1.55rem !important;
    line-height: 1.1 !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer {
    margin: 0 0 24px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer .limited-offer-card {
    gap: 16px !important;
    padding: 18px 16px !important;
    border-radius: 16px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer .limited-offer-kicker {
    margin-bottom: 8px !important;
    font-size: .7rem !important;
    line-height: 1.35 !important;
    letter-spacing: .11em !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer h2 {
    font-size: 1.08rem !important;
    margin-bottom: 8px !important;
    line-height: 1.18 !important;
    letter-spacing: -.025em !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer p {
    margin-bottom: 0 !important;
    font-size: .85rem !important;
    line-height: 1.45 !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer .countdown {
    margin-top: 2px !important;
    gap: 8px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer .countdown-box {
    min-height: 36px !important;
    padding: 7px 8px 6px !important;
    border-radius: 12px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer .countdown-box b {
    font-size: 1rem !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .pdp-limited-offer .countdown-box small {
    font-size: .55rem !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .highlights {
    gap: 10px !important;
    margin: 0 0 20px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .highlights li {
    line-height: 1.45 !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .buy-row {
    display: flex !important;
    flex-direction: column !important;
    gap: 10px !important;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    margin-bottom: 16px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .buy-row .qty {
    width: 100% !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="producto"] .buy-row .button-primary {
    min-height: 52px !important;
    padding: 10px 18px !important;
    line-height: 1.2 !important;
    white-space: normal !important;
  }
  html[data-gesicomm-preview-device="mobile"] .sticky-compra {
    z-index: 80 !important;
  }
}

[data-gesicomm-tienda="logo"] {
  max-width: none !important;
  max-height: none !important;
  object-fit: contain !important;
}
[data-gesicomm-tienda="logo"]:not([src]),
[data-gesicomm-tienda="logo"][src=""] {
  display: none !important;
}
.commerce-header .brand,
.commerce-header .brand-mark,
.brand,
.brand-mark,
[data-gesicomm-tienda="nombre"] {
  background: transparent !important;
  box-shadow: none !important;
  border: none !important;
}
.commerce-header .brand::before,
.commerce-header .brand-mark::before,
.brand::before,
.brand-mark::before {
  display: none !important;
  content: none !important;
}

/* Nuestra marca: este bloque vive dentro de .page-content pero necesita su
   propio ancho y respiro, porque algunas landings guardadas lo dejaban pegado
   al borde del contenedor. */
main[data-gesicomm-base="catalogo"] > .page-content > .brand-section {
  padding-block: clamp(76px, 9vw, 112px) clamp(70px, 8vw, 100px) !important;
  background: var(--gc-superficie, #fff) !important;
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
main[data-gesicomm-base="catalogo"] > .page-content > .brand-section > .brand-layout {
  width: min(100%, 1120px) !important;
  margin-inline: auto !important;
  padding-inline: clamp(28px, 4vw, 42px) !important;
  display: grid !important;
  grid-template-columns: minmax(320px, .98fr) minmax(0, 1fr) !important;
  align-items: center !important;
  gap: clamp(44px, 6vw, 84px) !important;
}
main[data-gesicomm-base="catalogo"] .brand-media {
  min-height: 370px !important;
  aspect-ratio: 1.46 / 1 !important;
  overflow: hidden !important;
}
main[data-gesicomm-base="catalogo"] .brand-medio,
main[data-gesicomm-base="catalogo"] .brand-medio :where(img, video) {
  width: 100% !important;
  height: 100% !important;
}
main[data-gesicomm-base="catalogo"] .brand-medio :where(img, video) {
  min-height: 370px !important;
  object-fit: contain !important;
}
main[data-gesicomm-base="catalogo"] .brand-copy :where(.eyebrow, h1, h2, h3, p),
main[data-gesicomm-base="catalogo"] .brand-badge {
  color: var(--gc-texto, var(--tienda-texto, #10202f)) !important;
}
main[data-gesicomm-base="catalogo"] .brand-copy .eyebrow {
  color: var(--tienda-destacado, var(--gc-texto, #10202f)) !important;
}
main[data-gesicomm-base="catalogo"] .brand-badge {
  background: color-mix(in srgb, var(--gc-superficie, #fff) 88%, var(--gc-primario, #18a66b)) !important;
  border-color: var(--tienda-linea, var(--line, #e4eaf0)) !important;
}
@media (max-width: 900px) {
  main[data-gesicomm-base="catalogo"] > .page-content > .brand-section {
    padding-block: 48px !important;
  }
  main[data-gesicomm-base="catalogo"] > .page-content > .brand-section > .brand-layout {
    grid-template-columns: 1fr !important;
    gap: 28px !important;
  }
  main[data-gesicomm-base="catalogo"] .brand-media,
  main[data-gesicomm-base="catalogo"] .brand-medio :where(img, video) {
    min-height: 280px !important;
  }
}
@media (max-width: 600px) {
  main[data-gesicomm-base="catalogo"] > .page-content > .brand-section > .brand-layout {
    padding-inline: 16px !important;
  }
}
/* La vista móvil usa el mismo marco de contenido en el editor y publicada. */
@media (max-width: 600px) {
  .storefront .page-content,
  .page-content {
    padding: 0px 16px 30px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="catalogo"] > .page-content > .brand-section {
    overflow-x: clip !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="catalogo"] > .page-content > .brand-section > .brand-layout {
    max-width: 100% !important;
    padding-inline: 16px !important;
  }
  html[data-gesicomm-preview-device="mobile"] main[data-gesicomm-base="catalogo"] .brand-media {
    width: 100% !important;
    max-width: 100% !important;
    justify-self: stretch !important;
  }
}

/* Los upsells no viven dentro de la ficha: son una etapa del checkout. */
[data-gesicomm-lista="ofertas_upsell"] {
  display: none !important;
}

/* Compatibilidad: landings guardadas antes del rediseño pueden seguir
   teniendo el HTML viejo del order bump. Esta capa se inyecta después del CSS
   del comercio para que la preview y la publicación no revivan el diseño
   amarillo/punteado ni el control de formulario antiguo. */
.bump:has(input[data-gesicomm-bump]) {
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  overflow: hidden !important;
  position: relative !important;
  cursor: pointer !important;
  background:
    linear-gradient(135deg, color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 12%, transparent), transparent 62%),
    var(--gc-superficie, var(--white, #fff)) !important;
  border: 1.5px solid color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 38%, var(--line, #dbe3ee)) !important;
  border-radius: 14px !important;
  box-shadow: 0 14px 28px rgba(15, 23, 42, .08) !important;
}
.bumps[data-gesicomm-lista="ofertas_bump"] {
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  display: grid !important;
  grid-template-columns: minmax(0, 1fr) !important;
  background: transparent !important;
}
:where(section, article, aside, div):has(> .bumps[data-gesicomm-lista="ofertas_bump"]) {
  width: 100% !important;
  max-width: 100% !important;
}
.bump:has(input[data-gesicomm-bump]:hover),
.bump:has(input[data-gesicomm-bump]):hover {
  border-color: var(--gc-primario, var(--brand, #18a66b)) !important;
  box-shadow: 0 18px 34px rgba(15, 23, 42, .12) !important;
}
.bump:has(input[data-gesicomm-bump]:checked) {
  border-color: var(--gc-primario, var(--brand, #18a66b)) !important;
  background:
    linear-gradient(135deg, color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 12%, transparent), transparent 62%),
    var(--gc-superficie, var(--white, #fff)) !important;
  box-shadow: 0 14px 28px rgba(15, 23, 42, .08) !important;
}
.bump input[data-gesicomm-bump] {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  opacity: 0 !important;
  pointer-events: none !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-flag {
  display: flex !important;
  align-items: center !important;
  gap: 7px !important;
  padding: 8px 14px !important;
  color: var(--gc-primario, var(--brand, #18a66b)) !important;
  background: color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 14%, #fff) !important;
  font-size: .72rem !important;
  font-weight: 900 !important;
  letter-spacing: .05em !important;
  line-height: 1.2 !important;
  text-transform: uppercase !important;
}
.bump:has(input[data-gesicomm-bump]:checked) .bump-flag {
  color: #fff !important;
  background: var(--gc-primario, var(--brand, #18a66b)) !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-body {
  display: grid !important;
  grid-template-columns: 68px minmax(0, 1fr) !important;
  gap: 12px !important;
  align-items: center !important;
  padding: 14px !important;
}
/* El botón va en su propia fila, a todo el ancho: en la misma fila que la
   foto y el texto le dejaba al nombre una columna de ~70px (una palabra por
   renglón) en cuanto la ficha se angostaba. */
.bump:has(input[data-gesicomm-bump]):has(.bump-control) .bump-body {
  grid-template-columns: 28px 68px minmax(0, 1fr) !important;
}
/* Sin foto el runtime oculta la imagen (display: none): sin estas reglas el
   texto caía en la columna de 68px de la foto y la tarjeta se veía aplastada. */
.bump:has(input[data-gesicomm-bump]):has(.bump-img[style*="display: none"]) .bump-body {
  grid-template-columns: minmax(0, 1fr) !important;
}
.bump:has(input[data-gesicomm-bump]):has(.bump-control):has(.bump-img[style*="display: none"]) .bump-body {
  grid-template-columns: 28px minmax(0, 1fr) !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-control {
  display: grid !important;
  place-items: center !important;
  width: 28px !important;
  height: 28px !important;
  border: 2px solid color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 64%, var(--line, #dbe3ee)) !important;
  border-radius: 999px !important;
  color: var(--gc-primario, var(--brand, #18a66b)) !important;
  background: color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 10%, #fff) !important;
}
.bump:has(input[data-gesicomm-bump]:checked) .bump-control {
  border-color: var(--gc-primario, var(--brand, #18a66b)) !important;
  background: var(--gc-primario, var(--brand, #18a66b)) !important;
  color: #fff !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-img {
  width: 68px !important;
  height: 68px !important;
  aspect-ratio: 1 / 1 !important;
  object-fit: contain !important;
  background: #fff !important;
  border: 1px solid rgba(15, 23, 42, .08) !important;
  border-radius: 10px !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-copy {
  display: grid !important;
  gap: 4px !important;
  min-width: 0 !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-title {
  color: var(--gc-texto, var(--ink, #0f172a)) !important;
  font-weight: 850 !important;
  line-height: 1.22 !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-ctrl {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 8px !important;
  margin: 0 14px 14px !important;
  padding: 10px 14px !important;
  color: #fff !important;
  background: var(--gc-primario, var(--brand, #18a66b)) !important;
  border: 0 !important;
  border-radius: 999px !important;
  font-size: .78rem !important;
  font-weight: 900 !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-action {
  grid-column: 1 / -1 !important;
  justify-self: stretch !important;
  text-align: center !important;
  padding: 10px 14px !important;
  color: var(--gc-texto-sobre-primario, #fff) !important;
  background: var(--gc-primario, var(--brand, #18a66b)) !important;
  border-radius: 999px !important;
  font-size: .76rem !important;
  font-weight: 900 !important;
  white-space: nowrap !important;
}
.bump:has(input[data-gesicomm-bump]:checked) .bump-action {
  color: var(--gc-texto-sobre-primario, #fff) !important;
  background: color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 78%, #0f172a) !important;
  border: 1px solid color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 72%, transparent) !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-action-on {
  font-size: 0 !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-action-on::after {
  content: "Quitar de mi pedido";
  font-size: .76rem;
}
.bump:has(input[data-gesicomm-bump]) .bump-dot {
  display: none !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-ctrl-off,
.bump:has(input[data-gesicomm-bump]) .bump-ctrl-on {
  font-size: 0 !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-ctrl-off > *,
.bump:has(input[data-gesicomm-bump]) .bump-ctrl-on > * {
  display: none !important;
}
.bump:has(input[data-gesicomm-bump]) .bump-ctrl-off::after {
  content: "Agregar a mi pedido";
  font-size: .78rem;
}
.bump:has(input[data-gesicomm-bump]) .bump-ctrl-on::after {
  content: "Quitar de mi pedido";
  font-size: .78rem;
}
.bump:has(input[data-gesicomm-bump]:checked) .bump-ctrl {
  color: var(--gc-texto-sobre-primario, #fff) !important;
  background: color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 78%, #0f172a) !important;
  border: 1px solid color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 72%, transparent) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]) {
  min-width: 0 !important;
  border-color: color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 38%, var(--lv-line, var(--gc-linea, #d7e6ef))) !important;
  border-radius: 8px !important;
  background: color-mix(in srgb, var(--gc-primario, var(--brand, #18a66b)) 8%, var(--lv-surface, var(--gc-superficie, #fff))) !important;
  box-shadow: none !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]) .bump-flag {
  padding: 6px 10px !important;
  background: transparent !important;
  color: var(--gc-primario, var(--brand, #18a66b)) !important;
  font-size: .62rem !important;
  letter-spacing: .03em !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]) .bump-body {
  grid-template-columns: 22px 48px minmax(0, 1fr) !important;
  gap: 8px !important;
  padding: 9px 10px 11px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]):has(.bump-img[style*="display: none"]) .bump-body {
  grid-template-columns: 22px minmax(0, 1fr) !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]) .bump-control {
  width: 22px !important;
  height: 22px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]) .bump-img {
  width: 48px !important;
  height: 48px !important;
  border-radius: 8px !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]) .bump-title {
  font-size: .78rem !important;
  line-height: 1.2 !important;
  display: -webkit-box !important;
  -webkit-line-clamp: 2 !important;
  -webkit-box-orient: vertical !important;
  overflow: hidden !important;
}
:where(main[data-gesicomm-base="checkout"], .lv-checkout-page) .lv-checkout-bumps .bump:has(input[data-gesicomm-bump]) .bump-action {
  min-height: 30px !important;
  padding: 7px 10px !important;
  font-size: .72rem !important;
}

/* Botón de quitar de cada línea del resumen del pedido. El runtime lo
   inyecta en todas las tiendas (ver prepararFilaDelPedido en
   runtimeGesicomm.js), así que el estilo no puede depender del HTML que
   generó la IA de cada una: va posicionado sobre la fila y le reserva su
   lugar con un padding, en vez de sumar una columna que descuadraría una
   fila en grid. */
[data-gesicomm-item-clave] {
  position: relative !important;
  padding-right: 30px !important;
}
[data-gesicomm-item-clave] .gc-quitar-item {
  position: absolute !important;
  top: 50% !important;
  right: 2px !important;
  transform: translateY(-50%) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 26px !important;
  height: 26px !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 8px !important;
  background: transparent !important;
  /* currentColor del tacho: el gris del texto suave de cada tienda. */
  color: var(--gc-texto-suave, #6b7280) !important;
  opacity: .6;
  cursor: pointer !important;
  transition: opacity .15s ease, background-color .15s ease, color .15s ease;
}
[data-gesicomm-item-clave] .gc-quitar-item:hover,
[data-gesicomm-item-clave] .gc-quitar-item:focus-visible {
  opacity: 1;
  color: #d92d20 !important;
  background: rgba(217, 45, 32, .1) !important;
}
/* En el teléfono el hover no existe: el tacho se ve siempre. */
@media (hover: none) {
  [data-gesicomm-item-clave] .gc-quitar-item { opacity: .85; }
}
`;

/**
 * @param {{html?: string, css?: string, js?: string, fonts?: string[]}} codigo
 * @param {{titulo?: string, reportarErrores?: boolean, datos?: object, extras?: {html: string, css: string}}} opciones
 *   reportarErrores: manda los errores de ejecución del JS al contenedor
 *   por postMessage — lo usa el editor para mostrarlos; en la landing
 *   pública no hace falta.
 *   extras: secciones de Gesicom (productos/contacto/footer) que se pegan
 *   al final del <body>, ver seccionesSistemaCodigo.js. Ya vienen escapadas.

 *   datos: lo que lee el runtime (window.__GESICOMM__), ver datosRuntime.js.
 * @returns {string} documento listo para el srcDoc del iframe
 */
// Branding de Mi Tienda (--tienda-*): ver marcaTiendaCodigo.js.
export { cssMarcaTienda };

// Todo el CSS de sistema de la ficha (galería contenida, miniaturas al
// costado, ancho completo, celular) cuelga de data-gesicomm-base="producto".
// Las tiendas que guardaron su copia de la ficha ANTES de que la plantilla
// llevara ese atributo tienen <main class="container"> a secas: ninguna de
// esas reglas les aplica y una foto grande revienta la columna de la galería
// y tapa la de compra. Se marca acá, único punto por el que pasan la preview
// y la publicada. Solo si es la estructura de la plantilla (.pdp +
// .gallery-main) y nadie declaró una base: una ficha propia con otro armado
// no se toca.
const ES_FICHA_DE_PLANTILLA = [
  /data-gesicomm-imagen-principal/i,
  /class=(["'])(?:[^"']*\s)?pdp(?:\s[^"']*)?\1/i,
  /class=(["'])(?:[^"']*\s)?gallery-main(?:\s[^"']*)?\1/i,
];

export function conBaseDeFicha(html = '') {
  const texto = String(html || '');
  if (/data-gesicomm-base=/i.test(texto)) return texto;
  if (!ES_FICHA_DE_PLANTILLA.every(marca => marca.test(texto))) return texto;
  return texto.replace(/<main\b/i, '<main data-gesicomm-base="producto"');
}

export function construirDocumentoCodigo(codigo, opciones = {}) {
  const { html = '', css = '', js = '', fonts = [] } = codigo || {};
  const { titulo = '', reportarErrores = false, datos = null, extras = null } = opciones;
  const previewDevice = ['mobile', 'tablet', 'desktop'].includes(opciones.previewDevice) ? opciones.previewDevice : '';

  // El puente de errores lo inyectamos nosotros, no el comercio: por eso
  // puede usar postMessage aunque el JS del comercio lo tenga prohibido.
  const puenteErrores = reportarErrores ? `<script>
window.addEventListener('error', function (e) {
  parent.postMessage({ tipo: 'gesicomm:error-codigo', mensaje: String(e.message || e.error || 'Error') }, '*');
});
window.addEventListener('unhandledrejection', function (e) {
  parent.postMessage({ tipo: 'gesicomm:error-codigo', mensaje: String((e.reason && e.reason.message) || e.reason || 'Promesa rechazada') }, '*');
});
</script>` : '';

  // El runtime (ver runtimeGesicomm.js) va ANTES del código del comercio:
  // cuando su JS corre, las listas ya están pintadas y window.Gesicomm
  // existe. Lo inyectamos nosotros, no pasa por el sanitizador, y por eso
  // puede usar postMessage aunque al comercio se lo prohibamos. Maneja
  // compra, cantidad y order bumps; acá solo se agrega el reporte de tema.
  const puenteGesicomm = `<script>window.__GESICOMM__ = ${jsonEnScript(datos)};</script>
<script>(${instalarCodigoBloquesFicha.toString()})();</script>
<script>(${runtimeGesicomm.toString()})(${jsonEnScript({ combo: COMBO_INICIO_TARJETA_HTML })});</script>
<script>
// Tema de la landing → carrito. El carrito vive fuera del iframe y no puede
// leer este CSS: se le mandan los colores. Primero las variables --gc-* del
// prompt; si el código no las define, lo que se ve (fondo del body, color
// de texto, fondo del primer botón de compra).
(function () {
  // Cualquier color CSS (white, hsl(), color-mix(), var() anidada) a #rrggbb
  // pintándolo en un canvas de 1px: el carrito solo entiende hex/rgb, y un
  // valor que no podía leer lo dejaba en modo oscuro sobre una landing blanca.
  var lienzo = null;
  function hex(c) {
    c = String(c || '').trim();
    if (!c || c === 'transparent') return '';
    try {
      lienzo = lienzo || document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      lienzo.clearRect(0, 0, 1, 1);
      lienzo.fillStyle = '#000';
      lienzo.fillStyle = c;
      lienzo.fillRect(0, 0, 1, 1);
      var p = lienzo.getImageData(0, 0, 1, 1).data;
      if (p[3] < 240) return '';
      return '#' + [p[0], p[1], p[2]].map(function (n) { return ('0' + n.toString(16)).slice(-2); }).join('');
    } catch (e) { return ''; }
  }
  // Una variable puede valer var(--otra) o color-mix(): se resuelve en un
  // elemento de prueba, que devuelve el color ya calculado.
  function resolver(nombre) {
    if (!getComputedStyle(document.documentElement).getPropertyValue(nombre).trim()) return '';
    var prueba = document.createElement('span');
    prueba.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;color:var(' + nombre + ')';
    (document.body || document.documentElement).appendChild(prueba);
    var c = getComputedStyle(prueba).color;
    prueba.remove();
    return hex(c);
  }
  var ultimo = '';
  function reportar() {
    var raiz = getComputedStyle(document.documentElement);
    var body = document.body ? getComputedStyle(document.body) : raiz;
    var boton = document.querySelector('[data-gesicomm-comprar], [data-gesicomm-checkout]');
    var tema = {
      tipo: 'gesicomm:tema',
      primario: resolver('--gc-primario') || (boton ? hex(getComputedStyle(boton).backgroundColor) : ''),
      fondo: resolver('--gc-fondo') || hex(body.backgroundColor) || hex(raiz.backgroundColor) || '#ffffff',
      texto: resolver('--gc-texto') || hex(body.color)
    };
    var clave = tema.primario + tema.fondo + tema.texto;
    if (clave === ultimo) return;
    ultimo = clave;
    parent.postMessage(tema, '*');
  }
  // Apenas hay DOM (sin esperar las imágenes, que con un catálogo grande
  // tardan) y de nuevo al terminar de cargar, por si una fuente o un
  // estilo cambió los colores.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reportar); else reportar();
  window.addEventListener('load', reportar);
})();
</script>`;

  return `<!doctype html>
<html lang="es"${previewDevice ? ` data-gesicomm-preview-device="${previewDevice}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${String(titulo || '').replace(/[<>&"]/g, '')}</title>
<!-- Sin base target, un link dentro del iframe navegaría el iframe y
     dejaría la landing metida dentro de sí misma. -->
<base target="_top">
${linksFuentes([...hrefsFuentesTypography(opciones.typography || datos?.typography), ...(Array.isArray(fonts) ? fonts : [])])}
<style>
html, body { margin: 0; padding: 0; }
${typographyCss(opciones.typography || datos?.typography)}
${cssMarcaTienda(datos?.tienda?.colores)}
</style>
<style data-gesicomm-estilos-codigo>
${escaparCierreStyle(conMarcaTienda(css))}
</style>
<style>
${SYSTEM_CSS}
${CATALOGO_TIENDA_CSS}
</style>
<style data-gesicomm-confianza-estilos>
${CONFIANZA_INICIO_CSS}
${COMBOS_INICIO_CSS}
</style>
${extras?.css ? `<style>\n${escaparCierreStyle(extras.css)}\n</style>` : ''}
<style>${CREDITO_GESICOM_CSS}</style>
</head>
<body>
${cuerpoConExtras(conBaseDeFicha(html), extras?.html)}
${puenteGesicomm}
<script>(${actualizarCreditosGesicom.toString()})(${JSON.stringify(CREDITO_GESICOM_CONTENIDO)}, ${adaptarLogosGesicom.toString()});</script>
${puenteErrores}
<script>(${protegerObservadoresCodigo.toString()})();</script>
<!-- El codigo del comercio va en su propio script, en el nivel mas alto y
     sin envolverlo en nada: metido dentro de un try/catch o de una
     funcion, sus declaraciones dejan de ser globales y cualquier
     onclick="miFuncion()" del HTML deja de encontrarlas. Los errores los
     levanta el listener de arriba, no un catch. -->
<script>
${escaparCierreScript(js)}
</script>
</body>
</html>`;
}
