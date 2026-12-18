import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, CircleAlert, Copy, Download, Paperclip } from 'lucide-react';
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
// Datos de cobro: la cuenta a la que le transfieren a la tienda cuando una
// liquidación la deja con saldo a favor. Valen para todas sus liquidaciones;
// el proveedor los ve solo cuando le toca pagar.
export const CAMPOS_COBRO = [['banco', 'Banco'], ['titular', 'Titular'], ['documento', 'CI o RUC'], ['cuenta', 'Número de cuenta'], ['alias', 'Alias']];
// El alias de transferencia (SIPAP) siempre es de un tipo; el backend lo valida según ese tipo.
const TIPOS_ALIAS = [
  ['CI', 'Cédula (CI)', 'Ej.: 4567890', 'numeric'], ['RUC', 'RUC', 'Ej.: 80012345-6', 'text'],
  ['CELULAR', 'Celular', 'Ej.: 0981123456', 'tel'], ['EMAIL', 'Correo electrónico', 'Ej.: cobros@mitienda.com.py', 'email'],
];
const NOMBRE_ALIAS = { CI: 'cédula', RUC: 'RUC', CELULAR: 'celular', EMAIL: 'correo electrónico' };
const etiquetaAlias = tipo => 'Alias' + (tipo ? ` (${NOMBRE_ALIAS[tipo] || tipo})` : '');
const mostrados = datos => CAMPOS_COBRO.filter(([campo]) => datos[campo]).map(([campo, texto]) => [campo, campo === 'alias' ? etiquetaAlias(datos.alias_tipo) : texto, datos[campo]]);

function FormDatosCobro({ inicial, guardado, cancelar }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [tipoAlias, setTipoAlias] = useState(inicial?.alias_tipo || '');
  const elegido = TIPOS_ALIAS.find(([valor]) => valor === tipoAlias);
  async function enviar(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const datos = { ...Object.fromEntries(CAMPOS_COBRO.map(([campo]) => [campo, String(f.get(campo) || '').trim()])), alias_tipo: tipoAlias };
    if (!tipoAlias) datos.alias = '';
    setOcupado(true); setError('');
    try { guardado(await servicio.guardarDatosCobro(datos)); }
    catch (err) { setError(mensajeError(err)); }
    finally { setOcupado(false); }
  }
  return <form className="lp-form raha" onSubmit={enviar}>
    <div className="lp-cobro-grid">
      <label className="raha-field">Banco<input name="banco" required minLength={2} maxLength={80} defaultValue={inicial?.banco} placeholder="Ej.: Banco Itaú" autoComplete="off" /></label>
      <label className="raha-field">Titular de la cuenta<input name="titular" required minLength={2} maxLength={120} defaultValue={inicial?.titular} autoComplete="off" /></label>
      <label className="raha-field">CI o RUC del titular<input name="documento" required minLength={3} maxLength={30} defaultValue={inicial?.documento} autoComplete="off" /></label>
      <label className="raha-field">Número de cuenta<input name="cuenta" required minLength={3} maxLength={40} defaultValue={inicial?.cuenta} inputMode="numeric" autoComplete="off" /></label>
      <label className="raha-field">Tipo de alias (opcional)<select value={tipoAlias} onChange={e => setTipoAlias(e.target.value)}>
        <option value="">Sin alias</option>{TIPOS_ALIAS.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
      </select><small className="lp-muted">Si tu banco te deja transferir con alias, elegí con qué lo registraste.</small></label>
      {elegido && <label className="raha-field">{elegido[1]} del alias<input name="alias" required maxLength={80} defaultValue={inicial?.alias_tipo === tipoAlias ? inicial?.alias || '' : ''} placeholder={elegido[2]} inputMode={elegido[3]} autoComplete="off" /></label>}
    </div>
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    <div className="lp-acciones">
      {cancelar && <button type="button" className="raha-button" disabled={ocupado} onClick={cancelar}>Volver</button>}
      <button className="raha-button raha-primary" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar datos de cobro'}</button>
    </div>
  </form>;
}

export function ListaDatosCobro({ datos }) {
  return <dl className="lp-cobro-lista">{mostrados(datos).map(([campo, texto, valor]) => <div key={campo}><dt>{texto}</dt><dd>{valor}</dd></div>)}</dl>;
}

export function CopiarDatos({ datos }) {
  const [copiado, setCopiado] = useState(false);
  const texto = mostrados(datos).map(([, etiqueta, valor]) => `${etiqueta}: ${valor}`).join('\n');
  async function copiar() {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* sin portapapeles */ }
  }
  return <button type="button" className="raha-button" onClick={copiar}>{copiado ? <Check size={16} /> : <Copy size={16} />}{copiado ? 'Copiado' : 'Copiar datos'}</button>;
}

