import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { whatsappVentasService, errorDe } from '../../services/whatsappVentas.service';
import { fechaCorta } from '../../utils/formato';

const ESTADO = { en_cola: 'En cola', procesando: 'Enviando', completada: 'Completada', cancelada: 'Cancelada', fallida: 'Falló' };
const activa = (d) => d.estado === 'en_cola' || d.estado === 'procesando';

/** Historial de envíos masivos con progreso en tiempo real, cancelación y detalle de errores. */
export function BulkProgress({ difusiones, alCargar, alCancelar, alCerrar, servicio = whatsappVentasService }) {
  const [detalle, setDetalle] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { servicio.listarDifusiones().then((r) => alCargar(r.items)).catch((e) => setError(errorDe(e))); }, [servicio, alCargar]);
  const lista = Object.values(difusiones).sort((a, b) => Date.parse(b.creada) - Date.parse(a.creada));
  const verErrores = async (id) => {
    try { setDetalle(await servicio.verDifusion(id)); } catch (e) { setError(errorDe(e)); }
  };
  return (
    <div className="wv-overlay" role="dialog" aria-modal="true" aria-labelledby="wv-difusiones" onKeyDown={(e) => e.key === 'Escape' && alCerrar()}>
      <div className="wv-dialog wv-dialog--wide">
        <header><h3 id="wv-difusiones">Envíos masivos</h3><button type="button" aria-label="Cerrar" onClick={alCerrar}><X size={18} /></button></header>
        {error && <p className="wv-inline-error" role="alert">{error}</p>}
        {!lista.length && <p className="wv-help">Todavía no hay envíos masivos.</p>}
        <ul className="wv-bulk-list">
          {lista.map((d) => {
            const hechos = d.enviados + d.fallidos + d.omitidos + d.cancelados;
            const pct = d.total ? Math.round((hechos / d.total) * 100) : 0;
            return (
              <li key={d.id}>
                <div className="wv-bulk-row">
                  <strong>{d.tipo === 'flujos' ? 'Mensajes de flujos' : 'Respuesta rápida'}</strong>
                  <span className={`wv-chip wv-chip--${d.estado}`}>{ESTADO[d.estado] || d.estado}</span>
                  <span className="wv-help">{fechaCorta(d.creada)}</span>
                </div>
                <progress max={100} value={pct} aria-label={`Progreso ${pct}%`} />
                <div className="wv-bulk-row wv-help">
                  <span>{d.enviados} enviados · {d.fallidos} fallidos · {d.omitidos} omitidos{d.cancelados ? ` · ${d.cancelados} cancelados` : ''} de {d.total}</span>
                  {(d.fallidos > 0 || d.omitidos > 0) && <button type="button" className="wv-link" onClick={() => verErrores(d.id)}>Ver detalle</button>}
                  {activa(d) && <button type="button" className="wv-link wv-link--danger" onClick={() => alCancelar(d.id)}>Cancelar pendientes</button>}
                </div>
              </li>
            );
          })}
        </ul>
        {detalle && (
          <div className="wv-bulk-errors">
            <h4>Destinatarios con problemas</h4>
            <ul>{detalle.errores.map((x) => <li key={x.contacto}><strong>{x.nombre || `+${x.contacto}`}</strong> — {x.estado === 'omitido' ? 'Omitido' : 'Falló'}: {x.ultimo_error}</li>)}</ul>
            <button type="button" className="wv-outline" onClick={() => setDetalle(null)}>Cerrar detalle</button>
          </div>
        )}
      </div>
    </div>
  );
}
