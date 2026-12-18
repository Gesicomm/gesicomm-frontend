import { useState, type FormEvent } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, CircleAlert, Download, Paperclip } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fecha, guaranies, json, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, NumberField, Section } from './ui';
import { PayoutBox, type Collect } from './payout';
import { StorePayments } from './payments';

// Rendición con las tiendas. El saldo viene con el signo de la base:
// positivo = la tienda le debe al proveedor; acá siempre se muestra desde el proveedor.
type Party = 'PROVEEDOR' | 'TIENDA';
type Row = {
  id: number; estado: string; periodo_desde: string; cerrada_en: string | null; saldo: number; paga: Party | null;
  contraparte: string; pedidos: number; alertas: number; mi_turno: boolean;
};
type List = { resumen: { a_cobrar: number; a_pagar: number; en_curso: number }; items: Row[]; pagina: number; limite: number; total: number };
type Movement = { id: number; tipo: string; concepto: string; monto: number; alerta: string | null; proveedor_pedido_id: number | null; envio_id: number | null; actor: string; created_at: string };
type Detail = {
  id: number; estado: string; periodo_desde: string; cerrada_en: string | null; observacion: string | null;
  tienda: string; saldo: number; paga: Party | null; comision_pct: number; comision_monto: number; cierre_automatico: string | null;
  pagar_antes: string | null; vencida: boolean; tienda_bloqueada: boolean;
  totales: { cobrado_por_proveedor: number; productos: number; envios: number; viajes_en_falso: number; ajustes: number };
  movimientos: Movement[]; comprobantes: { indice: number; nombre: string; cargado_en: string }[]; cobro: Collect | null;
  eventos: { fecha: string; actor: string; detalle: string }[];
  acciones: { cerrar: boolean; ajustar: boolean; observar_pedido: boolean; subir_comprobante: boolean; confirmar: boolean; observar_pago: boolean };
};

const states: Record<string, [string, string]> = {
  Abierta: ['En curso', 'amber'], Cerrada: ['Por pagar', 'amber'], Pagada: ['Pagada, a confirmar', 'amber'],
  Observada: ['Pago observado', 'red'], Confirmada: ['Confirmada', 'green'], Anulada: ['Sin pedidos', ''],
};
const filters: [string, string][] = [['pendientes', 'Pendientes'], ['', 'Todas'], ['Confirmada', 'Confirmadas']];

function balance(saldo: number, store: string) {
  if (!saldo) return 'Sin saldo';
  return saldo > 0 ? `${store} te paga ${guaranies.format(saldo)}` : `Le pagás ${guaranies.format(-saldo)} a ${store}`;
}
const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + guaranies.format(Math.abs(value));
const day = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', day: '2-digit', month: '2-digit' });

function SettlementStatus({ state }: { state: string }) {
  const [label, color] = states[state] || [state, ''];
  return <span className={'badge ' + color}>{label}</span>;
}

