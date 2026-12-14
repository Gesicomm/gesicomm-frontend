import { useState, useEffect } from "react";
import { HandCoins, RefreshCw, CheckCircle2 } from "lucide-react";
import { formatGs } from "../../lib/courier";
import { numeroPedidoVisible } from './pedidoNumero';
import { previsualizarLiquidacion, confirmarLiquidacion, getLiquidacionesPorCourier, getSaldosPendientesRendicion } from "../../services/courierApi";
import { MovilExpressRendiciones } from "./MovilExpressRendiciones";
import ProveedoresLiquidaciones from "../tienda/ProveedoresLiquidaciones";
import { proveedoresLiquidacionesService } from "../../services/proveedoresLiquidacionesService";

// El delivery de un proveedor va en el mismo selector que los couriers, con
// otro valor: su rendición es la liquidación con el proveedor (con
// comprobante y datos de cobro), no la previsualización por fechas.
const PREFIJO_PROVEEDOR = "proveedor:";

function hoy() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Asuncion' });
}
function inicioDeMes() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

/**
 * Pestaña Rendición — motor de liquidación por lote con un courier. Separada
 * de la bandeja operativa (ver plan Gestión de Pedidos sección 48-50): acá
 * se decide quién le debe dinero a quién, no se gestionan pedidos.
 */
