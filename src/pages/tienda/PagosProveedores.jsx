import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleAlert, Clock, Download, Paperclip } from 'lucide-react';
import { proveedoresPagosService as servicio } from '../../services/proveedoresPagosService';
import { CopiarDatos, ListaDatosCobro } from './ProveedoresLiquidaciones';
import './raha.css';
import './proveedores-liquidaciones.css';

const gs = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 });
const vence = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const mensajeError = error => error?.response?.data?.message || error?.response?.data?.error || 'No pudimos completar la operación. Volvé a intentar.';
const unidades = n => `${n} ${n === 1 ? 'unidad' : 'unidades'}`;

/**
 * Pago anticipado a los proveedores: cuando confirmás un pedido con productos
 * de un proveedor, le pagás sus productos y subís el comprobante; él lo
 * revisa y recién ahí lo prepara. Sin pago en 24 h, el pedido se cancela
 * solo. Se pueden pagar varios pedidos del mismo proveedor con una sola
 * transferencia. Sin nada pendiente, la sección no se muestra.
 */
export default function PagosProveedores({ refrescar = 0 }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const cargar = useCallback(async () => {
    try { setDatos(await servicio.pendientes()); setError(''); }
    catch (e) { if (e?.response?.status === 403) setDatos({ proveedores: [] }); else setError(mensajeError(e)); }
  }, []);
  // `refrescar` cambia cuando se confirma o se mueve un pedido en la misma pantalla.
  useEffect(() => { cargar(); }, [cargar, refrescar]);

  if (!datos?.proveedores.length) return error ? <p className="raha-alert raha-error" role="alert">{error}</p> : null;
  const total = datos.proveedores.reduce((suma, p) => suma + p.total_por_pagar, 0);
  return <section className="lp pp" aria-labelledby="pp-titulo">
    <h3 id="pp-titulo">Pagos a proveedores</h3>
    <p className="lp-muted">Para que el proveedor prepare tus pedidos, pagale sus productos y subí el comprobante. Si no pagás dentro de las 24 h, el pedido se cancela solo y el stock vuelve a estar disponible.</p>
    {total > 0 && <p className="pp-total"><strong>{gs.format(total)}</strong> por pagar</p>}
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    {datos.proveedores.map(p => <Proveedor key={p.proveedor_id} p={p} recargar={cargar} />)}
  </section>;
}

function Proveedor({ p, recargar }) {
  const nuevos = p.por_pagar.filter(x => x.pago_estado !== 'Observado');
  const observados = useMemo(() => {
    const porPago = new Map();
    for (const x of p.por_pagar.filter(x => x.pago_estado === 'Observado')) porPago.set(x.pago_id, [...(porPago.get(x.pago_id) || []), x]);
    return [...porPago.entries()];
  }, [p.por_pagar]);
  const enRevision = useMemo(() => {
    const porPago = new Map();
    for (const x of p.en_revision) porPago.set(x.pago_id, [...(porPago.get(x.pago_id) || []), x]);
    return [...porPago.entries()];
  }, [p.en_revision]);

  return <article className="pp-proveedor" aria-labelledby={`pp-prov-${p.proveedor_id}`}>
    <header className="pp-cabecera">
      {p.logo_url ? <img src={p.logo_url} alt="" className="pp-logo" /> : <span className="pp-logo pp-iniciales" aria-hidden="true">{p.proveedor.slice(0, 2).toUpperCase()}</span>}
      <div><h4 id={`pp-prov-${p.proveedor_id}`}>{p.proveedor}</h4>
        <p className="lp-muted">{p.total_por_pagar ? `${gs.format(p.total_por_pagar)} por pagar` : 'Nada por pagar'}{enRevision.length ? ` · ${p.en_revision.length} esperando que confirme` : ''}</p></div>
    </header>

    {(nuevos.length > 0 || observados.length > 0) && <div className="lp-cobro">
      <h4>A dónde transferir</h4>
      {p.datos_cobro ? <><ListaDatosCobro datos={p.datos_cobro} /><div className="lp-acciones"><CopiarDatos datos={p.datos_cobro} /></div></>
        : <p className="lp-aviso"><CircleAlert size={18} /><span>{p.proveedor} todavía no cargó su cuenta. Pedíselos por WhatsApp; cuando la cargue, la vas a ver acá.</span></p>}
    </div>}

    {nuevos.length > 0 && <Pagar p={p} pedidos={nuevos} recargar={recargar} />}
    {observados.map(([pagoId, pedidos]) => <Observado key={pagoId} pagoId={pagoId} pedidos={pedidos} recargar={recargar} />)}
    {enRevision.map(([pagoId, pedidos]) => <div key={pagoId} className="pp-revision">
      <p><Clock size={18} aria-hidden="true" /><span>Pago #{pagoId}: {p.proveedor} tiene que confirmar que le llegó {gs.format(pedidos.reduce((s, x) => s + x.importe, 0))} por {pedidos.map(x => x.referencia).join(', ')}.</span></p>
      <button type="button" className="raha-button" onClick={() => servicio.descargarComprobante(pagoId)}><Download size={16} />Ver comprobante</button>
    </div>)}
  </article>;
}

