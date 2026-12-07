import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Save, Loader2, Play, CheckCircle2, AlertCircle, X, ShieldCheck, Blocks, SlidersHorizontal, MousePointerClick,
} from "lucide-react";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";
import { LienzoFlujo } from "./LienzoFlujo";
import { PanelNodo } from "./PanelNodo";
import { PaletaBloques } from "./PaletaBloques";
import { HistorialEjecuciones } from "./HistorialEjecuciones";
import { configInicial, idNuevo, posicionNueva, salidaLibre, nombreNodo, ANCHO_NODO } from "./nodos";
import { DISPARADORES_PRINCIPALES, presentarDisparador } from "./bloques";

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

/** El último paso de la cadena que sale del disparador (el que no sigue hacia ninguno). */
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

/** Lienzo vacío: lo primero es elegir qué hace arrancar el flujo. */
function InicioVacio({ opciones, onElegir }) {
  const principales = DISPARADORES_PRINCIPALES
    .map((e) => opciones.disparadores.find((d) => d.evento === e))
    .filter(Boolean)
    .map(presentarDisparador);
  return (
    <div className="cf-inicio-vacio" onPointerDown={(e) => e.stopPropagation()}>
      <h2 className="cf-subtitulo">¿Qué hace arrancar este flujo?</h2>
      <p className="cf-texto cf-texto--suave">Elegí el disparador. Después sumás mensajes, condiciones y etiquetas desde el menú de bloques.</p>
      <div className="cf-inicio-opciones">
        {principales.map((d) => (
          <button key={d.evento} type="button" className="cf-inicio-opcion" onClick={() => onElegir({ clase: "disparador", valor: d.evento })}>
            <span className="cf-bloque-icono" aria-hidden="true"><d.Icono size={20} /></span>
            <span className="cf-bloque-textos">
              <span className="cf-bloque-nombre">{d.nombreCorto}</span>
              <span className="cf-bloque-resumen">{d.resumen}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="cf-ayuda">Hay más disparadores en Bloques: nuevo pedido, etapa del pedido, cambio de estado, etiqueta y webhook.</p>
    </div>
  );
}

/** Panel derecho sin un paso elegido: los datos del flujo y lo que falta corregir. */
function PanelFlujo({ flujo, nombre, descripcion, onDescripcion, deEtapa, esBorrador, inicio, problemas, nombresNodo, onIr, onCerrar }) {
  return (
    <aside className="cf-panel" aria-label="Datos del flujo">
      <div className="cf-panel-cabeza">
        <div>
          <p className="cf-panel-tipo">{deEtapa ? "Etapa del Tablero" : "Flujo"}</p>
          <h3 className="cf-panel-titulo">{nombre || "Sin nombre"}</h3>
        </div>
        {onCerrar && <button type="button" className="gw-icon-btn" onClick={onCerrar} aria-label="Cerrar panel"><X size={18} /></button>}
      </div>
      <div className="cf-panel-cuerpo">
        <dl className="cf-datos cf-datos--flujo">
          <div><dt>Estado</dt><dd>{esBorrador ? "Sin crear todavía" : flujo.activo ? "Activo" : "Inactivo"}</dd></div>
          <div><dt>Inicio</dt><dd>{inicio || "Sin disparador"}</dd></div>
        </dl>
        <label className="cf-campo">
          <span className="cf-campo-etiqueta">Descripción (opcional)</span>
          <textarea className="gw-textarea" rows={3} maxLength={2000} placeholder="Para qué sirve este flujo" value={descripcion} onChange={(e) => onDescripcion(e.target.value)} />
        </label>

        {problemas.length > 0 && (
          <section className="cf-campo">
            <span className="cf-campo-etiqueta">Para revisar</span>
            <ul className="cf-problemas">
              {problemas.map((p, i) => (
                <li key={i} className={p.nivel === "error" ? "is-error" : "is-aviso"}>
                  <AlertCircle size={16} />
                  <span>
                    {p.nodo && <button type="button" className="cf-enlace" onClick={() => onIr(p.nodo)}>{nombresNodo[p.nodo] || p.nodo}:</button>} {p.mensaje}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="cf-campo">
          <span className="cf-campo-etiqueta">Cómo se arma</span>
          <ol className="cf-pasos-ayuda">
            {deEtapa
              ? <li>Los mensajes van en fila, con esperas entre ellos: el Tablero los muestra en este orden.</li>
              : <li>Elegí el disparador en <strong>Bloques</strong>: anuncio, mensaje, palabra clave, inicio manual…</li>}
            <li>Tocá un bloque para sumarlo después del paso elegido, o arrastralo al lienzo.</li>
            <li>Uní los pasos arrastrando desde el punto de salida de uno hasta otro. Las condiciones salen por Sí y por No.</li>
            <li>Tocá un paso para configurarlo acá. Guardá y activalo cuando esté listo.</li>
          </ol>
        </section>
      </div>
    </aside>
  );
}

/**
 * Editor a pantalla completa: bloques a la izquierda, lienzo al centro y la
 * configuración del paso elegido a la derecha. Un flujo nuevo es un borrador
 * hasta el primer Guardar. Guarda con control de versión: si otra pestaña (o
 * el asistente por MCP) lo cambió, avisa en vez de pisarlo.
 */
export function EditorFlujo({ flujoInicial, opciones, variablesPedido, onVolver, onGuardado, onCreado, onRecargarOpciones, onNuevoFlujo }) {
  const [flujo, setFlujo] = useState(flujoInicial);
  const esBorrador = !flujo.id;
  const [nombre, setNombre] = useState(flujoInicial.nombre || "");
  const [descripcion, setDescripcion] = useState(flujoInicial.descripcion || "");
  const [definicion, setDefinicion] = useState(flujoInicial.definicion || { nodos: [], conexiones: [] });
  const [sucio, setSucio] = useState(!flujoInicial.id);
  const [seleccion, setSeleccion] = useState(null);
  const [validacion, setValidacion] = useState(flujoInicial.validacion || null);
  const [guardando, setGuardando] = useState(false);
  const [cambiandoActivo, setCambiandoActivo] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [historial, setHistorial] = useState(false);
  const [pendiente, setPendiente] = useState(null);
  const [ejecutar, setEjecutar] = useState(false);
  const [paletaAbierta, setPaletaAbierta] = useState(false);
  const [detalleAbierto, setDetalleAbierto] = useState(false);
  const raiz = useRef(null);
  const [ancho, setAncho] = useState(typeof window === "undefined" ? 1280 : window.innerWidth);

  const disparador = definicion.nodos.find((n) => n.tipo === "disparador");
  // De etapa: lo dice el servidor; en un borrador, el disparador elegido.
  const deEtapa = esBorrador ? disparador?.config?.evento === "etapa_pedido" : !!flujo.de_etapa;
  const angosto = ancho < 1100;
  const flujoPanel = useMemo(() => ({ ...flujo, de_etapa: deEtapa }), [flujo, deEtapa]);
  const acciones = useMemo(
    () => (deEtapa ? opciones.acciones.filter((a) => (opciones.acciones_de_etapa || []).includes(a.tipo)) : opciones.acciones),
    [deEtapa, opciones],
  );

  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const obs = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Pantalla completa: la página de atrás no se desplaza mientras se edita.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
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
  const listaProblemas = [...(validacion?.errores || []).map((e) => ({ ...e, nivel: "error" })), ...(validacion?.advertencias || []).map((a) => ({ ...a, nivel: "aviso" }))];

  const nodoSel = seleccion?.tipo === "nodo" ? definicion.nodos.find((n) => n.id === seleccion.id) : null;

  const moverNodo = useCallback((id, posicion) => cambiar((d) => ({ ...d, nodos: d.nodos.map((n) => (n.id === id ? { ...n, posicion } : n)) })), [cambiar]);

  const conectar = useCallback(({ desde, salida, hacia }) => {
    cambiar((d) => {
      const destino = d.nodos.find((n) => n.id === hacia);
      if (!destino || destino.tipo === "disparador") return d;
      const nueva = { ...d, conexiones: [...d.conexiones.filter((c) => !(c.desde === desde && c.salida === salida)), { desde, salida, hacia }] };
      return deEtapa ? enFila(nueva) : nueva;
    });
  }, [cambiar, deEtapa]);

  const quitarConexion = useCallback((id) => {
    cambiar((d) => ({ ...d, conexiones: d.conexiones.filter((c) => `${c.desde}|${c.salida}` !== id) }));
    setSeleccion(null);
  }, [cambiar]);

  const seleccionar = useCallback((s) => {
    if (s?.tipo === "conexion" && s.quitar) { quitarConexion(s.id); return; }
    setSeleccion(s);
    if (s?.tipo === "nodo") setDetalleAbierto(false);
  }, [quitarConexion]);

  /** Poner o cambiar el disparador: un flujo tiene uno solo, elegir otro lo reemplaza. */
  const ponerDisparador = (evento, posicion) => {
    const config = evento === "etapa_pedido"
      ? { evento, etapa: disparador?.config?.etapa || opciones.etapas?.[0]?.tipo || "CONFIRMACION_PEDIDO_WEB", principal: false }
      : { ...configInicial("disparador"), evento };
    if (disparador) {
      cambiar((d) => ({ ...d, nodos: d.nodos.map((n) => (n.id === disparador.id ? { ...n, config } : n)) }));
      setSeleccion({ tipo: "nodo", id: disparador.id });
      return;
    }
    const usados = new Set(definicion.nodos.map((n) => n.id));
    const id = usados.has("inicio") ? idNuevo(definicion) : "inicio";
    const minX = definicion.nodos.length ? Math.min(...definicion.nodos.map((n) => n.posicion.x)) : null;
    const lugar = posicion || (minX === null ? { x: 80, y: 120 } : { x: minX - ANCHO_NODO - 90, y: definicion.nodos[0].posicion.y });
    // Si ya hay pasos sueltos, el disparador se une al primero que no tiene entrada.
    const sinEntrada = definicion.nodos
      .filter((n) => !definicion.conexiones.some((c) => c.hacia === n.id))
      .sort((a, b) => a.posicion.x - b.posicion.x)[0];
    cambiar((d) => ({
      nodos: [...d.nodos, { id, tipo: "disparador", config, posicion: lugar }],
      conexiones: sinEntrada ? [...d.conexiones, { desde: id, salida: "siguiente", hacia: sinEntrada.id }] : d.conexiones,
    }));
    setSeleccion({ tipo: "nodo", id });
  };

  const agregarAccion = (tipo, posicion) => {
    const desdePendiente = pendiente ? definicion.nodos.find((n) => n.id === pendiente.desde) : null;
    // Soltado en un lugar del lienzo sin "+" pendiente: queda suelto donde cayó.
    const origen = desdePendiente || (posicion ? null : (nodoSel && salidaLibre(definicion, nodoSel, opciones) ? nodoSel : null) || (() => {
      const fin = finDeLaFila(definicion);
      return fin && (deEtapa || salidaLibre(definicion, fin, opciones)) ? fin : null;
    })());
    const salida = pendiente?.salida || (origen ? salidaLibre(definicion, origen, opciones) || (deEtapa ? "siguiente" : null) : null);
    const id = idNuevo(definicion);
    const config = configInicial(tipo);
    if (deEtapa && tipo === "enviar_mensaje") config.nombre = `Mensaje ${definicion.nodos.filter((n) => n.tipo === "enviar_mensaje").length + 1}`;
    const nodo = { id, tipo, config, posicion: posicion || posicionNueva(definicion, origen, opciones) };
    cambiar((d) => {
      if (!origen || !salida) return { nodos: [...d.nodos, nodo], conexiones: d.conexiones };
      // Si esa salida ya seguía hacia otro paso, el nuevo se intercala: no deja nada suelto.
      const antes = d.conexiones.find((c) => c.desde === origen.id && c.salida === salida);
      const sigue = antes && (opciones.acciones.find((a) => a.tipo === tipo)?.salidas || []).includes("siguiente")
        ? [{ desde: id, salida: "siguiente", hacia: antes.hacia }] : [];
      const nueva = {
        nodos: [...d.nodos, nodo],
        conexiones: [...d.conexiones.filter((c) => !(c.desde === origen.id && c.salida === salida)), { desde: origen.id, salida, hacia: id }, ...sigue],
      };
      return deEtapa ? enFila(nueva) : nueva;
    });
    setSeleccion({ tipo: "nodo", id });
  };

  const elegirBloque = (datos, posicion) => {
    if (datos.clase === "disparador") ponerDisparador(datos.valor, posicion);
    else if (acciones.some((a) => a.tipo === datos.valor)) agregarAccion(datos.valor, posicion);
    setPendiente(null);
    setPaletaAbierta(false);
    setDetalleAbierto(false);
  };

  const agregarDesde = (desde, salida) => {
    const n = definicion.nodos.find((x) => x.id === desde);
    setPendiente({ desde, salida, nombre: n ? nombreNodo(n, opciones) : "" });
    // En el celular se abre la paleta sola; el panel del paso la taparía.
    setSeleccion(n && !angosto ? { tipo: "nodo", id: n.id } : null);
    if (angosto) { setDetalleAbierto(false); setPaletaAbierta(true); }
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

  // Suprimir borra lo seleccionado (salvo que se esté escribiendo); Escape cancela el "+".
  useEffect(() => {
    const tecla = (e) => {
      if (e.key === "Escape") { setPendiente(null); setPaletaAbierta(false); return; }
      if (!["Delete", "Backspace"].includes(e.key) || historial) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (seleccion?.tipo === "conexion") { e.preventDefault(); quitarConexion(seleccion.id); }
      if (seleccion?.tipo === "nodo") {
        const n = definicion.nodos.find((x) => x.id === seleccion.id);
        if (n && n.tipo !== "disparador") { e.preventDefault(); eliminarNodo(n.id); }
      }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [seleccion, definicion.nodos, historial, quitarConexion, eliminarNodo]);

  const guardar = async () => {
    if (!nombre.trim()) { setAviso({ tipo: "error", texto: "Ponele un nombre al flujo (arriba, al lado de Flujos)." }); return null; }
    setGuardando(true);
    setAviso(null);
    try {
      const datos = { nombre: nombre.trim(), descripcion, definicion };
      let r;
      if (esBorrador) {
        r = await flujosConstructorService.crear(datos);
        r = { ...r, validacion: await flujosConstructorService.validar(r.id).catch(() => null) };
        setSeleccion(null);
        onCreado?.(r);
      } else {
        r = await flujosConstructorService.actualizar(flujo.id, { ...datos, version: flujo.version });
      }
      setFlujo(r);
      setDefinicion(r.definicion);
      setValidacion(r.validacion || null);
      setSucio(false);
      setAviso({
        tipo: "ok",
        texto: r.validacion?.valido === false
          ? "Guardado. Revisá los pasos marcados en rojo antes de activarlo."
          : esBorrador ? "Flujo creado. Queda inactivo hasta que lo actives." : "Cambios guardados.",
      });
      onGuardado?.(r);
      return r;
    } catch (e) {
      const conflicto = e?.response?.status === 409;
      const errores = e?.response?.data?.errores;
      setAviso({
        tipo: "error",
        texto: conflicto
          ? "Otra persona (o el asistente) cambió este flujo mientras lo editabas. Volvé a la lista y abrilo de nuevo para no pisar sus cambios."
          : `${mensajeDeError(e, "No se pudo guardar.")}${Array.isArray(errores) && errores.length ? `\n• ${errores.join("\n• ")}` : ""}`,
      });
      return null;
    } finally {
      setGuardando(false);
    }
  };

  const validar = async () => {
    let id = flujo.id;
    if (sucio) { const r = await guardar(); if (!r) return; id = r.id; }
    try {
      const v = await flujosConstructorService.validar(id);
      setValidacion(v);
      setAviso(v.valido
        ? { tipo: "ok", texto: v.advertencias.length ? "El flujo se puede activar. Mirá los avisos en el panel derecho." : "Todo en orden: el flujo se puede activar." }
        : { tipo: "error", texto: `Hay ${v.errores.length} problema${v.errores.length === 1 ? "" : "s"} para resolver: están marcados en rojo y listados en el panel derecho.` });
      if (!v.valido) { setSeleccion(null); if (angosto) setDetalleAbierto(true); }
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
    }
  };

  const alternarActivo = async () => {
    let actual = flujo;
    if (sucio) { const r = await guardar(); if (!r) return; actual = r; }
    setCambiandoActivo(true);
    setAviso(null);
    try {
      const r = await flujosConstructorService.activar(actual.id, !actual.activo);
      setFlujo((f) => ({ ...f, ...r, definicion: f.definicion }));
      if (r.validacion) setValidacion(r.validacion);
      setAviso({ tipo: "ok", texto: deEtapa
        ? (r.activo ? "Flujo activado: los pedidos de la etapa lo usan." : "Flujo desactivado: los pedidos de la etapa dejan de usarlo.")
        : (r.activo ? "Flujo activado: ya responde a su disparador." : "Flujo desactivado. Las ejecuciones en curso siguen hasta terminar; podés detenerlas desde Ejecuciones.") });
      onGuardado?.(r);
    } catch (e) {
      if (Array.isArray(e?.response?.data?.errores)) validar();
      setAviso({ tipo: "error", texto: mensajeDeError(e, "No se pudo cambiar el estado.") });
    } finally {
      setCambiandoActivo(false);
    }
  };

  const volver = () => {
    if (sucio && !window.confirm(esBorrador ? "El flujo todavía no se creó. ¿Salir y descartarlo?" : "Tenés cambios sin guardar. ¿Salir igual?")) return;
    onVolver();
  };

  const etiquetaCreada = async () => { await onRecargarOpciones(); };
  const nombresNodo = useMemo(() => Object.fromEntries(definicion.nodos.map((n) => [n.id, nombreNodo(n, opciones)])), [definicion.nodos, opciones]);
  const errores = validacion?.errores?.length || 0;

  const paleta = (
    <PaletaBloques
      opciones={opciones}
      deEtapa={deEtapa}
      esBorrador={esBorrador}
      eventoActual={disparador?.config?.evento || null}
      pendiente={pendiente}
      onElegir={(datos) => elegirBloque(datos)}
      onCancelarPendiente={() => setPendiente(null)}
      onCerrar={angosto ? () => { setPaletaAbierta(false); setPendiente(null); } : null}
      onNuevoFlujo={onNuevoFlujo ? () => { if (!sucio || window.confirm("Tenés cambios sin guardar. ¿Salir igual?")) onNuevoFlujo(); } : null}
    />
  );
  const panelFlujo = (cerrable) => (
    <PanelFlujo
      flujo={flujo} nombre={nombre} descripcion={descripcion} deEtapa={deEtapa} esBorrador={esBorrador}
      onDescripcion={(v) => { setDescripcion(v); setSucio(true); }}
      inicio={disparador ? nombreNodo(disparador, opciones) : null}
      problemas={listaProblemas} nombresNodo={nombresNodo}
      onIr={(id) => { setSeleccion({ tipo: "nodo", id }); setDetalleAbierto(false); }}
      onCerrar={cerrable ? () => setDetalleAbierto(false) : null}
    />
  );
  const panelNodo = nodoSel && (
    <PanelNodo
      key={nodoSel.id}
      nodo={nodoSel}
      opciones={opciones}
      flujo={flujoPanel}
      variablesPedido={variablesPedido}
      problemas={problemasPorNodo.get(nodoSel.id) || []}
      onCambiar={(id, config) => cambiar((d) => ({ ...d, nodos: d.nodos.map((n) => (n.id === id ? { ...n, config } : n)) }))}
      onDuplicar={duplicarNodo}
      onEliminar={eliminarNodo}
      onCerrar={() => setSeleccion(null)}
      onEtiquetaCreada={etiquetaCreada}
    />
  );

  return (
    <div ref={raiz} className={`cf-editor${angosto ? " es-angosto" : ""}`} role="region" aria-label={`Editor del flujo ${nombre || ""}`}>
      <header className="cf-editor-barra">
        <button type="button" className="gw-btn gw-btn--quiet cf-volver" onClick={volver}><ArrowLeft size={16} /> Flujos</button>
        <input
          className="gw-input cf-input-nombre" value={nombre} maxLength={120} placeholder="Nombre del flujo" aria-label="Nombre del flujo"
          onChange={(e) => { setNombre(e.target.value); setSucio(true); }}
          onFocus={(e) => { if (esBorrador && nombre === "Nuevo flujo") e.target.select(); }}
        />
        <span className={`cf-estado ${flujo.activo ? "cf-estado--ok" : "cf-estado--neutro"}`}>{esBorrador ? "Borrador" : flujo.activo ? "Activo" : "Inactivo"}</span>
        {sucio && !esBorrador && <span className="cf-sin-guardar">Sin guardar</span>}
        <div className="cf-editor-acciones">
          {!deEtapa && !esBorrador && (
            <div className="cf-segmentado" role="tablist" aria-label="Vista">
              <button type="button" role="tab" aria-selected={!historial} className={!historial ? "is-on" : ""} onClick={() => setHistorial(false)}>Constructor</button>
              <button type="button" role="tab" aria-selected={historial} className={historial ? "is-on" : ""} onClick={() => setHistorial(true)}>Ejecuciones</button>
            </div>
          )}
          <button type="button" className="gw-btn gw-btn--ghost" onClick={validar} disabled={guardando}><ShieldCheck size={16} /> Validar</button>
          {!deEtapa && !esBorrador && <button type="button" className="gw-btn gw-btn--ghost" onClick={() => setEjecutar(true)} disabled={sucio}><Play size={16} /> Ejecutar</button>}
          <button type="button" className="gw-btn gw-btn--ghost" onClick={alternarActivo} disabled={cambiandoActivo || guardando}>
            {cambiandoActivo && <Loader2 size={16} className="animate-spin" />} {flujo.activo ? "Desactivar" : "Activar"}
          </button>
          <button type="button" className="gw-btn gw-btn--primary" onClick={guardar} disabled={guardando || !sucio}>
            {guardando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {esBorrador ? "Crear flujo" : "Guardar"}
          </button>
        </div>
      </header>

      {historial ? (
        <div className="cf-editor-historial">
          <HistorialEjecuciones flujoId={flujo.id} nombresNodo={nombresNodo} disparadores={opciones.disparadores} />
        </div>
      ) : (
        <div className="cf-editor-cuerpo">
          {!angosto && paleta}
          <div className="cf-editor-lienzo">
            <LienzoFlujo
              definicion={definicion}
              catalogo={opciones}
              seleccion={seleccion}
              conProblemas={conErrores}
              encuadre={flujo.id || "nuevo"}
              onSeleccionar={seleccionar}
              onMoverNodo={moverNodo}
              onConectar={conectar}
              onAgregarDesde={agregarDesde}
              onSoltarBloque={elegirBloque}
            >
              {!disparador && <InicioVacio opciones={opciones} onElegir={(d) => elegirBloque(d)} />}
            </LienzoFlujo>

            <div className="cf-lienzo-arriba">
              {angosto && (
                <>
                  <button type="button" className="gw-btn gw-btn--primary cf-flotante" onClick={() => setPaletaAbierta(true)}><Blocks size={16} /> Bloques</button>
                  <button type="button" className="gw-btn gw-btn--ghost cf-flotante" onClick={() => { setSeleccion(null); setDetalleAbierto(true); }}>
                    <SlidersHorizontal size={16} /> Detalles{errores ? ` · ${errores} error${errores === 1 ? "" : "es"}` : ""}
                  </button>
                </>
              )}
              {!angosto && errores > 0 && (
                <button type="button" className="cf-chip-error" onClick={() => setSeleccion(null)}>
                  <AlertCircle size={16} /> {errores} error{errores === 1 ? "" : "es"} para corregir
                </button>
              )}
              {aviso && (
                <div className={`cf-aviso cf-aviso--${aviso.tipo}`} role="status">
                  {aviso.tipo === "ok" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                  <span className="cf-pre">{aviso.texto}</span>
                  <button type="button" className="gw-icon-btn" onClick={() => setAviso(null)} aria-label="Cerrar aviso"><X size={16} /></button>
                </div>
              )}
            </div>
            {!angosto && disparador && !nodoSel && definicion.nodos.length < 3 && (
              <p className="cf-lienzo-pista"><MousePointerClick size={16} aria-hidden="true" /> Tocá o arrastrá un bloque del menú izquierdo para sumarlo al flujo.</p>
            )}
          </div>
          {!angosto && (panelNodo || panelFlujo(false))}
        </div>
      )}

      {angosto && paletaAbierta && !historial && (
        <div className="cf-cajon-capa" onClick={() => { setPaletaAbierta(false); setPendiente(null); }}>
          <div className="cf-cajon cf-cajon--izquierda" onClick={(e) => e.stopPropagation()}>{paleta}</div>
        </div>
      )}
      {angosto && !historial && (nodoSel || detalleAbierto) && (
        <div className="cf-cajon-capa cf-cajon-capa--abajo" onClick={() => { setSeleccion(null); setDetalleAbierto(false); }}>
          <div className="cf-cajon cf-cajon--abajo" onClick={(e) => e.stopPropagation()}>{panelNodo || panelFlujo(true)}</div>
        </div>
      )}
      {ejecutar && <EjecutarAhora flujo={flujo} onCerrar={() => setEjecutar(false)} />}
    </div>
  );
}
