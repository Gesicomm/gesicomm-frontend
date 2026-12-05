import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, MessageCircle, Smartphone } from 'lucide-react';
import { seguimientoService } from '../../../services/seguimiento.service';
import { ConexionWhatsapp } from '../ConexionWhatsapp';
import { whatsappVentasService, errorDe } from './services/whatsappVentas.service';
import { WorkspaceWhatsApp } from './WorkspaceWhatsApp';
import '../flujos-whatsapp.css';
import './whatsapp-ventas.css';

/**
 * Entrada del módulo. El backend decide si el número del comercio está
 * listo (`conectado` y `motivo`): el navegador no repite esas reglas.
 */
export function VentaWhatsApp({ onVolver, onCrearPedido, onAbrirPedido, servicio = whatsappVentasService, servicioConexion = seguimientoService }) {
  const [estado, setEstado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const verificar = useCallback(async () => {
    setCargando(true); setError('');
    try { setEstado(await servicio.estadoConexion()); } catch (e) { setEstado(null); setError(errorDe(e)); } finally { setCargando(false); }
  }, [servicio]);
  useEffect(() => { verificar(); }, [verificar]);

  if (!cargando && estado?.conectado) {
    return <WorkspaceWhatsApp onVolver={onVolver} onCrearPedido={onCrearPedido} onAbrirPedido={onAbrirPedido} servicio={servicio} limitesArchivos={estado.archivos} />;
  }
  return (
    <section className="wv-connection gc-panel" aria-labelledby="wv-connection-title">
      <button type="button" className="wv-return" onClick={onVolver}><ArrowLeft size={17} aria-hidden="true" /> Volver a Gestión Comercial</button>
      <div className="wv-connection-body">
        <span className="wv-connection-icon" aria-hidden="true"><MessageCircle size={34} /></span>
        <h2 id="wv-connection-title">{cargando ? 'Verificando tu número de WhatsApp' : 'Conectá tu WhatsApp para comenzar'}</h2>
        {cargando ? <p role="status"><Loader2 size={18} className="animate-spin" aria-hidden="true" /> Comprobando la conexión del comercio…</p>
          : error ? <><p role="alert">{error}</p><button type="button" className="wv-primary" onClick={verificar}>Reintentar verificación</button></>
            : (
              <>
                <p>Conectá el número de tu negocio para ver tus chats, atender clientes y cargar ventas.</p>
                {estado?.motivo && <p className="wv-connection-reason">{estado.motivo}</p>}
                <div className="wv-connection-options">
                  <h3><Smartphone size={18} aria-hidden="true" /> Número del comercio</h3>
                  <ConexionWhatsapp servicio={servicioConexion} onCambio={verificar} reconectar={!!estado?.conexion} />
                </div>
              </>
            )}
      </div>
    </section>
  );
}
