/** Formatos de presentación de la bandeja (sin reglas de negocio). */
const LOCALE = 'es-PY';

export const hora = (fecha) => (fecha ? new Date(fecha).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) : '');

export function fechaCorta(fecha, ahora = new Date()) {
  if (!fecha) return '';
  const d = new Date(fecha);
  const hoy = new Date(ahora); hoy.setHours(0, 0, 0, 0);
  const dia = new Date(d); dia.setHours(0, 0, 0, 0);
  const diff = Math.round((hoy - dia) / 86400000);
  if (diff === 0) return hora(fecha);
  if (diff === 1) return 'Ayer';
  if (diff < 7) return d.toLocaleDateString(LOCALE, { weekday: 'long' });
  return d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function separadorDia(fecha, ahora = new Date()) {
  const d = new Date(fecha);
  const hoy = new Date(ahora); hoy.setHours(0, 0, 0, 0);
  const dia = new Date(d); dia.setHours(0, 0, 0, 0);
  const diff = Math.round((hoy - dia) / 86400000);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
}

export const mismoDia = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

export const nombreDe = (c) => c?.nombre || c?.pedidos?.ultimo?.nombre_cliente || (c?.contacto ? `+${c.contacto}` : '');

export const iniciales = (c) => String(nombreDe(c)).replace(/^\+/, '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';

export const guaranies = (monto) => (monto == null ? '' : `Gs. ${Number(monto).toLocaleString(LOCALE)}`);

const VISTA_TIPO = { image: '📷 Foto', audio: '🎤 Audio', voice: '🎤 Audio', video: '🎬 Video', document: '📄 Documento', sticker: 'Sticker', location: '📍 Ubicación', eliminado: 'Mensaje eliminado' };
export const vistaPrevia = (m) => (m ? (m.texto || VISTA_TIPO[m.tipo] || `[${m.tipo}]`) : '');
