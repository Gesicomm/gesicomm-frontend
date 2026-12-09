import React, { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, Copy, Plus, X, Upload, Loader2, AlertCircle, Info, Link2, KeyRound } from "lucide-react";
import { EditorMensaje, BurbujaWhatsapp } from "../FlujosWhatsapp";
import { seguimientoService } from "../../../services/seguimiento.service";
import { flujosConstructorService, mensajeDeError } from "../../../services/flujosConstructor.service";
import { NOMBRE_UNIDAD, nombreNodo } from "./nodos";
import SelectorAnuncios from "./SelectorAnuncios";

const NOMBRE_OP = {
  tiene: "tiene", no_tiene: "no tiene", contiene: "contiene", no_contiene: "no contiene", igual: "es igual a", distinto: "es distinto de",
  existe: "tiene algún valor", no_existe: "está vacío", mayor: "es mayor que", menor: "es menor que", es: "es", no_es: "no es",
  si: "sí", no: "no", incluye: "incluye", no_incluye: "no incluye",
};
const SIN_VALOR = ["existe", "no_existe", "si", "no"];
const ACEPTA = {
  imagen: "image/jpeg,image/png,.jpg,.jpeg,.png",
  video: "video/mp4,video/quicktime,video/webm,video/3gpp,.mp4,.mov,.webm,.3gp",
  audio: "audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/webm,audio/amr,.mp3,.m4a,.aac,.ogg,.wav,.webm,.amr",
};

