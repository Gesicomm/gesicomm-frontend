import { ArrowLeft, PanelRight } from 'lucide-react';
import { iniciales, nombreDe } from '../../utils/formato';

export function ChatHeader({ conversacion, alVolver, panelAbierto, alAlternarPanel, ventanaAbierta }) {
  return (
    <header className="wv-chat-header">
      <button type="button" className="wv-icon-btn wv-only-mobile" aria-label="Volver a conversaciones" onClick={alVolver}><ArrowLeft size={18} /></button>
      <span className="wv-avatar" aria-hidden="true">{iniciales(conversacion)}</span>
      <div className="wv-chat-title">
        <strong>{nombreDe(conversacion)}</strong>
        <span>+{conversacion.contacto} · {ventanaAbierta ? 'Ventana de 24 h abierta' : 'Fuera de la ventana de 24 h'}</span>
      </div>
      <button type="button" className="wv-icon-btn" aria-label={panelAbierto ? 'Ocultar datos del contacto' : 'Ver datos del contacto'} aria-pressed={panelAbierto} onClick={alAlternarPanel}><PanelRight size={18} /></button>
    </header>
  );
}
