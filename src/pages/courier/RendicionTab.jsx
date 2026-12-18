import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, HandCoins, X } from "lucide-react";
import { formatGs } from "../../lib/courier";
import { numeroPedidoVisible } from './pedidoNumero';
import { previsualizarLiquidacion, confirmarLiquidacion, getLiquidacionesPorCourier, getSaldosPendientesRendicion } from "../../services/courierApi";
import { MovilExpressRendiciones } from "./MovilExpressRendiciones";
import ProveedoresLiquidaciones, { Detalle as DetalleProveedor } from "../tienda/ProveedoresLiquidaciones";
import { proveedoresLiquidacionesService } from "../../services/proveedoresLiquidacionesService";
import { movilExpressService } from "../../services/movilExpressService";

function hoy() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Asuncion' });
}
const fechaCorta = f => (f ? f.split("-").reverse().join("/") : "");
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function textoSaldo(saldo) {
  if (saldo > 0) return `Te transfiere ${formatGs(saldo)}`;
  if (saldo < 0) return `Le pagás ${formatGs(-saldo)}`;
  return "Sin saldo";
}
const claseSaldo = saldo => (saldo > 0 ? "rend-saldo rend-saldo-favor" : saldo < 0 ? "rend-saldo rend-saldo-debe" : "rend-saldo");

/**
 * Pestaña Rendición: una sola lista con todo lo que falta rendir (couriers
 * propios, Móvil Express y el delivery de los proveedores de Gesicom). Cada
 * uno tiene tres botones: Ajuste manual, Detalle y Rendir. Se rinde todo lo
 * pendiente hasta hoy, sin elegir fechas.
 */
