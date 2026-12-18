import { useState, type FormEvent } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fecha, guaranies, json, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, NumberField, Section } from './ui';
import { CarrierTracking, type Tracking } from './tracking';
import { salida } from './dispatch';

export const orderStates: Record<string, string> = {
  'Esperando pago': 'Esperando pago', Confirmado: 'Pendiente de preparación', Preparado: 'Preparado', Despachado: 'Despachado',
  'En camino': 'En camino', Entregado: 'Entregado', Perdido: 'Perdido', Devuelto: 'Devuelto', Cancelado: 'Cancelado', Reprogramado: 'Reprogramado',
};
export type Order = { id: number; numero: number; referencia: string; comprador: string; created_at: string; updated_at: string; importe: number; estado: string; unidades: number; despacho_propio?: boolean; sale_en?: string | null };
type Delivery = {
  puede_registrar: boolean; motivo_bloqueo: string | null; opciones: string[];
  monto_a_cobrar: number; parcial?: boolean; pago_anticipado: boolean; metodo_anticipado: string | null;
  metodos_pago: { id: number; nombre: string }[]; costo_envio_sugerido: number | null;
};
type Detail = Order & {
  rastreo: Tracking | null;
  direccion?: string; ciudad?: string; departamento?: string; telefono?: string;
  items: { linea: number; producto_id: number; nombre: string; sku: string; cantidad: number; variante_id?: number; costo_unitario: number }[];
  historial: { detalle: string; observaciones: string | null; created_at: string }[];
  entrega: Delivery | null; fecha_reprogramada?: string | null; motivo_reprogramacion?: string | null;
  pagar_antes?: string | null; pago?: { id: number; estado: string; monto: number; observacion: string | null } | null;
};

// Antes de preparar, la tienda paga los productos: qué falta y dónde verlo.
function PaymentBox({ order }: { order: Detail }) {
  const navigate = useNavigate();
  const review = order.pago?.estado === 'Enviado';
  return <section className="delivery-box payment-box" aria-labelledby="payment-title">
    <h3 id="payment-title">{review ? 'La tienda te pagó: revisá el comprobante' : 'Esperando el pago de la tienda'}</h3>
    {review
      ? <p>Confirmá que te llegó la transferencia y el pedido pasa a «Para preparar».</p>
      : order.pago?.estado === 'Observado'
        ? <p>Observaste el pago: «{order.pago.observacion}». La tienda tiene que subir otro comprobante.</p>
        : <p>La tienda tiene que transferirte {guaranies.format(order.importe)} antes de que lo prepares.</p>}
    {order.pagar_antes && !review && <p className="help">Si no paga antes del {fecha.format(new Date(order.pagar_antes))}, el pedido se cancela solo. No lo prepares todavía.</p>}
    {order.pago && <button className={'button ' + (review ? 'primary' : 'secondary')} onClick={() => navigate('/liquidaciones', { state: { pago: order.pago!.id } })}>{review ? 'Revisar el pago' : 'Ver el pago'}</button>}
  </section>;
}

// Lo que el proveedor registra después de despachar, con su delivery.
const deliveryActions: Record<string, string> = {
  'En camino': 'Marcar en camino', Entregado: 'Registrar entrega', Reprogramado: 'Reprogramar', Devuelto: 'No lo recibió',
  Perdido: 'Se perdió', Despachado: 'Volvió a salir',
};
// El paso que sigue va destacado: primero «En camino», después «Entregado».
const principal = (opciones: string[]) => opciones.includes('En camino') ? 'En camino' : 'Entregado';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Asuncion' }).format(new Date());
const departs = (order: Order) => order.despacho_propio && order.sale_en && ['Confirmado', 'Preparado'].includes(order.estado);

