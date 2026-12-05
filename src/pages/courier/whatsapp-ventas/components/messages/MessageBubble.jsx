import { memo } from 'react';
import { AlertCircle, Check, CheckCheck, Clock, RotateCw } from 'lucide-react';
import { hora } from '../../utils/formato';
import { MediaContent } from './MediaContent';

const ESTADO = {
  enviando: { Icono: Clock, texto: 'Enviando' },
  aceptado: { Icono: Check, texto: 'Enviado' },
  enviado: { Icono: Check, texto: 'Enviado' },
  entregado: { Icono: CheckCheck, texto: 'Entregado' },
  leido: { Icono: CheckCheck, texto: 'Leído', clase: 'is-read' },
  error: { Icono: AlertCircle, texto: 'No se entregó', clase: 'is-error' },
  incierto: { Icono: AlertCircle, texto: 'Sin confirmar', clase: 'is-error' },
  fallido_local: { Icono: AlertCircle, texto: 'No se envió', clase: 'is-error' },
};
const ORIGEN = { telefono: 'Desde el teléfono', asistente: 'Asistente', gesicom: null };

export const MessageBubble = memo(function MessageBubble({ mensaje: m, alReintentar }) {
  const saliente = m.direccion === 'saliente';
  const estado = saliente ? ESTADO[m.estado] || ESTADO.enviado : null;
  return (
    <div className={`wv-bubble ${saliente ? 'is-out' : 'is-in'}${m.tipo === 'eliminado' ? ' is-deleted' : ''}${m.media ? ' has-media' : ''}`}>
      {saliente && ORIGEN[m.origen] && <span className="wv-bubble-origin">{ORIGEN[m.origen]}</span>}
      {m.media && <MediaContent mensaje={m} />}
      {m.tipo === 'eliminado' ? <em>Mensaje eliminado</em> : m.texto ? <span className="wv-bubble-text">{m.texto}</span> : !m.media && <em>[{m.tipo}]</em>}
      <span className="wv-bubble-meta">
        <time dateTime={m.fecha}>{hora(m.fecha)}</time>
        {estado && <span className={`wv-status ${estado.clase || ''}`} title={estado.texto}><estado.Icono size={14} aria-label={estado.texto} /></span>}
      </span>
      {m.estado === 'fallido_local' && (
        <span className="wv-bubble-error">{m.error}<button type="button" onClick={() => alReintentar(m)}><RotateCw size={13} aria-hidden="true" /> Reintentar</button></span>
      )}
    </div>
  );
});