function VistaPreviaMedia({ formato, url }) {
  if (!/^https:\/\//.test(url || "")) return null;
  if (formato === "imagen") return <img className="cf-miniatura" src={url} alt="Vista previa de la imagen" />;
  if (formato === "video") return <video className="cf-miniatura" src={url} controls playsInline preload="metadata" style={{ maxHeight: 200, width: "100%" }} />;
  if (formato === "audio") return <audio src={url} controls preload="metadata" style={{ width: "100%", marginTop: 8 }} />;
  return null;
}

/** Variables del flujo con el formato del selector existente: la clave entre llaves produce {{contacto.nombre}}. */
function variablesDelFlujo(variablesPedido) {
  const propias = [
    { key: "{contacto.nombre}", desc: "Nombre del contacto", grupo: "Contacto y flujo", ejemplo: "María" },
    { key: "{contacto.telefono}", desc: "WhatsApp del contacto", grupo: "Contacto y flujo", ejemplo: "595981123456" },
    { key: "{var.respuesta}", desc: "Última respuesta guardada", grupo: "Contacto y flujo", ejemplo: "Sí, confirmo" },
  ];
  return [...propias, ...(variablesPedido || [])];
}

function Campo({ etiqueta, ayuda, children, htmlFor }) {
  return (
    <div className="cf-campo">
      <label className="cf-campo-etiqueta" htmlFor={htmlFor}>{etiqueta}</label>
      {children}
      {ayuda && <p className="cf-ayuda">{ayuda}</p>}
    </div>
  );
}

function SelectorEtiqueta({ id, valor, etiquetas, onCambiar, onEtiquetaCreada, vacio = "Elegí una etiqueta…" }) {
  const [creando, setCreando] = useState(false);
  const [nombre, setNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const crear = async () => {
    if (!nombre.trim()) return;
    setGuardando(true);
    setError(null);
    try {
      const nueva = await seguimientoService.createEtiqueta({ nombre: nombre.trim(), color: "#3b82f6", activo: true });
      await onEtiquetaCreada(nueva);
      onCambiar(nueva.id);
      setCreando(false);
      setNombre("");
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo crear la etiqueta."));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <>
      <select id={id} className="gw-select" value={valor ?? ""} onChange={(e) => onCambiar(e.target.value ? Number(e.target.value) : null)}>
        <option value="">{vacio}</option>
        {etiquetas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
      </select>
      {creando ? (
        <div className="cf-fila">
          <input className="gw-input" autoFocus placeholder="Nombre de la etiqueta nueva" value={nombre} maxLength={60}
            onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") crear(); }} />
          <button type="button" className="gw-btn gw-btn--primary" onClick={crear} disabled={guardando || !nombre.trim()}>
            {guardando ? <Loader2 size={16} className="animate-spin" /> : "Crear"}
          </button>
          <button type="button" className="gw-btn gw-btn--ghost" onClick={() => setCreando(false)}>Cancelar</button>
        </div>
      ) : (
        <button type="button" className="cf-enlace" onClick={() => setCreando(true)}><Plus size={15} /> Crear etiqueta nueva</button>
      )}
      {error && <p className="cf-error-linea">{error}</p>}
    </>
  );
}

function Tiempo({ cantidad, unidad, onCambiar, idBase }) {
  return (
    <div className="cf-fila">
      <input id={idBase} type="number" min="1" className="gw-input cf-numero" value={cantidad || ""} onChange={(e) => onCambiar({ cantidad: Number(e.target.value) || 0, unidad })} />
      <select className="gw-select" aria-label="Unidad" value={unidad} onChange={(e) => onCambiar({ cantidad, unidad: e.target.value })}>
        {Object.entries(NOMBRE_UNIDAD).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
    </div>
  );
}

/** Disparador de un flujo de etapa: a qué etapa del pedido pertenece y si es el principal. */
function ConfigEtapa({ c, set, opciones }) {
  const etapa = (opciones.etapas || []).find((e) => e.tipo === c.etapa);
  const manual = c.etapa === "PERSONALIZADO";
  return (
    <>
      <Campo etiqueta="Uso del flujo" htmlFor="cf-etapa" ayuda={etapa?.descripcion}>
        <select id="cf-etapa" className="gw-select" value={c.etapa || ""} onChange={(e) => set({ ...c, etapa: e.target.value, principal: e.target.value === "PERSONALIZADO" ? false : c.principal })}>
          {(opciones.etapas || []).map((e) => <option key={e.tipo} value={e.tipo}>{e.nombre}</option>)}
        </select>
      </Campo>
      {!manual && (
        <label className="cf-check">
          <input type="checkbox" checked={!!c.principal} onChange={(e) => set({ ...c, principal: e.target.checked })} />
          <span>Flujo principal de la etapa: el que reciben los pedidos que entran a ella</span>
        </label>
      )}
      <p className="cf-nota"><Info size={16} /> {manual
        ? "No arranca solo: el operador lo elige desde el pedido."
        : "Cada mensaje aparece en el Tablero cuando le toca. Con el envío automático prendido sale solo; fuera de las 24 h se manda su plantilla aprobada."}</p>
    </>
  );
}

function ConfigDisparador({ c, set, opciones, flujo, onEtiquetaCreada }) {
  const grupos = useMemo(() => {
    const g = new Map();
    for (const d of opciones.disparadores.filter((x) => x.evento !== "etapa_pedido")) g.set(d.grupo, [...(g.get(d.grupo) || []), d]);
    return [...g.entries()];
  }, [opciones.disparadores]);
  const def = opciones.disparadores.find((d) => d.evento === c.evento);
  const lista = c.evento === "estado_comercial" ? opciones.estados.comercial : opciones.estados.logistica;
  return (
    <>
      <Campo etiqueta="¿Qué inicia este flujo?" htmlFor="cf-evento" ayuda={def?.descripcion}>
        <select id="cf-evento" className="gw-select" value={c.evento || ""} onChange={(e) => set({ evento: e.target.value })}>
          <option value="">Elegí un disparador…</option>
          {grupos.map(([g, ds]) => (
            <optgroup key={g} label={g}>{ds.map((d) => <option key={d.evento} value={d.evento}>{d.nombre}</option>)}</optgroup>
          ))}
        </select>
      </Campo>
      {c.evento === "palabra_clave" && (
        <>
          <Campo etiqueta="Palabras clave" htmlFor="cf-palabras" ayuda="Separadas por coma. No importan las mayúsculas ni los acentos.">
            <input id="cf-palabras" className="gw-input" placeholder="precio, envío, catálogo" defaultValue={(c.palabras || []).join(", ")}
              onBlur={(e) => set({ ...c, palabras: e.target.value.split(",").map((p) => p.trim()).filter(Boolean) })} />
          </Campo>
          <Campo etiqueta="Coincidencia" htmlFor="cf-coincidencia">
            <select id="cf-coincidencia" className="gw-select" value={c.coincidencia || "contiene"} onChange={(e) => set({ ...c, coincidencia: e.target.value })}>
              <option value="contiene">El mensaje contiene la palabra</option>
              <option value="exacta">El mensaje es exactamente la palabra</option>
            </select>
          </Campo>
        </>
      )}
      {c.evento === "anuncio_meta" && (
        <SelectorAnuncios
          anuncios={c.anuncios?.length ? c.anuncios : (c.anuncio_id ? [{ id: c.anuncio_id, nombre: "" }] : [])}
          onCambiar={(anuncios) => { const { anuncio_id: _viejo, ...resto } = c; set({ ...resto, anuncios }); }}
        />
      )}
      {c.evento === "nuevo_pedido" && (
        <label className="cf-check">
          <input type="checkbox" checked={!!c.solo_pedidos} onChange={(e) => set({ ...c, solo_pedidos: e.target.checked })} />
          <span>Solo pedidos (no los leads sin productos)</span>
        </label>
      )}
      {["estado_comercial", "estado_logistico"].includes(c.evento) && (
        <Campo etiqueta="Estados" ayuda="Sin marcar ninguno: cualquier cambio dentro de la etapa.">
          <div className="cf-checks">
            {lista.map((e) => (
              <label key={e.valor} className="cf-check">
                <input type="checkbox" checked={(c.estados || []).includes(e.valor)}
                  onChange={(ev) => set({ ...c, estados: ev.target.checked ? [...(c.estados || []), e.valor] : (c.estados || []).filter((x) => x !== e.valor) })} />
                <span>{e.nombre}</span>
              </label>
            ))}
          </div>
        </Campo>
      )}
      {c.evento === "etiqueta_agregada" && (
        <Campo etiqueta="Etiqueta" htmlFor="cf-etq-disp">
          <SelectorEtiqueta id="cf-etq-disp" valor={c.etiqueta_id} etiquetas={opciones.etiquetas} onEtiquetaCreada={onEtiquetaCreada} onCambiar={(v) => set({ ...c, etiqueta_id: v })} />
        </Campo>
      )}
      {c.evento === "webhook" && <WebhookEntrante flujo={flujo} />}
      {c.evento === "manual" && (
        <p className="cf-nota"><Info size={16} /> Se ejecuta desde el botón “Ejecutar” de este flujo o desde el panel de un pedido.</p>
      )}
    </>
  );
}

function WebhookEntrante({ flujo }) {
  const [token, setToken] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const origen = (import.meta.env.VITE_API_URL || `${window.location.origin}/api`).replace(/\/api\/?$/, "");
  const url = flujo?.id ? `${origen}/api/flujos-webhook/${flujo.id}` : null;
  const generar = async () => {
    if (flujo?.webhook_configurado && !window.confirm("Se va a generar un token nuevo y el anterior deja de funcionar. ¿Seguimos?")) return;
    setCargando(true);
    setError(null);
    try {
      setToken((await flujosConstructorService.tokenWebhook(flujo.id)).token);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  };
  if (!url) return <p className="cf-nota"><Info size={16} /> Guardá el flujo para obtener la URL y el token.</p>;
  return (
    <div className="cf-webhook">
      <Campo etiqueta="URL para el sistema externo">
        <code className="cf-codigo"><Link2 size={14} /> POST {url}</code>
      </Campo>
      <Campo etiqueta="Token" ayuda="Mandalo como “Authorization: Bearer <token>” o en el encabezado X-API-Key. Se muestra una sola vez.">
        {token ? <code className="cf-codigo cf-codigo--token">{token}</code>
          : <p className="cf-texto">{flujo.webhook_configurado ? `Configurado (${flujo.webhook_prefijo}…).` : "Todavía no hay token."}</p>}
        <button type="button" className="gw-btn gw-btn--ghost" onClick={generar} disabled={cargando}>
          {cargando ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} {flujo.webhook_configurado ? "Generar token nuevo" : "Generar token"}
        </button>
        {error && <p className="cf-error-linea">{error}</p>}
      </Campo>
      <Campo etiqueta="Cuerpo del pedido (JSON)">
        <pre className="cf-codigo cf-codigo--bloque">{`{
  "telefono": "595981123456",   // o "pedido_id": 123
  "nombre": "María",
  "id_evento": "abc-1",          // evita duplicados
  "variables": { "cupon": "VUELVE10" }
}`}</pre>
      </Campo>
    </div>
  );
}

function ConfigMensaje({ c, set, variables }) {
  const archivo = useRef(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState(null);
  const subir = async (f) => {
    if (!f) return;
    setSubiendo(true);
    setError(null);
    try {
      const r = await flujosConstructorService.subirArchivo(f);
      set({ ...c, url: r.url });
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo subir el archivo."));
    } finally {
      setSubiendo(false);
      if (archivo.current) archivo.current.value = "";
    }
  };
  return (
    <>
      <Campo etiqueta="Tipo de mensaje">
        <div className="cf-segmentado" role="radiogroup" aria-label="Tipo de mensaje">
          {["texto", "imagen", "video", "audio"].map((f) => (
            <button key={f} type="button" role="radio" aria-checked={c.formato === f} className={c.formato === f ? "is-on" : ""} onClick={() => set({ ...c, formato: f })}>
              {{ texto: "Texto", imagen: "Imagen", video: "Video", audio: "Audio" }[f]}
            </button>
          ))}
        </div>
      </Campo>
      {c.formato !== "texto" && (
        <Campo etiqueta="Archivo" htmlFor="cf-url" ayuda="Subilo o pegá un enlace https. Imagen hasta 5 MB; video (MP4/MOV/WebM) y audio (MP3/M4A/OGG/WAV) hasta 16 MB. Se optimizan para Android e iOS.">
          <div className="cf-fila">
            <input id="cf-url" className="gw-input" placeholder="https://…" value={c.url || ""} onChange={(e) => set({ ...c, url: e.target.value })} />
            <button type="button" className="gw-btn gw-btn--ghost" onClick={() => archivo.current?.click()} disabled={subiendo}>
              {subiendo ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Subir
            </button>
            <input ref={archivo} type="file" hidden accept={ACEPTA[c.formato]} onChange={(e) => subir(e.target.files?.[0])} />
          </div>
          <VistaPreviaMedia formato={c.formato} url={c.url} />
          {error && <p className="cf-error-linea">{error}</p>}
        </Campo>
      )}
      {c.formato !== "audio" && (
        <Campo etiqueta={c.formato === "texto" ? "Mensaje" : "Texto que acompaña (opcional)"}
          ayuda="Podés usar {{campo.talle}} para campos del contacto y {{var.clave}} para respuestas o datos de un webhook.">
          <EditorMensaje value={c.texto || ""} variables={variables} onChange={(texto) => set({ ...c, texto })} />
        </Campo>
      )}
    </>
  );
}

/** Mensaje de un flujo de etapa: lo que el Tablero muestra como columna. */
function ConfigMensajeEtapa({ c, set, variables, opciones, onEtiquetaCreada }) {
  const estados = [...(opciones.estados?.comercial || []), ...(opciones.estados?.logistica || [])];
  const archivo = useRef(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState(null);
  const formato = c.formato || "texto";
  const subir = async (f) => {
    if (!f) return;
    setSubiendo(true);
    setError(null);
    try {
      const r = await flujosConstructorService.subirArchivo(f);
      set({ ...c, url: r.url });
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo subir el archivo."));
    } finally {
      setSubiendo(false);
      if (archivo.current) archivo.current.value = "";
    }
  };
  return (
    <>
      <Campo etiqueta="Nombre del mensaje" htmlFor="cf-msg-nombre" ayuda="Así aparece en el Tablero.">
        <input id="cf-msg-nombre" className="gw-input" maxLength={120} placeholder="Recordatorio" value={c.nombre || ""} onChange={(e) => set({ ...c, nombre: e.target.value })} />
      </Campo>
      <Campo etiqueta="Tipo de mensaje">
        <div className="cf-segmentado" role="radiogroup" aria-label="Tipo de mensaje">
          {["texto", "imagen", "video", "audio"].map((f) => (
            <button key={f} type="button" role="radio" aria-checked={formato === f} className={formato === f ? "is-on" : ""}
              onClick={() => set({ ...c, formato: f, ...(f === "texto" ? { url: "" } : { incluir_imagen_producto: false }) })}>
              {{ texto: "Texto", imagen: "Imagen", video: "Video", audio: "Audio" }[f]}
            </button>
          ))}
        </div>
      </Campo>
      {formato !== "texto" && (
        <Campo etiqueta="Archivo" htmlFor="cf-etapa-url" ayuda="Subilo o pegá un enlace https. Imagen hasta 5 MB; video (MP4/MOV/WebM) y audio (MP3/M4A/OGG/WAV) hasta 16 MB. Compatible con WhatsApp en Android e iOS.">
          <div className="cf-fila">
            <input id="cf-etapa-url" className="gw-input" placeholder="https://…" value={c.url || ""} onChange={(e) => set({ ...c, url: e.target.value })} />
            <button type="button" className="gw-btn gw-btn--ghost" onClick={() => archivo.current?.click()} disabled={subiendo}>
              {subiendo ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Subir
            </button>
            <input ref={archivo} type="file" hidden accept={ACEPTA[formato]} onChange={(e) => subir(e.target.files?.[0])} />
          </div>
          <VistaPreviaMedia formato={formato} url={c.url} />
          {error && <p className="cf-error-linea">{error}</p>}
        </Campo>
      )}
      <Campo etiqueta={formato === "texto" ? "Mensaje" : formato === "audio" ? "Mensaje complementario (opcional)" : "Texto que acompaña (opcional)"}
        ayuda={formato === "audio" ? "WhatsApp envía el audio por separado; si escribís un texto, sale justo después." : undefined}>
        <EditorMensaje value={c.texto || ""} variables={variables} onChange={(texto) => set({ ...c, texto, formato })} />
      </Campo>
      {c.texto && (
        <Campo etiqueta="Vista previa" ayuda="Datos ficticios con el mismo formato que usa el mensaje real.">
          <div className="cf-vista-previa">
            <BurbujaWhatsapp mensaje={c.texto} variables={variables} modo="ejemplo" quien={variables.find((v) => v.key === "cliente_nombre")?.ejemplo || "Cliente"} />
          </div>
        </Campo>
      )}
      <Campo etiqueta="Etiqueta al abrir" htmlFor="cf-msg-etq" ayuda="Se le pone al pedido cuando el operador abre este mensaje.">
        <SelectorEtiqueta id="cf-msg-etq" vacio="Ninguna" valor={c.etiqueta_id} etiquetas={opciones.etiquetas} onEtiquetaCreada={onEtiquetaCreada} onCambiar={(v) => set({ ...c, etiqueta_id: v })} />
      </Campo>
      <Campo etiqueta="Estado que lo habilita" htmlFor="cf-msg-estado" ayuda="Al iniciar la etapa, o recién cuando el pedido llega a ese estado (por ejemplo, el aviso de despacho).">
        <select id="cf-msg-estado" className="gw-select" value={c.estado_activador || ""} onChange={(e) => set({ ...c, estado_activador: e.target.value })}>
          <option value="">Al iniciar esta etapa</option>
          {estados.map((e) => <option key={e.valor} value={e.valor}>{e.nombre}</option>)}
        </select>
      </Campo>
      {formato === "texto" && (
        <>
          <label className="cf-check">
            <input type="checkbox" checked={!!c.incluir_imagen_producto} onChange={(e) => set({ ...c, incluir_imagen_producto: e.target.checked })} />
            <span>Enviar con la imagen del producto del pedido</span>
          </label>
          <p className="cf-ayuda">Si el pedido tiene foto del producto u oferta y la ventana de 24 h está abierta, se envía como imagen con este texto.</p>
        </>
      )}
    </>
  );
}

function ConfigPlantilla({ c, set, opciones }) {
  const elegida = opciones.plantillas.find((p) => p.nombre === c.plantilla && p.idioma === c.idioma);
  const cantidad = elegida?.parametros ?? c.parametros?.length ?? 0;
  return (
    <>
      {opciones.plantillas_error && (
        <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> No se pudieron leer las plantillas de WhatsApp: {opciones.plantillas_error}</p>
      )}
      <Campo etiqueta="Plantilla aprobada" htmlFor="cf-plantilla" ayuda="Las plantillas se pueden mandar aunque hayan pasado más de 24 h desde el último mensaje del contacto.">
        <select id="cf-plantilla" className="gw-select" value={c.plantilla ? `${c.plantilla}|${c.idioma}` : ""}
          onChange={(e) => {
            const [plantilla, idioma] = e.target.value.split("|");
            const p = opciones.plantillas.find((x) => x.nombre === plantilla && x.idioma === idioma);
            set({ plantilla: plantilla || "", idioma: idioma || "", parametros: Array.from({ length: p?.parametros || 0 }, (_, i) => c.parametros?.[i] || "") });
          }}>
          <option value="">Elegí una plantilla…</option>
          {c.plantilla && !elegida && <option value={`${c.plantilla}|${c.idioma}`}>{c.plantilla} ({c.idioma}) — no figura aprobada</option>}
          {opciones.plantillas.map((p) => <option key={`${p.nombre}|${p.idioma}`} value={`${p.nombre}|${p.idioma}`}>{p.nombre} ({p.idioma})</option>)}
        </select>
      </Campo>
      {elegida?.cuerpo && <p className="cf-cita">{elegida.cuerpo}</p>}
      {Array.from({ length: cantidad }, (_, i) => (
        <Campo key={i} etiqueta={`Valor de {{${i + 1}}}`} htmlFor={`cf-param-${i}`} ayuda={i === 0 ? "Admite variables, por ejemplo {{contacto.nombre}} o {cliente_nombre}." : null}>
          <input id={`cf-param-${i}`} className="gw-input" value={c.parametros?.[i] || ""}
            onChange={(e) => { const p = [...(c.parametros || [])]; p[i] = e.target.value; set({ ...c, parametros: p }); }} />
        </Campo>
      ))}
    </>
  );
}

function ConfigCondicion({ c, set, opciones }) {
  const reglas = c.reglas || [];
  const cambiar = (i, cambio) => set({ ...c, reglas: reglas.map((r, j) => (j === i ? { ...r, ...cambio } : r)) });
  return (
    <>
      <Campo etiqueta="Sigue por “Sí” cuando se cumplen" htmlFor="cf-operador">
        <select id="cf-operador" className="gw-select" value={c.operador} onChange={(e) => set({ ...c, operador: e.target.value })}>
          <option value="y">Todas las reglas (Y)</option>
          <option value="o">Alguna de las reglas (O)</option>
        </select>
      </Campo>
      {reglas.map((r, i) => {
        const def = opciones.condiciones.find((x) => x.campo === r.campo);
        return (
          <fieldset key={i} className="cf-regla">
            <legend>Regla {i + 1}</legend>
            <select className="gw-select" aria-label={`Qué compara la regla ${i + 1}`} value={r.campo}
              onChange={(e) => { const d = opciones.condiciones.find((x) => x.campo === e.target.value); cambiar(i, { campo: e.target.value, op: d?.operadores[0] || "", valor: "", clave: "" }); }}>
              {opciones.condiciones.map((d) => <option key={d.campo} value={d.campo}>{d.nombre}</option>)}
            </select>
            {def?.clave && (
              <input className="gw-input" aria-label="Nombre del campo o variable" placeholder={r.campo === "variable" ? "Variable, ej: cupon" : "Campo, ej: talle"}
                value={r.clave || ""} onChange={(e) => cambiar(i, { clave: e.target.value.toLowerCase() })} />
            )}
            <select className="gw-select" aria-label="Comparación" value={r.op} onChange={(e) => cambiar(i, { op: e.target.value })}>
              {(def?.operadores || []).map((o) => <option key={o} value={o}>{NOMBRE_OP[o] || o}</option>)}
            </select>
            {def?.valor && !SIN_VALOR.includes(r.op) && (
              def.valor === "etiqueta" ? (
                <select className="gw-select" aria-label="Etiqueta" value={r.valor ?? ""} onChange={(e) => cambiar(i, { valor: e.target.value })}>
                  <option value="">Elegí una etiqueta…</option>
                  {opciones.etiquetas.map((e) => <option key={e.id} value={String(e.id)}>{e.nombre}</option>)}
                </select>
              ) : def.valor === "estado_comercial" || def.valor === "estado_logistico" ? (
                <select className="gw-select" aria-label="Estado" value={r.valor ?? ""} onChange={(e) => cambiar(i, { valor: e.target.value })}>
                  <option value="">Elegí un estado…</option>
                  {(def.valor === "estado_comercial" ? opciones.estados.comercial : opciones.estados.logistica).map((e) => <option key={e.valor} value={e.valor}>{e.nombre}</option>)}
                </select>
              ) : (
                <input className="gw-input" aria-label="Valor" inputMode={def.valor === "numero" ? "numeric" : undefined}
                  placeholder={def.valor === "producto" ? "Nombre del producto" : def.valor === "numero" ? "150000" : "Valor"}
                  value={r.valor ?? ""} onChange={(e) => cambiar(i, { valor: e.target.value })} />
              )
            )}
            {reglas.length > 1 && (
              <button type="button" className="cf-enlace cf-enlace--peligro" onClick={() => set({ ...c, reglas: reglas.filter((_, j) => j !== i) })}>
                <X size={15} /> Quitar regla
              </button>
            )}
          </fieldset>
        );
      })}
      {reglas.length < 20 && (
        <button type="button" className="gw-btn gw-btn--ghost" onClick={() => set({ ...c, reglas: [...reglas, { campo: "etiqueta", op: "tiene", clave: "", valor: "" }] })}>
          <Plus size={16} /> Agregar regla
        </button>
      )}
    </>
  );
}

function ConfigWebhook({ c, set }) {
  const enc = c.encabezados || [];
  return (
    <>
      <div className="cf-fila">
        <select className="gw-select cf-metodo" aria-label="Método" value={c.metodo} onChange={(e) => set({ ...c, metodo: e.target.value })}>
          {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => <option key={m}>{m}</option>)}
        </select>
        <input className="gw-input" aria-label="URL" placeholder="https://tu-sistema.com/webhook" value={c.url} onChange={(e) => set({ ...c, url: e.target.value })} />
      </div>
      <p className="cf-ayuda">Solo direcciones https públicas. Si responde con error o tarda más de 10 segundos, sigue por la salida “Error”.</p>
      <Campo etiqueta="Encabezados">
        {enc.map((h, i) => (
          <div key={i} className="cf-fila">
            <input className="gw-input" aria-label="Nombre del encabezado" placeholder="Authorization" value={h.clave}
              onChange={(e) => set({ ...c, encabezados: enc.map((x, j) => (j === i ? { ...x, clave: e.target.value } : x)) })} />
            <input className="gw-input" aria-label="Valor del encabezado" placeholder="Bearer …" value={h.valor}
              onChange={(e) => set({ ...c, encabezados: enc.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)) })} />
            <button type="button" className="gw-icon-btn gw-icon-btn--danger" aria-label="Quitar encabezado" onClick={() => set({ ...c, encabezados: enc.filter((_, j) => j !== i) })}><X size={16} /></button>
          </div>
        ))}
        <button type="button" className="cf-enlace" onClick={() => set({ ...c, encabezados: [...enc, { clave: "", valor: "" }] })}><Plus size={15} /> Agregar encabezado</button>
      </Campo>
      {!["GET", "DELETE"].includes(c.metodo) && (
        <Campo etiqueta="Cuerpo (JSON)" htmlFor="cf-cuerpo" ayuda="Las variables como {{contacto.telefono}} o {pedido_id} se reemplazan respetando el formato JSON.">
          <textarea id="cf-cuerpo" className="gw-textarea cf-mono" rows={6} value={c.cuerpo}
            placeholder={'{\n  "telefono": "{{contacto.telefono}}",\n  "pedido": "{pedido_id}"\n}'} onChange={(e) => set({ ...c, cuerpo: e.target.value })} />
        </Campo>
      )}
      <Campo etiqueta="Guardar la respuesta en (opcional)" htmlFor="cf-guardar" ayuda="Después se usa como {{var.nombre.campo}} o en una condición por variable.">
        <input id="cf-guardar" className="gw-input" placeholder="crm" value={c.guardar_en || ""} onChange={(e) => set({ ...c, guardar_en: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })} />
      </Campo>
    </>
  );
}

export function PanelNodo({ nodo, opciones, flujo, variablesPedido, problemas, onCambiar, onDuplicar, onEliminar, onCerrar, onEtiquetaCreada }) {
  const deEtapa = !!flujo?.de_etapa;
  // Los flujos de etapa usan solo las variables del pedido (las que entiende el envío de siempre).
  const variables = useMemo(() => (deEtapa ? variablesPedido || [] : variablesDelFlujo(variablesPedido)), [variablesPedido, deEtapa]);
  const c = nodo.config || {};
  const set = (config) => onCambiar(nodo.id, config);
  const accion = opciones.acciones.find((a) => a.tipo === nodo.tipo);

  let cuerpo = null;
  switch (nodo.tipo) {
    case "disparador":
      cuerpo = deEtapa
        ? <ConfigEtapa c={c} set={set} opciones={opciones} />
        : <ConfigDisparador c={c} set={set} opciones={opciones} flujo={flujo} onEtiquetaCreada={onEtiquetaCreada} />;
      break;
    case "enviar_mensaje":
      cuerpo = deEtapa
        ? <ConfigMensajeEtapa c={c} set={set} variables={variables} opciones={opciones} onEtiquetaCreada={onEtiquetaCreada} />
        : <ConfigMensaje c={c} set={set} variables={variables} />;
      break;
    case "enviar_plantilla":
      cuerpo = <ConfigPlantilla c={c} set={set} opciones={opciones} />;
      break;
    case "esperar":
      cuerpo = <Campo etiqueta="Esperar" htmlFor="cf-espera"><Tiempo idBase="cf-espera" cantidad={c.cantidad} unidad={c.unidad} onCambiar={set} /></Campo>;
      break;
    case "esperar_respuesta":
      cuerpo = (
        <>
          <Campo etiqueta="Guardar la respuesta en" htmlFor="cf-resp" ayuda={`Después se usa como {{var.${c.guardar_en || "respuesta"}}} o en una condición “Respuesta del cliente”.`}>
            <input id="cf-resp" className="gw-input" value={c.guardar_en || ""} onChange={(e) => set({ ...c, guardar_en: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })} />
          </Campo>
          <label className="cf-check">
            <input type="checkbox" checked={!!c.cantidad} onChange={(e) => set({ ...c, cantidad: e.target.checked ? 24 : 0, unidad: c.unidad || "horas" })} />
            <span>Si no responde, seguir por “Sin respuesta” después de un tiempo</span>
          </label>
          {!!c.cantidad && <Tiempo idBase="cf-limite" cantidad={c.cantidad} unidad={c.unidad} onCambiar={(t) => set({ ...c, ...t })} />}
        </>
      );
      break;
    case "agregar_etiqueta":
    case "quitar_etiqueta":
      cuerpo = (
        <Campo etiqueta="Etiqueta" htmlFor="cf-etq" ayuda="Se aplica al contacto y, si el flujo corre sobre un pedido, también al pedido.">
          <SelectorEtiqueta id="cf-etq" valor={c.etiqueta_id} etiquetas={opciones.etiquetas} onEtiquetaCreada={onEtiquetaCreada} onCambiar={(v) => set({ etiqueta_id: v })} />
        </Campo>
      );
      break;
    case "actualizar_campo":
      cuerpo = (
        <>
          <Campo etiqueta="Campo" htmlFor="cf-campo" ayuda="Minúsculas, números y guion bajo. Ej: talle, ciudad_entrega.">
            <input id="cf-campo" className="gw-input" value={c.campo || ""} onChange={(e) => set({ ...c, campo: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })} />
          </Campo>
          <Campo etiqueta="Valor" htmlFor="cf-valor" ayuda="Admite variables, por ejemplo {{var.respuesta}}.">
            <input id="cf-valor" className="gw-input" value={c.valor || ""} onChange={(e) => set({ ...c, valor: e.target.value })} />
          </Campo>
        </>
      );
      break;
    case "cambiar_estado_comercial":
    case "cambiar_estado_logistico": {
      const lista = (nodo.tipo === "cambiar_estado_comercial" ? opciones.estados.comercial : opciones.estados.logistica).filter((e) => e.automatizable);
      cuerpo = (
        <Campo etiqueta="Nuevo estado" htmlFor="cf-estado"
          ayuda="Usa las mismas reglas que el tablero: si el pedido no puede pasar a ese estado (por ejemplo, ya fue despachado), la ejecución se corta con ese error y queda en el historial.">
          <select id="cf-estado" className="gw-select" value={c.estado || ""} onChange={(e) => set({ estado: e.target.value })}>
            <option value="">Elegí un estado…</option>
            {lista.map((e) => <option key={e.valor} value={e.valor}>{e.nombre}</option>)}
          </select>
        </Campo>
      );
      break;
    }
    case "activar_agente_ia": {
      // Los agentes del dashboard de Agentes del panel de WhatsApp. Responde el activo.
      const agentes = opciones.agentes || [];
      const activo = agentes.find((a) => a.activo);
      cuerpo = opciones.agentes_error ? (
        <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> No se pudo consultar el panel de WhatsApp. El paso igual funciona: responde el agente activo que tengas ahí.</p>
      ) : !agentes.length ? (
        <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> El panel de WhatsApp no tiene agentes. Crealo en Venta por WhatsApp → Configuración → Agentes.</p>
      ) : (
        <>
          <p className="cf-texto">Prende la IA del panel de WhatsApp en esta conversación. Responde el agente activo del panel.</p>
          <ul className="cf-agentes">
            {agentes.map((a) => (
              <li key={a.id} className={a.activo ? "is-activo" : ""}>
                <span className="cf-agente-nombre">{a.nombre}</span>
                <span className={`cf-estado ${a.activo ? "cf-estado--ok" : "cf-estado--neutro"}`}>{a.activo ? "Responde" : "Inactivo"}</span>
              </li>
            ))}
          </ul>
          {!activo && <p className="cf-nota cf-nota--alerta"><AlertCircle size={16} /> Ningún agente está activo: el paso no va a hacer nada.</p>}
          <p className="cf-ayuda">El agente activo se cambia en Venta por WhatsApp → Configuración → Agentes.</p>
        </>
      );
      break;
    }
    case "ejecutar_flujo":
      cuerpo = (
        <Campo etiqueta="Flujo a ejecutar" htmlFor="cf-subflujo" ayuda="Arranca para el mismo contacto y pedido. Este flujo sigue con su paso siguiente.">
          <select id="cf-subflujo" className="gw-select" value={c.flujo_id ?? ""} onChange={(e) => set({ flujo_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Elegí un flujo…</option>
            {opciones.flujos.filter((f) => f.id !== flujo?.id).map((f) => <option key={f.id} value={f.id}>{f.nombre}{f.activo ? "" : " (inactivo)"}</option>)}
          </select>
        </Campo>
      );
      break;
    case "webhook_saliente":
      cuerpo = <ConfigWebhook c={c} set={set} />;
      break;
    case "condicion":
      cuerpo = <ConfigCondicion c={c} set={set} opciones={opciones} />;
      break;
    case "fin":
      cuerpo = <p className="cf-texto">La ejecución termina acá.</p>;
      break;
    default:
  }

  return (
    <aside className="cf-panel" aria-label={`Configuración: ${nombreNodo(nodo, opciones)}`}>
      <div className="cf-panel-cabeza">
        <div>
          <p className="cf-panel-tipo">{nodo.tipo === "disparador" ? "Disparador" : accion?.grupo}</p>
          <h3 className="cf-panel-titulo">{nombreNodo(nodo, opciones)}</h3>
        </div>
        <button type="button" className="gw-icon-btn" onClick={onCerrar} aria-label="Cerrar panel"><X size={18} /></button>
      </div>
      <div className="cf-panel-cuerpo">
        {accion?.descripcion && nodo.tipo !== "disparador" && !deEtapa && <p className="cf-texto cf-texto--suave">{accion.descripcion}</p>}
        {problemas.length > 0 && (
          <ul className="cf-problemas">
            {problemas.map((p, i) => (
              <li key={i} className={p.nivel === "error" ? "is-error" : "is-aviso"}><AlertCircle size={16} /> {p.mensaje}</li>
            ))}
          </ul>
        )}
        {cuerpo}
      </div>
      {nodo.tipo !== "disparador" && (
        <div className="cf-panel-pie">
          <button type="button" className="gw-btn gw-btn--ghost" onClick={() => onDuplicar(nodo.id)}><Copy size={16} /> Duplicar</button>
          <button type="button" className="gw-btn gw-btn--ghost cf-btn-peligro" onClick={() => onEliminar(nodo.id)}><Trash2 size={16} /> Eliminar paso</button>
        </div>
      )}
    </aside>
  );
}