function OwnDelivery({ order, done }: { order: Detail; done: () => void }) {
  const delivery = order.entrega!;
  const [mode, setMode] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const retrying = order.estado === 'Reprogramado';

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => { const v = form.get(name); return v === null || v === '' ? undefined : String(v); };
    const amount = (name: string) => { const v = value(name); return v === undefined ? undefined : Number(v); };
    setBusy(true); setError(null);
    try {
      await portal('/pedidos/' + order.id + '/estado', json('PATCH', {
        estado: mode,
        metodo_pago_id: amount('metodo_pago_id'), monto_cobrado: amount('monto_cobrado'),
        costo_envio: amount('costo_envio'), costo_intento: amount('costo_intento'), cobro_destino: value('cobro_destino'),
        fecha_reprogramada: value('fecha_reprogramada'), motivo: value('motivo'), observaciones: value('observaciones'),
      }));
      setMode(null);
      done();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <section className="delivery-box" aria-labelledby="delivery-title">
    <h3 id="delivery-title">Entrega con tu delivery</h3>
    {departs(order) && <p>Sale <strong>{salida.format(new Date(order.sale_en!))}</strong></p>}
    {['Confirmado', 'Preparado', 'Despachado', 'En camino', 'Reprogramado'].includes(order.estado) && <p>{delivery.pago_anticipado ? 'Ya está pagado: no hay nada para cobrarle al cliente.' : <>Cobrale al cliente <strong>{guaranies.format(delivery.monto_a_cobrar)}</strong>{delivery.parcial ? ' por tus productos' : ''}</>}</p>}
    {delivery.parcial && <p className="help">El pedido trae productos de otros vendedores: entregás y cobrás solo lo tuyo. Los demás llevan lo suyo.</p>}
    {retrying && order.fecha_reprogramada && <p>Reprogramado para el <strong>{order.fecha_reprogramada.split('-').reverse().join('/')}</strong>{order.motivo_reprogramacion ? ' — ' + order.motivo_reprogramacion : ''}.</p>}
    {delivery.motivo_bloqueo && <p className="help">{delivery.motivo_bloqueo}</p>}
    {!departs(order) && !delivery.puede_registrar && !delivery.motivo_bloqueo && ['Confirmado', 'Preparado'].includes(order.estado) && <p className="help">Cuando lo despaches, vas a poder registrar acá la entrega.</p>}
    {delivery.puede_registrar && !mode && <div className="delivery-choices">
      {delivery.opciones.map(option => <button key={option} type="button" className={'button ' + (option === principal(delivery.opciones) ? 'primary' : option === 'Perdido' ? 'danger' : 'secondary')} onClick={() => { setMode(option); setError(null); }}>{deliveryActions[option]}</button>)}
    </div>}
    {mode && <form className="form" onSubmit={send}>
      <strong>{deliveryActions[mode]}</strong>
      {mode === 'Entregado' && (delivery.pago_anticipado
        ? <p>Ya estaba pagado{delivery.metodo_anticipado ? ' con ' + delivery.metodo_anticipado : ''}: no hay nada para cobrar.</p>
        : <>
          <label>¿Cómo cobró?<select name="metodo_pago_id" required defaultValue=""><option value="" disabled>Elegí el método</option>{delivery.metodos_pago.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label>
          <NumberField name="monto_cobrado" label="Monto cobrado" prefix="Gs" defaultValue={delivery.monto_a_cobrar} required help={'El cliente paga ' + guaranies.format(delivery.monto_a_cobrar) + (delivery.parcial ? ' por tus productos.' : ' en total.')} />
          <fieldset><legend>¿Quién recibió la plata?</legend>
            <label className="checkbox-label"><input type="radio" name="cobro_destino" value="PROVEEDOR" defaultChecked />Yo (efectivo o a mi cuenta)</label>
            <label className="checkbox-label"><input type="radio" name="cobro_destino" value="TIENDA" />La tienda (transferencia o POS a su cuenta)</label>
            <small>Define quién le paga a quién en la liquidación.</small>
          </fieldset>
        </>)}
      {mode === 'Entregado' && <NumberField name="costo_envio" label="Costo de este envío" prefix="Gs" defaultValue={delivery.costo_envio_sugerido ?? undefined} />}
      {mode === 'Reprogramado' && <>
        <label>Nueva fecha de entrega<input type="date" name="fecha_reprogramada" min={today()} required /></label>
        <label>Motivo<input name="motivo" maxLength={350} placeholder="Ej.: El cliente no estaba en su casa" /></label>
      </>}
      {mode === 'Devuelto'
        ? <NumberField name="costo_intento" label="Costo del viaje en falso" prefix="Gs" defaultValue={delivery.costo_envio_sugerido ?? 0} help="Lo paga la tienda en la liquidación." />
        : retrying && <NumberField name="costo_intento" label="Costo del viaje anterior" prefix="Gs" defaultValue={0} help="Lo que costó la salida en la que no se pudo entregar. Lo paga la tienda en la liquidación." />}
      <label>{['Devuelto', 'Perdido'].includes(mode) ? '¿Qué pasó?' : 'Observaciones opcionales'}<textarea name="observaciones" rows={2} maxLength={350} required={['Devuelto', 'Perdido'].includes(mode)} /></label>
      {mode === 'Devuelto' && <p className="help">La tienda recibe el aviso para registrar la devolución.</p>}
      {mode === 'Perdido' && <p className="help">El pedido queda como perdido en Gesicom y la tienda recibe el aviso. Esos productos no entran en tu liquidación.</p>}
      {error && <Feedback error={error} />}
      <div className="actions"><button type="button" className="button secondary" onClick={() => setMode(null)} disabled={busy}>Volver</button><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Confirmar'}</button></div>
    </form>}
  </section>;
}
type List = { items: Order[]; pagina: number; limite: number; total: number };

export function OrderStatus({ state }: { state: string }) {
  const color = ['Entregado', 'Despachado', 'En camino'].includes(state) ? 'green' : ['Esperando pago', 'Confirmado', 'Preparado', 'Reprogramado'].includes(state) ? 'amber' : 'red';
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

  return <Dialog title={order ? 'Pedido ' + order.referencia : 'Detalle del pedido'} close={close}>
    {result.loading ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : order && <>
      <div className="actions"><OrderStatus state={order.estado} /><strong>{guaranies.format(order.importe)}</strong></div>
      {order.estado === 'Esperando pago' && <PaymentBox order={order} />}
      <section className="order-info"><h3>Datos de entrega</h3><p>{order.comprador}</p><p>{[order.direccion, order.ciudad, order.departamento].filter(Boolean).join(', ') || 'Dirección pendiente'}</p>{order.telefono && <p>{order.telefono}</p>}</section>
      {order.despacho_propio && order.entrega && order.estado !== 'Esperando pago' && <OwnDelivery order={order} done={() => { result.refresh(); done(); }} />}
      {!order.despacho_propio && <section className="delivery-box"><h3>Entrega</h3><p>Pedido anterior con productos de otros vendedores: llevá los tuyos a la tienda y la tienda se lo entrega al cliente.</p></section>}
      <section><h3>Productos</h3><div className="table-scroll" tabIndex={0} aria-label="Productos del pedido"><table><thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Precio unitario</th></tr></thead>
        <tbody>{order.items.map((item, index) => <tr key={item.linea + ':' + index}><td><strong>{item.nombre}</strong><br /><small>{item.sku}{item.variante_id ? ' · Variante ' + item.variante_id : ''}</small></td><td className="num">{item.cantidad}</td><td className="num">{guaranies.format(item.costo_unitario)}</td></tr>)}</tbody>
      </table></div></section>
      {order.rastreo && <section><h3>Guía de envío</h3><CarrierTracking data={order.rastreo} /></section>}
      <section><h3>Historial</h3><ol className="timeline">{order.historial.map((item, idx) => <li key={idx}><strong>{item.detalle}</strong><small>{fecha.format(new Date(item.created_at))}</small>{item.observaciones && <p>{item.observaciones}</p>}</li>)}</ol></section>
      {error && <Feedback error={error} />}
      {next && (confirm ? <form className="form" onSubmit={change}><label>Observaciones opcionales<textarea rows={2} name="observaciones" maxLength={350} /></label><div className="actions"><button type="button" className="button secondary" onClick={() => setConfirm(false)} disabled={busy}>Volver</button><button className="button primary" disabled={busy}>{busy ? 'Actualizando…' : 'Confirmar cambio'}</button></div></form> :
        <button className="button primary" onClick={() => setConfirm(true)}>{next === 'Preparado' ? 'Marcar como preparado' : order.despacho_propio ? 'Marcar como despachado' : 'Ya los llevé a la tienda'}</button>)}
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
          <tbody>{data.items.map(order => <tr key={order.id}><td><strong>{order.referencia}</strong></td><td>{fecha.format(new Date(order.created_at))}</td><td>{order.comprador}</td><td className="num">{order.unidades}</td><td className="num">{guaranies.format(order.importe)}</td><td><OrderStatus state={order.estado} />{departs(order) && <small className="order-departure">Sale {salida.format(new Date(order.sale_en!))}</small>}</td><td>{fecha.format(new Date(order.updated_at))}</td><td><button className="button subtle" onClick={() => setOpen(order.id)}>Ver detalle<ArrowRight size={17} /></button></td></tr>)}</tbody>
        </table></div>
        <footer className="pagination"><span>{data.total} pedidos · Página {data.pagina}</span><div className="actions"><button className="icon-button" aria-label="Página anterior" disabled={data.pagina <= 1} onClick={() => filter('pagina', String(data.pagina - 1))}><ChevronLeft size={20} /></button><button className="icon-button" aria-label="Página siguiente" disabled={data.pagina * data.limite >= data.total} onClick={() => filter('pagina', String(data.pagina + 1))}><ChevronRight size={20} /></button></div></footer>
      </> : <Empty title="Sin pedidos para mostrar" description="Los pedidos aparecerán acá al confirmarse en Gesicom." />}
    </section>
    {recent && <OrderDetails id={recent} close={() => { setOpen(null); filter('id', ''); }} done={() => { setNotice('El pedido se actualizó.'); result.refresh(); }} />}
  </>;
}
