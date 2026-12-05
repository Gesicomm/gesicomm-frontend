import { useState } from 'react';
import { Send, Zap } from 'lucide-react';

/**
 * Elección de mensajes de flujos (motor existente de Gesicom).
 * Política explícita para varios mensajes: se envían en el orden elegido
 * (el número a la izquierda) y, si uno falla para un contacto, los
 * siguientes no se envían a ese contacto. La aplica el backend.
 */
export function FlowPicker({ flujos, alEnviar, ocupado, textoBoton = 'Enviar', maximo = 10, unico = false }) {
  const [elegidas, setElegidas] = useState([]);
  const alternar = (id) => setElegidas((l) => {
    if (l.includes(id)) return l.filter((x) => x !== id);
    if (unico) return [id];
    return l.length >= maximo ? l : [...l, id];
  });
  const enviar = async () => {
    try { await alEnviar(elegidas); setElegidas([]); } catch { /* el error lo muestra quien envía */ }
  };
  if (!flujos.length) return <p className="wv-help">No hay flujos activos. Podés crearlos desde Flujos de WhatsApp.</p>;
  return (
    <div className="wv-flow-picker">
      {flujos.map((f) => (
        <details key={f.id} className="wv-flow">
          <summary><Zap size={15} aria-hidden="true" /><strong>{f.nombre}</strong><span>{f.fases?.length || 0}</span></summary>
          {[...(f.fases || [])].filter((fa) => fa.activo !== false).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0)).map((fa) => {
            const posicion = elegidas.indexOf(fa.id);
            return (
              <label key={fa.id} className={`wv-phase${posicion >= 0 ? ' is-on' : ''}`}>
                <input type="checkbox" checked={posicion >= 0} onChange={() => alternar(fa.id)} />
                {posicion >= 0 && !unico && <b className="wv-phase-order" aria-label={`Orden ${posicion + 1}`}>{posicion + 1}</b>}
                <span><strong>{fa.nombre}</strong><small>{fa.mensaje}</small></span>
              </label>
            );
          })}
        </details>
      ))}
      {elegidas.length > 1 && <p className="wv-help">Se envían en el orden indicado. Si uno falla, los siguientes no se envían a ese contacto.</p>}
      <button type="button" className="wv-primary" disabled={ocupado || !elegidas.length} onClick={enviar}><Send size={16} aria-hidden="true" />{ocupado ? 'Enviando…' : textoBoton}</button>
    </div>
  );
}
