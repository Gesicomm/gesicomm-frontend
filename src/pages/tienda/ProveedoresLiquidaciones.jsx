import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CircleAlert, Download, Paperclip } from 'lucide-react';
import { proveedoresLiquidacionesService as servicio } from '../../services/proveedoresLiquidacionesService';
import './raha.css';
import './proveedores-liquidaciones.css';

// Rendición con los proveedores de Gesicom, vista desde la tienda. El saldo
// viene con el signo de la base (positivo = la tienda le debe al proveedor);
// acá todo se muestra desde la tienda: + a tu favor, − a favor del proveedor.
const gs = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 });
const fecha = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', dateStyle: 'medium', timeStyle: 'short' });
const dia = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', day: '2-digit', month: '2-digit' });
const ESTADOS = {
  Abierta: ['En curso', 'pendiente'], Cerrada: ['Por pagar', 'pendiente'], Pagada: ['Pagada, a confirmar', 'pendiente'],
  Observada: ['Pago observado', 'rechazada'], Confirmada: ['Confirmada', 'aprobada'], Anulada: ['Sin pedidos', ''],
};
const FILTROS = [['pendientes', 'Pendientes'], ['', 'Todas'], ['Confirmada', 'Confirmadas']];
const mensajeError = error => error?.response?.data?.message || error?.response?.data?.error || 'No pudimos completar la operación. Volvé a intentar.';
const conSigno = valor => (valor > 0 ? '+' : valor < 0 ? '−' : '') + gs.format(Math.abs(valor));

function saldoTexto(saldo, proveedor) {
  if (!saldo) return 'Sin saldo';
  return saldo > 0 ? `Le pagás ${gs.format(saldo)} a ${proveedor}` : `${proveedor} te paga ${gs.format(-saldo)}`;
}
function Estado({ estado }) {
  const [texto, clase] = ESTADOS[estado] || [estado, ''];
  return <span className={`raha-badge ${clase}`}>{texto}</span>;
}

export default function ProveedoresLiquidaciones({ abrir = null }) {
  const [filtro, setFiltro] = useState('pendientes');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [abierta, setAbierta] = useState(abrir);
  // Los colaboradores no tienen acceso (es plata del dueño): la sección no se muestra.
  const [sinAcceso, setSinAcceso] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true); setError('');
    try { setDatos(await servicio.listar({ pagina, estado: filtro })); }
    catch (e) { if (e?.response?.status === 403) setSinAcceso(true); else setError(mensajeError(e)); }
    finally { setCargando(false); }
  }, [filtro, pagina]);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { if (abrir) setAbierta(abrir); }, [abrir]);

  if (sinAcceso) return null;
  if (abierta) return <Detalle id={abierta} volver={() => { setAbierta(null); cargar(); }} />;
  // Sin nada que mostrar y sin pendientes, la sección no ocupa lugar.
  if (!cargando && !error && filtro === 'pendientes' && pagina === 1 && !datos?.items.length && !datos?.resumen.en_curso) {
    return <section className="lp" aria-labelledby="lp-titulo"><h3 id="lp-titulo">Liquidaciones con proveedores</h3>
      <p className="lp-muted">Cuando entregues pedidos con productos de proveedores de Gesicom, acá vas a ver cada semana lo que cobró cada uno, lo que le corresponde y quién le paga a quién. <button type="button" className="lp-link" onClick={() => setFiltro('')}>Ver todas</button></p>
    </section>;
  }

  return <section className="lp" aria-labelledby="lp-titulo">
    <h3 id="lp-titulo">Liquidaciones con proveedores</h3>
    <p className="lp-muted">Lo que cobró cada proveedor, lo que le corresponde por sus productos y envíos, y quién le paga a quién. Se cierran solas cada lunes.</p>
    {datos && <dl className="lp-resumen">
      <div><dt>Te deben</dt><dd>{gs.format(datos.resumen.a_cobrar)}</dd></div>
      <div><dt>Debés</dt><dd>{gs.format(datos.resumen.a_pagar)}</dd></div>
      <div><dt>Semana en curso</dt><dd>{conSigno(datos.resumen.en_curso)}</dd><small>{datos.resumen.en_curso >= 0 ? 'A tu favor' : 'A favor de los proveedores'}</small></div>
    </dl>}
    <label className="lp-filtro">Mostrar
      <select value={filtro} onChange={e => { setFiltro(e.target.value); setPagina(1); }}>{FILTROS.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}</select>
    </label>
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    {cargando ? <p className="lp-muted" role="status">Cargando liquidaciones…</p> : !datos?.items.length ? <p className="lp-muted">No hay liquidaciones para mostrar.</p> : <>
      <ul className="lp-lista">{datos.items.map(fila => <li key={fila.id}>
        <button type="button" className="lp-fila" onClick={() => setAbierta(fila.id)}>
          <span className="lp-fila-principal"><strong>{fila.contraparte}</strong><span className="lp-muted">#{fila.id} · {dia.format(new Date(fila.periodo_desde))} – {fila.cerrada_en ? dia.format(new Date(fila.cerrada_en)) : 'hoy'} · {fila.pedidos} {fila.pedidos === 1 ? 'pedido' : 'pedidos'}</span></span>
          <span className="lp-fila-saldo">{saldoTexto(fila.saldo, fila.contraparte)}
            {fila.alertas > 0 && <small className="lp-alerta"><CircleAlert size={14} />{fila.alertas} para revisar</small>}</span>
          <span className="lp-fila-estado"><Estado estado={fila.estado} />{fila.mi_turno && <span className="raha-badge rechazada">Te toca</span>}</span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </li>)}</ul>
      {datos.total > datos.limite && <div className="lp-paginas"><span className="lp-muted">Página {datos.pagina}</span>
        <button type="button" className="raha-icon" aria-label="Página anterior" disabled={datos.pagina <= 1} onClick={() => setPagina(datos.pagina - 1)}><ChevronLeft size={18} /></button>
        <button type="button" className="raha-icon" aria-label="Página siguiente" disabled={datos.pagina * datos.limite >= datos.total} onClick={() => setPagina(datos.pagina + 1)}><ChevronRight size={18} /></button>
      </div>}
    </>}
  </section>;
}