/** En el listado: los datos de cobro de la tienda, para cargarlos o cambiarlos. */
function MisDatosCobro() {
  const [datos, setDatos] = useState(undefined);
  const [editando, setEditando] = useState(false);
  useEffect(() => { servicio.datosCobro().then(setDatos).catch(() => setDatos(null)); }, []);
  if (datos === undefined) return null;
  return <div className="lp-cobro">
    <div className="lp-cobro-cabecera">
      <div><strong>Tus datos de cobro</strong>
        <p className="lp-muted">{datos ? `${datos.banco} · cuenta ${datos.cuenta} · ${datos.titular}` : 'Todavía no los cargaste. Los proveedores los necesitan para transferirte cuando una liquidación te deja saldo a favor.'}</p></div>
      {!editando && <button type="button" className="raha-button" onClick={() => setEditando(true)}>{datos ? 'Cambiar' : 'Cargar datos de cobro'}</button>}
    </div>
    {editando && <FormDatosCobro inicial={datos} guardado={nuevos => { setDatos(nuevos); setEditando(false); }} cancelar={() => setEditando(false)} />}
  </div>;
}

/** En el detalle por pagar: a qué cuenta va la plata. */
function CuentaCobro({ cobro, proveedor, recargar }) {
  const [editando, setEditando] = useState(false);
  if (cobro.de === 'PROVEEDOR') {
    return <div className="lp-cobro" aria-labelledby="lp-cobro-titulo">
      <h4 id="lp-cobro-titulo">A dónde transferir</h4>
      {cobro.datos ? <><p className="lp-muted">Transferile a {proveedor} a esta cuenta y después subí el comprobante.</p><ListaDatosCobro datos={cobro.datos} /><div className="lp-acciones"><CopiarDatos datos={cobro.datos} /></div></>
        : <p className="lp-aviso"><CircleAlert size={18} /><span>{proveedor} todavía no cargó sus datos de cobro. Ya le avisamos; mientras tanto podés pedírselos por WhatsApp.</span></p>}
    </div>;
  }
  return <div className="lp-cobro" aria-labelledby="lp-cobro-titulo">
    <h4 id="lp-cobro-titulo">Tu cuenta para cobrar</h4>
    {editando || !cobro.datos ? <>
      {!cobro.datos && <p className="lp-aviso"><CircleAlert size={18} /><span>{proveedor} te tiene que pagar y no sabe a qué cuenta. Cargá tus datos de cobro: quedan guardados para las próximas liquidaciones.</span></p>}
      <FormDatosCobro inicial={cobro.datos} guardado={() => { setEditando(false); recargar(); }} cancelar={cobro.datos ? () => setEditando(false) : null} />
    </> : <><p className="lp-muted">{proveedor} ve estos datos para transferirte.</p><ListaDatosCobro datos={cobro.datos} /><div className="lp-acciones"><button type="button" className="raha-button" onClick={() => setEditando(true)}>Cambiar mis datos</button></div></>}
  </div>;
}

function Estado({ estado }) {
  const [texto, clase] = ESTADOS[estado] || [estado, ''];
  return <span className={`raha-badge ${clase}`}>{texto}</span>;
}

/**
 * Rendición con el delivery de los proveedores de Gesicom. En Rendición se
 * muestra al elegir "Delivery de <proveedor>" en el selector de couriers
 * (`proveedor`); sin `proveedor`, las de todos (por ejemplo, al llegar desde
 * la campana con `abrir`).
 */