function Pagar({ p, pedidos, recargar }) {
  const [elegidos, setElegidos] = useState(() => new Set(pedidos.map(x => x.id)));
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setElegidos(new Set(pedidos.map(x => x.id))); }, [pedidos]);
  const monto = pedidos.filter(x => elegidos.has(x.id)).reduce((s, x) => s + x.importe, 0);
  const alternar = id => setElegidos(previo => { const s = new Set(previo); if (s.has(id)) s.delete(id); else s.add(id); return s; });

  async function enviar(e) {
    e.preventDefault();
    const archivo = new FormData(e.currentTarget).get('comprobante');
    if (!elegidos.size) { setError('Elegí al menos un pedido.'); return; }
    setOcupado(true); setError('');
    try { await servicio.pagar({ proveedor_id: p.proveedor_id, pedidos: [...elegidos], archivo }); await recargar(); }
    catch (err) { setError(mensajeError(err)); }
    finally { setOcupado(false); }
  }

  return <form className="pp-pagar" onSubmit={enviar}>
    <fieldset className="pp-pedidos"><legend>Pedidos por pagar</legend>
      {pedidos.map(x => {
        const urgente = new Date(x.pagar_antes) - Date.now() < 3 * 3600e3;
        return <label key={x.id} className="pp-pedido">
          <input type="checkbox" checked={elegidos.has(x.id)} onChange={() => alternar(x.id)} />
          <span className="pp-pedido-datos"><strong>{x.referencia}</strong><span className="lp-muted">{x.cliente} · {unidades(x.unidades)}</span></span>
          <span className="pp-pedido-monto"><strong>{gs.format(x.importe)}</strong>
            <small className={urgente ? 'pp-vence pp-urgente' : 'pp-vence'}>Vence {vence.format(new Date(x.pagar_antes))}</small></span>
        </label>;
      })}
    </fieldset>
    <label className="raha-field">Comprobante de la transferencia<input type="file" name="comprobante" accept="image/jpeg,image/png,image/webp,application/pdf" required />
      <small className="lp-muted">Foto o PDF de hasta 8 MB. Una transferencia puede cubrir varios pedidos.</small></label>
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    <div className="lp-acciones"><button className="raha-button raha-primary" disabled={ocupado || !elegidos.size}><Paperclip size={16} />{ocupado ? 'Enviando…' : `Pagar ${gs.format(monto)} y enviar comprobante`}</button></div>
  </form>;
}

function Observado({ pagoId, pedidos, recargar }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  async function enviar(e) {
    e.preventDefault();
    setOcupado(true); setError('');
    try { await servicio.reenviar(pagoId, new FormData(e.currentTarget).get('comprobante')); await recargar(); }
    catch (err) { setError(mensajeError(err)); }
    finally { setOcupado(false); }
  }
  const monto = pedidos.reduce((s, x) => s + x.importe, 0);
  return <form className="pp-observado" onSubmit={enviar}>
    <p className="lp-aviso"><CircleAlert size={18} /><span>El proveedor observó el pago #{pagoId} ({gs.format(monto)} por {pedidos.map(x => x.referencia).join(', ')}): «{pedidos[0].pago_observacion}». Tenés hasta el {vence.format(new Date(pedidos[0].pagar_antes))} para corregir la transferencia y subir el comprobante.</span></p>
    <label className="raha-field">Nuevo comprobante<input type="file" name="comprobante" accept="image/jpeg,image/png,image/webp,application/pdf" required /></label>
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    <div className="lp-acciones"><button type="button" className="raha-button" onClick={() => servicio.descargarComprobante(pagoId)}><Download size={16} />Ver el anterior</button>
      <button className="raha-button raha-primary" disabled={ocupado}>{ocupado ? 'Enviando…' : 'Enviar el nuevo comprobante'}</button></div>
  </form>;
}