function Detalle({ id, volver }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    setError('');
    try { setD(await servicio.detalle(id)); } catch (e) { setError(mensajeError(e)); }
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);

  async function ejecutar(accion) {
    setOcupado(true); setError('');
    try { setD(await accion()); setForm(null); } catch (e) { setError(mensajeError(e)); }
    finally { setOcupado(false); }
  }
  function enviar(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (form === 'cerrar') return ejecutar(() => servicio.cerrar(id));
    if (form === 'pago') return ejecutar(() => servicio.subirComprobante(id, f.get('comprobante')));
    if (form === 'observar') return ejecutar(() => servicio.observarPago(id, f.get('motivo')));
    if (form === 'ajuste') return ejecutar(() => servicio.ajustar(id, {
      monto: Number(String(f.get('monto')).replace(/\D/g, '')), a_favor: f.get('a_favor'), motivo: f.get('motivo'),
      ...(f.get('pedido') ? { proveedor_pedido_id: Number(f.get('pedido')) } : {}),
    }));
    if (form?.pedido) return ejecutar(() => servicio.observarPedido(id, form.pedido, f.get('motivo')));
  }

  const grupos = new Map();
  for (const linea of d?.movimientos || []) {
    const clave = linea.proveedor_pedido_id ? `p${linea.proveedor_pedido_id}` : `m${linea.id}`;
    grupos.set(clave, [...(grupos.get(clave) || []), linea]);
  }
  const numero = lineas => lineas[0].concepto.match(/Pedido (#\S+?):/)?.[1] || '';
  // Desde la tienda: el signo se invierte.
  const propio = monto => -monto;

  return <section className="lp" aria-labelledby="lp-detalle">
    <button type="button" className="raha-button" onClick={volver}><ArrowLeft size={16} />Volver a las liquidaciones</button>
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    {!d ? !error && <p className="lp-muted" role="status">Cargando…</p> : <>
      <header className="lp-cabecera">
        <h3 id="lp-detalle">Liquidación #{d.id} con {d.proveedor}</h3>
        <Estado estado={d.estado} />
        <p className="lp-saldo">{saldoTexto(d.saldo, d.proveedor)}</p>
        <p className="lp-muted">{d.estado === 'Abierta' && d.cierre_automatico ? `Se cierra sola el ${fecha.format(new Date(d.cierre_automatico))}. Hasta entonces se siguen sumando entregas.` : `Desde el ${fecha.format(new Date(d.periodo_desde))}${d.cerrada_en ? ` hasta el ${fecha.format(new Date(d.cerrada_en))}` : ''}`}</p>
      </header>

      <dl className="lp-resumen lp-totales">
        <div><dt>Cobró el proveedor</dt><dd>{gs.format(d.totales.cobrado_por_proveedor)}</dd></div>
        <div><dt>Sus productos</dt><dd>{gs.format(d.totales.productos)}</dd></div>
        <div><dt>Sus envíos</dt><dd>{gs.format(d.totales.envios + d.totales.viajes_en_falso)}</dd></div>
        <div><dt>Ajustes</dt><dd>{conSigno(propio(d.totales.ajustes))}</dd></div>
        <div><dt>Comisión Gesicom ({d.comision_pct} %)</dt><dd>{gs.format(d.comision_monto)}</dd></div>
      </dl>

      {d.estado === 'Observada' && d.observacion && <p className="raha-alert raha-error" role="status">Observaste el pago: {d.observacion}</p>}

      {!form && <div className="lp-acciones">
        {d.acciones.subir_comprobante && <button type="button" className="raha-button raha-primary" onClick={() => setForm('pago')}><Paperclip size={16} />Subir comprobante de pago</button>}
        {d.acciones.confirmar && <button type="button" className="raha-button raha-primary" disabled={ocupado} onClick={() => ejecutar(() => servicio.confirmar(id))}>Confirmar que me llegó</button>}
        {d.acciones.observar_pago && <button type="button" className="raha-button" onClick={() => setForm('observar')}>El pago no cierra</button>}
        {d.acciones.cerrar && <button type="button" className="raha-button" onClick={() => setForm('cerrar')}>Cerrar ahora</button>}
        {d.acciones.ajustar && <button type="button" className="raha-button" onClick={() => setForm('ajuste')}>Cargar un ajuste</button>}
      </div>}

      {form && <form className="lp-form raha" onSubmit={enviar}>
        {form === 'cerrar' && <p>Al cerrar se fija el saldo ({saldoTexto(d.saldo, d.proveedor).toLowerCase()}) y las entregas nuevas van a la próxima liquidación.</p>}
        {form === 'pago' && <><p>Pagá {gs.format(Math.abs(d.saldo))} a {d.proveedor} y subí la foto o el PDF de la transferencia o el depósito.</p>
          <label className="raha-field">Comprobante<input type="file" name="comprobante" accept="image/jpeg,image/png,image/webp,application/pdf" required /><small className="lp-muted">Foto o PDF de hasta 8 MB. Solo lo ven vos y el proveedor.</small></label></>}
        {form === 'observar' && <label className="raha-field">¿Qué no cierra?<textarea name="motivo" rows={2} minLength={3} maxLength={300} required placeholder="Ej.: Me llegaron Gs 15.000, no 18.000" /></label>}
        {form === 'ajuste' && <>
          <label className="raha-field">Monto (Gs)<input name="monto" inputMode="numeric" required placeholder="0" onChange={e => { const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? Number(n).toLocaleString('es-PY') : ''; }} /></label>
          <fieldset className="lp-opciones"><legend>A favor de</legend>
            <label><input type="radio" name="a_favor" value="TIENDA" required defaultChecked />Mi tienda</label>
            <label><input type="radio" name="a_favor" value="PROVEEDOR" />{d.proveedor}</label>
          </fieldset>
          <label className="raha-field">Pedido (opcional)<select name="pedido" defaultValue=""><option value="">Ninguno en particular</option>{[...grupos.values()].filter(l => l[0].proveedor_pedido_id).map(l => <option key={l[0].proveedor_pedido_id} value={l[0].proveedor_pedido_id}>{numero(l)}</option>)}</select></label>
          <label className="raha-field">Motivo<input name="motivo" minLength={3} maxLength={300} required placeholder="Ej.: Faltó una unidad en el pedido #1001" /><small className="lp-muted">El proveedor ve el ajuste, quién lo cargó y el motivo.</small></label>
        </>}
        {form?.pedido && <><p>El pedido {form.numero} pasa entero a la próxima liquidación y el resto queda firme.</p>
          <label className="raha-field">Motivo<input name="motivo" minLength={3} maxLength={300} required placeholder="Ej.: El cliente lo devolvió" /></label></>}
        <div className="lp-acciones"><button type="button" className="raha-button" disabled={ocupado} onClick={() => setForm(null)}>Volver</button><button className="raha-button raha-primary" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Confirmar'}</button></div>
      </form>}

      <h4>Detalle</h4>
      <p className="lp-muted">+ a tu favor · − a favor del proveedor</p>
      {!grupos.size ? <p className="lp-muted">Todavía no hay movimientos.</p> : <div className="lp-grupos">{[...grupos.values()].map(lineas => <div className="lp-grupo" key={lineas[0].id}>
        <ul>{lineas.map(l => <li key={l.id}><span>{l.concepto}{l.alerta && <small className="lp-alerta"><CircleAlert size={14} />{l.alerta}</small>}</span>
          <strong className={propio(l.monto) > 0 ? 'mas' : propio(l.monto) < 0 ? 'menos' : ''}>{conSigno(propio(l.monto))}</strong></li>)}</ul>
        {d.acciones.observar_pedido && lineas[0].proveedor_pedido_id && <button type="button" className="lp-link" onClick={() => setForm({ pedido: lineas[0].proveedor_pedido_id, numero: numero(lineas) })}>Observar este pedido</button>}
      </div>)}</div>}

      {d.comprobantes.length > 0 && <><h4>Comprobantes</h4>
        <ul className="lp-comprobantes">{d.comprobantes.map(c => <li key={c.indice}><button type="button" className="raha-button" onClick={() => servicio.descargarComprobante(id, c.indice, c.nombre).catch(e => setError(mensajeError(e)))}><Download size={16} />{c.nombre}</button><small className="lp-muted">{fecha.format(new Date(c.cargado_en))}</small></li>)}</ul></>}

      <h4>Historial</h4>
      <ol className="lp-historial">{d.eventos.map((e, i) => <li key={i}><span>{e.detalle}</span><time className="lp-muted">{fecha.format(new Date(e.fecha))}</time></li>)}</ol>
    </>}
  </section>;
}
