import React, { useCallback, useEffect, useState } from "react";
import { Workflow, Loader2, Play, Square, AlertCircle, CheckCircle2 } from "lucide-react";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";
import { ESTADOS_EJECUCION, fechaCorta } from "./nodos";
import "./constructor-flujos.css";

/**
 * Enviar un flujo manual por WhatsApp (Meta) sobre un pedido desde su panel de
 * seguimiento y ver/detener los que están en curso. Visible por defecto.
 */
export function AutomatizacionesPedido({ envioId }) {
  const [flujos, setFlujos] = useState(null);
  const [activas, setActivas] = useState([]);
  const [flujoId, setFlujoId] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);

  const cargar = useCallback(async () => {
    if (!envioId) return;
    try {
      const [lista, ejecuciones] = await Promise.all([
        flujosConstructorService.listar({ tipo: "constructor", porPagina: 100 }),
        flujosConstructorService.ejecuciones({ envioId, estado: "activas", porPagina: 20 }),
      ]);
      setFlujos(lista?.items || []);
      setActivas(ejecuciones?.items || []);
    } catch (e) {
      setFlujos([]);
      setAviso({ ok: false, texto: mensajeDeError(e, "No se pudieron cargar los flujos.") });
    }
  }, [envioId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const ejecutar = async () => {
    if (!flujoId) return;
    setOcupado(true);
    setAviso(null);
    try {
      await flujosConstructorService.ejecutar(Number(flujoId), { envioId });
      setAviso({ ok: true, texto: "Flujo enviado por WhatsApp (Meta) para este pedido." });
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
    <section
      className="cf-pedido"
      aria-label="Enviar flujo manual"
      style={{ background: "var(--color-surface-2)", padding: "1rem", borderRadius: "8px", border: "1px solid color-mix(in srgb, var(--color-fg) 8%, transparent)" }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "0.5rem" }}>
        <h3 style={{ margin: 0, fontSize: "0.9rem", color: "var(--color-fg)", display: "flex", alignItems: "center", gap: "6px" }}>
          <Workflow size={15} aria-hidden="true" /> Enviar flujo manual
          {activas.length > 0 && (
            <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "var(--color-primary-text)" }}>
              · {activas.length} en curso
            </span>
          )}
        </h3>
      </div>
      <p className="cf-ayuda" style={{ margin: "0 0 0.75rem 0" }}>
        Elegí un flujo para enviárselo manualmente a este pedido a través de WhatsApp (Meta).
      </p>
      <div className="cf-pedido-cuerpo" style={{ padding: 0 }}>
        {!flujos && !aviso && <Loader2 size={18} className="animate-spin" />}
        {flujos && flujos.length === 0 && (
          <p className="cf-ayuda" style={{ margin: 0 }}>
            Todavía no hay flujos manuales creados. Podés crear uno en Flujos de WhatsApp eligiendo un disparador manual o personalizado.
          </p>
        )}
        {flujos && flujos.length > 0 && (
          <div className="cf-fila">
            <select className="gw-select" aria-label="Flujo manual a enviar" value={flujoId} onChange={(e) => setFlujoId(e.target.value)} disabled={ocupado}>
              <option value="">Elegí un flujo…</option>
              {flujos.map((f) => <option key={f.id} value={f.id}>{f.nombre}{f.activo ? "" : " (inactivo)"}</option>)}
            </select>
            <button type="button" className="gw-btn gw-btn--primary" onClick={ejecutar} disabled={!flujoId || ocupado}>
              {ocupado ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Enviar flujo
            </button>
          </div>
        )}
        {aviso && (
          <p className={`cf-nota ${aviso.ok ? "cf-nota--ok" : "cf-nota--alerta"}`} style={{ marginTop: "0.65rem" }}>
            {aviso.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} <span className="cf-pre">{aviso.texto}</span>
          </p>
        )}
        {activas.length > 0 && (
          <ul className="cf-pedido-activas" style={{ marginTop: "0.75rem" }}>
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
    </section>
  );
}
