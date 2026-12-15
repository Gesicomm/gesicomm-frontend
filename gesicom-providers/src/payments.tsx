import { useState, type FormEvent } from 'react';
import { ArrowRight, Download } from 'lucide-react';
import { fecha, guaranies, json, portal, usePortal } from './api';
import { Dialog, Feedback, Loading } from './ui';

// Pago anticipado: la tienda le paga al proveedor los productos de uno o
// varios pedidos y sube el comprobante. El proveedor lo revisa y lo confirma
// (sus pedidos pasan a "Para preparar") u observa si la plata no cierra.
type PaymentOrder = { id: number; referencia: string; cliente: string; unidades: number; importe: number; estado: string; estado_pedido: string };
export type Payment = {
  id: number; estado: 'Enviado' | 'Observado' | 'Confirmado'; monto: number; observacion: string | null; tienda: string;
  created_at: string; confirmado_en: string | null; comprobante: { nombre: string; mime: string; subido_en: string } | null;
  eventos: { fecha: string; actor: string; detalle: string }[]; pedidos: PaymentOrder[];
};
type List = { items: Payment[]; total: number; pagina: number; limite: number; en_revision: number };

const states: Record<string, [string, string]> = {
  Enviado: ['Para revisar', 'amber'], Observado: ['Observado', 'red'], Confirmado: ['Confirmado', 'green'],
};
export function PaymentStatus({ state }: { state: string }) {
  const [label, color] = states[state] || [state, ''];
  return <span className={'badge ' + color}>{label}</span>;
}
const proofUrl = (id: number) => `/api/portal-proveedores/pagos/${id}/comprobante`;

/** Arriba de Liquidaciones: los pagos que te hicieron las tiendas. Sin pagos, no ocupa lugar. */
export function StorePayments({ initial = null }: { initial?: number | null }) {
  const [open, setOpen] = useState<number | null>(initial);
  const result = usePortal<List>('/pagos');
  const data = result.data;
  if (result.loading && !data) return null;
  if (result.error) return <Feedback error={result.error} retry={result.refresh} />;
  if (!data?.items.length) return null;
  return <section className="panel payments" aria-labelledby="payments-title">
    <header className="payments-head">
      <div><h2 id="payments-title">Pagos de tiendas</h2>
        <p>Las tiendas te pagan tus productos antes de que prepares el pedido. Revisá que la plata te haya llegado y confirmalo: recién ahí el pedido pasa a «Para preparar».</p></div>
      {data.en_revision > 0 && <span className="badge amber">{data.en_revision} para revisar</span>}
    </header>
    <ul className="payments-list">{data.items.map(payment => <li key={payment.id}>
      <div className="payments-main"><strong>Pago #{payment.id} · {payment.tienda}</strong>
        <small>{payment.pedidos.map(order => order.referencia).join(', ')} · {fecha.format(new Date(payment.comprobante?.subido_en || payment.created_at))}</small></div>
      <strong className="payments-amount">{guaranies.format(payment.monto)}</strong>
      <PaymentStatus state={payment.estado} />
      <button className={'button ' + (payment.estado === 'Enviado' ? 'primary' : 'subtle')} onClick={() => setOpen(payment.id)}>{payment.estado === 'Enviado' ? 'Revisar' : 'Ver detalle'}<ArrowRight size={17} /></button>
    </li>)}</ul>
    {open && <PaymentDetail id={open} close={() => setOpen(null)} done={result.refresh} />}
  </section>;
}

function PaymentDetail({ id, close, done }: { id: number; close: () => void; done: () => void }) {
  const result = usePortal<Payment>('/pagos/' + id);
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const payment = result.data;

  async function act(path: string, body?: unknown) {
    setBusy(true); setError(null);
    try { await portal('/pagos/' + id + path, json('POST', body ?? {})); setRejecting(false); result.refresh(); done(); }
    catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }
  function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void act('/observar', { motivo: String(new FormData(event.currentTarget).get('motivo') || '') });
  }

  return <Dialog title={'Pago #' + id} close={close}>
    {result.loading && !payment ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : payment && <div className="settle-detail">
      <header>
        <div className="actions"><PaymentStatus state={payment.estado} /></div>
        <h3>{payment.tienda} te pagó {guaranies.format(payment.monto)}</h3>
        <p className="help">Por {payment.pedidos.length} {payment.pedidos.length === 1 ? 'pedido' : 'pedidos'}. Tus productos, a tu precio de proveedor.</p>
      </header>
      {payment.comprobante && <section><h3>Comprobante</h3>
        <a className="button secondary" href={proofUrl(payment.id)}><Download size={17} />{payment.comprobante.nombre}</a>
        <p className="help">Lo subió el {fecha.format(new Date(payment.comprobante.subido_en))}: fijate en tu banco que te haya llegado antes de confirmar.</p>
      </section>}
      <section><h3>Pedidos</h3><div className="table-scroll" tabIndex={0} aria-label="Pedidos de este pago"><table>
        <thead><tr><th>Pedido</th><th>Cliente</th><th className="num">Unidades</th><th className="num">Importe</th></tr></thead>
        <tbody>{payment.pedidos.map(order => <tr key={order.id}><td><strong>{order.referencia}</strong>{order.estado_pedido === 'Cancelado' && <small className="settle-alert">Cancelado</small>}</td><td>{order.cliente}</td><td className="num">{order.unidades}</td><td className="num">{guaranies.format(order.importe)}</td></tr>)}</tbody>
      </table></div></section>
      {payment.estado === 'Observado' && payment.observacion && <p className="settle-alert">Observaste: {payment.observacion}. La tienda tiene que subir otro comprobante.</p>}
      {error && <Feedback error={error} />}
      {payment.estado === 'Enviado' && (rejecting
        ? <form className="form" onSubmit={reject}>
          <label>¿Qué no cierra?<textarea name="motivo" rows={2} minLength={3} maxLength={500} required placeholder="Ej.: Me llegaron Gs 80.000 y eran 90.000" /></label>
          <p className="help">La tienda lo ve y tiene 24 h para corregirlo. Mientras tanto, no prepares estos pedidos.</p>
          <div className="actions"><button type="button" className="button secondary" onClick={() => setRejecting(false)} disabled={busy}>Volver</button><button className="button primary" disabled={busy}>{busy ? 'Enviando…' : 'Avisar a la tienda'}</button></div>
        </form>
        : <div className="actions">
          <button className="button primary" disabled={busy} onClick={() => void act('/confirmar')}>{busy ? 'Confirmando…' : 'Me llegó: confirmar y preparar'}</button>
          <button className="button secondary" disabled={busy} onClick={() => setRejecting(true)}>El pago no cierra</button>
        </div>)}
      <section><h3>Historial</h3><ol className="timeline">{payment.eventos.slice().reverse().map((event, index) => <li key={index}><strong>{event.detalle}</strong><small>{fecha.format(new Date(event.fecha))}</small></li>)}</ol></section>
    </div>}
  </Dialog>;
}
