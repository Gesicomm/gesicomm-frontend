import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleAlert, FileText, ShieldCheck, Upload } from 'lucide-react';
import { guaranies, json, portal } from './api';

// Liquidaciones que esperan algo del proveedor, en todo el portal: si una tienda
// le pagó, confirmación a pantalla completa; si le toca pagar a él, aviso fijo
// con el botón de enviar comprobante.
type Pending = {
  id: number; saldo: number; contraparte: string; accion: 'CONFIRMAR' | 'PAGAR' | null;
  pagar_antes: string | null; vencida: boolean; tienda_bloqueada: boolean;
};
type Detail = { comprobantes: { indice: number; nombre: string }[] };
const plazo = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const CADA_CUANTO = 2 * 60 * 1000;
// "Revisarlo más tarde" la esconde un rato; después vuelve a aparecer.
const POSPONER = 10 * 60 * 1000;

export function PendingSettlements() {
  const [items, setItems] = useState<Pending[]>([]);
  const [later, setLater] = useState<Record<number, number>>({});
  const load = useCallback(async () => {
    try {
      const data = await portal<{ items: Pending[] }>('/liquidaciones?estado=pendientes');
      setItems(data.items.filter(item => item.accion));
    } catch { setItems([]); }
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(load, CADA_CUANTO);
    return () => clearInterval(id);
  }, [load]);

  const toConfirm = items.find(item => item.accion === 'CONFIRMAR' && !(later[item.id] > Date.now()));
  return <>
    {items.filter(item => item.accion === 'PAGAR').map(item => <PayNotice key={item.id} item={item} done={load} />)}
    {toConfirm && <ConfirmPayment item={toConfirm} done={load} postpone={() => setLater(previous => ({ ...previous, [toConfirm.id]: Date.now() + POSPONER }))} />}
  </>;
}

function PayNotice({ item, done }: { item: Pending; done: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const amount = guaranies.format(Math.abs(item.saldo));

  async function send(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const body = new FormData();
    body.append('comprobante', file);
    setBusy(true); setError('');
    try { await portal(`/liquidaciones/${item.id}/comprobante`, { method: 'POST', body }); await done(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  return <section className={'pending-pay' + (item.vencida ? ' overdue' : '')} role="alert" aria-labelledby={'pending-pay-' + item.id}>
    <CircleAlert size={28} aria-hidden="true" />
    <div>
      <h2 id={'pending-pay-' + item.id}>Tenés que pagarle {amount} a {item.contraparte}</h2>
      <p>{item.vencida
        ? `Liquidación #${item.id}. Venció el plazo para pagar: transferí y enviá el comprobante lo antes posible.`
        : `Liquidación #${item.id}. Transferí y enviá el comprobante${item.pagar_antes ? ` antes del ${plazo.format(new Date(item.pagar_antes))} hs` : ''}.`}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
    <div className="pending-actions">
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={send} />
      <button type="button" className="button primary big" disabled={busy} onClick={() => input.current?.click()}><Upload size={20} />{busy ? 'Enviando…' : 'Enviar comprobante'}</button>
      <button type="button" className="button secondary" onClick={() => navigate('/liquidaciones', { state: { liquidacion: item.id } })}>Ver la liquidación</button>
    </div>
  </section>;
}

function ConfirmPayment({ item, done, postpone }: { item: Pending; done: () => Promise<void>; postpone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [observing, setObserving] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal?.();
    return () => { if (dialog?.open) dialog.close?.(); };
  }, [item.id]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await action(); await done(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  async function openProof() {
    setError('');
    try {
      const detail = await portal<Detail>(`/liquidaciones/${item.id}`);
      const last = detail.comprobantes.at(-1);
      if (!last) throw new Error('Todavía no hay comprobante.');
      window.open(`/api/portal-proveedores/liquidaciones/${item.id}/comprobantes/${last.indice}`, '_blank', 'noopener');
    } catch (failure) { setError((failure as Error).message); }
  }
  function observe(event: FormEvent) {
    event.preventDefault();
    run(() => portal(`/liquidaciones/${item.id}/observar`, json('POST', { motivo: reason.trim() })));
  }

  return <dialog ref={ref} className="confirm-payment" aria-labelledby="confirm-payment-title" onCancel={event => { event.preventDefault(); postpone(); }}>
    <ShieldCheck size={44} aria-hidden="true" className="confirm-icon" />
    <h2 id="confirm-payment-title">Confirmá el pago de {item.contraparte}</h2>
    <p className="confirm-amount">{guaranies.format(Math.abs(item.saldo))}</p>
    <p>{item.contraparte} dice que te transfirió la liquidación #{item.id} y envió el comprobante. Revisalo y confirmá si la plata te llegó.</p>
    {item.tienda_bloqueada && <p className="confirm-warning">Mientras no confirmes, {item.contraparte} no puede vender tus productos.</p>}
    <button type="button" className="button secondary" onClick={openProof}><FileText size={18} />Ver comprobante</button>
    {error && <p className="error" role="alert">{error}</p>}
    {!observing ? <div className="confirm-actions">
      <button type="button" className="button confirm" disabled={busy} onClick={() => run(() => portal(`/liquidaciones/${item.id}/confirmar`, { method: 'POST' }))}>{busy ? 'Confirmando…' : 'Sí, recibí el pago'}</button>
      <button type="button" className="button secondary" disabled={busy} onClick={() => setObserving(true)}>No me llegó</button>
      <button type="button" className="link-button" disabled={busy} onClick={postpone}>Revisarlo más tarde</button>
    </div> : <form className="confirm-observe" onSubmit={observe}>
      <label>¿Qué pasó con el pago?<textarea value={reason} onChange={event => setReason(event.target.value)} minLength={3} maxLength={300} required rows={3} placeholder="Ej.: no me llegó la transferencia o el monto no coincide." /></label>
      <div className="confirm-actions">
        <button type="submit" className="button primary big" disabled={busy || reason.trim().length < 3}>Avisar que no llegó</button>
        <button type="button" className="link-button" disabled={busy} onClick={() => setObserving(false)}>Volver</button>
      </div>
    </form>}
  </dialog>;
}
