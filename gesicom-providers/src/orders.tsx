import { useState, type FormEvent } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { fecha, guaranies, json, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, Section } from './ui';
import { CarrierTracking, type Tracking } from './tracking';

export const orderStates: Record<string, string> = {
  Confirmado: 'Para preparar', Preparado: 'Pendiente de despacho', Despachado: 'Enviado',
  Entregado: 'Entregado', Perdido: 'Perdido', Devuelto: 'Devuelto', Cancelado: 'Cancelado', Reprogramado: 'Reprogramado',
};
export type Order = { id: number; numero: number; comprador: string; created_at: string; updated_at: string; importe: number; estado: string; unidades: number };
type Detail = Order & {
  rastreo: Tracking | null;
  direccion?: string; ciudad?: string; departamento?: string; telefono?: string;
  items: { linea: number; producto_id: number; nombre: string; sku: string; cantidad: number; variante_id?: number; costo_unitario: number }[];
  historial: { detalle: string; observaciones: string | null; created_at: string }[];
};
type List = { items: Order[]; pagina: number; limite: number; total: number };

export function OrderStatus({ state }: { state: string }) {
  const color = ['Entregado', 'Despachado'].includes(state) ? 'green' : ['Confirmado', 'Preparado', 'Reprogramado'].includes(state) ? 'amber' : 'red';
  return <span className={'badge ' + color}>{orderStates[state] || state}</span>;
}

function OrderDetails({ id, close, done }: { id: number; close: () => void; done: () => void }) {
  const result = usePortal<Detail>('/pedidos/' + id);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const order = result.data;
  const next = order?.estado === 'Confirmado' ? 'Preparado' : order?.estado === 'Preparado' ? 'Despachado' : undefined;

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setBusy(true);
    try {
      await portal('/pedidos/' + id + '/estado', json('PATCH', { estado: next, observaciones: form.get('observaciones') }));
      setConfirm(false);
      result.refresh();
      done();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <Dialog title={order ? 'Pedido #' + order.numero : 'Detalle del pedido'} close={close}>
    {result.loading ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : order && <>
      <div className="actions"><OrderStatus state={order.estado} /><strong>{guaranies.format(order.importe)}</strong></div>
      <section className="order-info"><h3>Datos de entrega</h3><p>{order.comprador}</p><p>{[order.direccion, order.ciudad, order.departamento].filter(Boolean).join(', ') || 'Dirección pendiente'}</p>{order.telefono && <p>{order.telefono}</p>}</section>
      <section><h3>Productos</h3><div className="table-scroll" tabIndex={0} aria-label="Productos del pedido"><table><thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Precio unitario</th></tr></thead>
        <tbody>{order.items.map((item, index) => <tr key={item.linea + ':' + index}><td><strong>{item.nombre}</strong><br /><small>{item.sku}{item.variante_id ? ' · Variante ' + item.variante_id : ''}</small></td><td className="num">{item.cantidad}</td><td className="num">{guaranies.format(item.costo_unitario)}</td></tr>)}</tbody>
      </table></div></section>
      {order.rastreo && <section><h3>Guía de envío</h3><CarrierTracking data={order.rastreo} /></section>}
      <section><h3>Historial</h3><ol className="timeline">{order.historial.map((item, idx) => <li key={idx}><strong>{item.detalle}</strong><small>{fecha.format(new Date(item.created_at))}</small>{item.observaciones && <p>{item.observaciones}</p>}</li>)}</ol></section>
      {error && <Feedback error={error} />}
      {next && (confirm ? <form className="form" onSubmit={change}><label>Observaciones opcionales<textarea rows={2} name="observaciones" maxLength={350} /></label><div className="actions"><button type="button" className="button secondary" onClick={() => setConfirm(false)} disabled={busy}>Volver</button><button className="button primary" disabled={busy}>{busy ? 'Actualizando…' : 'Confirmar cambio'}</button></div></form> :
        <button className="button primary" onClick={() => setConfirm(true)}>{next === 'Preparado' ? 'Marcar como preparado' : 'Registrar despacho'}</button>)}
    </>}
  </Dialog>;
}

export function Orders() {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [input, setInput] = useState(params.get('q') || '');
  const query = new URLSearchParams(params);
  query.delete('id');
  const result = usePortal<List>('/pedidos?' + query.toString());
  const data = result.data;
  const recent = Number(params.get('id')) || open;

  function filter(key: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (key !== 'pagina') next.delete('pagina');
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }

  return <>
    <Section title="Pedidos" description="Prepará los pedidos de tu catálogo y seguí su entrega." />
    {notice && <p className="success" role="status">{notice}</p>}
    <section className="panel">
      <div className="filters order-filters">
        <form className="search" onSubmit={event => { event.preventDefault(); filter('q', input.trim()); }}><input aria-label="Número de pedido" placeholder="Número de pedido" value={input} onChange={event => setInput(event.target.value)} /><button className="button secondary">Buscar</button></form>
        <select value={params.get('estado') || ''} aria-label="Estado del pedido" onChange={event => filter('estado', event.target.value)}><option value="">Todos los estados</option>{Object.entries(orderStates).map(([state, label]) => <option key={state} value={state}>{label}</option>)}</select>
        <select value={params.get('orden') || 'recientes'} aria-label="Orden" onChange={event => filter('orden', event.target.value)}><option value="recientes">Más recientes</option><option value="antiguos">Más antiguos</option></select>
        <label>Desde<input type="date" value={params.get('desde') || ''} onChange={event => filter('desde', event.target.value)} /></label>
        <label>Hasta<input type="date" value={params.get('hasta') || ''} onChange={event => filter('hasta', event.target.value)} /></label>
      </div>
      {result.loading ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : data?.items.length ? <>
        <div className="table-scroll" tabIndex={0} aria-label="Pedidos"><table><thead><tr><th>Número</th><th>Fecha</th><th>Comprador</th><th className="num">Unidades</th><th className="num">Importe</th><th>Estado</th><th>Actualizado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{data.items.map(order => <tr key={order.id}><td><strong>#{order.numero}</strong></td><td>{fecha.format(new Date(order.created_at))}</td><td>{order.comprador}</td><td className="num">{order.unidades}</td><td className="num">{guaranies.format(order.importe)}</td><td><OrderStatus state={order.estado} /></td><td>{fecha.format(new Date(order.updated_at))}</td><td><button className="button subtle" onClick={() => setOpen(order.id)}>Ver detalle<ArrowRight size={17} /></button></td></tr>)}</tbody>
        </table></div>
        <footer className="pagination"><span>{data.total} pedidos · Página {data.pagina}</span><div className="actions"><button className="icon-button" aria-label="Página anterior" disabled={data.pagina <= 1} onClick={() => filter('pagina', String(data.pagina - 1))}><ChevronLeft size={20} /></button><button className="icon-button" aria-label="Página siguiente" disabled={data.pagina * data.limite >= data.total} onClick={() => filter('pagina', String(data.pagina + 1))}><ChevronRight size={20} /></button></div></footer>
      </> : <Empty title="Sin pedidos para mostrar" description="Los pedidos aparecerán acá al confirmarse en Gesicom." />}
    </section>
    {recent && <OrderDetails id={recent} close={() => { setOpen(null); filter('id', ''); }} done={() => { setNotice('El pedido se actualizó.'); result.refresh(); }} />}
  </>;
}
