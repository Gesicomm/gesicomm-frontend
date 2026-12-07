import { useRef, useState } from 'react';
import { Film, Loader, Plus, Trash2, Upload } from 'lucide-react';
import { getMediaUrl } from '../../services/api';
import { MAX_VIDEOS_FICHA, tipoMedioFicha } from '../landing-simple/datosRuntime';

const MAX_MB = 25;
const ACEPTA = 'video/mp4,video/webm,image/gif';

/**
 * Videos y GIFs de la ficha (Productos → Vista producto). Se guardan en
 * ficha_datos.videos y se ven en su propia sección debajo de la ficha,
 * nunca en la galería de fotos.
 *
 * @param videos [{ url, tipo: 'video'|'gif', titulo }]
 * @param onSubir (file) => Promise<{url, tipo}>. null mientras el producto
 *   no está guardado: ahí solo se puede pegar un link.
 */
export default function VideosFichaEditor({ videos = [], onChange, onSubir = null }) {
  const lista = Array.isArray(videos) ? videos : [];
  const inputRef = useRef(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const lleno = lista.length >= MAX_VIDEOS_FICHA;

  const actualizar = (i, cambios) => onChange(lista.map((v, j) => (j === i ? { ...v, ...cambios } : v)));
  const quitar = i => onChange(lista.filter((_, j) => j !== i));

  async function alElegir(e) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo || !onSubir) return;
    setError('');
    if (archivo.size > MAX_MB * 1024 * 1024) {
      setError(`El archivo pesa más de ${MAX_MB} MB. Probá con uno más corto o comprimido.`);
      return;
    }
    setSubiendo(true);
    try {
      const { url, tipo } = await onSubir(archivo);
      onChange([...lista, { url, tipo: tipo || tipoMedioFicha(url), titulo: '' }]);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'No se pudo subir el archivo.');
    } finally {
      setSubiendo(false);
    }
  }

  function agregarLink() {
    const url = link.trim();
    const tipo = tipoMedioFicha(url);
    if (!/^https?:\/\//i.test(url) || !tipo) {
      setError('Pegá un link directo que termine en .mp4, .webm o .gif.');
      return;
    }
    setError('');
    onChange([...lista, { url, tipo, titulo: '' }]);
    setLink('');
  }

  return (
    <div className="form-group full videos-ficha">
      <p className="field-hint">
        Mostralo funcionando: los videos y GIFs aparecen en su propia sección, debajo de la ficha, y no se mezclan con las fotos de la galería.
        Hasta {MAX_VIDEOS_FICHA}. Videos MP4 o WebM y GIFs, de hasta {MAX_MB} MB cada uno.
      </p>

      {lista.length > 0 && (
        <div className="repeat-stack">
          {lista.map((v, i) => {
            const tipo = tipoMedioFicha(v.url, v.tipo);
            const src = getMediaUrl(v.url);
            return (
              <div key={`${v.url}-${i}`} className="repeat-card videos-ficha-card">
                <div className="videos-ficha-vista">
                  {tipo === 'video'
                    ? <video src={src} muted loop playsInline controls preload="metadata" />
                    : <img src={src} alt="" />}
                </div>
                <div className="repeat-fields">
                  <span className="videos-ficha-tipo">{tipo === 'video' ? 'Video' : 'GIF'}</span>
                  <label>
                    Texto debajo (opcional)
                    <input
                      value={v.titulo || ''}
                      maxLength={120}
                      placeholder="Ej: Así se arma en 2 minutos"
                      onChange={e => actualizar(i, { titulo: e.target.value })}
                    />
                  </label>
                </div>
                <button type="button" className="btn-icon" aria-label={`Quitar ${tipo === 'video' ? 'video' : 'GIF'} ${i + 1}`} onClick={() => quitar(i)}>
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {lista.length === 0 && (
        <div className="videos-ficha-vacio"><Film size={22} aria-hidden="true" /> Todavía no cargaste videos ni GIFs.</div>
      )}

      {!lleno && (
        <div className="videos-ficha-acciones">
          {onSubir ? (
            <button type="button" className="btn-secondary" disabled={subiendo} onClick={() => inputRef.current?.click()}>
              {subiendo ? <><Loader size={16} className="animate-spin" /> Subiendo…</> : <><Upload size={16} /> Subir video o GIF</>}
            </button>
          ) : (
            <p className="field-hint">Guardá el producto para poder subir archivos; mientras tanto podés pegar un link.</p>
          )}
          <input ref={inputRef} type="file" accept={ACEPTA} hidden aria-label="Archivo de video o GIF" onChange={alElegir} />
          <div className="videos-ficha-link">
            <input
              type="url"
              value={link}
              placeholder="https://… .mp4, .webm o .gif"
              aria-label="Link directo al video o GIF"
              onChange={e => { setError(''); setLink(e.target.value); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); agregarLink(); } }}
            />
            <button type="button" className="btn-secondary" onClick={agregarLink} disabled={!link.trim()}>
              <Plus size={16} /> Agregar link
            </button>
          </div>
        </div>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}
