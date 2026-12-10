import { useEffect, useRef, useState } from 'react';
import { Loader2, ShoppingBag } from 'lucide-react';

// Panel de WhatsApp (proyecto whatsapp-saas). Toma la sesión de Gesicom sola:
// la cookie accessToken vale para todo *.gesicomm.com y su servidor la canjea.
export const WHATSAPP_PANEL_URL = import.meta.env.VITE_WHATSAPP_PANEL_URL || 'https://chatbot.gesicomm.com/inbox';

/** Tema del panel de Gesicom: data-theme en <html> (oscuro si no dice claro). */
export function temaDeGesicom() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/** Cliente para prellenar el pedido con lo que mande el panel (solo texto, nada más). */
function clienteDesde(datos) {
  if (!datos || typeof datos !== 'object') return null;
  const texto = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, 200) : '');
  const cliente = {
    nombre_cliente: texto(datos.nombre),
    telefono: texto(datos.telefono || datos.contacto).replace(/[^\d+]/g, ''),
    ciudad: texto(datos.ciudad),
    direccion: texto(datos.direccion),
  };
  return cliente.nombre_cliente || cliente.telefono ? cliente : null;
}

/**
 * Venta por WhatsApp: la bandeja, el agente de IA, el CRM y el resto de
 * whatsapp-saas, a pantalla completa. Sin marco ni encabezado propio: el
 * botón "Volver a Gestión Comercial" está dentro del panel y avisa por
 * postMessage. El panel usa el mismo tema (claro u oscuro) que Gesicom.
 *
 * Mensajes que entiende del panel:
 * - gesicom:volver
 * - gesicom:listo
 * - gesicom:chat { contacto: { nombre, telefono } | null }  → chat abierto
 * - gesicom:crear-pedido { cliente?: { nombre, telefono, ciudad, direccion } }
 * - gesicom:abrir-pedido { pedido: { id, numero } }
 * Al estar listo, Gesicom le avisa qué puede hacer (gesicom:capacidades).
 * El pedido se carga con el modal de siempre y siempre queda con origen WhatsApp.
 */
export function PanelWhatsappSaas({ onVolver, onCrearPedido, onAbrirPedido, url = WHATSAPP_PANEL_URL }) {
  const [cargando, setCargando] = useState(true);
  const marco = useRef(null);
  const chatAbierto = useRef(null);
  const origenPanel = new URL(url, window.location.href).origin;
  const acciones = useRef({});
  acciones.current = { onVolver, onCrearPedido, onAbrirPedido };

  useEffect(() => {
    const mandar = (data) => marco.current?.contentWindow?.postMessage(data, origenPanel);
    const mandarTema = () => mandar({ tipo: 'gesicom:tema', tema: temaDeGesicom() });
    const alRecibir = (evento) => {
      // Solo el panel incrustado, nunca otra ventana.
      if (evento.origin !== origenPanel || evento.source !== marco.current?.contentWindow) return;
      const { tipo, ...datos } = evento.data || {};
      const { onVolver: volver, onCrearPedido: crear, onAbrirPedido: abrirPedido } = acciones.current;
      if (tipo === 'gesicom:volver') volver?.();
      else if (tipo === 'gesicom:listo') {
        mandar({ tipo: 'gesicom:capacidades', crear_pedido: !!crear, abrir_pedido: !!abrirPedido });
        mandarTema();
      } else if (tipo === 'gesicom:chat') chatAbierto.current = clienteDesde(datos.contacto);
      else if (tipo === 'gesicom:crear-pedido') crear?.(clienteDesde(datos.cliente) || chatAbierto.current);
      else if (tipo === 'gesicom:abrir-pedido' && datos.pedido?.id != null) {
        const id = Number(datos.pedido.id);
        if (Number.isInteger(id) && id > 0) {
          Promise.resolve(abrirPedido?.({ id, numero: datos.pedido.numero ? String(datos.pedido.numero) : null }))
            .catch((e) => mandar({ tipo: 'gesicom:aviso', texto: e?.message || 'No se pudo abrir el pedido.' }));
        }
      }
    };
    window.addEventListener('message', alRecibir);
    const observador = new MutationObserver(mandarTema);
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    // Mientras el panel ocupa la pantalla, la página de abajo no se desplaza.
    const desborde = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('message', alRecibir);
      observador.disconnect();
      document.body.style.overflow = desborde;
    };
  }, [origenPanel]);

  return (
    <section className="wv-saas" aria-label="Venta por WhatsApp">
      {cargando && (
        <p className="wv-saas-loading" role="status">
          <Loader2 size={20} className="animate-spin" aria-hidden="true" /> Abriendo tu bandeja de WhatsApp…
        </p>
      )}
      <iframe
        ref={marco}
        src={url}
        title="Bandeja de Venta por WhatsApp"
        allow="clipboard-write"
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setCargando(false)}
      />
      {onCrearPedido && !cargando && (
        <button
          type="button"
          className="wv-saas-pedido"
          onClick={() => onCrearPedido(chatAbierto.current)}
          title="Cargar un pedido de WhatsApp para el chat abierto"
        >
          <ShoppingBag size={18} aria-hidden="true" /> Crear pedido
        </button>
      )}
    </section>
  );
}
