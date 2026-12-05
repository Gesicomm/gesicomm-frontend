import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, MessageCircle, Smartphone } from 'lucide-react';
import { seguimientoService } from '../../../services/seguimiento.service';
import { ConexionWhatsapp } from '../ConexionWhatsapp';
import { ConexionCanalesMeta } from '../ConexionCanalesMeta';
import { whatsappVentasService, errorDe } from './services/whatsappVentas.service';
import { PanelWhatsappSaas } from './PanelWhatsappSaas';
import '../flujos-whatsapp.css';
import './whatsapp-ventas.css';

/**
 * Entrada del módulo. El backend decide si el número del comercio está
 * listo (`conectado` y `motivo`): el navegador no repite esas reglas.
 */
export function VentaWhatsApp({ onVolver, servicio = whatsappVentasService, servicioConexion = seguimientoService }) {
  const [estado, setEstado] = useState(null);
  // Instagram es opcional: si su consulta falla, el resto sigue funcionando.
  const [canales, setCanales] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const verificar = useCallback(async () => {
    setCargando(true); setError('');
    const [wa, meta] = await Promise.allSettled([servicio.estadoConexion(), servicioConexion.getCanales?.()]);
    if (wa.status === 'fulfilled') setEstado(wa.value); else { setEstado(null); setError(errorDe(wa.reason)); }
    setCanales(meta.status === 'fulfilled' ? meta.value || null : null);
    setCargando(false);
  }, [servicio, servicioConexion]);
  useEffect(() => { verificar(); }, [verificar]);

  // Con WhatsApp o Instagram conectado se abre el panel (whatsapp-saas). La
  // bandeja propia (WorkspaceWhatsApp) queda en el código pero ya no se muestra acá.
  if (!cargando && (estado?.conectado || canales?.instagram)) {
    return (
      <PanelWhatsappSaas
        onVolver={onVolver}
        conexiones={(alCambiar) => (
          <>
            <h3><Smartphone size={18} aria-hidden="true" /> WhatsApp</h3>
            <ConexionWhatsapp servicio={servicioConexion} onCambio={alCambiar} />
            <h3>Instagram y Facebook</h3>
            <ConexionCanalesMeta servicio={servicioConexion} onCambio={alCambiar} />
          </>
        )}
      />
    );
  }
  return (
    <section className="wv-connection gc-panel" aria-labelledby="wv-connection-title">
      <button type="button" className="wv-return" onClick={onVolver}><ArrowLeft size={17} aria-hidden="true" /> Volver a Gestión Comercial</button>
      <div className="wv-connection-body">
        <span className="wv-connection-icon" aria-hidden="true"><MessageCircle size={34} /></span>
        <h2 id="wv-connection-title">{cargando ? 'Verificando tu número de WhatsApp' : 'Conectá tus canales para comenzar'}</h2>
        {cargando ? <p role="status"><Loader2 size={18} className="animate-spin" aria-hidden="true" /> Comprobando la conexión del comercio…</p>
          : error ? <><p role="alert">{error}</p><button type="button" className="wv-primary" onClick={verificar}>Reintentar verificación</button></>
            : (
              <>
                <p>Conectá el número de tu negocio o tu Instagram para ver tus chats, atender clientes y cargar ventas en una sola bandeja.</p>
                {estado?.motivo && <p className="wv-connection-reason">{estado.motivo}</p>}
                <div className="wv-connection-options">
                  <h3><Smartphone size={18} aria-hidden="true" /> Número del comercio</h3>
                  <ConexionWhatsapp servicio={servicioConexion} onCambio={verificar} reconectar={!!estado?.conexion} />
                </div>
                {servicioConexion.getCanales && (
                  <div className="wv-connection-options">
                    <h3>Instagram y Facebook</h3>
                    <ConexionCanalesMeta servicio={servicioConexion} onCambio={verificar} />
                  </div>
                )}
              </>
            )}
      </div>
    </section>
  );
}
