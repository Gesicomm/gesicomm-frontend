import React, { useEffect, useMemo, useRef } from 'react';
import { construirDocumentoCodigo, SANDBOX_CODIGO } from './construirDocumentoCodigo';
import { conMarcaTienda } from './marcaTiendaCodigo';

/**
 * El iframe aislado donde vive una landing de "Lienzo en blanco". Lo usan
 * los dos lados y a propósito es el mismo componente: el preview del
 * editor (LandingCodigoEditor) y la landing pública (LandingPublica), para
 * que lo que el comercio ve mientras escribe no pueda divergir de lo que
 * ve el visitante.
 *
 * El iframe ocupa todo el alto disponible y scrollea por dentro, en vez de
 * crecer con su contenido: así `position: fixed` / `100vh` dentro del
 * código del comercio se comportan como en una página normal (con un
 * iframe auto-alto se romperían), y no hace falta ningún ida y vuelta de
 * postMessage para medir alturas.
 *
 * `datos` es lo que lee el runtime de adentro (window.Gesicomm, ver
 * runtimeGesicomm.js): catálogo, producto de la ficha, recomendados. Los
 * clics del runtime vuelven por postMessage y se reparten en onCheckout /
 * onNavegar / onEvento.
 *
 * `extras` son las secciones y scripts de Gesicom que se pegan al documento
 * (contacto/footer, order bump de la landing — ver seccionesSistemaCodigo.js
 * y el order bump del runtime); `onTema` recibe los colores reales del carrito.
 */
