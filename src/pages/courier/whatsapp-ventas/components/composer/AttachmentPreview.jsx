import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Mic, Plus, Send, Trash2, X } from 'lucide-react';
import { aceptados, revisar, tamano } from '../../utils/archivos';

/**
 * Vista previa antes de enviar (hasta 10 archivos): miniaturas, descripción
 * para la foto/video/documento elegido y avisos de tipo o tamaño.
 * Cada archivo sale como un mensaje propio, como en WhatsApp.
 */
export function AttachmentPreview({ archivos, limites, alAgregar, alQuitar, alEnviar, alCerrar }) {
  const [actual, setActual] = useState(0);
  const [descripciones, setDescripciones] = useState({});
  const mas = useRef(null);
  const urls = useMemo(() => archivos.map((a) => (/^(image|video)\//.test(a.type) ? URL.createObjectURL(a) : null)), [archivos]);
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls]);
  useEffect(() => { if (actual >= archivos.length) setActual(Math.max(0, archivos.length - 1)); }, [archivos.length, actual]);

  const revisiones = archivos.map((a) => revisar(a, limites));
  const errores = revisiones.filter((r) => r.error).map((r) => r.error);
  const a = archivos[actual];
  const r = revisiones[actual];
  if (!a) return null;
  const enviar = () => alEnviar(archivos.map((x, i) => ({ archivo: x, tipo: revisiones[i].tipo, texto: revisiones[i].tipo === 'audio' ? '' : (descripciones[i] || '').trim() })));

  return (
    <div className="wv-preview-sheet" role="dialog" aria-modal="true" aria-label="Enviar archivos" onKeyDown={(e) => e.key === 'Escape' && alCerrar()}>
      <header>
        <button type="button" className="wv-icon-btn" aria-label="Cancelar" onClick={alCerrar}><X size={20} /></button>
        <strong>{archivos.length === 1 ? (a.name || 'Archivo') : `${actual + 1} de ${archivos.length}`}</strong>
        <button type="button" className="wv-icon-btn" aria-label={`Quitar ${a.name || 'archivo'}`} onClick={() => alQuitar(actual)}><Trash2 size={18} /></button>
      </header>
      <div className="wv-preview-stage">
        {r.tipo === 'image' || (!r.tipo && a.type.startsWith('image/'))
          ? <img src={urls[actual]} alt={a.name || 'Vista previa'} />
          : r.tipo === 'video' ? <video src={urls[actual]} controls playsInline />
            : (
              <div className="wv-preview-file">
                {r.tipo === 'audio' ? <Mic size={42} aria-hidden="true" /> : <FileText size={42} aria-hidden="true" />}
                <strong>{a.name || 'Archivo'}</strong>
                <span>{tamano(a.size)}</span>
              </div>
            )}
      </div>
      {errores.length > 0 && <ul className="wv-inline-error wv-preview-errors" role="alert">{errores.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="wv-preview-bottom">
        {r.tipo !== 'audio' && (
          <input className="wv-preview-caption" aria-label="Descripción" placeholder="Añadí una descripción…" maxLength={1024} value={descripciones[actual] || ''}
            onChange={(e) => setDescripciones((d) => ({ ...d, [actual]: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter' && !errores.length) enviar(); }} />
        )}
        <div className="wv-preview-strip">
          {archivos.map((x, i) => (
            <button key={`${x.name}-${i}`} type="button" className={`wv-thumb${i === actual ? ' is-active' : ''}${revisiones[i].error ? ' is-error' : ''}`} aria-label={`Ver ${x.name || 'archivo'}`} onClick={() => setActual(i)}>
              {urls[i] && x.type.startsWith('image/') ? <img src={urls[i]} alt="" /> : <FileText size={18} aria-hidden="true" />}
            </button>
          ))}
          {archivos.length < 10 && <button type="button" className="wv-thumb wv-thumb--add" aria-label="Agregar archivos" onClick={() => mas.current?.click()}><Plus size={18} /></button>}
          <input ref={mas} type="file" hidden multiple accept={`image/*,${aceptados(limites)}`} onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) alAgregar(f); }} />
          <span className="wv-spacer" />
          <button type="button" className="wv-send" aria-label={`Enviar ${archivos.length === 1 ? 'archivo' : `${archivos.length} archivos`}`} disabled={errores.length > 0} onClick={enviar}><Send size={20} /></button>
        </div>
      </div>
    </div>
  );
}
