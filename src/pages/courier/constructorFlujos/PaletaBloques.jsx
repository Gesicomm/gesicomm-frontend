import React, { useMemo, useState } from "react";
import { Search, X, Plus, Info } from "lucide-react";
import { disparadoresOrdenados, gruposDeAcciones, iconoAccion, MIME_BLOQUE } from "./bloques";
import { NOMBRE_SALIDA } from "./nodos";

const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Menú izquierdo del editor: todos los bloques, empezando por los
 * disparadores. Un toque agrega el bloque (conectado al paso elegido o al
 * "+" que se tocó); en la compu también se puede arrastrar al lienzo.
 */
export function PaletaBloques({
  opciones, deEtapa, esBorrador, eventoActual, pendiente, onElegir, onCancelarPendiente, onCerrar, onNuevoFlujo,
}) {
  const [buscar, setBuscar] = useState("");
  const q = normal(buscar.trim());
  const coincide = (...t) => !q || t.some((x) => normal(x).includes(q));

  const motivoDisparador = (evento) => {
    if (deEtapa && !esBorrador) return evento === "etapa_pedido" ? null : "Este flujo es una etapa del Tablero: su inicio es la etapa.";
    if (!esBorrador && evento === "etapa_pedido") return "Para una etapa del Tablero, creá un flujo nuevo.";
    return null;
  };
  const motivoAccion = (tipo) => {
    if (!deEtapa || (opciones.acciones_de_etapa || []).includes(tipo)) return null;
    if (tipo === "agregar_etiqueta" || tipo === "quitar_etiqueta") return "En una etapa, la etiqueta va dentro de cada mensaje (“Etiqueta al abrir”).";
    return "Las etapas del Tablero son una fila de mensajes y esperas.";
  };

  const disparadores = useMemo(() => disparadoresOrdenados(opciones.disparadores), [opciones.disparadores]);
  const grupos = useMemo(() => gruposDeAcciones(opciones.acciones), [opciones.acciones]);
  const listaDisp = disparadores.filter((d) => coincide(d.nombreCorto, d.resumen, d.nombre));

  const arrastrar = (e, datos) => {
    e.dataTransfer.setData(MIME_BLOQUE, JSON.stringify(datos));
    e.dataTransfer.effectAllowed = "copy";
  };

  const Item = ({ datos, Icono, nombre, resumen, motivo, activo, tono }) => (
    <li>
      <button
        type="button"
        className={`cf-bloque cf-bloque--${tono}${activo ? " is-activo" : ""}`}
        disabled={!!motivo}
        draggable={!motivo}
        onDragStart={(e) => arrastrar(e, datos)}
        onClick={() => onElegir(datos)}
      >
        <span className="cf-bloque-icono" aria-hidden="true"><Icono size={18} /></span>
        <span className="cf-bloque-textos">
          <span className="cf-bloque-nombre">{nombre}</span>
          <span className="cf-bloque-resumen">{motivo || resumen}</span>
        </span>
        {activo && <span className="cf-bloque-marca">En uso</span>}
      </button>
    </li>
  );

  return (
    <nav className="cf-paleta" aria-label="Bloques">
      <div className="cf-paleta-cabeza">
        <h2 className="cf-paleta-titulo">Bloques</h2>
        {onCerrar && <button type="button" className="gw-icon-btn cf-paleta-cerrar" onClick={onCerrar} aria-label="Cerrar bloques"><X size={18} /></button>}
      </div>
      <div className="cf-paleta-buscar">
        <Search size={16} aria-hidden="true" />
        <input className="gw-input" type="search" placeholder="Buscar bloque" aria-label="Buscar bloque" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      </div>

      {pendiente && (
        <div className="cf-paleta-pendiente" role="status">
          <Plus size={16} aria-hidden="true" />
          <span>Elegí el bloque que sigue en <strong>{NOMBRE_SALIDA[pendiente.salida] || pendiente.salida}</strong> de “{pendiente.nombre}”.</span>
          <button type="button" className="cf-enlace" onClick={onCancelarPendiente}>Cancelar</button>
        </div>
      )}

      <div className="cf-paleta-cuerpo">
        {deEtapa && (
          <p className="cf-nota cf-paleta-nota">
            <Info size={16} />
            <span>
              Esta es una etapa del Tablero: mensajes y esperas en fila. Para condiciones, etiquetas automáticas o anuncios,{" "}
              {onNuevoFlujo ? <button type="button" className="cf-enlace" onClick={onNuevoFlujo}>creá un flujo nuevo</button> : "creá un flujo nuevo"}.
            </span>
          </p>
        )}

        {listaDisp.length > 0 && (
          <section className="cf-paleta-grupo">
            <h3 className="cf-paleta-grupo-nombre">Inicio del flujo</h3>
            <p className="cf-paleta-grupo-ayuda">Un flujo arranca con un disparador. Elegir otro lo reemplaza.</p>
            <ul>
              {listaDisp.map((d) => (
                <Item key={d.evento} datos={{ clase: "disparador", valor: d.evento }} Icono={d.Icono} nombre={d.nombreCorto} resumen={d.resumen}
                  motivo={motivoDisparador(d.evento)} activo={eventoActual === d.evento} tono="inicio" />
              ))}
            </ul>
          </section>
        )}

        {grupos.map(([grupo, acciones]) => {
          const visibles = acciones.filter((a) => coincide(a.nombre, a.descripcion, grupo));
          if (!visibles.length) return null;
          return (
            <section key={grupo} className="cf-paleta-grupo">
              <h3 className="cf-paleta-grupo-nombre">{grupo}</h3>
              <ul>
                {visibles.map((a) => (
                  <Item key={a.tipo} datos={{ clase: "accion", valor: a.tipo }} Icono={iconoAccion(a.tipo)} nombre={a.nombre} resumen={a.descripcion}
                    motivo={motivoAccion(a.tipo)} tono={{ Mensajes: "mensaje", Tiempo: "tiempo", "Lógica": "logica", Contactos: "contacto", Pedidos: "pedido", Integraciones: "integracion" }[grupo] || "logica"} />
                ))}
              </ul>
            </section>
          );
        })}
        {q && !listaDisp.length && grupos.every(([g, as]) => !as.some((a) => coincide(a.nombre, a.descripcion, g))) && (
          <p className="cf-texto cf-texto--suave">No hay bloques con “{buscar.trim()}”.</p>
        )}
      </div>
    </nav>
  );
}
