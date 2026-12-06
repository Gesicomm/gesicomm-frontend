import React, { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ArrowLeft, Square, AlertCircle, CheckCircle2, Clock, MinusCircle } from "lucide-react";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";
import { ESTADOS_EJECUCION, ejecucionActiva, fechaCorta } from "./nodos";

const ICONO_PASO = { ok: CheckCircle2, error: AlertCircle, omitido: MinusCircle, esperando: Clock };
const NOMBRE_PASO = { ok: "Hecho", error: "Error", omitido: "Omitido", esperando: "Esperando" };

function Estado({ estado }) {
  const e = ESTADOS_EJECUCION[estado] || { nombre: estado, tono: "neutro" };
  return <span className={`cf-estado cf-estado--${e.tono}`}>{e.nombre}</span>;
}

/** Historial básico de ejecuciones de un flujo: lista paginada en el servidor y detalle paso a paso. */
export function HistorialEjecuciones({ flujoId, nombresNodo, disparadores = [] }) {
  const [filtro, setFiltro] = useState("todas");
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [deteniendo, setDeteniendo] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setDatos(await flujosConstructorService.ejecuciones({ flujoId, estado: filtro === "todas" ? null : filtro, pagina, porPagina: 20 }));
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo cargar el historial."));
    } finally {
      setCargando(false);
    }
  }, [flujoId, filtro, pagina]);

  useEffect(() => { cargar(); }, [cargar]);

  const abrir = async (id) => {
    setError(null);
    try {
      setDetalle(await flujosConstructorService.ejecucion(id));
    } catch (e) {
      setError(mensajeDeError(e));
    }
  };

  const detener = async () => {
    if (!window.confirm("¿Detener esta ejecución? No se van a enviar más mensajes de este flujo a este contacto.")) return;
    setDeteniendo(true);
    try {
      await flujosConstructorService.detener(detalle.id);
      await abrir(detalle.id);
      cargar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setDeteniendo(false);
    }
  };

  if (detalle) {
    return (
      <section className="cf-historial" aria-label="Detalle de la ejecución">
        <div className="cf-historial-barra">
          <button type="button" className="gw-btn gw-btn--quiet" onClick={() => setDetalle(null)}><ArrowLeft size={16} /> Volver al historial</button>
          {ejecucionActiva(detalle.estado) && (
            <button type="button" className="gw-btn gw-btn--ghost cf-btn-peligro" onClick={detener} disabled={deteniendo}>
              {deteniendo ? <Loader2 size={16} className="animate-spin" /> : <Square size={16} />} Detener ejecución
            </button>
          )}
        </div>
        <div className="cf-detalle-cabeza">
          <h3 className="cf-subtitulo">{detalle.nombre || detalle.contacto}</h3>
          <Estado estado={detalle.estado} />
        </div>
        <dl className="cf-datos">
          <div><dt>WhatsApp</dt><dd>{detalle.contacto}</dd></div>
          <div><dt>Pedido</dt><dd>{detalle.envio_id ? `#${detalle.envio_id}` : "—"}</dd></div>
          <div><dt>Inició por</dt><dd>{disparadores.find((d) => d.evento === detalle.disparador)?.nombre || detalle.disparador}</dd></div>
          <div><dt>Empezó</dt><dd>{fechaCorta(detalle.created_at)}</dd></div>
          {detalle.reanudar_en && ejecucionActiva(detalle.estado) && <div><dt>Sigue</dt><dd>{fechaCorta(detalle.reanudar_en)}</dd></div>}
        </dl>
        {detalle.error && <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> {detalle.error}</p>}
        <ol className="cf-pasos">
          {detalle.pasos.map((p) => {
            const Icono = ICONO_PASO[p.estado] || Clock;
            return (
              <li key={p.id} className={`cf-paso cf-paso--${p.estado}`}>
                <Icono size={18} aria-hidden="true" />
                <div>
                  <p className="cf-paso-nombre">{nombresNodo?.[p.nodo_id] || p.tipo_nodo || p.tipo} <span className="cf-paso-estado">· {NOMBRE_PASO[p.estado] || p.estado}</span></p>
                  {p.detalle && <p className="cf-paso-detalle">{p.detalle}</p>}
                  <p className="cf-paso-hora">{fechaCorta(p.created_at)}</p>
                </div>
              </li>
            );
          })}
          {detalle.pasos.length === 0 && <li className="cf-texto cf-texto--suave">Todavía no corrió ningún paso.</li>}
        </ol>
      </section>
    );
  }

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.por_pagina)) : 1;
  return (
    <section className="cf-historial" aria-label="Historial de ejecuciones">
      <div className="cf-historial-barra">
        <div className="cf-segmentado" role="radiogroup" aria-label="Filtrar ejecuciones">
          {[["todas", "Todas"], ["activas", "Activas"], ["completada", "Completadas"], ["fallida", "Con error"], ["detenida", "Detenidas"]].map(([v, n]) => (
            <button key={v} type="button" role="radio" aria-checked={filtro === v} className={filtro === v ? "is-on" : ""} onClick={() => { setFiltro(v); setPagina(1); }}>{n}</button>
          ))}
        </div>
        <button type="button" className="gw-btn gw-btn--ghost" onClick={cargar} disabled={cargando}>
          {cargando ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Actualizar
        </button>
      </div>
      {error && <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> {error}</p>}
      {datos && datos.items.length === 0 && <p className="cf-vacio">Todavía no hay ejecuciones{filtro !== "todas" ? " con ese filtro" : ""}.</p>}
      {datos && datos.items.length > 0 && (
        <ul className="cf-ejecuciones">
          {datos.items.map((e) => (
            <li key={e.id}>
              <button type="button" className="cf-ejecucion" onClick={() => abrir(e.id)}>
                <span className="cf-ejecucion-quien">
                  <strong>{e.nombre || e.contacto}</strong>
                  <span>{e.contacto}{e.envio_id ? ` · Pedido #${e.envio_id}` : ""}</span>
                </span>
                <Estado estado={e.estado} />
                <span className="cf-ejecucion-cuando">{fechaCorta(e.created_at)} · {e.pasos} paso{e.pasos === 1 ? "" : "s"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {datos && totalPaginas > 1 && (
        <div className="cf-paginacion">
          <button type="button" className="gw-btn gw-btn--ghost" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</button>
          <span>Página {pagina} de {totalPaginas}</span>
          <button type="button" className="gw-btn gw-btn--ghost" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => p + 1)}>Siguiente</button>
        </div>
      )}
    </section>
  );
}
