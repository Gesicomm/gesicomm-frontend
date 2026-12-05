import { useEffect, useRef, useState } from 'react';
import { Camera, Paperclip, Send, Smile } from 'lucide-react';
import { EmojiPicker } from './EmojiPicker';
import { ProductPicker, precioDe } from './ProductPicker';
import { AttachMenu } from './AttachMenu';
import { CameraCapture, esTactil, hayCamaraWeb } from './CameraCapture';
import { guaranies } from '../../utils/formato';
import { aceptados } from '../../utils/archivos';

const MAX = 4096;

/**
 * Barra de escritura estilo WhatsApp: emoji y texto en una “píldora”, clip
 * (documento, fotos y videos, cámara, respuesta rápida, producto), cámara
 * directa y botón de enviar. Enter envía y Shift+Enter agrega una línea.
 * Una respuesta rápida sin editar viaja como `plantilla_id` (el backend
 * completa las variables). Los archivos pasan a la vista previa (`alAdjuntar`).
 * La ventana de 24 h la decide el servidor (`ventanaAbierta`).
 */
export function Composer({ ventanaAbierta, plantillas, alEnviar, alAdjuntar, limites, deshabilitado, borradorInicial, alCambiarBorrador }) {
  const [texto, setTexto] = useState(borradorInicial || '');
  const [plantilla, setPlantilla] = useState(null);
  const [abierto, setAbierto] = useState(null); // 'emoji' | 'adjuntar' | 'productos' | 'respuestas' | 'camara'
  const ref = useRef(null);
  const documento = useRef(null);
  const galeria = useRef(null);
  const camaraNativa = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [texto]);

  const cambiar = (v) => { setTexto(v); setPlantilla(null); alCambiarBorrador?.(v); };
  const insertar = (fragmento) => {
    const el = ref.current;
    const inicio = el?.selectionStart ?? texto.length;
    const fin = el?.selectionEnd ?? texto.length;
    cambiar(`${texto.slice(0, inicio)}${fragmento}${texto.slice(fin)}`.slice(0, MAX));
    setAbierto(null);
    requestAnimationFrame(() => el?.focus());
  };
  const enviar = () => {
    const limpio = texto.trim();
    if (!limpio || deshabilitado || !ventanaAbierta) return;
    alEnviar(plantilla && plantilla.mensaje === texto ? { plantilla_id: plantilla.id, texto: limpio } : { texto: limpio });
    setTexto(''); setPlantilla(null); alCambiarBorrador?.('');
  };
  const elegidos = (e) => { const files = [...(e.target.files || [])]; e.target.value = ''; if (files.length) alAdjuntar(files); };
  const abrirCamara = () => {
    setAbierto(null);
    // En celulares, la cámara del sistema; en computadoras, la de la página.
    if (esTactil() || !hayCamaraWeb()) camaraNativa.current?.click();
    else setAbierto('camara');
  };
  const elegirAdjunto = (id) => {
    if (id === 'documento') { setAbierto(null); documento.current?.click(); }
    else if (id === 'galeria') { setAbierto(null); galeria.current?.click(); }
    else if (id === 'camara') abrirCamara();
    else setAbierto(id);
  };

  if (!ventanaAbierta) {
    return (
      <div className="wv-composer wv-composer--closed" role="note">
        Pasaron más de 24 h desde el último mensaje del cliente. Para retomar la conversación enviá un mensaje de flujo con plantilla aprobada (datos del contacto → Flujos).
      </div>
    );
  }
  const alternar = (p) => setAbierto((a) => (a === p ? null : p));
  return (
    <form className="wv-composer" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <input ref={documento} type="file" hidden multiple accept={aceptados(limites, ['document', 'audio'])} onChange={elegidos} data-testid="wv-input-documento" />
      <input ref={galeria} type="file" hidden multiple accept="image/*,video/mp4,video/3gpp" onChange={elegidos} data-testid="wv-input-galeria" />
      <input ref={camaraNativa} type="file" hidden accept="image/*" capture="environment" onChange={elegidos} data-testid="wv-input-camara" />
      {abierto === 'emoji' && <EmojiPicker alElegir={insertar} />}
      {abierto === 'adjuntar' && <AttachMenu alElegir={elegirAdjunto} />}
      {abierto === 'productos' && <ProductPicker alElegir={(p) => insertar(`${p.nombre}${precioDe(p) != null ? ` – ${guaranies(precioDe(p))}` : ''}`)} />}
      {abierto === 'respuestas' && (
        <div className="wv-popover wv-quick-replies" role="menu" aria-label="Respuestas rápidas">
          {plantillas.length ? plantillas.map((p) => (
            <button key={p.id} type="button" role="menuitem" onClick={() => { setTexto(p.mensaje); setPlantilla(p); setAbierto(null); ref.current?.focus(); }}>
              <strong>{p.nombre}</strong>{p.categoria && <small>{p.categoria}</small>}<span>{p.mensaje}</span>
            </button>
          )) : <p className="wv-help">Todavía no hay respuestas rápidas. Creálas en datos del contacto → Plantillas.</p>}
        </div>
      )}
      {abierto === 'camara' && <CameraCapture alCerrar={() => setAbierto(null)} alCapturar={(f) => { setAbierto(null); alAdjuntar([f]); }} />}
      <div className="wv-pill">
        <button type="button" className="wv-pill-btn" aria-label="Emojis" aria-expanded={abierto === 'emoji'} onClick={() => alternar('emoji')}><Smile size={22} /></button>
        <textarea ref={ref} rows={1} aria-label="Mensaje" placeholder="Mensaje" value={texto} maxLength={MAX} disabled={deshabilitado}
          onChange={(e) => cambiar(e.target.value)}
          onPaste={(e) => { const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); alAdjuntar(files); } }}
          onKeyDown={(e) => {
            // En celulares Enter agrega una línea (como WhatsApp); en computadoras envía.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !esTactil()) { e.preventDefault(); enviar(); }
            if (e.key === 'Escape') setAbierto(null);
          }} />
        <button type="button" className="wv-pill-btn" aria-label="Adjuntar" aria-expanded={abierto === 'adjuntar'} onClick={() => alternar('adjuntar')}><Paperclip size={21} /></button>
        {!texto.trim() && <button type="button" className="wv-pill-btn" aria-label="Cámara" onClick={abrirCamara}><Camera size={21} /></button>}
      </div>
      <button type="submit" className="wv-send" aria-label="Enviar mensaje" disabled={deshabilitado || !texto.trim()}><Send size={20} /></button>
    </form>
  );
}
