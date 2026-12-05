import { useState } from 'react';
import { Check } from 'lucide-react';

/** Etiquetas de Gesicom (seguimiento_etiquetas) aplicadas a la conversación. */
export function TagEditor({ etiquetas, seleccionadas, alGuardar }) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const alternar = async (id) => {
    const nuevas = seleccionadas.includes(id) ? seleccionadas.filter((x) => x !== id) : [...seleccionadas, id];
    setGuardando(true); setError('');
    try { await alGuardar(nuevas); } catch (e) { setError(e.message || 'No se pudieron guardar las etiquetas.'); } finally { setGuardando(false); }
  };
  if (!etiquetas.length) return <p className="wv-help">No hay etiquetas activas. Se crean desde Flujos de WhatsApp.</p>;
  return (
    <div className="wv-tag-editor" aria-busy={guardando}>
      {etiquetas.map((t) => {
        const on = seleccionadas.includes(t.id);
        return (
          <button key={t.id} type="button" className={`wv-chip wv-chip--toggle${on ? ' is-on' : ''}`} style={{ '--chip': t.color || undefined }} aria-pressed={on} disabled={guardando} onClick={() => alternar(t.id)}>
            {on && <Check size={12} aria-hidden="true" />}{t.nombre}
          </button>
        );
      })}
      {error && <p className="wv-inline-error" role="alert">{error}</p>}
    </div>
  );
}
