import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleAlert, FileText, ShieldCheck, Upload } from 'lucide-react';
import { proveedoresLiquidacionesService as servicio } from '../services/proveedoresLiquidacionesService';
import './liquidacionesPendientes.css';

const gs = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 });
const fecha = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const mensajeError = error => error?.response?.data?.message || error?.response?.data?.error || 'No pudimos completar la operación. Volvé a intentar.';
const CADA_CUANTO = 2 * 60 * 1000;
// "Revisarlo más tarde" la esconde un rato; después vuelve a aparecer.
const POSPONER = 10 * 60 * 1000;

/**
 * Liquidaciones con proveedores que esperan algo de la tienda, en todo el panel:
 *  - el proveedor le pagó: confirmación a pantalla completa (si no se
 *    confirma, la liquidación no se cierra);
 *  - le toca pagar: aviso fijo con el botón de enviar el comprobante y el
 *    plazo. Vencido el plazo no puede vender productos de ese proveedor
 *    hasta que él confirme el pago.
 * Solo el dueño: los colaboradores reciben 403 y no ven nada.
 */
export default function LiquidacionesPendientes() {
  const [pendientes, setPendientes] = useState([]);
  const [masTarde, setMasTarde] = useState({});

  const cargar = useCallback(async () => {
    try {
      const datos = await servicio.listar({ estado: 'pendientes' });
      setPendientes((datos?.items || []).filter(fila => fila.accion));
    } catch { setPendientes([]); }
  }, []);
  useEffect(() => {
    cargar();
    const id = setInterval(cargar, CADA_CUANTO);
    return () => clearInterval(id);
  }, [cargar]);

  const aConfirmar = pendientes.find(fila => fila.accion === 'CONFIRMAR' && !(masTarde[fila.id] > Date.now()));
  const aPagar = pendientes.filter(fila => fila.accion === 'PAGAR');

  return <>
    {aPagar.map(fila => <AvisoPagar key={fila.id} fila={fila} listo={cargar} />)}
    {aConfirmar && <ConfirmarPago fila={aConfirmar} listo={cargar} despues={() => setMasTarde(previo => ({ ...previo, [aConfirmar.id]: Date.now() + POSPONER }))} />}
  </>;
}

function AvisoPagar({ fila, listo }) {
  const archivo = useRef(null);
  const navigate = useNavigate();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const monto = Math.abs(fila.saldo);

  async function enviar(evento) {
    const elegido = evento.target.files?.[0];
    evento.target.value = '';
    if (!elegido) return;
    setOcupado(true); setError('');
    try { await servicio.subirComprobante(fila.id, elegido); await listo(); }
    catch (err) { setError(mensajeError(err)); }
    finally { setOcupado(false); }
  }

  return <section className={'lp-aviso-pago' + (fila.vencida ? ' vencida' : '')} role="alert" aria-labelledby={'lp-aviso-' + fila.id}>
    <CircleAlert size={28} aria-hidden="true" />
    <div className="lp-aviso-texto">
      <h2 id={'lp-aviso-' + fila.id}>
        {fila.vencida ? `No podés vender productos de ${fila.contraparte}` : `Tenés que pagarle ${gs.format(monto)} a ${fila.contraparte}`}
      </h2>
      <p>
        {fila.vencida
          ? `Venció el plazo para pagar la liquidación #${fila.id} (${gs.format(monto)}). Transferí y enviá el comprobante: se habilita cuando ${fila.contraparte} confirme que lo recibió.`
          : `Liquidación #${fila.id}. Transferí y enviá el comprobante${fila.pagar_antes ? ` antes del ${fecha.format(new Date(fila.pagar_antes))} hs` : ''}. Si no, no vas a poder vender sus productos hasta que confirme el pago.`}
      </p>
      {error && <p className="lp-aviso-error" role="alert">{error}</p>}
    </div>
    <div className="lp-aviso-acciones">
      <input ref={archivo} type="file" accept="image/*,application/pdf" hidden onChange={enviar} />
      <button type="button" className="lp-boton-grande" disabled={ocupado} onClick={() => archivo.current?.click()}>
        <Upload size={20} aria-hidden="true" />{ocupado ? 'Enviando…' : 'Enviar comprobante'}
      </button>
      <button type="button" className="lp-boton-secundario" onClick={() => navigate('/gestion-logistica', { state: { tab: 'rendicion', liquidacion: fila.id } })}>Ver la liquidación</button>
    </div>
  </section>;
}

function ConfirmarPago({ fila, listo, despues }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [observando, setObservando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const dialogo = useRef(null);
  const monto = Math.abs(fila.saldo);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal?.();
    return () => { if (d?.open) d.close?.(); };
  }, [fila.id]);

  async function ejecutar(accion, recargar = true) {
    setOcupado(true); setError('');
    try { await accion(); if (recargar) await listo(); }
    catch (err) { setError(mensajeError(err)); }
    finally { setOcupado(false); }
  }

  return <dialog ref={dialogo} className="lp-confirmar" aria-labelledby="lp-confirmar-titulo" onCancel={evento => { evento.preventDefault(); despues(); }}>
    <ShieldCheck size={44} aria-hidden="true" className="lp-confirmar-icono" />
    <h2 id="lp-confirmar-titulo">Confirmá el pago de {fila.contraparte}</h2>
    <p className="lp-confirmar-monto">{gs.format(monto)}</p>
    <p>{fila.contraparte} dice que te transfirió la liquidación #{fila.id} y envió el comprobante. Revisalo y confirmá si la plata te llegó: hasta que lo confirmes, la liquidación no se cierra.</p>
    <button type="button" className="lp-boton-secundario" onClick={() => ejecutar(async () => {
      // El último que subió: es el pago que hay que confirmar.
      const detalle = await servicio.detalle(fila.id);
      const ultimo = detalle?.comprobantes?.at(-1);
      if (!ultimo) throw new Error('sin comprobante');
      await servicio.descargarComprobante(fila.id, ultimo.indice, ultimo.nombre);
    }, false)} disabled={ocupado}>
      <FileText size={18} aria-hidden="true" />Ver comprobante
    </button>
    {error && <p className="lp-aviso-error" role="alert">{error}</p>}
    {!observando ? <div className="lp-confirmar-acciones">
      <button type="button" className="lp-boton-confirmar" disabled={ocupado} onClick={() => ejecutar(() => servicio.confirmar(fila.id))}>
        {ocupado ? 'Confirmando…' : 'Sí, recibí el pago'}
      </button>
      <button type="button" className="lp-boton-secundario" disabled={ocupado} onClick={() => setObservando(true)}>No me llegó</button>
      <button type="button" className="lp-boton-texto" disabled={ocupado} onClick={despues}>Revisarlo más tarde</button>
    </div> : <form className="lp-confirmar-observar" onSubmit={evento => { evento.preventDefault(); ejecutar(() => servicio.observarPago(fila.id, motivo.trim())); }}>
      <label>¿Qué pasó con el pago?<textarea value={motivo} onChange={evento => setMotivo(evento.target.value)} minLength={3} maxLength={300} required rows={3} placeholder="Ej.: no me llegó la transferencia o el monto no coincide." /></label>
      <div className="lp-confirmar-acciones">
        <button type="submit" className="lp-boton-grande" disabled={ocupado || motivo.trim().length < 3}>Avisar que no llegó</button>
        <button type="button" className="lp-boton-texto" disabled={ocupado} onClick={() => setObservando(false)}>Volver</button>
      </div>
    </form>}
  </dialog>;
}