export function Settlements() {
  const location = useLocation();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('pendientes');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>((location.state as { liquidacion?: number } | null)?.liquidacion ?? null);
  const result = usePortal<List>('/liquidaciones?' + new URLSearchParams({ pagina: String(page), ...(filter ? { estado: filter } : {}) }));
  const data = result.data;

  return <>
    <Section title="Liquidaciones" description="Lo que te deben las tiendas por tus productos y envíos, menos lo que cobró tu delivery, queda en una liquidación con cada tienda. Se cierran solas los días que elegiste en Configuración, al menos una vez por semana." />
    <StorePayments initial={(location.state as { pago?: number } | null)?.pago ?? null} />
    {data && <dl className="result-strip settle-summary">
      <div><dt>Te deben</dt><dd>{guaranies.format(data.resumen.a_cobrar)}</dd></div>
      <div><dt>Debés</dt><dd>{guaranies.format(data.resumen.a_pagar)}</dd></div>
      <div><dt>En curso</dt><dd>{signed(data.resumen.en_curso)}</dd><small>{data.resumen.en_curso >= 0 ? 'A tu favor' : 'A favor de las tiendas'}</small></div>
    </dl>}
    <section className="panel">
      <div className="filters settle-filters">
        <select aria-label="Qué liquidaciones mostrar" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
          {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {result.loading ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : data?.items.length ? <>
        <div className="table-scroll" tabIndex={0} aria-label="Liquidaciones"><table><thead><tr><th>N.º</th><th>Tienda</th><th>Período</th><th className="num">Pedidos</th><th>Saldo</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{data.items.map(row => <tr key={row.id}>
            <td><strong>#{row.id}</strong></td><td>{row.contraparte}</td>
            <td>{day.format(new Date(row.periodo_desde))} – {row.cerrada_en ? day.format(new Date(row.cerrada_en)) : 'hoy'}</td>
            <td className="num">{row.pedidos}</td>
            <td className="settle-cell"><strong>{guaranies.format(Math.abs(row.saldo))}</strong><small>{!row.saldo ? 'Sin saldo' : row.saldo > 0 ? 'Te paga la tienda' : 'Le pagás vos'}</small>{row.alertas > 0 && <small className="settle-alert-count"><CircleAlert size={14} />{row.alertas} para revisar</small>}</td>
            <td><SettlementStatus state={row.estado} />{row.mi_turno && <span className="badge red settle-turn">Te toca</span>}</td>
            <td><button className="button subtle" onClick={() => setOpen(row.id)}>Ver detalle<ArrowRight size={17} /></button></td>
          </tr>)}</tbody>
        </table></div>
        <footer className="pagination"><span>{data.total} liquidaciones · Página {data.pagina}</span><div className="actions"><button className="icon-button" aria-label="Página anterior" disabled={data.pagina <= 1} onClick={() => setPage(data.pagina - 1)}><ChevronLeft size={20} /></button><button className="icon-button" aria-label="Página siguiente" disabled={data.pagina * data.limite >= data.total} onClick={() => setPage(data.pagina + 1)}><ChevronRight size={20} /></button></div></footer>
      </> : <Empty title="Todavía no hay liquidaciones" description="Cuando una tienda entregue un pedido con tus productos, acá vas a ver lo que te corresponde." />}
    </section>
    {open && <SettlementDetail id={open} close={() => { setOpen(null); navigate('.', { replace: true, state: null }); }} done={result.refresh} />}
  </>;
}

function SettlementDetail({ id, close, done }: { id: number; close: () => void; done: () => void }) {
  const result = usePortal<Detail>('/liquidaciones/' + id);
  const [form, setForm] = useState<null | 'ajuste' | 'pago' | 'observar' | 'cerrar' | { pedido: number; numero: string }>(null);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const detail = result.data;

  async function send(path: string, init: RequestInit) {
    setBusy(true); setError(null);
    try { await portal('/liquidaciones/' + id + path, init); setForm(null); result.refresh(); done(); }
    catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (form === 'ajuste') return send('/ajustes', json('POST', { monto: Number(data.get('monto')), a_favor: data.get('a_favor'), motivo: data.get('motivo'), ...(data.get('pedido') ? { proveedor_pedido_id: Number(data.get('pedido')) } : {}) }));
    if (form === 'pago') return send('/comprobante', { method: 'POST', body: data });
    if (form === 'observar') return send('/observar', json('POST', { motivo: data.get('motivo') }));
    if (form === 'cerrar') return send('/cerrar', { method: 'POST' });
    if (form && typeof form === 'object') return send('/pedidos/' + form.pedido + '/observar', json('POST', { motivo: data.get('motivo') }));
  }

  // Agrupado por pedido, en el orden en que llegaron.
  const groups = new Map<string, Movement[]>();
  for (const line of detail?.movimientos || []) {
    const key = line.proveedor_pedido_id ? 'p' + line.proveedor_pedido_id : 'm' + line.id;
    groups.set(key, [...(groups.get(key) || []), line]);
  }
  const orderNumber = (lines: Movement[]) => lines[0].concepto.match(/Pedido (\S+?):/)?.[1] || '';

  return <Dialog title={'Liquidación #' + id} close={close} wide>
    {result.loading && !detail ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : detail && <div className="settle-detail">
      <header className="settle-head">
        <div><SettlementStatus state={detail.estado} /><p className="settle-balance">{balance(detail.saldo, detail.tienda)}</p>
          {detail.pagar_antes && ['Cerrada', 'Observada', 'Pagada'].includes(detail.estado) && <p className={detail.vencida ? 'settle-deadline overdue' : 'settle-deadline'}>
            {detail.vencida ? <><CircleAlert size={16} aria-hidden="true" />Venció el plazo de pago ({fecha.format(new Date(detail.pagar_antes))}).{detail.tienda_bloqueada ? ' La tienda no puede vender tus productos hasta que confirmes el pago.' : ''}</>
              : <>Plazo para pagar: hasta el {fecha.format(new Date(detail.pagar_antes))}.</>}
          </p>}
          <p className="help">{detail.estado === 'Abierta' && detail.cierre_automatico ? `Se cierra sola el ${fecha.format(new Date(detail.cierre_automatico))} y hasta entonces se siguen sumando entregas.` : `Desde el ${fecha.format(new Date(detail.periodo_desde))}${detail.cerrada_en ? ' hasta el ' + fecha.format(new Date(detail.cerrada_en)) : ''}`}</p></div>
      </header>

      <dl className="result-strip settle-totals">
        <div><dt>Cobraste</dt><dd>{guaranies.format(detail.totales.cobrado_por_proveedor)}</dd></div>
        <div><dt>Tus productos</dt><dd>{guaranies.format(detail.totales.productos)}</dd></div>
        <div><dt>Tus envíos</dt><dd>{guaranies.format(detail.totales.envios + detail.totales.viajes_en_falso)}</dd></div>
        <div><dt>Ajustes</dt><dd>{signed(detail.totales.ajustes)}</dd></div>
        <div><dt>Comisión Gesicom ({detail.comision_pct} %)</dt><dd>{guaranies.format(detail.comision_monto)}</dd></div>
      </dl>

      {detail.estado === 'Observada' && detail.observacion && <p className="feedback" role="status"><CircleAlert size={19} /><span>La tienda observó el pago: {detail.observacion}</span></p>}
      {error && <Feedback error={error} />}

      {detail.cobro && !form && <PayoutBox collect={detail.cobro} store={detail.tienda} refresh={result.refresh} />}

      {!form && <div className="actions settle-actions">
        {detail.acciones.subir_comprobante && <button className="button primary" onClick={() => setForm('pago')}><Paperclip size={18} />Subir comprobante de pago</button>}
        {detail.acciones.confirmar && <button className="button primary" disabled={busy} onClick={() => send('/confirmar', { method: 'POST' })}>Confirmar que me llegó</button>}
        {detail.acciones.observar_pago && <button className="button secondary" onClick={() => setForm('observar')}>El pago no cierra</button>}
        {detail.acciones.cerrar && <button className="button secondary" onClick={() => setForm('cerrar')}>Cerrar ahora</button>}
        {detail.acciones.ajustar && <button className="button secondary" onClick={() => setForm('ajuste')}>Cargar un ajuste</button>}
      </div>}

      {form && <form className="form settle-form" onSubmit={submit}>
        {form === 'cerrar' && <p>Al cerrar se fija el saldo ({balance(detail.saldo, detail.tienda)}) y las entregas nuevas van a la próxima liquidación.</p>}
        {form === 'pago' && <><p>Pagá {guaranies.format(Math.abs(detail.saldo))} a {detail.tienda} y subí la foto o el PDF de la transferencia o el depósito.</p>
          <label>Comprobante<input type="file" name="comprobante" accept="image/jpeg,image/png,image/webp,application/pdf" required /><small>Foto o PDF de hasta 8 MB. Solo lo ven vos y la tienda.</small></label></>}
        {form === 'observar' && <label>¿Qué no cierra?<textarea name="motivo" rows={2} minLength={3} maxLength={300} required placeholder="Ej.: Me llegaron Gs 15.000, no 18.000" /></label>}
        {form === 'ajuste' && <>
          <NumberField name="monto" label="Monto" prefix="Gs" required />
          <fieldset><legend>A favor de</legend>
            <label className="checkbox-label"><input type="radio" name="a_favor" value="PROVEEDOR" required defaultChecked />Mío</label>
            <label className="checkbox-label"><input type="radio" name="a_favor" value="TIENDA" />De {detail.tienda}</label>
          </fieldset>
          <label>Pedido (opcional)<select name="pedido" defaultValue=""><option value="">Ninguno en particular</option>{[...groups.values()].filter(lines => lines[0].proveedor_pedido_id).map(lines => <option key={lines[0].proveedor_pedido_id} value={lines[0].proveedor_pedido_id!}>{orderNumber(lines)}</option>)}</select></label>
          <label>Motivo<input name="motivo" minLength={3} maxLength={300} required placeholder="Ej.: Corrijo lo cobrado del pedido #1001" /><small>La tienda ve el ajuste, quién lo cargó y el motivo.</small></label>
        </>}
        {typeof form === 'object' && <><p>El pedido {form.numero} pasa entero a la próxima liquidación y el resto queda firme.</p>
          <label>Motivo<input name="motivo" minLength={3} maxLength={300} required placeholder="Ej.: El cobro no coincide con lo que entregué" /></label></>}
        <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={() => setForm(null)}>Volver</button><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Confirmar'}</button></div>
      </form>}

      <section aria-labelledby="settle-lines"><h3 id="settle-lines">Detalle</h3>
        <p className="help">+ a tu favor · − a favor de la tienda</p>
        {!groups.size ? <p>Todavía no hay movimientos.</p> : <div className="settle-groups">{[...groups.values()].map(lines => <div className="settle-group" key={lines[0].id}>
          <ul>{lines.map(line => <li key={line.id}><span>{line.concepto}{line.alerta && <small className="settle-alert"><CircleAlert size={14} />{line.alerta}</small>}</span><strong className={line.monto > 0 ? 'plus' : line.monto < 0 ? 'minus' : ''}>{signed(line.monto)}</strong></li>)}</ul>
          {detail.acciones.observar_pedido && lines[0].proveedor_pedido_id && <button className="button subtle" onClick={() => setForm({ pedido: lines[0].proveedor_pedido_id!, numero: orderNumber(lines) })}>Observar este pedido</button>}
        </div>)}</div>}
      </section>

      {detail.comprobantes.length > 0 && <section aria-labelledby="settle-proofs"><h3 id="settle-proofs">Comprobantes</h3>
        <ul className="settle-proofs">{detail.comprobantes.map(proof => <li key={proof.indice}><a className="button subtle" href={`/api/portal-proveedores/liquidaciones/${id}/comprobantes/${proof.indice}`}><Download size={17} />{proof.nombre}</a><small>{fecha.format(new Date(proof.cargado_en))}</small></li>)}</ul>
      </section>}

      <section aria-labelledby="settle-history"><h3 id="settle-history">Historial</h3>
        <ol className="timeline">{detail.eventos.map((event, index) => <li key={index}><strong>{event.detalle}</strong><small>{fecha.format(new Date(event.fecha))}</small></li>)}</ol>
      </section>
    </div>}
  </Dialog>;
}
