import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Loader2, MessageCircle, Settings2, X } from 'lucide-react';

// Panel de WhatsApp (proyecto whatsapp-saas). Toma la sesión de Gesicom sola:
// la cookie accessToken vale para todo *.gesicomm.com y su servidor la canjea.
export const WHATSAPP_PANEL_URL = import.meta.env.VITE_WHATSAPP_PANEL_URL || 'https://whatsapp.gesicomm.com/inbox';

/**
 * Venta por WhatsApp con el número ya conectado: la bandeja, el agente de IA,
 * el CRM y el resto de whatsapp-saas, dentro del panel de Gesicom.
 */
export function PanelWhatsappSaas({ onVolver, url = WHATSAPP_PANEL_URL, conexiones }) {
  const [cargando, setCargando] = useState(true);
  const [verConexiones, setVerConexiones] = useState(false);
  // Al conectar o desconectar un canal el panel se recarga para tomar el cambio.
  const [version, setVersion] = useState(0);
  const dialogo = useRef(null);
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (verConexiones && !d.open) d.showModal?.();
    if (!verConexiones && d.open) d.close?.();
  }, [verConexiones]);
  const alCambiar = () => { setCargando(true); setVersion((v) => v + 1); };
  return (
    <section className="wv-saas" aria-labelledby="wv-saas-title">
      <header className="wv-topbar">
        <button type="button" className="wv-return" onClick={onVolver}>
          <ArrowLeft size={17} aria-hidden="true" /> Gestión Comercial
        </button>
        <h2 id="wv-saas-title"><MessageCircle size={20} aria-hidden="true" /> Venta por WhatsApp</h2>
        <span className="wv-spacer" />
        {conexiones && (
          <button type="button" className="wv-outline" onClick={() => setVerConexiones(true)}>
            <Settings2 size={15} aria-hidden="true" /> <span>Canales</span>
          </button>
        )}
        <a className="wv-outline" href={url} target="_blank" rel="noopener">
          <ExternalLink size={15} aria-hidden="true" /> <span>Abrir en otra pestaña</span>
        </a>
      </header>
      <div className="wv-saas-frame">
        {cargando && (
          <p className="wv-saas-loading" role="status">
            <Loader2 size={20} className="animate-spin" aria-hidden="true" /> Abriendo tu bandeja de WhatsApp…
          </p>
        )}
        <iframe
          key={version}
          src={url}
          title="Bandeja de Venta por WhatsApp"
          allow="clipboard-write"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setCargando(false)}
        />
      </div>
      {conexiones && (
        <dialog ref={dialogo} className="wv-canales-dialogo" aria-labelledby="wv-canales-titulo" onClose={() => setVerConexiones(false)}>
          <header>
            <h2 id="wv-canales-titulo">Canales conectados</h2>
            <button type="button" className="wv-outline" onClick={() => setVerConexiones(false)} aria-label="Cerrar">
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="wv-canales-cuerpo">{verConexiones && conexiones(alCambiar)}</div>
        </dialog>
      )}
    </section>
  );
}
