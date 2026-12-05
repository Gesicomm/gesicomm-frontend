import { useState } from 'react';
import { X } from 'lucide-react';
import { errorDe } from '../../services/whatsappVentas.service';
import { FlowPicker } from '../flows/FlowPicker';

/**
 * Envío masivo o etiquetado masivo. Una sola solicitud: el backend congela
 * los destinatarios, encola el trabajo y reporta el progreso por tiempo real.
 */
export function BulkDialog({ modo, bulk, catalogos, alCerrar, alCreada }) {
  const [tipo, setTipo] = useState('flujos');
  const [plantillaId, setPlantillaId] = useState('');
  const [agregar, setAgregar] = useState([]);
  const [quitar, setQuitar] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const destino = bulk.todosLosResultados ? 'todos los resultados del filtro actual' : `${bulk.seleccion.size} conversaciones`;

  const ejecutar = async (fn) => {
    setOcupado(true); setError('');
    try { await fn(); } catch (e) { setError(errorDe(e)); } finally { setOcupado(false); }
  };
  const alternar = (lista, set, id) => set(lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);

  return (
    <div className="wv-overlay" role="dialog" aria-modal="true" aria-labelledby="wv-bulk-title" onKeyDown={(e) => e.key === 'Escape' && !ocupado && alCerrar()}>
      <div className="wv-dialog wv-dialog--wide">
        <header><h3 id="wv-bulk-title">{modo === 'etiquetar' ? 'Etiquetar' : 'Enviar'} a {destino}</h3><button type="button" aria-label="Cerrar" disabled={ocupado} onClick={alCerrar}><X size={18} /></button></header>
        {modo === 'etiquetar' ? (
          <>
            <p className="wv-help">Agregar</p>
            <div className="wv-tag-editor">{catalogos.etiquetas.map((t) => <button key={t.id} type="button" className={`wv-chip wv-chip--toggle${agregar.includes(t.id) ? ' is-on' : ''}`} aria-pressed={agregar.includes(t.id)} onClick={() => { alternar(agregar, setAgregar, t.id); setQuitar((q) => q.filter((x) => x !== t.id)); }}>{t.nombre}</button>)}</div>
            <p className="wv-help">Quitar</p>
            <div className="wv-tag-editor">{catalogos.etiquetas.map((t) => <button key={t.id} type="button" className={`wv-chip wv-chip--toggle${quitar.includes(t.id) ? ' is-on' : ''}`} aria-pressed={quitar.includes(t.id)} onClick={() => { alternar(quitar, setQuitar, t.id); setAgregar((a) => a.filter((x) => x !== t.id)); }}>{t.nombre}</button>)}</div>
            <button type="button" className="wv-primary" disabled={ocupado || (!agregar.length && !quitar.length)}
              onClick={() => ejecutar(async () => { const r = await bulk.etiquetar({ agregar, quitar }); alCreada(`Etiquetas actualizadas en ${r.actualizadas ?? r.total ?? 'las'} conversaciones.`); })}>
              {ocupado ? 'Aplicando…' : 'Aplicar etiquetas'}
            </button>
          </>
        ) : (
          <>
            <div className="wv-segmented" role="radiogroup" aria-label="Tipo de envío">
              <button type="button" role="radio" aria-checked={tipo === 'flujos'} className={tipo === 'flujos' ? 'is-active' : ''} onClick={() => setTipo('flujos')}>Mensajes de flujos</button>
              <button type="button" role="radio" aria-checked={tipo === 'plantilla'} className={tipo === 'plantilla' ? 'is-active' : ''} onClick={() => setTipo('plantilla')}>Respuesta rápida</button>
            </div>
            {tipo === 'flujos' ? (
              <>
                <p className="wv-help">Fuera de las 24 h, cada mensaje sale con su plantilla aprobada por Meta; si no la tiene, ese contacto queda registrado como fallido.</p>
                <FlowPicker flujos={catalogos.flujos} ocupado={ocupado} textoBoton="Iniciar envío"
                  alEnviar={(faseIds) => ejecutar(async () => { const d = await bulk.crearDifusion({ tipo: 'flujos', faseIds }); alCreada(`Envío iniciado para ${d.total} contactos.`, d); })} />
              </>
            ) : (
              <>
                <p className="wv-help">Las respuestas rápidas solo llegan a contactos con la ventana de 24 h abierta; el resto se informa como omitido.</p>
                <select className="wv-input" aria-label="Respuesta rápida" value={plantillaId} onChange={(e) => setPlantillaId(e.target.value)}>
                  <option value="">Elegí una respuesta rápida</option>
                  {catalogos.plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
                <button type="button" className="wv-primary" disabled={ocupado || !plantillaId}
                  onClick={() => ejecutar(async () => { const d = await bulk.crearDifusion({ tipo: 'plantilla', plantillaId: Number(plantillaId) }); alCreada(`Envío iniciado para ${d.total} contactos.`, d); })}>
                  {ocupado ? 'Iniciando…' : 'Iniciar envío'}
                </button>
              </>
            )}
          </>
        )}
        {error && <p className="wv-inline-error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
