import { Camera, FileText, Image as ImageIcon, MessageSquareText, Package } from 'lucide-react';

/** Menú del clip, como en WhatsApp: documento, fotos y videos, cámara, respuesta rápida y producto. */
export function AttachMenu({ alElegir }) {
  const opciones = [
    ['documento', FileText, 'Documento', 'is-doc'],
    ['galeria', ImageIcon, 'Fotos y videos', 'is-gallery'],
    ['camara', Camera, 'Cámara', 'is-camera'],
    ['respuestas', MessageSquareText, 'Respuesta rápida', 'is-reply'],
    ['productos', Package, 'Producto', 'is-product'],
  ];
  return (
    <div className="wv-popover wv-attach-menu" role="menu" aria-label="Adjuntar">
      {opciones.map(([id, Icono, texto, clase]) => (
        <button key={id} type="button" role="menuitem" onClick={() => alElegir(id)}>
          <span className={`wv-attach-icon ${clase}`}><Icono size={20} aria-hidden="true" /></span>{texto}
        </button>
      ))}
    </div>
  );
}