export function RendicionTab({ couriers = [], liquidacion = null }) {
  // Desde la campana (`liquidacion`) se abre directo la del proveedor.
  const [courierId, setCourierId] = useState(liquidacion ? PREFIJO_PROVEEDOR : "");
  const [deliveries, setDeliveries] = useState([]);
  const [fechaDesde, setFechaDesde] = useState(inicioDeMes());
  const [fechaHasta, setFechaHasta] = useState(hoy());
  const [ajusteManual, setAjusteManual] = useState(0);
  const [observacion, setObservacion] = useState("");
  const [desglose, setDesglose] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState(null);
  const [exito, setExito] = useState(null);
  const [historial, setHistorial] = useState([]);
  // Lo pendiente con cada courier: la pestaña arranca diciendo a quién se le
  // debe, en vez de un formulario vacío.
  const [saldos, setSaldos] = useState(null);

  const cargarSaldos = () => {
    getSaldosPendientesRendicion().then(setSaldos).catch(() => setSaldos([]));
    proveedoresLiquidacionesService.couriers().then(setDeliveries).catch(() => setDeliveries([]));
  };
  useEffect(() => { cargarSaldos(); }, []);
  const proveedorElegido = courierId.startsWith(PREFIJO_PROVEEDOR) ? courierId.slice(PREFIJO_PROVEEDOR.length) : null;
  const delivery = deliveries.find(d => String(d.proveedor_id) === proveedorElegido);
  // Lo que falta rendir con cada delivery de proveedor, con el signo de los
  // couriers: positivo = te transfiere (la base guarda positivo = le debés).
  const pendientesProveedores = deliveries.filter(d => d.saldo !== 0 || d.por_saldar > 0)
    .map(d => ({ courier_id: PREFIJO_PROVEEDOR + d.proveedor_id, nombre: d.nombre, saldo_final: -d.saldo, pedidos: d.pedidos_en_curso, proveedor: true }));
  const todosPendientes = saldos === null ? null : [...saldos, ...pendientesProveedores];

  useEffect(() => {
    if (courierId && !courierId.startsWith(PREFIJO_PROVEEDOR)) {
      getLiquidacionesPorCourier(courierId).then(setHistorial).catch(() => setHistorial([]));
    } else {
      setHistorial([]);
    }
    setDesglose(null);
    setExito(null);
  }, [courierId]);

  const previsualizar = async (opciones = {}) => {
    const id = opciones.courierId ?? courierId;
    const desde = opciones.desde ?? fechaDesde;
    const hasta = opciones.hasta ?? fechaHasta;
    if (!id) {
      setError("Elegí un courier");
      return;
    }
    setCargando(true);
    setError(null);
    setExito(null);
    try {
      const res = await previsualizarLiquidacion({
        courier_id: id,
        fecha_desde: desde,
        fecha_hasta: hasta,
        ajuste_manual: Number(ajusteManual) || 0,
      });
      setDesglose(res);
    } catch (err) {
      setError(err?.response?.data?.error || "Error al previsualizar la liquidación");
      setDesglose(null);
    } finally {
      setCargando(false);
    }
  };

  const confirmar = async () => {
    if (!window.confirm(`¿Confirmar liquidación de ${desglose.cantidad_pedidos} pedido(s) por ${fechaDesde} a ${fechaHasta}? Esta acción no se puede deshacer.`)) {
      return;
    }
    setConfirmando(true);
    setError(null);
    try {
      await confirmarLiquidacion({
        courier_id: courierId,
        fecha_desde: fechaDesde,
        fecha_hasta: fechaHasta,
        ajuste_manual: Number(ajusteManual) || 0,
        observacion: observacion.trim() || null,
      });
      setExito("Liquidación registrada correctamente.");
      setDesglose(null);
      setObservacion("");
      getLiquidacionesPorCourier(courierId).then(setHistorial).catch(() => {});
      cargarSaldos();
    } catch (err) {
      setError(err?.response?.data?.error || "Error al confirmar la liquidación");
    } finally {
      setConfirmando(false);
    }
  };

  // Precarga courier y fechas (desde el pedido más viejo sin rendir hasta
  // hoy) y calcula el desglose de una.
  const rendir = (s) => {
    if (s.proveedor) { setCourierId(String(s.courier_id)); return; }
    const desde = s.desde || fechaDesde;
    const hasta = hoy();
    setCourierId(String(s.courier_id));
    setFechaDesde(desde);
    setFechaHasta(hasta);
    previsualizar({ courierId: String(s.courier_id), desde, hasta });
  };

  const saldoColor = !desglose ? "var(--color-fg-muted)" : desglose.saldo_final > 0 ? "var(--color-success)" : desglose.saldo_final < 0 ? "var(--color-danger)" : "var(--color-fg-muted)";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", maxWidth: "820px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
        <HandCoins size={20} color="var(--color-accent-text)" />
        <h2 style={{ margin: 0, color: "var(--color-fg)", fontSize: "1.25rem" }}>Rendición de couriers</h2>
      </div>
      <p className="rend-intro">
        Rendir es cerrar cuentas con cada courier: la plata que cobró de tus pedidos contra entrega, menos lo que le debés por los envíos.
      </p>

      <section className="rend-pendientes" aria-labelledby="rend-pendientes-titulo">
        <h3 id="rend-pendientes-titulo">Pendiente de rendir</h3>
        {todosPendientes === null ? (
          <p className="rend-vacio">Calculando saldos…</p>
        ) : todosPendientes.length === 0 ? (
          <p className="rend-vacio">No hay pedidos entregados ni perdidos pendientes de rendir.</p>
        ) : (
          <ul>
            {todosPendientes.map((s) => (
              <li key={s.courier_id}>
                <div className="rend-pendiente-datos">
                  <strong>{s.nombre}</strong>
                  <span>{s.proveedor ? "Delivery de un proveedor de Gesicom" : `${s.cantidad_pedidos} pedido${s.cantidad_pedidos === 1 ? "" : "s"}${s.desde ? ` desde ${s.desde.split("-").reverse().join("/")}` : ""}`}</span>
                  <span className={s.saldo_final > 0 ? "rend-saldo rend-saldo-favor" : s.saldo_final < 0 ? "rend-saldo rend-saldo-debe" : "rend-saldo"}>
                    {s.saldo_final > 0 ? "Te transfiere " : s.saldo_final < 0 ? "Le pagás " : "Sin saldo "}{formatGs(Math.abs(s.saldo_final))}
                  </span>
                </div>
                <button type="button" className="btn-secondary" onClick={() => rendir(s)} disabled={cargando}>
                  Rendir
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div style={{ background: "color-mix(in srgb, var(--color-fg) 3%, transparent)", border: "1px solid color-mix(in srgb, var(--color-fg) 8%, transparent)", borderRadius: "0.75rem", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div style={{ display: "flex", gap: "0.8rem", flexWrap: "wrap" }}>
          <div className="np-row" style={{ minWidth: "200px" }}>
            <label>Courier</label>
            <select className="form-input" value={courierId} onChange={(e) => setCourierId(e.target.value)}>
              <option value="">Seleccionar courier...</option>
              {/* Archivados afuera, salvo que tengan algo pendiente de rendir. */}
              {couriers
                .filter((c) => c.activo !== false || (saldos || []).some((s) => String(s.courier_id) === String(c.id)))
                .map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              {deliveries.length > 0 && (
                <optgroup label="Delivery de proveedores">
                  {deliveries.map((d) => <option key={d.proveedor_id} value={PREFIJO_PROVEEDOR + d.proveedor_id}>{d.nombre}</option>)}
                </optgroup>
              )}
            </select>
          </div>
          {!courierId.startsWith(PREFIJO_PROVEEDOR) && <>
          <div className="np-row">
            <label>Desde</label>
            <input type="date" className="form-input" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} />
          </div>
          <div className="np-row">
            <label>Hasta</label>
            <input type="date" className="form-input" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} />
          </div>
          <div className="np-row" style={{ minWidth: "140px" }}>
            <label>Ajuste manual (Gs.)</label>
            <input type="number" className="form-input" value={ajusteManual} onChange={(e) => setAjusteManual(e.target.value)} />
          </div>
          </>}
        </div>

        {!courierId.startsWith(PREFIJO_PROVEEDOR) && <button type="button" className="btn-primary" style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "0.5rem" }} onClick={() => previsualizar()} disabled={cargando}>
          <RefreshCw size={15} /> {cargando ? "Calculando..." : "Previsualizar"}
        </button>}
        {courierId.startsWith(PREFIJO_PROVEEDOR) && (
          <ProveedoresLiquidaciones abrir={proveedorElegido ? null : liquidacion} proveedor={proveedorElegido} nombre={delivery?.nombre || ''} />
        )}

        {error && <div className="field-error">{error}</div>}
        {exito && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--color-success)", fontWeight: 600 }}>
            <CheckCircle2 size={16} /> {exito}
          </div>
        )}
      </div>

      {desglose && (
        <div style={{ background: "color-mix(in srgb, var(--color-fg) 3%, transparent)", border: "1px solid color-mix(in srgb, var(--color-fg) 8%, transparent)", borderRadius: "0.75rem", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
          <h3 style={{ margin: 0, fontSize: "0.95rem", color: "var(--color-fg)" }}>Desglose ({desglose.cantidad_pedidos} pedido{desglose.cantidad_pedidos === 1 ? "" : "s"})</h3>

          <FilaDesglose label="Dinero en poder del courier" valor={desglose.total_dinero_courier} />
          <FilaDesglose label="− Costo de servicios" valor={-desglose.total_costo_servicios} />
          <FilaDesglose label="+ Cargos por pérdidas" valor={desglose.total_cargos_perdida} />
          <FilaDesglose label="+ Ajuste manual" valor={desglose.ajuste_manual} />

          <div style={{ borderTop: "1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)", paddingTop: "0.7rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "1.1rem", color: saldoColor }}>
              <span>Saldo de liquidación</span>
              <span>{formatGs(desglose.saldo_final)}</span>
            </div>
            {/* Nunca solo color — siempre texto explícito de quién le debe a quién */}
            <span style={{ color: saldoColor, fontSize: "0.85rem", fontWeight: 600 }}>{desglose.mensaje_saldo}</span>
          </div>

          {desglose.detalle && desglose.detalle.length > 0 && (
            <details>
              <summary style={{ cursor: "pointer", color: "var(--color-fg-muted)", fontSize: "0.82rem" }}>Ver pedidos incluidos</summary>
              <div style={{ marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                {desglose.detalle.map((d) => (
                  <div key={d.envio_id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: "var(--color-fg-muted)", borderBottom: "1px solid color-mix(in srgb, var(--color-fg) 5%, transparent)", padding: "0.25rem 0" }}>
                    <span>{numeroPedidoVisible(d)} · {d.cliente} · {d.estado} · {d.metodo_pago || "—"}</span>
                    <span>{formatGs(d.dinero_courier)} / envío {formatGs(d.costo_servicio ?? d.costo_envio)}{d.cargo_perdida_courier ? ` / pérdida ${formatGs(d.cargo_perdida_courier)}` : ""}</span>
                  </div>
                ))}
              </div>
            </details>
          )}

          <div className="np-row">
            <label>Observación (opcional)</label>
            <input type="text" className="form-input" value={observacion} onChange={(e) => setObservacion(e.target.value)} placeholder="Motivo del ajuste, notas, etc." />
          </div>

          <button type="button" className="btn-primary" onClick={confirmar} disabled={confirmando || desglose.cantidad_pedidos === 0}>
            {confirmando ? "Confirmando..." : "Marcar liquidación como rendida"}
          </button>
        </div>
      )}

      {historial.length > 0 && (
        <div style={{ background: "color-mix(in srgb, var(--color-fg) 3%, transparent)", border: "1px solid color-mix(in srgb, var(--color-fg) 8%, transparent)", borderRadius: "0.75rem", padding: "1.25rem" }}>
          <h3 style={{ margin: "0 0 0.75rem 0", fontSize: "0.95rem", color: "var(--color-fg)" }}>Historial</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {historial.map((l) => (
              <div key={l.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--color-fg)", borderBottom: "1px solid color-mix(in srgb, var(--color-fg) 5%, transparent)", padding: "0.4rem 0" }}>
                <span>{l.fecha_desde} a {l.fecha_hasta} · {(l.envios_incluidos || []).length} pedidos · {l.observacion || "—"}</span>
                <span style={{ fontWeight: 700, color: l.saldo_final > 0 ? "var(--color-success)" : l.saldo_final < 0 ? "var(--color-danger)" : "var(--color-fg-muted)" }}>{formatGs(l.saldo_final)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Las rendiciones de Móvil Express son otra fuente: las calcula y las
          cierra el proveedor. Van abajo, separadas de la liquidación propia,
          y no se muestran si el comercio no trabaja con ellos. */}
      <MovilExpressRendiciones />

    </div>
  );
}

function FilaDesglose({ label, valor }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.88rem", color: "var(--color-fg)" }}>
      <span>{label}</span>
      <span>{formatGs(valor)}</span>
    </div>
  );
}
