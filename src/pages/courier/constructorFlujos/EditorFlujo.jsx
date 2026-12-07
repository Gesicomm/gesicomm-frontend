import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Save, Loader2, Plus, Play, CheckCircle2, AlertCircle, X, ShieldCheck } from "lucide-react";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";
import { LienzoFlujo } from "./LienzoFlujo";
import { PanelNodo } from "./PanelNodo";
import { HistorialEjecuciones } from "./HistorialEjecuciones";
import { configInicial, idNuevo, posicionNueva, salidaLibre, nombreNodo, NOMBRE_SALIDA } from "./nodos";

/** Menú para elegir qué paso agregar, agrupado como el catálogo del backend. */
function MenuAcciones({ acciones, titulo, onElegir, onCerrar }) {
  const grupos = useMemo(() => {
    const g = new Map();
    for (const a of acciones) g.set(a.grupo, [...(g.get(a.grupo) || []), a]);
    return [...g.entries()];
  }, [acciones]);
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onCerrar]);
  return (
    <div className="cf-capa" onClick={onCerrar}>
      <div className="cf-menu" role="dialog" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="cf-menu-cabeza">
          <h3 className="cf-subtitulo">{titulo}</h3>
          <button type="button" className="gw-icon-btn" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div className="cf-menu-cuerpo">
          {grupos.map(([g, lista]) => (
            <div key={g} className="cf-menu-grupo">
              <p className="cf-menu-grupo-nombre">{g}</p>
              {lista.map((a) => (
                <button key={a.tipo} type="button" className="cf-menu-item" onClick={() => onElegir(a.tipo)}>
                  <strong>{a.nombre}</strong>
                  <span>{a.descripcion}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function EjecutarAhora({ flujo, onCerrar }) {
  const [contacto, setContacto] = useState("");
  const [pedido, setPedido] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const ejecutar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    setResultado(null);
    try {
      const r = await flujosConstructorService.ejecutar(flujo.id, { contacto: contacto.trim() || undefined, envioId: pedido ? Number(pedido) : undefined });
      setResultado({ ok: true, texto: `Listo: se inició la ejecución #${r.ejecucion_id}. La ves en la pestaña Ejecuciones.` });
    } catch (err) {
      setResultado({ ok: false, texto: mensajeDeError(err) });
    } finally {
      setEnviando(false);
    }
  };
  return (
    <div className="cf-capa" onClick={onCerrar}>
      <form className="cf-menu cf-menu--chico" role="dialog" aria-label="Ejecutar el flujo" onClick={(e) => e.stopPropagation()} onSubmit={ejecutar}>
        <div className="cf-menu-cabeza">
          <h3 className="cf-subtitulo">Ejecutar “{flujo.nombre}”</h3>
          <button type="button" className="gw-icon-btn" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div className="cf-menu-cuerpo">
          <p className="cf-texto">Corre el flujo ahora para un contacto, aunque esté desactivado. Indicá el número de WhatsApp, el número de pedido o los dos.</p>
          <label className="cf-campo">
            <span className="cf-campo-etiqueta">WhatsApp del contacto</span>
            <input className="gw-input" inputMode="tel" placeholder="0981 123 456" value={contacto} onChange={(e) => setContacto(e.target.value)} />
          </label>
          <label className="cf-campo">
            <span className="cf-campo-etiqueta">ID del pedido (opcional)</span>
            <input className="gw-input" inputMode="numeric" placeholder="1234" value={pedido} onChange={(e) => setPedido(e.target.value.replace(/\D/g, ""))} />
          </label>
          {resultado && <p className={`cf-nota ${resultado.ok ? "cf-nota--ok" : "cf-nota--alerta"}`}>{resultado.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} <span className="cf-pre">{resultado.texto}</span></p>}
        </div>
        <div className="cf-panel-pie">
          <button type="button" className="gw-btn gw-btn--ghost" onClick={onCerrar}>Cerrar</button>
          <button type="submit" className="gw-btn gw-btn--primary" disabled={enviando || (!contacto.trim() && !pedido)}>
            {enviando ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Ejecutar
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * Editor de un flujo: lienzo + panel del nodo elegido + validación +
 * historial. Guarda la definición entera con control de versión: si otra
 * pestaña (o el asistente por MCP) lo cambió, avisa en vez de pisarlo.
 */
/** El último paso de la fila de un flujo de etapa (el que no sigue hacia ninguno). */
function finDeLaFila(definicion) {
  let actual = definicion.nodos.find((n) => n.tipo === "disparador");
  const vistos = new Set();
  while (actual && !vistos.has(actual.id)) {
    vistos.add(actual.id);
    const c = definicion.conexiones.find((x) => x.desde === actual.id);
    const siguiente = c && definicion.nodos.find((n) => n.id === c.hacia);
    if (!siguiente) return actual;
    actual = siguiente;
  }
  return actual || null;
}

// Flujo de etapa: tras agregar un paso, la cadena vuelve a quedar en una fila
// (el intercalado no queda colgando abajo con líneas cruzadas).
function enFila(d) {
  const inicio = d.nodos.find((n) => n.tipo === "disparador");
  if (!inicio) return d;
  const lugar = new Map();
  let actual = inicio;
  while (actual && !lugar.has(actual.id)) {
    lugar.set(actual.id, { x: inicio.posicion.x + lugar.size * 340, y: inicio.posicion.y });
    const c = d.conexiones.find((x) => x.desde === actual.id);
    actual = c && d.nodos.find((n) => n.id === c.hacia);
  }
  return { ...d, nodos: d.nodos.map((n) => (lugar.has(n.id) ? { ...n, posicion: lugar.get(n.id) } : n)) };
}

export function EditorFlujo({ flujoInicial, opciones, variablesPedido, onVolver, onGuardado, onRecargarOpciones }) {
  const [flujo, setFlujo] = useState(flujoInicial);
  // Flujo de una etapa del pedido: una fila de mensajes y esperas que lee el Tablero.
  const deEtapa = !!flujoInicial.de_etapa;
  const acciones = useMemo(
    () => (deEtapa
      ? opciones.acciones
        .filter((a) => (opciones.acciones_de_etapa || []).includes(a.tipo))
        .map((a) => (a.tipo === "enviar_mensaje"
          ? { ...a, descripcion: "Un mensaje de texto. Aparece en el Tablero del pedido para mandarlo, o sale solo si el envío automático está prendido." }
          : a))
      : opciones.acciones),
    [deEtapa, opciones],
  );
  const [nombre, setNombre] = useState(flujoInicial.nombre);
  const [descripcion, setDescripcion] = useState(flujoInicial.descripcion || "");
  const [definicion, setDefinicion] = useState(flujoInicial.definicion);
  const [sucio, setSucio] = useState(false);
  const [seleccion, setSeleccion] = useState(null);
  const [validacion, setValidacion] = useState(flujoInicial.validacion || null);
  const [guardando, setGuardando] = useState(false);
  const [cambiandoActivo, setCambiandoActivo] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [pestana, setPestana] = useState("constructor");
  const [menu, setMenu] = useState(null);
  const [ejecutar, setEjecutar] = useState(false);
  const encuadre = useRef(flujoInicial.id);
  const raiz = useRef(null);
  const [ancho, setAncho] = useState(1200);
  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const obs = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const cambiar = useCallback((fn) => { setDefinicion(fn); setSucio(true); }, []);

  useEffect(() => {
    if (!sucio) return undefined;
    const antes = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", antes);
    return () => window.removeEventListener("beforeunload", antes);
  }, [sucio]);

  const problemasPorNodo = useMemo(() => {
    const m = new Map();
    for (const e of validacion?.errores || []) m.set(e.nodo, [...(m.get(e.nodo) || []), { ...e, nivel: "error" }]);
    for (const a of validacion?.advertencias || []) m.set(a.nodo, [...(m.get(a.nodo) || []), { ...a, nivel: "aviso" }]);
    return m;
  }, [validacion]);
  const conErrores = useMemo(() => new Set((validacion?.errores || []).map((e) => e.nodo).filter(Boolean)), [validacion]);

  const nodoSel = seleccion?.tipo === "nodo" ? definicion.nodos.find((n) => n.id === seleccion.id) : null;

  const moverNodo = useCallback((id, posicion) => cambiar((d) => ({ ...d, nodos: d.nodos.map((n) => (n.id === id ? { ...n, posicion } : n)) })), [cambiar]);

  const conectar = useCallback(({ desde, salida, hacia }) => {
    cambiar((d) => {
      const destino = d.nodos.find((n) => n.id === hacia);
      if (!destino || destino.tipo === "disparador") return d;
      return { ...d, conexiones: [...d.conexiones.filter((c) => !(c.desde === desde && c.salida === salida)), { desde, salida, hacia }] };
    });
  }, [cambiar]);

  const quitarConexion = useCallback((id) => {
    cambiar((d) => ({ ...d, conexiones: d.conexiones.filter((c) => `${c.desde}|${c.salida}` !== id) }));
    setSeleccion(null);
  }, [cambiar]);

  const seleccionar = useCallback((s) => {
    if (s?.tipo === "conexion" && s.quitar) { quitarConexion(s.id); return; }
    setSeleccion(s);
  }, [quitarConexion]);

  const agregar = (tipo) => {
    // Sin nada elegido, el paso nuevo va al final: en un flujo de etapa, al
    // final de la fila; en los demás, colgado del disparador si está libre.
    const disparador = definicion.nodos.find((n) => n.tipo === "disparador");
    const porDefecto = deEtapa ? finDeLaFila(definicion) : (disparador && salidaLibre(definicion, disparador, opciones) ? disparador : null);
    const origen = menu?.desde ? definicion.nodos.find((n) => n.id === menu.desde) : (nodoSel || porDefecto);
    const salida = menu?.salida || (origen ? salidaLibre(definicion, origen, opciones) || (deEtapa ? "siguiente" : null) : null);
    const id = idNuevo(definicion);
    const config = configInicial(tipo);
    if (deEtapa && tipo === "enviar_mensaje") config.nombre = `Mensaje ${definicion.nodos.filter((n) => n.tipo === "enviar_mensaje").length + 1}`;
    const nodo = { id, tipo, config, posicion: posicionNueva(definicion, origen, opciones) };
    cambiar((d) => {
      if (!origen || !salida) return { nodos: [...d.nodos, nodo], conexiones: d.conexiones };
      // Si esa salida ya seguía hacia otro paso, el nuevo se intercala: no deja nada suelto.
      const antes = d.conexiones.find((c) => c.desde === origen.id && c.salida === salida);
      const sigue = antes && (acciones.find((a) => a.tipo === tipo)?.salidas || []).includes("siguiente")
        ? [{ desde: id, salida: "siguiente", hacia: antes.hacia }] : [];
      const nueva = {
        nodos: [...d.nodos, nodo],
        conexiones: [...d.conexiones.filter((c) => !(c.desde === origen.id && c.salida === salida)), { desde: origen.id, salida, hacia: id }, ...sigue],
      };
      return deEtapa ? enFila(nueva) : nueva;
    });
    setMenu(null);
    setSeleccion({ tipo: "nodo", id });
  };

  const eliminarNodo = useCallback((id) => {
    cambiar((d) => ({ nodos: d.nodos.filter((n) => n.id !== id), conexiones: d.conexiones.filter((c) => c.desde !== id && c.hacia !== id) }));
    setSeleccion(null);
  }, [cambiar]);

  const duplicarNodo = (id) => {
    const original = definicion.nodos.find((n) => n.id === id);
    if (!original) return;
    const nuevoId = idNuevo(definicion);
    cambiar((d) => ({ ...d, nodos: [...d.nodos, { ...original, id: nuevoId, config: JSON.parse(JSON.stringify(original.config)), posicion: { x: original.posicion.x + 30, y: original.posicion.y + 110 } }] }));
    setSeleccion({ tipo: "nodo", id: nuevoId });
  };

  // Suprimir borra lo seleccionado, salvo que se esté escribiendo en un campo.
  useEffect(() => {
    const tecla = (e) => {
      if (!["Delete", "Backspace"].includes(e.key) || pestana !== "constructor") return;
      if (e.target.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (seleccion?.tipo === "conexion") { e.preventDefault(); quitarConexion(seleccion.id); }
      if (seleccion?.tipo === "nodo") {
        const n = definicion.nodos.find((x) => x.id === seleccion.id);
        if (n && n.tipo !== "disparador") { e.preventDefault(); eliminarNodo(n.id); }
      }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [seleccion, definicion.nodos, pestana, quitarConexion, eliminarNodo]);

  const guardar = async () => {
    if (!nombre.trim()) { setAviso({ tipo: "error", texto: "Ponele un nombre al flujo." }); return null; }
    setGuardando(true);
    setAviso(null);
    try {
      const r = await flujosConstructorService.actualizar(flujo.id, { nombre: nombre.trim(), descripcion, definicion, version: flujo.version });
      setFlujo(r);
      setDefinicion(r.definicion);
      setValidacion(r.validacion || null);
      setSucio(false);
      setAviso({ tipo: "ok", texto: r.validacion?.valido === false ? "Guardado. Revisá los pasos marcados antes de activarlo." : "Cambios guardados." });
      onGuardado?.(r);
      return r;
    } catch (e) {
      const conflicto = e?.response?.status === 409;
      setAviso({ tipo: "error", texto: conflicto ? "Otra persona (o el asistente) cambió este flujo mientras lo editabas. Volvé a la lista y abrilo de nuevo para no pisar sus cambios." : mensajeDeError(e, "No se pudo guardar.") });
      if (e?.response?.data?.errores) setValidacion((v) => ({ ...(v || {}), valido: false }));
      return null;
    } finally {
      setGuardando(false);
    }
  };

  const validar = async () => {
    if (sucio && !(await guardar())) return;
    try {
      const v = await flujosConstructorService.validar(flujo.id);
      setValidacion(v);
      setAviso(v.valido ? { tipo: "ok", texto: v.advertencias.length ? "El flujo se puede activar. Mirá los avisos." : "Todo en orden: el flujo se puede activar." } : { tipo: "error", texto: `Hay ${v.errores.length} problema${v.errores.length === 1 ? "" : "s"} para resolver.` });
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
    }
  };

  const alternarActivo = async () => {
    if (sucio && !(await guardar())) return;
    setCambiandoActivo(true);
    setAviso(null);
    try {
      const r = await flujosConstructorService.activar(flujo.id, !flujo.activo);
      setFlujo((f) => ({ ...f, ...r, definicion: f.definicion }));
      if (r.validacion) setValidacion(r.validacion);
      setAviso({ tipo: "ok", texto: deEtapa
        ? (r.activo ? "Flujo activado: los pedidos de la etapa lo usan." : "Flujo desactivado: los pedidos de la etapa dejan de usarlo.")
        : (r.activo ? "Flujo activado: ya responde a su disparador." : "Flujo desactivado. Las ejecuciones en curso siguen hasta terminar; podés detenerlas desde Ejecuciones.") });
      onGuardado?.(r);
    } catch (e) {
      const errores = e?.response?.data?.errores;
      if (Array.isArray(errores)) validar();
      setAviso({ tipo: "error", texto: mensajeDeError(e, "No se pudo cambiar el estado.") });
    } finally {
      setCambiandoActivo(false);
    }
  };

  const volver = () => {
    if (sucio && !window.confirm("Tenés cambios sin guardar. ¿Salir igual?")) return;
    onVolver();
  };

  const etiquetaCreada = async () => { await onRecargarOpciones(); };
  const nombresNodo = useMemo(() => Object.fromEntries(definicion.nodos.map((n) => [n.id, nombreNodo(n, opciones)])), [definicion.nodos, opciones]);
  const listaProblemas = [...(validacion?.errores || []).map((e) => ({ ...e, nivel: "error" })), ...(validacion?.advertencias || []).map((a) => ({ ...a, nivel: "aviso" }))];

  return (
    <div ref={raiz} className={`cf-editor${ancho < 880 ? " es-angosto" : ""}${ancho < 620 ? " es-muy-angosto" : ""}`}>
      <div className="cf-editor-barra">
        <button type="button" className="gw-btn gw-btn--quiet" onClick={volver}><ArrowLeft size={16} /> Flujos</button>
        <div className="cf-editor-acciones">
          <span className={`cf-estado ${flujo.activo ? "cf-estado--ok" : "cf-estado--neutro"}`}>{flujo.activo ? "Activo" : "Inactivo"}</span>
          {sucio && <span className="cf-sin-guardar">Sin guardar</span>}
          <button type="button" className="gw-btn gw-btn--ghost" onClick={validar}><ShieldCheck size={16} /> Validar</button>
          {!deEtapa && <button type="button" className="gw-btn gw-btn--ghost" onClick={() => setEjecutar(true)} disabled={sucio}><Play size={16} /> Ejecutar</button>}
          <button type="button" className="gw-btn gw-btn--ghost" onClick={alternarActivo} disabled={cambiandoActivo || guardando}>
            {cambiandoActivo && <Loader2 size={16} className="animate-spin" />} {flujo.activo ? "Desactivar" : "Activar"}
          </button>
          <button type="button" className="gw-btn gw-btn--primary" onClick={guardar} disabled={guardando || !sucio}>
            {guardando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Guardar
          </button>
        </div>
      </div>

      <div className="cf-editor-datos">
        <label className="cf-campo cf-campo--nombre">
          <span className="cf-campo-etiqueta">Nombre del flujo</span>
          <input className="gw-input cf-input-nombre" value={nombre} maxLength={120} onChange={(e) => { setNombre(e.target.value); setSucio(true); }} />
        </label>
        <label className="cf-campo">
          <span className="cf-campo-etiqueta">Descripción (opcional)</span>
          <input className="gw-input" value={descripcion} maxLength={2000} placeholder="Para qué sirve este flujo" onChange={(e) => { setDescripcion(e.target.value); setSucio(true); }} />
        </label>
      </div>

      {aviso && (
        <div className={`cf-aviso cf-aviso--${aviso.tipo}`} role="status">
          {aviso.tipo === "ok" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span className="cf-pre">{aviso.texto}</span>
          <button type="button" className="gw-icon-btn" onClick={() => setAviso(null)} aria-label="Cerrar aviso"><X size={16} /></button>
        </div>
      )}

      {!deEtapa && (
        <div className="cf-pestanas" role="tablist">
          <button type="button" role="tab" aria-selected={pestana === "constructor"} className={pestana === "constructor" ? "is-on" : ""} onClick={() => setPestana("constructor")}>Constructor</button>
          <button type="button" role="tab" aria-selected={pestana === "ejecuciones"} className={pestana === "ejecuciones" ? "is-on" : ""} onClick={() => setPestana("ejecuciones")}>Ejecuciones</button>
        </div>
      )}

      {pestana === "ejecuciones" ? (
        <HistorialEjecuciones flujoId={flujo.id} nombresNodo={nombresNodo} disparadores={opciones.disparadores} />
      ) : (
        <>
          {listaProblemas.length > 0 && (
            <details className="cf-validacion" open={!validacion?.valido}>
              <summary>
                {[
                  validacion?.errores?.length ? `${validacion.errores.length} error${validacion.errores.length === 1 ? "" : "es"} que impiden activarlo` : null,
                  validacion?.advertencias?.length ? `${validacion.advertencias.length} aviso${validacion.advertencias.length === 1 ? "" : "s"}` : null,
                ].filter(Boolean).join(" · ")}
              </summary>
              {[["error", "Para corregir"], ["aviso", "Avisos (se puede activar igual)"]].map(([nivel, titulo]) => {
                const items = listaProblemas.filter((p) => p.nivel === nivel);
                if (!items.length) return null;
                return (
                  <div key={nivel} className="cf-validacion-grupo">
                    <p className="cf-validacion-titulo">{titulo}</p>
                    <ul>
                      {items.map((p, i) => (
                        <li key={i} className={nivel === "error" ? "is-error" : "is-aviso"}>
                          {p.nodo ? (
                            <button type="button" className="cf-enlace" onClick={() => setSeleccion({ tipo: "nodo", id: p.nodo })}>
                              {nombresNodo[p.nodo] || p.nodo}:
                            </button>
                          ) : null} {p.mensaje}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </details>
          )}
          <div className={`cf-area${nodoSel ? " con-panel" : ""}`}>
            <div className="cf-area-lienzo">
              <LienzoFlujo
                definicion={definicion}
                catalogo={opciones}
                seleccion={seleccion}
                conProblemas={conErrores}
                encuadre={encuadre.current}
                onSeleccionar={seleccionar}
                onMoverNodo={moverNodo}
                onConectar={conectar}
                onAgregarDesde={(desde, salida) => setMenu({ desde, salida })}
              />
              <button type="button" className="gw-btn gw-btn--primary cf-agregar" onClick={() => setMenu({})}>
                <Plus size={16} /> Agregar paso
              </button>
              <p className="cf-ayuda cf-ayuda-lienzo">{deEtapa
                ? "Los mensajes van en fila, con una espera entre ellos: el Tablero los muestra en este orden. Tocá un paso para editarlo."
                : "Arrastrá desde el punto de salida de un paso hasta otro para conectarlos. Tocá una conexión para quitarla."}</p>
            </div>
            {nodoSel && (
              <PanelNodo
                key={nodoSel.id}
                nodo={nodoSel}
                opciones={opciones}
                flujo={flujo}
                variablesPedido={variablesPedido}
                problemas={problemasPorNodo.get(nodoSel.id) || []}
                onCambiar={(id, config) => cambiar((d) => ({ ...d, nodos: d.nodos.map((n) => (n.id === id ? { ...n, config } : n)) }))}
                onDuplicar={duplicarNodo}
                onEliminar={eliminarNodo}
                onCerrar={() => setSeleccion(null)}
                onEtiquetaCreada={etiquetaCreada}
              />
            )}
          </div>
        </>
      )}

      {menu && (
        <MenuAcciones
          acciones={acciones}
          titulo={menu.desde ? `Agregar paso en “${NOMBRE_SALIDA[menu.salida] || menu.salida}”` : nodoSel ? `Agregar paso después de “${nombreNodo(nodoSel, opciones)}”` : "Agregar paso"}
          onElegir={agregar}
          onCerrar={() => setMenu(null)}
        />
      )}
      {ejecutar && <EjecutarAhora flujo={flujo} onCerrar={() => setEjecutar(false)} />}
    </div>
  );
}
