import React, { useEffect, useRef, useState } from "react";
import { Search, X, Check, Loader2, AlertCircle, Info, Megaphone } from "lucide-react";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";

/**
 * Elige los anuncios de clic a WhatsApp que inician el flujo.
 * Lee de la conexión de Publicidad (Gestión Comercial). Meta busca y pagina:
 * acá solo se muestra lo que devuelve el servidor.
 */
export default function SelectorAnuncios({ anuncios = [], onCambiar, buscarAnuncios = flujosConstructorService.anuncios }) {
  const [buscar, setBuscar] = useState("");
  const [cuentaId, setCuentaId] = useState("");
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [masCargando, setMasCargando] = useState(false);
  const [error, setError] = useState(null);
  const [idManual, setIdManual] = useState("");
  const pedido = useRef(0);

  useEffect(() => {
    const n = ++pedido.current;
    setCargando(true);
    setError(null);
    const t = setTimeout(async () => {
      try {
        const r = await buscarAnuncios({ cuentaId: cuentaId || undefined, buscar: buscar.trim() });
        if (n === pedido.current) setDatos(r);
      } catch (e) {
        if (n === pedido.current) { setError(mensajeDeError(e, "No se pudieron cargar los anuncios.")); setDatos(null); }
      } finally {
        if (n === pedido.current) setCargando(false);
      }
    }, buscar ? 400 : 0);
    return () => clearTimeout(t);
  }, [buscar, cuentaId, buscarAnuncios]);

  const verMas = async () => {
    if (!datos?.siguiente) return;
    const n = pedido.current;
    setMasCargando(true);
    try {
      const r = await buscarAnuncios({ cuentaId: datos.cuenta_id, buscar: buscar.trim(), cursor: datos.siguiente });
      if (n === pedido.current) setDatos((d) => ({ ...r, anuncios: [...(d?.anuncios || []), ...(r.anuncios || [])] }));
    } catch (e) {
      setError(mensajeDeError(e, "No se pudieron cargar más anuncios."));
    } finally {
      setMasCargando(false);
    }
  };

  const elegidos = new Set(anuncios.map((a) => String(a.id)));
  const alternar = (a) => onCambiar(elegidos.has(a.id) ? anuncios.filter((x) => String(x.id) !== a.id) : [...anuncios, { id: a.id, nombre: a.nombre }]);
  const quitar = (id) => onCambiar(anuncios.filter((x) => String(x.id) !== String(id)));
  const agregarManual = () => {
    const id = idManual.replace(/\D/g, "");
    if (!id) return;
    if (!elegidos.has(id)) onCambiar([...anuncios, { id, nombre: "" }]);
    setIdManual("");
  };

  const conectado = datos?.conectado !== false;

  return (
    <div className="cf-anuncios">
      <div className="cf-campo">
        <span className="cf-campo-etiqueta">Anuncios que inician el flujo</span>
        {anuncios.length ? (
          <ul className="cf-anuncios-elegidos">
            {anuncios.map((a) => (
              <li key={a.id}>
                <span className="cf-anuncio-chip-texto">
                  <strong>{a.nombre || `Anuncio ${a.id}`}</strong>
                  <small>ID {a.id}</small>
                </span>
                <button type="button" className="gw-btn gw-btn--quiet cf-anuncio-quitar" onClick={() => quitar(a.id)} aria-label={`Quitar ${a.nombre || a.id}`}>
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cf-nota"><Info size={16} /> Ninguno elegido: el flujo arranca con cualquier anuncio de clic a WhatsApp.</p>
        )}
      </div>

      {!conectado ? (
        <p className="cf-nota cf-nota--alerta">
          <AlertCircle size={16} />
          <span>Tu cuenta de Meta no está conectada en Publicidad, así que no se pueden listar tus anuncios. Conectala desde el menú Publicidad, o pegá el ID del anuncio acá abajo.</span>
        </p>
      ) : (
        <>
          {datos?.cuentas?.length > 1 && (
            <div className="cf-campo">
              <label className="cf-campo-etiqueta" htmlFor="cf-anuncios-cuenta">Cuenta publicitaria</label>
              <select id="cf-anuncios-cuenta" className="gw-select" value={datos.cuenta_id || ""} onChange={(e) => setCuentaId(e.target.value)}>
                {datos.cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.activa ? "" : " (inactiva)"}</option>)}
              </select>
            </div>
          )}
          <div className="cf-campo">
            <label className="cf-campo-etiqueta" htmlFor="cf-anuncios-buscar">Buscar en tus anuncios</label>
            <div className="cf-anuncios-buscador">
              <Search size={18} aria-hidden="true" />
              <input id="cf-anuncios-buscar" className="gw-input" type="search" placeholder="Nombre o ID del anuncio" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
            </div>
          </div>

          {error ? (
            <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> <span>{error}</span></p>
          ) : cargando ? (
            <p className="cf-anuncios-cargando"><Loader2 size={18} className="animate-spin" /> Buscando anuncios…</p>
          ) : !datos?.cuentas?.length ? (
            <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> El portafolio conectado no tiene cuentas publicitarias.</p>
          ) : !datos.anuncios?.length ? (
            <p className="cf-texto cf-texto--suave">{buscar ? "Ningún anuncio coincide con la búsqueda." : "Esta cuenta no tiene anuncios activos ni pausados."}</p>
          ) : (
            <>
              <ul className="cf-anuncios-lista">
                {datos.anuncios.map((a) => {
                  const marcado = elegidos.has(a.id);
                  return (
                    <li key={a.id}>
                      <button type="button" className={`cf-anuncio ${marcado ? "is-elegido" : ""}`} aria-pressed={marcado} onClick={() => alternar(a)}>
                        <span className="cf-anuncio-imagen">
                          {a.imagen ? <img src={a.imagen} alt="" loading="lazy" /> : <Megaphone size={18} />}
                        </span>
                        <span className="cf-anuncio-texto">
                          <span className="cf-anuncio-nombre">{a.nombre}</span>
                          <span className="cf-anuncio-detalle">{[a.campana, a.estado].filter(Boolean).join(" · ")}</span>
                          {a.whatsapp === false && <span className="cf-anuncio-aviso">No lleva a WhatsApp: no va a iniciar el flujo</span>}
                        </span>
                        <span className="cf-anuncio-check" aria-hidden="true">{marcado && <Check size={16} />}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {datos.siguiente && (
                <button type="button" className="gw-btn gw-btn--ghost cf-anuncios-mas" onClick={verMas} disabled={masCargando}>
                  {masCargando ? <><Loader2 size={16} className="animate-spin" /> Cargando…</> : "Ver más anuncios"}
                </button>
              )}
            </>
          )}
        </>
      )}

      <div className="cf-campo">
        <label className="cf-campo-etiqueta" htmlFor="cf-anuncio-id">¿Tenés el ID? Agregalo a mano</label>
        <div className="cf-anuncios-manual">
          <input id="cf-anuncio-id" className="gw-input" inputMode="numeric" placeholder="ID del anuncio" value={idManual}
            onChange={(e) => setIdManual(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarManual(); } }} />
          <button type="button" className="gw-btn gw-btn--ghost" onClick={agregarManual} disabled={!idManual}>Agregar</button>
        </div>
        <p className="cf-ayuda">Solo cuentan los anuncios de clic a WhatsApp: Meta manda su ID en el primer mensaje.</p>
      </div>
    </div>
  );
}