export function RendicionTab({ liquidacion = null }) {
  const [saldos, setSaldos] = useState(null);
  const [deliveries, setDeliveries] = useState([]);
  // Courier que maneja la integración con Móvil Express, si está conectada.
  const [courierMovil, setCourierMovil] = useState(null);
  // { clave, modo: 'ajuste' | 'detalle' | 'rendir' }
  const [abierto, setAbierto] = useState(null);
  // Ajuste manual por courier, hasta que se rinde: { monto, aFavor, motivo }.
  const [ajustes, setAjustes] = useState({});
  const [exito, setExito] = useState(null);
  // Desde la campana se abre directo la liquidación con el proveedor.
  const [desdeCampana, setDesdeCampana] = useState(liquidacion);

  const cargar = useCallback(() => {
    getSaldosPendientesRendicion().then(setSaldos).catch(() => setSaldos([]));
    proveedoresLiquidacionesService.couriers().then(setDeliveries).catch(() => setDeliveries([]));
    movilExpressService.obtener().then(e => setCourierMovil(e?.conexion?.activo && e?.courier ? e.courier : null)).catch(() => setCourierMovil(null));
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { if (liquidacion) setDesdeCampana(liquidacion); }, [liquidacion]);

  const filas = saldos === null ? null : (() => {
    const couriers = saldos.map(s => ({
      clave: `c${s.courier_id}`, tipo: "courier", courier_id: s.courier_id, nombre: s.nombre,
      saldo: s.saldo_final, pedidos: s.cantidad_pedidos, desde: s.desde,
      movil: courierMovil && Number(courierMovil.id) === Number(s.courier_id),
    }));
    // Móvil Express aparece aunque no haya entregas pendientes: puede tener
    // rendiciones suyas esperando que las revises.
    if (courierMovil && !couriers.some(c => c.movil)) {
      couriers.push({ clave: `c${courierMovil.id}`, tipo: "courier", courier_id: courierMovil.id, nombre: courierMovil.nombre, saldo: 0, pedidos: 0, desde: null, movil: true });
    }
    const proveedores = deliveries.filter(d => d.saldo !== 0 || d.por_saldar > 0 || d.pedidos_en_curso > 0).map(d => ({
      clave: `p${d.proveedor_id}`, tipo: "proveedor", proveedor_id: d.proveedor_id, nombre: d.nombre,
      // La base guarda positivo = le debés; acá positivo = te transfiere.
      saldo: -d.saldo, pedidos: d.pedidos_en_curso, por_saldar: d.por_saldar,
    }));
    return [...couriers, ...proveedores];
  })();

  const abrir = (clave, modo) => {
    setExito(null);
    setAbierto(a => (a?.clave === clave && a.modo === modo ? null : { clave, modo }));
  };
  const rendida = mensaje => { setAbierto(null); setExito(mensaje); cargar(); };

  return (
    <div className="rend">
      <header className="rend-cabecera">
        <HandCoins size={22} aria-hidden="true" />
        <h2>Rendición</h2>
      </header>
      <p className="rend-intro">
        Rendir es cerrar cuentas con quien entregó tus pedidos: la plata que cobró de tus clientes, menos lo que le debés por los envíos.
      </p>

      {exito && <p className="rend-exito" role="status"><CheckCircle2 size={18} aria-hidden="true" />{exito}</p>}

      {desdeCampana && (
        <div className="rend-panel">
          <DetalleProveedor id={desdeCampana} volver={() => { setDesdeCampana(null); cargar(); }} textoVolver="Cerrar" />
        </div>
      )}

      <section className="rend-pendientes" aria-labelledby="rend-pendientes-titulo">
        <h3 id="rend-pendientes-titulo">Pendiente de rendir</h3>
        {filas === null ? (
          <p className="rend-vacio">Calculando saldos…</p>
        ) : filas.length === 0 ? (
          <p className="rend-vacio">No hay pedidos entregados ni perdidos pendientes de rendir.</p>
        ) : (
          <ul>
            {filas.map(f => {
              const ajuste = ajustes[f.clave];
              const sinPedidos = f.tipo === "courier" && f.pedidos === 0;
              const modo = abierto?.clave === f.clave ? abierto.modo : null;
              return (
                <li key={f.clave} className={modo ? "rend-fila rend-fila-abierta" : "rend-fila"}>
                  <div className="rend-fila-principal">
                    <div className="rend-pendiente-datos">
                      <strong>{f.nombre}</strong>
                      <span>
                        {f.tipo === "proveedor"
                          ? `Delivery de un proveedor de Gesicom${f.pedidos ? ` · ${plural(f.pedidos, "pedido en curso", "pedidos en curso")}` : ""}${f.por_saldar ? ` · ${plural(f.por_saldar, "liquidación por pagar", "liquidaciones por pagar")}` : ""}`
                          : f.pedidos === 0 ? "Sin entregas pendientes" : `${plural(f.pedidos, "pedido", "pedidos")}${f.desde ? ` desde ${fechaCorta(f.desde)}` : ""}`}
                      </span>
                      <span className={claseSaldo(f.saldo + (ajuste?.valor || 0))}>{textoSaldo(f.saldo + (ajuste?.valor || 0))}</span>
                      {ajuste && <span className="rend-ajuste-nota">Incluye ajuste manual de {ajuste.valor > 0 ? "+" : "−"}{formatGs(Math.abs(ajuste.valor))}</span>}
                    </div>
                    <div className="rend-botones">
                      <button type="button" className="btn-secondary" aria-pressed={modo === "ajuste"} disabled={sinPedidos} onClick={() => abrir(f.clave, "ajuste")}>Ajuste manual</button>
                      <button type="button" className="btn-secondary" aria-pressed={modo === "detalle"} onClick={() => abrir(f.clave, "detalle")}>Detalle</button>
                      <button type="button" className="btn-primary" aria-pressed={modo === "rendir"} disabled={sinPedidos} onClick={() => abrir(f.clave, "rendir")}>Rendir</button>
                    </div>
                  </div>

                  {modo && f.tipo === "courier" && (
                    <PanelCourier key={modo}
                      fila={f}
                      modo={modo}
                      ajuste={ajuste}
                      guardarAjuste={a => { setAjustes(prev => { const n = { ...prev }; if (a) n[f.clave] = a; else delete n[f.clave]; return n; }); setAbierto({ clave: f.clave, modo: "detalle" }); }}
                      cerrar={() => setAbierto(null)}
                      rendida={() => { setAjustes(prev => { const n = { ...prev }; delete n[f.clave]; return n; }); rendida(`Rendición con ${f.nombre} registrada.`); }}
                    />
                  )}
                  {modo && f.tipo === "proveedor" && (
                    <PanelProveedor fila={f} modo={modo} cerrar={() => { setAbierto(null); cargar(); }} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Ajuste manual, detalle y rendición con un courier propio (o Móvil Express). */
function PanelCourier({ fila, modo, ajuste, guardarAjuste, cerrar, rendida }) {
  const [desglose, setDesglose] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [error, setError] = useState(null);
  const [observacion, setObservacion] = useState(ajuste?.motivo || "");
  const [confirmando, setConfirmando] = useState(false);
  const rango = { courier_id: fila.courier_id, fecha_desde: fila.desde || hoy(), fecha_hasta: hoy() };
  const valorAjuste = ajuste?.valor || 0;

  useEffect(() => {
    if (modo === "ajuste" || fila.pedidos === 0) { setDesglose(null); return; }
    let vigente = true;
    setError(null);
    previsualizarLiquidacion({ ...rango, ajuste_manual: valorAjuste })
      .then(d => vigente && setDesglose(d))
      .catch(e => vigente && setError(e?.response?.data?.error || "No pudimos calcular la rendición."));
    return () => { vigente = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, fila.courier_id, fila.desde, valorAjuste]);

  useEffect(() => {
    if (modo !== "detalle") return;
    getLiquidacionesPorCourier(fila.courier_id).then(setHistorial).catch(() => setHistorial([]));
  }, [modo, fila.courier_id]);

  const confirmar = async () => {
    setConfirmando(true);
    setError(null);
    try {
      await confirmarLiquidacion({ ...rango, ajuste_manual: valorAjuste, observacion: observacion.trim() || null });
      rendida();
    } catch (e) {
      setError(e?.response?.data?.error || "No pudimos registrar la rendición.");
    } finally {
      setConfirmando(false);
    }
  };

  if (modo === "ajuste") {
    return <FormAjuste fila={fila} ajuste={ajuste} guardar={guardarAjuste} cerrar={cerrar} />;
  }

  return (
    <div className="rend-panel">
      <div className="rend-panel-cabecera">
        <h4>{modo === "rendir" ? `Rendir con ${fila.nombre}` : `Detalle de ${fila.nombre}`}</h4>
        <button type="button" className="rend-cerrar" aria-label="Cerrar" onClick={cerrar}><X size={18} /></button>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      {fila.pedidos > 0 && !desglose && !error && <p className="rend-vacio" role="status">Calculando…</p>}

      {desglose && modo === "detalle" && desglose.detalle?.length > 0 && (
        <div className="rend-tabla-envoltura">
          <table className="rend-tabla">
            <caption>{plural(desglose.cantidad_pedidos, "pedido", "pedidos")} desde el {fechaCorta(fila.desde)} hasta hoy</caption>
            <thead>
              <tr><th scope="col">Pedido</th><th scope="col">Cliente</th><th scope="col">Estado</th><th scope="col">Cobró</th><th scope="col">Costo de servicio</th><th scope="col">Cargo por pérdida</th></tr>
            </thead>
            <tbody>
              {desglose.detalle.map(d => (
                <tr key={d.envio_id}>
                  <td>{numeroPedidoVisible(d)}</td>
                  <td>{d.cliente || "—"}</td>
                  <td>{d.estado}{d.metodo_pago ? <small>{d.metodo_pago}</small> : null}</td>
                  <td className="rend-num">{formatGs(d.dinero_courier)}</td>
                  <td className="rend-num">{formatGs(d.costo_servicio ?? d.costo_envio)}</td>
                  <td className="rend-num">{d.cargo_perdida_courier ? formatGs(d.cargo_perdida_courier) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {desglose && (
        <dl className="rend-totales">
          <div><dt>Cobró el courier de tus clientes</dt><dd>{formatGs(desglose.total_dinero_courier)}</dd></div>
          <div><dt>− Costo de servicio</dt><dd>{formatGs(desglose.total_costo_servicios)}</dd></div>
          <div><dt>+ Cargos por pérdida</dt><dd>{formatGs(desglose.total_cargos_perdida)}</dd></div>
          <div>
            <dt>± Ajuste manual{ajuste?.motivo ? <small>{ajuste.motivo}</small> : null}</dt>
            <dd>{desglose.ajuste_manual ? `${desglose.ajuste_manual > 0 ? "+" : "−"}${formatGs(Math.abs(desglose.ajuste_manual))}` : formatGs(0)}</dd>
          </div>
          <div className="rend-total">
            <dt>Saldo de la liquidación</dt>
            <dd className={claseSaldo(desglose.saldo_final)}>{textoSaldo(desglose.saldo_final)}</dd>
          </div>
        </dl>
      )}

      {modo === "rendir" && desglose && (
        <div className="rend-confirmar">
          <label className="np-row">
            <span>Observación (opcional)</span>
            <textarea className="form-input" rows={2} maxLength={500} value={observacion} onChange={e => setObservacion(e.target.value)} placeholder="Ej.: Me transfirió por Itaú el 18/12" />
          </label>
          <p className="rend-ayuda">Los {plural(desglose.cantidad_pedidos, "pedido queda rendido", "pedidos quedan rendidos")} y no se puede deshacer.</p>
          <div className="rend-botones">
            <button type="button" className="btn-secondary" onClick={cerrar} disabled={confirmando}>Cancelar</button>
            <button type="button" className="btn-primary" onClick={confirmar} disabled={confirmando || desglose.cantidad_pedidos === 0}>
              {confirmando ? "Registrando…" : "Confirmar rendición"}
            </button>
          </div>
        </div>
      )}

      {modo === "detalle" && historial.length > 0 && (
        <div className="rend-historial">
          <h5>Rendiciones anteriores</h5>
          <ul>
            {historial.map(l => (
              <li key={l.id}>
                <span>{fechaCorta(String(l.fecha_desde).slice(0, 10))} al {fechaCorta(String(l.fecha_hasta).slice(0, 10))} · {plural((l.envios_incluidos || []).length, "pedido", "pedidos")}{l.observacion ? ` · ${l.observacion}` : ""}</span>
                <strong className={claseSaldo(Number(l.saldo_final))}>{textoSaldo(Number(l.saldo_final))}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Las rendiciones de Móvil Express las arma y las cierra Móvil Express:
          se muestran acá, dentro de su fila, no en una sección aparte. */}
      {modo === "detalle" && fila.movil && <MovilExpressRendiciones titulo="Rendiciones que informó Móvil Express" />}
    </div>
  );
}

/** Ajuste manual: se suma al saldo hasta que se rinde. */
function FormAjuste({ fila, ajuste, guardar, cerrar }) {
  const [monto, setMonto] = useState(ajuste ? Math.abs(ajuste.valor).toLocaleString("es-PY") : "");
  const [aFavor, setAFavor] = useState(ajuste ? (ajuste.valor > 0 ? "tienda" : "courier") : "tienda");
  const [motivo, setMotivo] = useState(ajuste?.motivo || "");
  const [error, setError] = useState(null);

  const enviar = e => {
    e.preventDefault();
    const numero = Number(monto.replace(/\D/g, ""));
    if (!numero) { setError("Escribí el monto del ajuste."); return; }
    if (motivo.trim().length < 3) { setError("Contá el motivo: queda en la rendición."); return; }
    guardar({ valor: aFavor === "tienda" ? numero : -numero, motivo: motivo.trim() });
  };

  return (
    <form className="rend-panel" onSubmit={enviar}>
      <div className="rend-panel-cabecera">
        <h4>Ajuste manual con {fila.nombre}</h4>
        <button type="button" className="rend-cerrar" aria-label="Cerrar" onClick={cerrar}><X size={18} /></button>
      </div>
      <div className="rend-ajuste-campos">
        <label className="np-row">
          <span>Monto (Gs.)</span>
          <input className="form-input" inputMode="numeric" value={monto} placeholder="0"
            onChange={e => { const n = e.target.value.replace(/\D/g, ""); setMonto(n ? Number(n).toLocaleString("es-PY") : ""); }} />
        </label>
        <fieldset className="rend-opciones">
          <legend>A favor de</legend>
          <label><input type="radio" name={`a-favor-${fila.clave}`} checked={aFavor === "tienda"} onChange={() => setAFavor("tienda")} />Mi tienda</label>
          <label><input type="radio" name={`a-favor-${fila.clave}`} checked={aFavor === "courier"} onChange={() => setAFavor("courier")} />{fila.nombre}</label>
        </fieldset>
      </div>
      <label className="np-row">
        <span>Motivo</span>
        <input className="form-input" value={motivo} maxLength={300} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: Faltó cobrar el envío del pedido #1001" />
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="rend-botones">
        {ajuste && <button type="button" className="btn-secondary" onClick={() => guardar(null)}>Quitar ajuste</button>}
        <button type="submit" className="btn-primary">Aplicar ajuste</button>
      </div>
    </form>
  );
}

/** Delivery de un proveedor: su rendición es la liquidación semanal con él. */
function PanelProveedor({ fila, modo, cerrar }) {
  const [liquidaciones, setLiquidaciones] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    proveedoresLiquidacionesService.listar({ estado: "pendientes", proveedor: fila.proveedor_id })
      .then(r => setLiquidaciones(r?.items || []))
      .catch(e => setError(e?.response?.data?.message || "No pudimos traer las liquidaciones."));
  }, [fila.proveedor_id]);

  if (error) return <div className="rend-panel"><p className="field-error" role="alert">{error}</p></div>;
  if (liquidaciones === null) return <div className="rend-panel"><p className="rend-vacio" role="status">Cargando…</p></div>;
  if (!liquidaciones.length) return <div className="rend-panel"><p className="rend-vacio">No hay liquidaciones pendientes con {fila.nombre}.</p></div>;
  // Con más de una pendiente se elige cuál; con una se abre directo.
  if (liquidaciones.length > 1) return <div className="rend-panel"><ProveedoresLiquidaciones proveedor={String(fila.proveedor_id)} nombre={fila.nombre} /></div>;
  return (
    <div className="rend-panel">
      <DetalleProveedor
        key={modo}
        id={liquidaciones[0].id}
        volver={cerrar}
        textoVolver="Cerrar"
        formInicial={modo === "detalle" ? null : modo}
      />
    </div>
  );
}
