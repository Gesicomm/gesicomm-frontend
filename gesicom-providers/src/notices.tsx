import { useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fecha, json, portal, usePortal } from './api';
import { Feedback, Loading } from './ui';

type Notice = { id: number; entidad_id: number; entidad_tipo: string; titulo: string; mensaje: string; leida: boolean; created_at: string };

export function Notices() {
  const [error, setError] = useState<Error | null>(null);
  const result = usePortal<Notice[]>('/avisos');
  async function mark(id: number) {
    try { await portal('/avisos/' + id, json('PATCH', {})); result.refresh(); }
    catch (failure) { setError(failure as Error); }
  }

  return <section><h2 className="history-title">Avisos</h2>
    {error && <Feedback error={error} />}
    {result.loading && !result.data ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> :
      <div className="panel content-panel">
        {!result.data?.length ? <p>Los pedidos nuevos, las liquidaciones y los resultados de importación aparecerán acá.</p> : <ul className="notice-list">
          {result.data.map(item => <li key={item.id}>
            <span className="tile-icon"><Bell size={17} /></span>
            <div>{item.entidad_tipo === 'proveedor_liquidacion'
              ? <Link to="/liquidaciones" state={{ liquidacion: item.entidad_id }}>{item.titulo}</Link>
              : <Link to={(item.entidad_tipo === 'proveedor_pedido' ? '/pedidos' : '/importaciones') + '?id=' + item.entidad_id}>{item.titulo}</Link>}<p>{item.mensaje}</p><small>{fecha.format(new Date(item.created_at))}</small></div>
            {!item.leida && <button className="icon-button" onClick={() => mark(item.id)} aria-label="Marcar aviso como leído"><Check size={17} /></button>}
          </li>)}
        </ul>}
      </div>}
  </section>;
}
