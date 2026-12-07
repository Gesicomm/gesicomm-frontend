import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

// Panel de WhatsApp (proyecto whatsapp-saas). Toma la sesión de Gesicom sola:
// la cookie accessToken vale para todo *.gesicomm.com y su servidor la canjea.
export const WHATSAPP_PANEL_URL = import.meta.env.VITE_WHATSAPP_PANEL_URL || 'https://chatbot.gesicomm.com/inbox';

/** Tema del panel de Gesicom: data-theme en <html> (oscuro si no dice claro). */
export function temaDeGesicom() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/**
 * Venta por WhatsApp: la bandeja, el agente de IA, el CRM y el resto de
 * whatsapp-saas, a pantalla completa. Sin marco ni encabezado propio: el
 * botón "Volver a Gestión Comercial" está dentro del panel y avisa por
 * postMessage. El panel usa el mismo tema (claro u oscuro) que Gesicom.
 */
export function PanelWhatsappSaas({ onVolver, url = WHATSAPP_PANEL_URL }) {
  const [cargando, setCargando] = useState(true);
  const marco = useRef(null);
  const origenPanel = new URL(url, window.location.href).origin;
  const volver = useRef(onVolver);
  volver.current = onVolver;

  useEffect(() => {
    const mandarTema = () => marco.current?.contentWindow?.postMessage({ tipo: 'gesicom:tema', tema: temaDeGesicom() }, origenPanel);
    const alRecibir = (evento) => {
      // Solo el panel incrustado, nunca otra ventana.
      if (evento.origin !== origenPanel || evento.source !== marco.current?.contentWindow) return;
      const tipo = evento.data?.tipo;
      if (tipo === 'gesicom:volver') volver.current?.();
      else if (tipo === 'gesicom:listo') mandarTema();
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
    </section>
  );
}