export default function ProveedoresLiquidaciones({ abrir = null, proveedor = null, nombre = '' }) {
  const [filtro, setFiltro] = useState('pendientes');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [abierta, setAbierta] = useState(abrir);
  // Los colaboradores no tienen acceso (es plata del dueño): la sección no se muestra.
  const [sinAcceso, setSinAcceso] = useState(false);
  // Proveedores con una liquidación vencida que debés: no vendés sus productos hasta que confirmen el pago.
  const [bloqueados, setBloqueados] = useState([]);

  const cargar = useCallback(async () => {
    setCargando(true); setError('');
    servicio.billetera()
      .then(b => setBloqueados((b?.contrapartes || []).filter(c => c.vencidas > 0 && (!proveedor || Number(c.id) === Number(proveedor)))))
      .catch(() => setBloqueados([]));
    try { setDatos(await servicio.listar({ pagina, estado: filtro, proveedor })); }
    catch (e) { if (e?.response?.status === 403) setSinAcceso(true); else setError(mensajeError(e)); }
    finally { setCargando(false); }
  }, [filtro, pagina, proveedor]);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { setPagina(1); setAbierta(null); }, [proveedor]);
  useEffect(() => { if (abrir) setAbierta(abrir); }, [abrir]);

  if (sinAcceso) return null;
  if (abierta) return <Detalle id={abierta} volver={() => { setAbierta(null); cargar(); }} />;
  // Sin nada que mostrar y sin pendientes, la sección no ocupa lugar.
  if (!cargando && !error && !bloqueados.length && filtro === 'pendientes' && pagina === 1 && !datos?.items.length && !datos?.resumen.en_curso) {
    return <section className="lp" aria-labelledby="lp-titulo"><h3 id="lp-titulo">{nombre || 'Delivery de proveedores'}</h3>
      <p className="lp-muted">No hay nada pendiente de rendir. Cuando su delivery entregue pedidos y cobre, acá vas a ver cuánto te tiene que transferir. <button type="button" className="lp-link" onClick={() => setFiltro('')}>Ver todas</button></p>
    </section>;
  }

  return <section className="lp" aria-labelledby="lp-titulo">
    <h3 id="lp-titulo">{nombre || 'Delivery de proveedores'}</h3>
    <p className="lp-muted">Lo que le debés por productos y envíos, menos lo que cobró su delivery de tus pedidos: el saldo lo paga el que debe. Al confirmar un pedido no pagás nada: todo se rinde acá. Se cierra sola los días que eligió el proveedor, al menos una vez por semana, y tenés una semana para pagarla.</p>
    {bloqueados.length > 0 && <div className="raha-alert raha-error lp-bloqueo" role="alert">
      <CircleAlert size={18} aria-hidden="true" />
      <p>Venció el plazo para pagar {bloqueados.length === 1 ? 'la liquidación' : 'las liquidaciones'} de {bloqueados.map(b => b.nombre).join(', ')}. Hasta que {bloqueados.length === 1 ? 'el proveedor confirme' : 'los proveedores confirmen'} el pago no podés vender sus productos. Subí el comprobante desde la liquidación.</p>
    </div>}
    <MisDatosCobro />
    {datos && <dl className="lp-resumen">
      <div><dt>Te deben</dt><dd>{gs.format(datos.resumen.a_cobrar)}</dd></div>
      <div><dt>Debés</dt><dd>{gs.format(datos.resumen.a_pagar)}</dd></div>
      <div><dt>En curso</dt><dd>{conSigno(datos.resumen.en_curso)}</dd><small>{datos.resumen.en_curso >= 0 ? 'A tu favor' : 'A favor de los proveedores'}</small></div>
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

/**
 * Una liquidación con un proveedor. `formInicial` abre de una el paso que se
 * eligió en Rendición: 'ajuste' o 'rendir' (cerrarla si está en curso, o
 * subir el comprobante si ya está por pagar).
 */
export function Detalle({ id, volver, formInicial = null, textoVolver = 'Volver a las liquidaciones' }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [aviso, setAviso] = useState('');
  const pedido = useRef(formInicial);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    setError('');
    try { setD(await servicio.detalle(id)); } catch (e) { setError(mensajeError(e)); }
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);
  // El paso pedido se abre una sola vez, cuando se sabe qué permite la liquidación.
  useEffect(() => {
    if (!d || !pedido.current) return;
    const quiere = pedido.current;
    pedido.current = null;
    if (quiere === 'ajuste') {
      if (d.acciones.ajustar) setForm('ajuste');
      else setAviso('Esta liquidación ya no admite ajustes: se cargan en la que está en curso.');
    } else if (quiere === 'rendir') {
      if (d.acciones.subir_comprobante) setForm('pago');
      else if (d.acciones.cerrar) setForm('cerrar');
      else if (d.acciones.confirmar) setAviso('El proveedor ya te pagó: revisá el comprobante y confirmá que te llegó.');
      else setAviso('No hay nada para rendir de tu lado en esta liquidación.');
    }
  }, [d]);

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
  const numero = lineas => lineas[0].concepto.match(/Pedido (\S+?):/)?.[1] || '';
  // Desde la tienda: el signo se invierte.
  const propio = monto => -monto;

  return <section className="lp" aria-labelledby="lp-detalle">
    <button type="button" className="raha-button" onClick={volver}><ArrowLeft size={16} />{textoVolver}</button>
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    {aviso && <p className="raha-alert" role="status">{aviso}</p>}
    {!d ? !error && <p className="lp-muted" role="status">Cargando…</p> : <>
      <header className="lp-cabecera">
        <h3 id="lp-detalle">Liquidación #{d.id} con {d.proveedor}</h3>
        <Estado estado={d.estado} />
        <p className="lp-saldo">{saldoTexto(d.saldo, d.proveedor)}</p>
        {d.pagar_antes && ['Cerrada', 'Observada', 'Pagada'].includes(d.estado) && (d.vencida
          ? <p className="lp-alerta"><CircleAlert size={14} />Venció el plazo de pago ({fecha.format(new Date(d.pagar_antes))}).{d.tienda_bloqueada ? ' No podés vender productos de este proveedor hasta que confirme el pago.' : ''}</p>
          : <p className="lp-muted">Plazo para pagar: hasta el {fecha.format(new Date(d.pagar_antes))}.</p>)}
        <p className="lp-muted">{d.estado === 'Abierta' && d.cierre_automatico ? `Se cierra sola el ${fecha.format(new Date(d.cierre_automatico))} y hasta entonces se siguen sumando entregas.` : `Desde el ${fecha.format(new Date(d.periodo_desde))}${d.cerrada_en ? ` hasta el ${fecha.format(new Date(d.cerrada_en))}` : ''}`}</p>
      </header>

      <dl className="lp-resumen lp-totales">
        <div><dt>Cobró el proveedor</dt><dd>{gs.format(d.totales.cobrado_por_proveedor)}</dd></div>
        <div><dt>Sus productos</dt><dd>{gs.format(d.totales.productos)}</dd></div>
        <div><dt>Sus envíos</dt><dd>{gs.format(d.totales.envios + d.totales.viajes_en_falso)}</dd></div>
        <div><dt>Ajustes</dt><dd>{conSigno(propio(d.totales.ajustes))}</dd></div>
        <div><dt>Comisión Gesicom ({d.comision_pct} %)</dt><dd>{gs.format(d.comision_monto)}</dd></div>
      </dl>

      {d.estado === 'Observada' && d.observacion && <p className="raha-alert raha-error" role="status">Observaste el pago: {d.observacion}</p>}

      {d.cobro && !form && <CuentaCobro cobro={d.cobro} proveedor={d.proveedor} recargar={cargar} />}

      {!form && <div className="lp-acciones">
        {d.acciones.subir_comprobante && <button type="button" className="raha-button raha-primary" onClick={() => setForm('pago')}><Paperclip size={16} />Enviar comprobante</button>}
        {d.acciones.confirmar && <button type="button" className="raha-button raha-primary" disabled={ocupado} onClick={() => ejecutar(() => servicio.confirmar(id))}>Confirmar que me llegó</button>}
        {d.acciones.observar_pago && <button type="button" className="raha-button" onClick={() => setForm('observar')}>El pago no cierra</button>}
        {d.acciones.cerrar && <button type="button" className="raha-button" onClick={() => setForm('cerrar')}>Cerrar ahora</button>}
        {d.acciones.ajustar && <button type="button" className="raha-button" onClick={() => setForm('ajuste')}>Cargar un ajuste</button>}
      </div>}

      {form && <form className="lp-form raha" onSubmit={enviar}>
        {form === 'cerrar' && <p>Al cerrar se fija el saldo ({saldoTexto(d.saldo, d.proveedor)}) y las entregas nuevas van a la próxima liquidación.</p>}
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
