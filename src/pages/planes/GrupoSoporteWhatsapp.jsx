import { MessageCircle, ExternalLink } from 'lucide-react';
import './grupoSoporteWhatsapp.css';

export const GRUPO_SOPORTE_WHATSAPP_URL = 'https://chat.whatsapp.com/DK6pyN1BSXzF76k8halHN9?s=cl&p=i&iam=2';

export default function GrupoSoporteWhatsapp() {
  return (
    <section className="gc-support-group" aria-label="Grupo de soporte en WhatsApp">
      <div className="gc-support-group__header">
        <MessageCircle size={22} aria-hidden="true" />
        <h2>Grupo de soporte en WhatsApp</h2>
      </div>
      <p>
        Ingresá a este grupo de soporte para poder consultar o preguntar cualquier cosa sobre tu cuenta o el uso de Gesicom.
      </p>
      <a
        href={GRUPO_SOPORTE_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="gc-support-group__cta"
      >
        Ingresar al grupo de soporte
        <ExternalLink size={16} aria-hidden="true" />
      </a>
    </section>
  );
}