export default function CodigoPreview({ codigo, titulo, datos, extras = null, typography = null, previewDevice = null, onError, onCheckout, onConfirmarCheckout, onMetodoPago, onQuitarOferta, onQuitarItem, onNavegar, onEvento, onCatalogo, onValidarCupon, onTema, onCarrito, onBloque, onBloqueActivo, preservarScroll = false, edicionCombo = null, resaltar, className = '', style }) {
  const ref = useRef(null);
  const scrollGuardado = useRef(0);
  const preservarScrollRef = useRef(preservarScroll);
  preservarScrollRef.current = preservarScroll;
  const comboActual = useRef(null);
  comboActual.current = edicionCombo != null ? { html: codigo?.html || '', css: conMarcaTienda(codigo?.css || '') } : null;
  function enviarCombo() {
    if (comboActual.current) ref.current?.contentWindow?.postMessage({ tipo: 'gesicomm:combo-documento', ...comboActual.current }, '*');
  }
  useEffect(() => { enviarCombo(); }, [edicionCombo, codigo?.html, codigo?.css]);

  // resaltar = { lista, n }: pide al runtime que muestre y marque una zona.
  // `n` cambia en cada pedido para poder repetir el mismo. Se reenvía al
  // cargar el iframe, porque al cambiar de vista el documento es nuevo.
  const resaltarRef = useRef(resaltar);
  resaltarRef.current = resaltar;
  function enviarResaltado() {
    const r = resaltarRef.current;
    if (!r?.lista || !ref.current?.contentWindow) return;
    ref.current.contentWindow.postMessage({ tipo: 'gesicomm:resaltar', lista: r.lista, desplazar: r.desplazar !== false }, '*');
  }
  useEffect(() => { enviarResaltado(); }, [resaltar?.n]);

  // `datos` se compara serializado: el contenedor lo arma con useMemo, pero
  // si cambia de identidad sin cambiar de contenido no hay que recargar el
  // iframe (se reiniciaría el JS del comercio y el scroll del visitante).
  const datosJson = useMemo(() => JSON.stringify(datos ?? null), [datos]);
  const datosJsonActual = useRef(datosJson);
  datosJsonActual.current = datosJson;
  const doc = useMemo(
    () => construirDocumentoCodigo(codigo, { titulo, reportarErrores: !!onError, datos: JSON.parse(datosJson), extras, typography, previewDevice }),
    // Si cambia el generador durante una actualización de estilos/runtime,
    // no conservar un srcDoc anterior con fotos que invaden el contenido.
    // `datos` viaja por postMessage para no reiniciar el iframe y perder scroll
    // mientras el comercio escribe títulos, badges o CTAs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [construirDocumentoCodigo, edicionCombo, edicionCombo != null ? null : codigo?.html, edicionCombo != null ? null : codigo?.css, codigo?.js, titulo, !!onError, extras?.html, extras?.css, extras?.script, typography?.headingFont, typography?.bodyFont, previewDevice],
  );

  function enviarDatos() {
    if (!ref.current?.contentWindow) return;
    ref.current.contentWindow.postMessage({ tipo: 'gesicomm:datos', datos: JSON.parse(datosJsonActual.current) }, '*');
  }
  useEffect(() => { enviarDatos(); }, [datosJson]);

  // Refs para los handlers: se registran una sola vez y siempre llaman a
  // la versión más nueva, sin re-suscribir el listener en cada render.
  const handlers = useRef({});
  handlers.current = { onError, onCheckout, onConfirmarCheckout, onMetodoPago, onQuitarOferta, onQuitarItem, onNavegar, onEvento, onCatalogo, onValidarCupon, onTema, onCarrito, onBloque, onBloqueActivo };

  useEffect(() => {
    function alMensaje(e) {
      // El iframe tiene origen opaco (sandbox sin allow-same-origin), así
      // que e.origin es "null" y no sirve para validar: lo que identifica
      // al emisor es que sea ESTE iframe.
      if (!ref.current || e.source !== ref.current.contentWindow) return;
      const h = handlers.current;
      const tipo = e.data?.tipo;
      if (tipo === 'gesicomm:scroll' && preservarScrollRef.current && Number.isFinite(e.data.y)) scrollGuardado.current = Math.max(0, e.data.y);
      // Ancho de la barra de desplazamiento del iframe: el carrito flotante
      // (afuera) la suma a su margen para quedar en la misma columna que el
      // botón de WhatsApp (adentro). Ver avisarBarraScroll en el runtime.
      if (tipo === 'gesicomm:barra-scroll') {
        const ancho = Math.min(40, Math.max(0, Number(e.data.ancho) || 0));
        document.documentElement.style.setProperty('--gc-barra-scroll-tienda', `${ancho}px`);
      }
      if (tipo === 'gesicomm:error-codigo') h.onError?.(e.data.mensaje);
      if (tipo === 'gesicomm:checkout') h.onCheckout?.(e.data);
      if (tipo === 'gesicomm:confirmar-checkout') h.onConfirmarCheckout?.(e.data);
      if (tipo === 'gesicomm:metodo-pago') h.onMetodoPago?.(e.data.metodo);
      if (tipo === 'gesicomm:quitar-oferta') h.onQuitarOferta?.(e.data);
      if (tipo === 'gesicomm:quitar-item') h.onQuitarItem?.(e.data);
      if (tipo === 'gesicomm:carrito') h.onCarrito?.(e.data);
      if (tipo === 'gesicomm:navegar') h.onNavegar?.(e.data);
      if (tipo === 'gesicomm:evento') h.onEvento?.(e.data);
      // Clic sobre un bloque de la ficha en la vista previa del editor.
      if (tipo === 'gesicomm:bloque') h.onBloque?.(e.data.clave);
      if (tipo === 'gesicomm:combo-activo') h.onBloqueActivo?.(e.data.clave);
      // Colores reales de la landing para el carrito (ver el puente de tema
      // en construirDocumentoCodigo.js).
      if (tipo === 'gesicomm:tema') h.onTema?.(e.data);
      // Página del catálogo: el iframe no tiene red, la pide el contenedor
      // y se la devuelve con el mismo id (el runtime descarta respuestas
      // viejas si el visitante ya cambió de filtro).
      if (tipo === 'gesicomm:catalogo' && h.onCatalogo) {
        const pedido = e.data;
        const ventana = e.source;
        Promise.resolve(h.onCatalogo(pedido))
          .then(res => ({ ...res, error: false }))
          .catch(() => ({ error: true }))
          .then(res => {
            try { ventana.postMessage({ tipo: 'gesicomm:catalogo-respuesta', id: pedido.id, modo: pedido.modo, ...res }, '*'); } catch { /* iframe desmontado */ }
          });
      }
      // Búsqueda del encabezado: misma fuente que el catálogo (el servidor
      // busca en TODOS los productos de la tienda), pero con su propio id de
      // pedido para no pisar la página que el listado tenga en pantalla.
      if (tipo === 'gesicomm:buscar' && h.onCatalogo) {
        const pedido = e.data;
        const ventana = e.source;
        Promise.resolve(h.onCatalogo({ pagina: 1, porPagina: 6, busqueda: pedido.busqueda }))
          .then(res => ({ productos: res?.productos || [], error: false }))
          .catch(() => ({ error: true }))
          .then(res => {
            try { ventana.postMessage({ tipo: 'gesicomm:buscar-respuesta', id: pedido.id, busqueda: pedido.busqueda, ...res }, '*'); } catch { /* iframe desmontado */ }
          });
      }
      // Cupón del checkout: el iframe no tiene red, el contenedor valida
      // contra el backend (mismo endpoint que el carrito de CartDrawer) y
      // devuelve el descuento con el mismo id para descartar respuestas viejas.
      if (tipo === 'gesicomm:cupon' && h.onValidarCupon) {
        const pedido = e.data;
        const ventana = e.source;
        Promise.resolve(h.onValidarCupon(pedido.codigo))
          .then(res => ({ ...res, error: false }))
          .catch(err => ({ error: true, mensaje: err?.message }))
          .then(res => {
            try { ventana.postMessage({ tipo: 'gesicomm:cupon-respuesta', id: pedido.id, ...res }, '*'); } catch { /* iframe desmontado */ }
          });
      }
    }
    window.addEventListener('message', alMensaje);
    return () => {
      window.removeEventListener('message', alMensaje);
      document.documentElement.style.removeProperty('--gc-barra-scroll-tienda');
    };
  }, []);

  return (
    <iframe
      ref={ref}
      onLoad={() => {
        if (preservarScrollRef.current) ref.current?.contentWindow?.postMessage({ tipo: 'gesicomm:restaurar-scroll', y: scrollGuardado.current }, '*');
        setTimeout(enviarDatos, 80);
        setTimeout(enviarCombo, 80);
        setTimeout(enviarResaltado, 150);
      }}
      title={titulo || 'Vista previa de la landing'}
      srcDoc={doc}
      sandbox={SANDBOX_CODIGO}
      className={className}
      style={{ border: 0, width: '100%', height: '100%', display: 'block', background: "var(--color-surface)", ...style }}
    />
  );
}
