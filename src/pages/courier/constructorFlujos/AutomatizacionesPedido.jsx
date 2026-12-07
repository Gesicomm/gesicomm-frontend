import React, { useCallback, useState } from "react";
import { Workflow, Loader2, Play, Square, AlertCircle, CheckCircle2 } from "lucide-react";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";
import { ESTADOS_EJECUCION, fechaCorta } from "./nodos";
import "./constructor-flujos.css";

/**
 * Ejecutar un flujo (de los que corren solos) sobre un pedido desde su panel de seguimiento
 * (Gestión Comercial o Logística) y ver/detener las que están corriendo.
 * Cerrado por defecto: no pide nada al servidor hasta que se abre.
 */
export function AutomatizacionesPedido({ envioId }) {
  const [abierto, setAbierto] = useState(false);
  const [flujos, setFlujos] = useState(null);
  const [activas, setActivas] = useState([]);
  const [flujoId, setFlujoId] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);

  const cargar = useCallback(async () => {
    try {
      const [lista, ejecuciones] = await Promise.all([
        flujosConstructorService.listar({ tipo: "constructor", porPagina: 100 }),
        flujosConstructorService.ejecuciones({ envioId, estado: "activas", porPagina: 20 }),
      ]);
      setFlujos(lista.items);
      setActivas(ejecuciones.items);
    } catch (e) {
      setAviso({ ok: false, texto: mensajeDeError(e, "No se pudieron cargar los flujos.") });
    }
  }, [envioId]);

  const alternar = (e) => {
    const abrir = e.currentTarget.open;
    setAbierto(abrir);
    if (abrir && !flujos) cargar();
  };

  const ejecutar = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      await flujosConstructorService.ejecutar(Number(flujoId), { envioId });
      setAviso({ ok: true, texto: "Flujo iniciado para este pedido." });
      setFlujoId("");
      await cargar();
    } catch (e) {
      setAviso({ ok: false, texto: mensajeDeError(e) });
    } finally {
      setOcupado(false);
    }
  };

  const detener = async (id) => {
    if (!window.confirm("¿Detener este flujo para este pedido?")) return;
    setOcupado(true);
    try {
      await flujosConstructorService.detener(id);
      await cargar();
    } catch (e) {
      setAviso({ ok: false, texto: mensajeDeError(e) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <details className="cf-pedido" open={abierto} onToggle={alternar}>
      <summary><Workflow size={16} aria-hidden="true" /> Flujos automáticos{activas.length ? ` · ${activas.length} en curso` : ""}</summary>
      <div className="cf-pedido-cuerpo">
        {!flujos && !aviso && <Loader2 size={18} className="animate-spin" />}
        {flujos && flujos.length === 0 && <p className="cf-ayuda">Todavía no hay flujos que se puedan ejecutar a mano. Se crean en Flujos de WhatsApp eligiendo un disparador que no sea una etapa del pedido.</p>}
        {flujos && flujos.length > 0 && (
          <div className="cf-fila">
            <select className="gw-select" aria-label="Flujo a ejecutar" value={flujoId} onChange={(e) => setFlujoId(e.target.value)} disabled={ocupado}>
              <option value="">Elegí un flujo…</option>
              {flujos.map((f) => <option key={f.id} value={f.id}>{f.nombre}{f.activo ? "" : " (inactiva)"}</option>)}
            </select>
            <button type="button" className="gw-btn gw-btn--primary" onClick={ejecutar} disabled={!flujoId || ocupado}>
              {ocupado ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Ejecutar
            </button>
          </div>
        )}
        {aviso && (
          <p className={`cf-nota ${aviso.ok ? "cf-nota--ok" : "cf-nota--alerta"}`}>
            {aviso.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} <span className="cf-pre">{aviso.texto}</span>
          </p>
        )}
        {activas.length > 0 && (
          <ul className="cf-pedido-activas">
            {activas.map((e) => (
              <li key={e.id}>
                <span>
                  <strong>{e.flujo?.nombre || `Flujo ${e.flujo_id}`}</strong>
                  <span className="cf-ayuda">{ESTADOS_EJECUCION[e.estado]?.nombre || e.estado}{e.reanudar_en ? ` · sigue ${fechaCorta(e.reanudar_en)}` : ""}</span>
                </span>
                <button type="button" className="gw-btn gw-btn--ghost cf-btn-peligro" onClick={() => detener(e.id)} disabled={ocupado}><Square size={14} /> Detener</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
