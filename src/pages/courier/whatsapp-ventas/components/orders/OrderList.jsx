import { ExternalLink } from 'lucide-react';
import { fechaCorta, guaranies } from '../../utils/formato';

/** Pedidos de este contacto (todos, no uno solo). Abrir usa el modal existente de Gestión Comercial. */
export function OrderList({ pedidos, alAbrir, abriendo }) {
  if (!pedidos.length) return <p className="wv-help">Este contacto todavía no tiene pedidos.</p>;
  return (
    <ul className="wv-order-list">
      {pedidos.map((p) => (
        <li key={p.id}>
          <div>
            <strong>{p.numero && p.numero !== '—' ? p.numero : `#${p.id}`}</strong>
            <span>{p.es_lead ? 'Lead' : p.estado_comercial || p.estado} · {fechaCorta(p.creado)}</span>
            <span>{p.items} {p.items === 1 ? 'producto' : 'productos'}{p.monto ? ` · ${guaranies(p.monto)}` : ''}</span>
          </div>
          {alAbrir && <button type="button" className="wv-icon-btn" aria-label={`Abrir pedido ${p.numero || p.id}`} disabled={abriendo === p.id} onClick={() => alAbrir(p)}><ExternalLink size={15} /></button>}
        </li>
      ))}
    </ul>
  );
}
