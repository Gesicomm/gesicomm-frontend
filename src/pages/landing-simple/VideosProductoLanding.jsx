import React, { useRef, useState } from 'react';
import { Film, RotateCcw, Upload, X } from 'lucide-react';
import { getMediaUrl } from '../../services/api';
import { MAX_VIDEOS_FICHA, tipoMedioFicha } from './datosRuntime';

const MAX_MB = 25;
const ACEPTA = 'video/mp4,video/webm,image/gif';

/**
 * Videos y GIFs del producto en ESTA landing (Vista producto → Galería).
 * Igual que ImagenesProductoLanding: mientras no se toca, muestra los del
 * producto (Producto.ficha_datos.videos, se cargan en Editar producto); al
 * cambiar algo queda una lista propia en `videos_landing` (también vacía:
 * "en esta landing no van"). Se ven en su propia sección debajo de la ficha,
 * nunca en la galería de fotos (ver asegurarSeccionVideos en el runtime).
 *
 * @param onSubir (archivo) => Promise<{ url, tipo }>. null mientras la
 *   landing no está guardada: ahí solo se puede pegar un link.
 */
export default function VideosProductoLanding({ item, onCambiar, onSubir = null }) {
  const input = useRef(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const propia = Array.isArray(item.videos_landing);
  const delProducto = Array.isArray(item.ficha_datos?.videos) ? item.ficha_datos.videos : [];
  const lista = (propia ? item.videos_landing : delProducto)
    .map(v => (typeof v === 'string' ? { url: v } : v))
    .filter(v => v?.url && tipoMedioFicha(v.url, v.tipo));
  const lleno = lista.length >= MAX_VIDEOS_FICHA;
  const guardar = nueva => onCambiar('videos_landing', nueva.map(v => ({ url: v.url, tipo: tipoMedioFicha(v.url, v.tipo), titulo: v.titulo || '' })));

  async function subir(event) {
    const archivo = event.target.files?.[0];
    event.target.value = '';
    if (!archivo || !onSubir) return;
    if (!['video/mp4', 'video/webm', 'image/gif'].includes(archivo.type)) { setError('Elegí un video MP4 o WebM, o un GIF.'); return; }
    if (archivo.size > MAX_MB * 1024 * 1024) { setError(`El archivo pesa más de ${MAX_MB} MB. Probá con uno más corto o comprimido.`); return; }
    setError(''); setSubiendo(true);
    try {
      const { url, tipo } = await onSubir(archivo);
      guardar([...lista, { url, tipo, titulo: '' }]);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'No pudimos subir el archivo. Intentá nuevamente.');
    } finally {
      setSubiendo(false);
    }
  }

  function agregarLink() {
    const url = link.trim();
    if (!/^https?:\/\//i.test(url) || !tipoMedioFicha(url) || url.length > 2048) {
      setError('Pegá un link directo que empiece con https:// y termine en .mp4, .webm o .gif.'); return;
    }
    if (lista.some(v => v.url === url)) { setError('Este video ya está en la lista.'); return; }
    guardar([...lista, { url, titulo: '' }]); setLink(''); setError('');
  }

  return <fieldset className="mt-6 space-y-3 border-t border-border pt-5">
    <legend className="sr-only">Videos y GIFs de esta landing</legend>
    <p className="text-sm font-semibold text-fg">Videos y GIFs</p>
    <p className="text-sm leading-relaxed text-fg-muted">
      Se ven en una sección propia debajo de la ficha, no en la galería de fotos.
      {propia ? ' Estos valen solo para esta landing.' : ' Ahora se muestran los cargados en el producto; si cambiás algo, queda solo para esta landing.'}
    </p>
    {lista.length > 0 ? <ul className="space-y-3">
      {lista.map((v, idx) => {
        const tipo = tipoMedioFicha(v.url, v.tipo);
        const src = getMediaUrl(v.url);
        return <li key={`${v.url}-${idx}`} className="rounded-xl border border-border bg-surface p-3">
          <div className="flex items-start gap-3">
            <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-surface-2">
              {tipo === 'video'
                ? <video src={src} muted loop playsInline controls preload="metadata" className="h-full w-full object-cover" />
                : <img src={src} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-fg-muted">{tipo === 'video' ? 'Video' : 'GIF'}</span>
                <button type="button" disabled={subiendo} aria-label={`Quitar ${tipo === 'video' ? 'video' : 'GIF'} ${idx + 1} de esta landing`} onClick={() => guardar(lista.filter((_, j) => j !== idx))} className="rounded p-1 text-fg-muted hover:text-danger"><X size={16} /></button>
              </div>
              <label className="mt-1 block text-[13px] text-fg-muted">Texto debajo (opcional)
                <input value={v.titulo || ''} maxLength={120} placeholder="Ej: Así se arma en 2 minutos" onChange={e => guardar(lista.map((x, j) => (j === idx ? { ...x, titulo: e.target.value } : x)))} className="mt-1 w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-fg" />
              </label>
            </div>
          </div>
        </li>;
      })}
    </ul> : <p className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-3 text-sm text-fg-muted"><Film size={18} aria-hidden="true" />{propia ? 'En esta landing no se muestran videos.' : 'Este producto todavía no tiene videos ni GIFs.'}</p>}
    {!lleno && <>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!onSubir || subiendo} onClick={() => input.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary-text disabled:opacity-50"><Upload size={16} />{subiendo ? 'Subiendo…' : 'Subir video o GIF'}</button>
      </div>
      <input ref={input} type="file" accept={ACEPTA} aria-label={`Subir video o GIF de ${item.nombre} para esta landing`} className="sr-only" disabled={!onSubir || subiendo} onChange={subir} />
      <label className="block text-[13px] text-fg-muted">O pegá un link directo
        <input type="url" value={link} disabled={subiendo} onChange={e => { setError(''); setLink(e.target.value); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); agregarLink(); } }} placeholder="https://ejemplo.com/demo.mp4" className="mt-1 w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-fg" />
      </label>
      <button type="button" disabled={subiendo || !link.trim()} onClick={agregarLink} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-primary-text disabled:opacity-50">Agregar link</button>
    </>}
    <p className="text-[13px] text-fg-muted">MP4, WebM o GIF · Hasta {MAX_MB} MB cada uno · Máximo {MAX_VIDEOS_FICHA}.</p>
    {!onSubir && <p className="text-[13px] text-fg-muted">Guardá la landing para habilitar la subida de archivos; mientras tanto podés pegar un link.</p>}
    {propia && <button type="button" disabled={subiendo} onClick={() => onCambiar('videos_landing', undefined)} className="inline-flex items-center gap-1 text-[13px] text-fg-muted"><RotateCcw size={14} />Usar los videos del producto</button>}
    {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
  </fieldset>;
}
