import { PanelWhatsappSaas } from './PanelWhatsappSaas';
import '../flujos-whatsapp.css';
import './whatsapp-ventas.css';

/**
 * Entrada del módulo: abre directo el panel de agentes (whatsapp-saas). La
 * conexión del número de WhatsApp y de Instagram se hace adentro del panel
 * (Configuración → Integraciones), no acá: Gesicom no bloquea la entrada.
 * Los pedidos se cargan con el modal de Gesicom y quedan con origen WhatsApp.
 */
export function VentaWhatsApp({ onVolver, onCrearPedido, onAbrirPedido }) {
  return <PanelWhatsappSaas onVolver={onVolver} onCrearPedido={onCrearPedido} onAbrirPedido={onAbrirPedido} />;
}
