import { memo, useRef } from 'react';
import { fechaCorta, iniciales, nombreDe, vistaPrevia } from '../../utils/formato';

const PRESION_LARGA = 450;

/**
 * Fila de la lista (alto fijo: la lista está virtualizada). Se re-renderiza solo si cambia su conversación.
 * En pantallas táctiles, mantener presionado selecciona (como WhatsApp); con
 * una selección activa, tocar agrega o quita.
 */
export const ConversationItem = memo(function ConversationItem({ conversacion: c, activa, seleccionada, modoSeleccion, etiquetasPorId, alAbrir, alSeleccionar, alto }) {
  const timer = useRef(null);
  const larga = useRef(false);
  const cancelar = () => { clearTimeout(timer.current); timer.current = null; };
  const presionar = (e) => {
    if (e.pointerType !== 'touch') return;
    larga.current = false;
    cancelar();
    timer.current = setTimeout(() => { larga.current = true; navigator.vibrate?.(15); alSeleccionar(c.id); }, PRESION_LARGA);
  };
  const tocar = () => {
    if (larga.current) { larga.current = false; return; }
    if (modoSeleccion) alSeleccionar(c.id); else alAbrir(c);
  };
  const etiquetas = c.etiquetas.map((id) => etiquetasPorId[id]).filter(Boolean).slice(0, 2);
  return (
    <div className={`wv-conv${activa ? ' is-active' : ''}${c.no_leidos ? ' is-unread' : ''}${seleccionada ? ' is-selected' : ''}`} style={{ height: alto }} role="listitem">
      <input type="checkbox" className="wv-conv-check" aria-label={`Seleccionar ${nombreDe(c)}`} checked={seleccionada} onChange={() => alSeleccionar(c.id)} />
      <button type="button" className="wv-conv-main" onClick={tocar} aria-current={activa ? 'true' : undefined}
        onPointerDown={presionar} onPointerUp={cancelar} onPointerCancel={cancelar} onPointerMove={(e) => { if (e.pointerType === 'touch' && (Math.abs(e.movementX) > 4 || Math.abs(e.movementY) > 4)) cancelar(); }}
        onContextMenu={(e) => { if (timer.current || larga.current) e.preventDefault(); }}>
        <span className="wv-avatar" aria-hidden="true">{iniciales(c)}</span>
        <span className="wv-conv-body">
          <span className="wv-conv-top">
            <strong className="wv-conv-name">{nombreDe(c)}</strong>
            <time className="wv-conv-time" dateTime={c.ultima_actividad}>{fechaCorta(c.ultima_actividad)}</time>
          </span>
          <span className="wv-conv-bottom">
            <span className="wv-conv-preview">
              {c.ultimo_mensaje?.direccion === 'saliente' && <span className={`wv-tick wv-tick--${c.ultimo_mensaje.estado}`} aria-hidden="true">✓✓</span>}
              {vistaPrevia(c.ultimo_mensaje)}
            </span>
            {c.no_leidos > 0 && <span className="wv-badge" aria-label={`${c.no_leidos} sin leer`}>{c.no_leidos > 99 ? '99+' : c.no_leidos}</span>}
          </span>
          {(etiquetas.length > 0 || c.estado_comercial) && (
            <span className="wv-conv-tags">
              {c.estado_comercial && <span className="wv-chip wv-chip--estado">{c.estado_comercial}</span>}
              {etiquetas.map((e) => <span key={e.id} className="wv-chip" style={{ '--chip': e.color || undefined }}>{e.nombre}</span>)}
            </span>
          )}
        </span>
      </button>
    </div>
  );
});
