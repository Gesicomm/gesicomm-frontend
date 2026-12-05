import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';

/**
 * Cámara en computadoras (getUserMedia). En celulares se usa la cámara
 * nativa del sistema con <input capture>, que es lo que espera la gente.
 */
export function CameraCapture({ alCapturar, alCerrar }) {
  const video = useRef(null);
  const [frente, setFrente] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream; let vivo = true;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: frente ? 'user' : 'environment', width: { ideal: 1920 } }, audio: false })
      .then((s) => { if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; } stream = s; if (video.current) video.current.srcObject = s; })
      .catch(() => setError('No se pudo usar la cámara. Revisá los permisos del navegador.'));
    return () => { vivo = false; stream?.getTracks().forEach((t) => t.stop()); };
  }, [frente]);

  const capturar = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    canvas.getContext('2d').drawImage(v, 0, 0);
    canvas.toBlob((blob) => blob && alCapturar(new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', 0.85);
  };

  return (
    <div className="wv-camera" role="dialog" aria-modal="true" aria-label="Cámara" onKeyDown={(e) => e.key === 'Escape' && alCerrar()}>
      <button type="button" className="wv-camera-close" aria-label="Cerrar cámara" onClick={alCerrar}><X size={22} /></button>
      {error ? <p className="wv-camera-error" role="alert">{error}</p> : <video ref={video} autoPlay playsInline muted />}
      <div className="wv-camera-actions">
        <button type="button" className="wv-camera-flip" aria-label="Cambiar de cámara" onClick={() => setFrente((f) => !f)}><RefreshCw size={20} /></button>
        <button type="button" className="wv-camera-shot" aria-label="Sacar foto" disabled={!!error} onClick={capturar}><Camera size={26} /></button>
        <span className="wv-camera-flip" aria-hidden="true" />
      </div>
    </div>
  );
}

export const esTactil = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
export const hayCamaraWeb = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
