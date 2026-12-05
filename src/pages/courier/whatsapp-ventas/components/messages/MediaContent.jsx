import { useState } from 'react';
import { Download, FileText, Image as ImageIcon, Mic, Video } from 'lucide-react';
import { whatsappVentasService } from '../../services/whatsappVentas.service';
import { tamano } from '../../utils/archivos';

/**
 * Archivo de un mensaje. Las fotos se muestran en la burbuja con carga
 * diferida (la lista está virtualizada: solo se piden las visibles); audio
 * y video no descargan nada hasta reproducirlos; los documentos se bajan al
 * tocarlos. El backend los trae de Meta con el token del comercio.
 * Mientras sube, se ve la vista previa local con el progreso.
 */
export function MediaContent({ mensaje, servicio = whatsappVentasService }) {
  const [fallo, setFallo] = useState(false);
  const [ampliada, setAmpliada] = useState(false);
  const media = mensaje.media || {};
  const mime = media.mime || '';
  const tipo = mime.startsWith('image') || mensaje.tipo === 'image' || mensaje.tipo === 'sticker' ? 'image'
    : mime.startsWith('audio') || mensaje.tipo === 'audio' || mensaje.tipo === 'voice' ? 'audio'
      : mime.startsWith('video') || mensaje.tipo === 'video' ? 'video' : 'document';
  // Mensaje todavía sin id real: solo la vista previa local.
  const url = media.local || (String(mensaje.id).startsWith('tmp-') ? null : servicio.mediaUrl(mensaje.id));
  const progreso = mensaje.estado === 'enviando' && mensaje.progreso != null ? mensaje.progreso : null;

  if (fallo || !url) {
    const Icono = { image: ImageIcon, audio: Mic, video: Video }[tipo] || FileText;
    return <span className="wv-media-error"><Icono size={16} aria-hidden="true" /> {fallo ? 'No se pudo cargar el archivo.' : 'Preparando archivo…'}</span>;
  }
  const barra = progreso != null && <span className="wv-upload" role="progressbar" aria-valuenow={progreso} aria-valuemin={0} aria-valuemax={100} aria-label="Subiendo archivo"><i style={{ width: `${progreso}%` }} /></span>;
  if (tipo === 'image') {
    return (
      <>
        <button type="button" className="wv-media-photo" onClick={() => setAmpliada(true)} aria-label="Ampliar foto">
          <img src={url} alt={mensaje.texto || 'Foto del chat'} loading="lazy" decoding="async" onError={() => setFallo(true)} />
          {barra}
        </button>
        {ampliada && (
          <div className="wv-lightbox" role="dialog" aria-modal="true" aria-label="Foto" onClick={() => setAmpliada(false)} onKeyDown={(e) => e.key === 'Escape' && setAmpliada(false)}>
            <img src={url} alt={mensaje.texto || 'Foto del chat'} />
          </div>
        )}
      </>
    );
  }
  if (tipo === 'audio') return <span className="wv-media-audio"><audio controls src={url} preload="none" onError={() => setFallo(true)} />{barra}</span>;
  if (tipo === 'video') return <span className="wv-media-video"><video controls playsInline src={url} preload="metadata" onError={() => setFallo(true)} />{barra}</span>;
  return (
    <a className="wv-media-doc" href={url} target="_blank" rel="noreferrer" download={media.nombre || undefined}>
      <FileText size={28} aria-hidden="true" />
      <span><strong>{media.nombre || 'Documento'}</strong><small>{[mime.split('/')[1]?.split('.').pop()?.toUpperCase(), media.tamano ? tamano(media.tamano) : null].filter(Boolean).join(' · ')}</small></span>
      {progreso == null ? <Download size={18} aria-hidden="true" /> : barra}
    </a>
  );
}
