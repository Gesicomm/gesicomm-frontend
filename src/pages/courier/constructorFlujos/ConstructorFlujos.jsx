import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Search, Loader2, Copy, Trash2, AlertCircle, X, Workflow } from "lucide-react";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";
import { seguimientoService } from "../../../services/seguimiento.service";
import { EditorFlujo } from "./EditorFlujo";
import { fechaCorta } from "./nodos";
import "./constructor-flujos.css";

function NuevoFlujo({ opciones, onCrear, onCerrar }) {
  const [nombre, setNombre] = useState("");
  // "etapa:<TIPO>" para un flujo de etapa; si no, el evento del disparador.
  const [inicio, setInicio] = useState(`etapa:${opciones.etapas?.[0]?.tipo || "CONFIRMACION_PEDIDO_WEB"}`);
  const esEtapa = inicio.startsWith("etapa:");
  const etapa = esEtapa ? opciones.etapas?.find((e) => `etapa:${e.tipo}` === inicio) : null;
  const disparador = esEtapa ? null : opciones.disparadores.find((d) => d.evento === inicio);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState(null);
  const enviar = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setCreando(true);
    setError(null);
    try {
      await onCrear({
        nombre: nombre.trim(),
        definicion: {
          nodos: [{
            id: "inicio", tipo: "disparador", posicion: { x: 80, y: 120 },
            config: esEtapa ? { evento: "etapa_pedido", etapa: etapa?.tipo } : { evento: inicio },
          }],
          conexiones: [],
        },
      });
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo crear el flujo."));
      setCreando(false);
    }
  };
  return (
    <div className="cf-capa" onClick={onCerrar}>
      <form className="cf-menu cf-menu--chico" role="dialog" aria-label="Nuevo flujo" onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <div className="cf-menu-cabeza">
          <h3 className="cf-subtitulo">Nuevo flujo</h3>
          <button type="button" className="gw-icon-btn" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div className="cf-menu-cuerpo">
          <label className="cf-campo">
            <span className="cf-campo-etiqueta">Nombre</span>
            <input className="gw-input" autoFocus maxLength={120} placeholder="Recuperar ventas sin confirmar" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="cf-campo">
            <span className="cf-campo-etiqueta">¿Qué lo inicia?</span>
            <select className="gw-select" value={inicio} onChange={(e) => setInicio(e.target.value)}>
              <optgroup label="Etapa del pedido (se ve en el Tablero)">
                {(opciones.etapas || []).map((e) => <option key={e.tipo} value={`etapa:${e.tipo}`}>{e.nombre}</option>)}
              </optgroup>
              <optgroup label="Otro disparador (corre solo)">
                {opciones.disparadores.filter((d) => d.evento !== "etapa_pedido").map((d) => <option key={d.evento} value={d.evento}>{d.nombre}</option>)}
              </optgroup>
            </select>
            <span className="cf-ayuda">
              {esEtapa
                ? `${etapa?.descripcion || ""} Arranca con los mensajes base de la etapa, que después editás.`
                : `${disparador?.descripcion || ""} Lo podés cambiar después.`}
            </span>
          </label>
          <p className="cf-texto cf-texto--suave">El flujo se crea desactivado. Lo activás cuando termines de armarlo.</p>
          {error && <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> <span className="cf-pre">{error}</span></p>}
        </div>
        <div className="cf-panel-pie">
          <button type="button" className="gw-btn gw-btn--ghost" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="gw-btn gw-btn--primary" disabled={creando || !nombre.trim()}>
            {creando ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Crear y armar
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * Todos los flujos de WhatsApp, con nodos (estilo ManyChat/FunnelChat): los
 * de cada etapa del pedido (sus mensajes los ve el operador en el Tablero) y
 * los que corren solos por otro disparador. El editor se abre en la
 * misma pantalla (estado, nunca la URL) y avisa al padre para esconder el
 * resto de la configuración mientras se edita.
 */
export function ConstructorFlujos({ onModoEdicion }) {
  const [opciones, setOpciones] = useState(null);
  const [variablesPedido, setVariablesPedido] = useState([]);
  const [filtros, setFiltros] = useState({ buscar: "", estado: "todos", pagina: 1 });
  const [buscarTexto, setBuscarTexto] = useState("");
  const [lista, setLista] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(null);
  const [nuevo, setNuevo] = useState(false);
  const [ocupado, setOcupado] = useState(null);

  const cargarOpciones = useCallback(async () => {
    const o = await flujosConstructorService.opciones();
    setOpciones(o);
    return o;
  }, []);

  useEffect(() => {
    cargarOpciones().catch((e) => setError(mensajeDeError(e, "No se pudieron cargar las opciones del constructor.")));
    seguimientoService.getVariables().then((v) => setVariablesPedido(Array.isArray(v) ? v : v?.variables || [])).catch(() => {});
  }, [cargarOpciones]);

  const cargarLista = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setLista(await flujosConstructorService.listar({ ...filtros, porPagina: 12 }));
    } catch (e) {
      setError(mensajeDeError(e, "No se pudieron cargar los flujos."));
    } finally {
      setCargando(false);
    }
  }, [filtros]);

  useEffect(() => { cargarLista(); }, [cargarLista]);

  // La búsqueda va al servidor, con una pausa corta para no pedir en cada tecla.
  useEffect(() => {
    const t = setTimeout(() => setFiltros((f) => (f.buscar === buscarTexto.trim() ? f : { ...f, buscar: buscarTexto.trim(), pagina: 1 })), 300);
    return () => clearTimeout(t);
  }, [buscarTexto]);

  useEffect(() => { onModoEdicion?.(!!editando); }, [editando, onModoEdicion]);

  const abrir = async (id) => {
    setOcupado(id);
    setError(null);
    try {
      const [f] = await Promise.all([flujosConstructorService.obtener(id), cargarOpciones()]);
      setEditando(f);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(null);
    }
  };

  const crear = async (payload) => {
    const f = await flujosConstructorService.crear(payload);
    setNuevo(false);
    await cargarOpciones();
    setEditando(await flujosConstructorService.obtener(f.id));
  };

  const alternar = async (f) => {
    setOcupado(f.id);
    setError(null);
    try {
      await flujosConstructorService.activar(f.id, !f.activo);
      await cargarLista();
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo cambiar el estado.") + (e?.response?.data?.errores ? "\nAbrí el flujo para ver los pasos con problemas." : ""));
    } finally {
      setOcupado(null);
    }
  };

  const duplicar = async (f) => {
    setOcupado(f.id);
    try {
      await flujosConstructorService.duplicar(f.id);
      await Promise.all([cargarLista(), cargarOpciones()]);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(null);
    }
  };

  const eliminar = async (f) => {
    const activas = f.ejecuciones?.activas || 0;
    const aviso = f.de_etapa
      ? " Si ya se mandaron mensajes de este flujo, queda desactivado para conservar el historial."
      : `${activas ? ` Se ${activas === 1 ? "va a detener 1 ejecución" : `van a detener ${activas} ejecuciones`} en curso.` : ""} No se puede deshacer.`;
    if (!window.confirm(`¿Eliminar “${f.nombre}”?${aviso}`)) return;
    setOcupado(f.id);
    try {
      await flujosConstructorService.eliminar(f.id);
      await Promise.all([cargarLista(), cargarOpciones()]);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(null);
    }
  };

  const nombreEtapa = useMemo(() => Object.fromEntries((opciones?.etapas || []).map((e) => [e.tipo, e.nombre])), [opciones]);
  const nombreDisparador = useMemo(() => Object.fromEntries((opciones?.disparadores || []).map((d) => [d.evento, d.nombre])), [opciones]);

  if (editando && opciones) {
    return (
      <EditorFlujo
        key={editando.id}
        flujoInicial={editando}
        opciones={opciones}
        variablesPedido={variablesPedido}
        onVolver={() => { setEditando(null); cargarLista(); cargarOpciones().catch(() => {}); }}
        onRecargarOpciones={cargarOpciones}
      />
    );
  }

  const totalPaginas = lista ? Math.max(1, Math.ceil(lista.total / lista.por_pagina)) : 1;

  return (
    <section className="cf-lista" aria-labelledby="cf-lista-titulo">
      <div className="cf-lista-cabeza">
        <div>
          <h2 id="cf-lista-titulo" className="cf-titulo">Flujos</h2>
          <p className="cf-texto cf-texto--suave">Cada etapa del pedido tiene su flujo de mensajes, que el equipo ve en el Tablero. También podés crear flujos que arrancan solos por un mensaje, una palabra clave, una etiqueta o un webhook.</p>
        </div>
        <button type="button" className="gw-btn gw-btn--primary" onClick={() => setNuevo(true)} disabled={!opciones}><Plus size={16} /> Nuevo flujo</button>
      </div>

      <div className="cf-filtros">
        <div className="cf-buscador">
          <Search size={16} aria-hidden="true" />
          <input className="gw-input" type="search" aria-label="Buscar flujos" placeholder="Buscar por nombre o descripción" value={buscarTexto} onChange={(e) => setBuscarTexto(e.target.value)} />
        </div>
        <div className="cf-segmentado" role="radiogroup" aria-label="Filtrar por estado">
          {[["todos", "Todos"], ["activos", "Activos"], ["inactivos", "Inactivos"]].map(([v, n]) => (
            <button key={v} type="button" role="radio" aria-checked={filtros.estado === v} className={filtros.estado === v ? "is-on" : ""} onClick={() => setFiltros((f) => ({ ...f, estado: v, pagina: 1 }))}>{n}</button>
          ))}
        </div>
      </div>

      {error && <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> <span className="cf-pre">{error}</span></p>}

      {cargando && !lista && <div className="cf-cargando"><Loader2 size={24} className="animate-spin" /></div>}

      {lista && lista.items.length === 0 && (
        <div className="cf-vacio">
          <Workflow size={28} aria-hidden="true" />
          <p className="cf-texto">{filtros.buscar || filtros.estado !== "todos" ? "No hay flujos con esos filtros." : "Todavía no hay flujos."}</p>
          {!filtros.buscar && filtros.estado === "todos" && (
            <button type="button" className="gw-btn gw-btn--primary" onClick={() => setNuevo(true)} disabled={!opciones}><Plus size={16} /> Crear el primero</button>
          )}
        </div>
      )}

      {lista && lista.items.length > 0 && (
        <ul className="cf-tarjetas">
          {lista.items.map((f) => (
            <li key={f.id} className="cf-tarjeta">
              <button type="button" className="cf-tarjeta-abrir" onClick={() => abrir(f.id)} disabled={ocupado === f.id}>
                <span className="cf-tarjeta-nombre">{f.nombre}</span>
                <span className="cf-tarjeta-disparador">
                  {f.de_etapa
                    ? <>{nombreEtapa[f.etapa] || "Etapa del pedido"}{f.principal && <span className="cf-pastilla">Principal</span>} · {f.nodos} mensaje{f.nodos === 1 ? "" : "s"}</>
                    : <>{nombreDisparador[f.disparador] || "Sin disparador"} · {f.nodos} paso{f.nodos === 1 ? "" : "s"}</>}
                </span>
                {f.descripcion && <span className="cf-tarjeta-desc">{f.descripcion}</span>}
                {f.de_etapa ? <span className="cf-tarjeta-meta">Los mensajes se ven en el Tablero de cada pedido</span> : (
                <span className="cf-tarjeta-meta">
                  {f.ejecuciones?.total ? (f.ejecuciones.total === 1 ? "1 ejecución" : `${f.ejecuciones.total} ejecuciones`) : "Sin ejecuciones"}
                  {f.ejecuciones?.activas ? ` · ${f.ejecuciones.activas} en curso` : ""}
                  {f.ejecuciones?.fallidas ? <span className="cf-tarjeta-fallidas"> · {f.ejecuciones.fallidas} con error</span> : null}
                  {f.ejecuciones?.ultima ? ` · última ${fechaCorta(f.ejecuciones.ultima)}` : ""}
                </span>
                )}
              </button>
              <div className="cf-tarjeta-pie">
                <label className="cf-interruptor">
                  <input type="checkbox" role="switch" checked={f.activo} disabled={ocupado === f.id} onChange={() => alternar(f)} />
                  <span className="cf-interruptor-pista" aria-hidden="true" />
                  <span>{f.activo ? "Activo" : "Inactivo"}</span>
                </label>
                <div className="cf-tarjeta-botones">
                  {ocupado === f.id && <Loader2 size={16} className="animate-spin" />}
                  <button type="button" className="gw-icon-btn" onClick={() => duplicar(f)} disabled={ocupado === f.id} aria-label={`Duplicar ${f.nombre}`} title="Duplicar"><Copy size={16} /></button>
                  <button type="button" className="gw-icon-btn gw-icon-btn--danger" onClick={() => eliminar(f)} disabled={ocupado === f.id} aria-label={`Eliminar ${f.nombre}`} title="Eliminar"><Trash2 size={16} /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {lista && totalPaginas > 1 && (
        <div className="cf-paginacion">
          <button type="button" className="gw-btn gw-btn--ghost" disabled={filtros.pagina <= 1} onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina - 1 }))}>Anterior</button>
          <span>Página {filtros.pagina} de {totalPaginas}</span>
          <button type="button" className="gw-btn gw-btn--ghost" disabled={filtros.pagina >= totalPaginas} onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina + 1 }))}>Siguiente</button>
        </div>
      )}

      {nuevo && opciones && <NuevoFlujo opciones={opciones} onCrear={crear} onCerrar={() => setNuevo(false)} />}
    </section>
  );
}
