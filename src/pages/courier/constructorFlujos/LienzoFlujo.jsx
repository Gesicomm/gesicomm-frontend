import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Plus, Minus, Maximize2, X, AlertCircle } from "lucide-react";
import { iconoNodo, MIME_BLOQUE } from "./bloques";
import {
  ANCHO_NODO, ALTO_CUERPO, ALTO_SALIDA, NOMBRE_SALIDA, TONO_GRUPO,
  salidasDe, salidasConFila, altoNodo, puntoEntrada, puntoSalida, curva,
  nombreNodo, grupoNodo, resumenNodo,
} from "./nodos";

const ZOOM_MIN = 0.35;
const ZOOM_MAX = 1.6;
const ZOOM_LECTURA = 0.85;
const limitar = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/**
 * Lienzo de nodos: se arrastran los nodos, se conectan arrastrando desde un
 * punto de salida hasta otro nodo y se mueve la vista arrastrando el fondo.
 * El "+" de una salida libre agrega el paso siguiente ya conectado: es la
 * forma cómoda de armar el flujo en el celular, donde arrastrar cuesta.
 */
export function LienzoFlujo({
  definicion, catalogo, seleccion, conProblemas, onSeleccionar, onMoverNodo, onConectar, onAgregarDesde, encuadre,
  onSoltarBloque, children,
}) {
  const contenedor = useRef(null);
  const [vista, setVista] = useState({ x: 40, y: 40, z: 1 });
  const vistaRef = useRef(vista);
  vistaRef.current = vista;
  const arrastre = useRef(null);
  const [linea, setLinea] = useState(null);

  const aPlano = useCallback((clientX, clientY) => {
    const r = contenedor.current.getBoundingClientRect();
    const v = vistaRef.current;
    return { x: (clientX - r.left - v.x) / v.z, y: (clientY - r.top - v.y) / v.z };
  }, []);

  // `legible`: al abrir, si el flujo entero no entra a un tamaño que se pueda
  // leer, se muestra desde el disparador a tamaño de lectura y el resto se
  // recorre arrastrando. El botón "Ver todo" encuadra el flujo completo.
  const ajustar = useCallback((legible = false) => {
    const el = contenedor.current;
    if (!el || !definicion.nodos.length) return;
    const xs = definicion.nodos.map((n) => n.posicion.x);
    const ys = definicion.nodos.map((n) => n.posicion.y);
    const x0 = Math.min(...xs) - 40;
    const y0 = Math.min(...ys) - 40;
    const x1 = Math.max(...definicion.nodos.map((n) => n.posicion.x + ANCHO_NODO)) + 80;
    const y1 = Math.max(...definicion.nodos.map((n) => n.posicion.y + altoNodo(n, catalogo))) + 40;
    const { width, height } = el.getBoundingClientRect();
    const z = limitar(Math.min(width / (x1 - x0), height / (y1 - y0), 1));
    if (legible && z < ZOOM_LECTURA) {
      const disparador = definicion.nodos.find((n) => n.tipo === "disparador") || definicion.nodos[0];
      const zl = ZOOM_LECTURA;
      const alto = Math.min(height, (y1 - y0) * zl);
      setVista({ z: zl, x: 24 - (disparador.posicion.x - 16) * zl, y: (height - alto) / 2 - y0 * zl });
      return;
    }
    setVista({ z, x: (width - (x1 - x0) * z) / 2 - x0 * z, y: (height - (y1 - y0) * z) / 2 - y0 * z });
  }, [definicion.nodos, catalogo]);

  // Encuadra al abrir el flujo (y cuando el editor lo pide, p. ej. al cambiar de flujo).
  useLayoutEffect(() => { ajustar(true); }, [encuadre]); // solo al abrir: no re-encuadrar mientras se arrastra

  // El paso elegido (por ejemplo, uno recién agregado) siempre queda a la vista.
  const idSel = seleccion?.tipo === "nodo" ? seleccion.id : null;
  useEffect(() => {
    const el = contenedor.current;
    const n = idSel && definicion.nodos.find((x) => x.id === idSel);
    if (!el || !n) return;
    const { width, height } = el.getBoundingClientRect();
    setVista((v) => {
      const x0 = n.posicion.x * v.z + v.x;
      const y0 = n.posicion.y * v.z + v.y;
      const x1 = x0 + (ANCHO_NODO + 50) * v.z;
      const y1 = y0 + altoNodo(n, catalogo) * v.z;
      const m = 32;
      let dx = 0;
      let dy = 0;
      if (x1 > width - m) dx = width - m - x1;
      if (x0 + dx < m) dx = m - x0;
      if (y1 > height - m) dy = height - m - y1;
      if (y0 + dy < 72) dy = 72 - y0;
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
    });
  }, [idSel]); // solo al cambiar de paso: arrastrarlo no mueve la vista

  const zoomEn = useCallback((factor, cx, cy) => {
    setVista((v) => {
      const z = limitar(v.z * factor);
      const r = contenedor.current.getBoundingClientRect();
      const px = cx ?? r.width / 2;
      const py = cy ?? r.height / 2;
      return { z, x: px - ((px - v.x) * z) / v.z, y: py - ((py - v.y) * z) / v.z };
    });
  }, []);

  useEffect(() => {
    const el = contenedor.current;
    const alGirar = (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        zoomEn(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top);
      } else {
        setVista((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", alGirar, { passive: false });
    return () => el.removeEventListener("wheel", alGirar);
  }, [zoomEn]);

  const empezar = (e, datos) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.stopPropagation();
    contenedor.current.setPointerCapture?.(e.pointerId);
    arrastre.current = { ...datos, inicioX: e.clientX, inicioY: e.clientY, movio: false };
  };

  const mover = (e) => {
    const a = arrastre.current;
    if (!a) return;
    const dx = e.clientX - a.inicioX;
    const dy = e.clientY - a.inicioY;
    if (!a.movio && Math.hypot(dx, dy) < 4) return;
    a.movio = true;
    if (a.modo === "fondo") {
      setVista((v) => ({ ...v, x: a.vista.x + dx, y: a.vista.y + dy }));
    } else if (a.modo === "nodo") {
      const z = vistaRef.current.z;
      onMoverNodo(a.id, { x: Math.round(a.posicion.x + dx / z), y: Math.round(a.posicion.y + dy / z) });
    } else if (a.modo === "conectar") {
      setLinea({ desde: a.punto, hasta: aPlano(e.clientX, e.clientY) });
    }
  };

  const soltar = (e) => {
    const a = arrastre.current;
    arrastre.current = null;
    contenedor.current?.releasePointerCapture?.(e.pointerId);
    if (!a) return;
    if (a.modo === "conectar") {
      setLinea(null);
      const destino = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-nodo]")?.getAttribute("data-nodo");
      if (a.movio && destino && destino !== a.id) onConectar({ desde: a.id, salida: a.salida, hacia: destino });
      return;
    }
    if (!a.movio) {
      if (a.modo === "nodo") onSeleccionar({ tipo: "nodo", id: a.id });
      if (a.modo === "fondo") onSeleccionar(null);
    }
  };

  // Un bloque arrastrado desde la paleta cae donde se suelta.
  const [sobre, setSobre] = useState(false);
  const alArrastrarEncima = (e) => {
    if (!onSoltarBloque || !Array.from(e.dataTransfer.types || []).includes(MIME_BLOQUE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!sobre) setSobre(true);
  };
  const alSoltar = (e) => {
    setSobre(false);
    const crudo = e.dataTransfer.getData(MIME_BLOQUE);
    if (!crudo || !onSoltarBloque) return;
    e.preventDefault();
    const p = aPlano(e.clientX, e.clientY);
    onSoltarBloque(JSON.parse(crudo), { x: Math.round(p.x - ANCHO_NODO / 2), y: Math.round(p.y - ALTO_CUERPO / 2) });
  };

  const porId = new Map(definicion.nodos.map((n) => [n.id, n]));
  const conexionSel = seleccion?.tipo === "conexion" ? seleccion.id : null;

  return (
    <div
      ref={contenedor}
      className={`cf-lienzo${sobre ? " is-soltando" : ""}`}
      onDragOver={alArrastrarEncima}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSobre(false); }}
      onDrop={alSoltar}
      onPointerDown={(e) => empezar(e, { modo: "fondo", vista: { ...vistaRef.current } })}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      aria-label="Lienzo del flujo"
    >
      <div className="cf-plano" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
        <svg className="cf-conexiones" width="1" height="1" aria-hidden="true">
          {definicion.conexiones.map((c) => {
            const a = porId.get(c.desde);
            const b = porId.get(c.hacia);
            if (!a || !b) return null;
            const id = `${c.desde}|${c.salida}`;
            const d = curva(puntoSalida(a, c.salida, catalogo), puntoEntrada(b));
            return (
              <g key={id} className={`cf-conexion${conexionSel === id ? " is-sel" : ""} cf-conexion--${c.salida}`}>
                <path d={d} className="cf-conexion-hit" onPointerDown={(e) => { e.stopPropagation(); onSeleccionar({ tipo: "conexion", id }); }} />
                <path d={d} className="cf-conexion-linea" />
              </g>
            );
          })}
          {linea && <path d={curva(linea.desde, linea.hasta)} className="cf-conexion-linea cf-conexion-temporal" />}
        </svg>

        {conexionSel && (() => {
          const c = definicion.conexiones.find((x) => `${x.desde}|${x.salida}` === conexionSel);
          const a = c && porId.get(c.desde);
          const b = c && porId.get(c.hacia);
          if (!a || !b) return null;
          const p = puntoSalida(a, c.salida, catalogo);
          const q = puntoEntrada(b);
          return (
            <button
              type="button" className="cf-quitar-conexion" style={{ left: (p.x + q.x) / 2, top: (p.y + q.y) / 2 }}
              onPointerDown={(e) => e.stopPropagation()} onClick={() => onSeleccionar({ tipo: "conexion", id: conexionSel, quitar: true })}
              aria-label="Quitar conexión" title="Quitar conexión"
            >
              <X size={14} />
            </button>
          );
        })()}

        {definicion.nodos.map((n) => {
          const salidas = salidasDe(n, catalogo);
          const filas = salidasConFila(salidas);
          const tono = TONO_GRUPO[grupoNodo(n, catalogo)] || "logica";
          const Icono = iconoNodo(n);
          const sel = seleccion?.tipo === "nodo" && seleccion.id === n.id;
          const problema = conProblemas?.has(n.id);
          return (
            <div
              key={n.id}
              data-nodo={n.id}
              className={`cf-nodo cf-nodo--${tono}${sel ? " is-sel" : ""}${problema ? " is-error" : ""}`}
              style={{ left: n.posicion.x, top: n.posicion.y, width: ANCHO_NODO, height: altoNodo(n, catalogo) }}
              onPointerDown={(e) => empezar(e, { modo: "nodo", id: n.id, posicion: { ...n.posicion } })}
              role="button" tabIndex={0}
              aria-pressed={sel}
              aria-label={`${nombreNodo(n, catalogo)}. ${resumenNodo(n, catalogo)}`}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSeleccionar({ tipo: "nodo", id: n.id }); } }}
            >
              {n.tipo !== "disparador" && <span className="cf-puerto cf-puerto--entrada" style={{ top: ALTO_CUERPO / 2 }} aria-hidden="true" />}
              <div className="cf-nodo-cuerpo" style={{ height: ALTO_CUERPO }}>
                <span className="cf-nodo-icono" aria-hidden="true"><Icono size={16} /></span>
                <span className="cf-nodo-textos">
                  <span className="cf-nodo-nombre">{nombreNodo(n, catalogo)}</span>
                  <span className="cf-nodo-resumen">{resumenNodo(n, catalogo)}</span>
                </span>
                {problema && <AlertCircle size={16} className="cf-nodo-alerta" aria-label="Tiene errores" />}
              </div>
              {filas && salidas.map((s) => (
                <div key={s} className={`cf-nodo-salida cf-nodo-salida--${s}`} style={{ height: ALTO_SALIDA }}>{NOMBRE_SALIDA[s] || s}</div>
              ))}
              {salidas.map((s, i) => {
                const top = filas ? ALTO_CUERPO + i * ALTO_SALIDA + ALTO_SALIDA / 2 : ALTO_CUERPO / 2;
                const libre = !definicion.conexiones.some((c) => c.desde === n.id && c.salida === s);
                return (
                  <React.Fragment key={s}>
                    <span
                      className={`cf-puerto cf-puerto--salida cf-puerto--${s}`}
                      style={{ top }}
                      title={`Arrastrá para conectar “${NOMBRE_SALIDA[s] || s}”`}
                      onPointerDown={(e) => empezar(e, { modo: "conectar", id: n.id, salida: s, punto: puntoSalida(n, s, catalogo) })}
                    />
                    {libre && (
                      <button
                        type="button" className="cf-agregar-salida" style={{ top }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => onAgregarDesde(n.id, s)}
                        aria-label={`Agregar paso en “${NOMBRE_SALIDA[s] || s}” de ${nombreNodo(n, catalogo)}`}
                        title="Agregar el paso siguiente"
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          );
        })}
      </div>

      {children}

      <div className="cf-zoom" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => zoomEn(1 / 1.2)} aria-label="Alejar"><Minus size={16} /></button>
        <span>{Math.round(vista.z * 100)}%</span>
        <button type="button" onClick={() => zoomEn(1.2)} aria-label="Acercar"><Plus size={16} /></button>
        <button type="button" onClick={() => ajustar(false)} aria-label="Ver todo el flujo" title="Ver todo el flujo"><Maximize2 size={16} /></button>
      </div>
    </div>
  );
}
