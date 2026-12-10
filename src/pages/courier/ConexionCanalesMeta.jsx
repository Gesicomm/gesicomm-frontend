import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, MessageSquareOff } from "lucide-react";
import { abrirLoginPaginas } from "../../lib/whatsappEmbeddedSignup";

// lucide ya no trae logos de marcas.
function Instagram({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

const mensajeDe = (e, porDefecto) => e?.response?.data?.error || e?.response?.data?.message || e?.message || porDefecto;

/**
 * Página de Facebook e Instagram para el panel de Venta por WhatsApp.
 * La conexión es una sola por comercio y la comparte Marca Personal: este
 * componente solo recibe el servicio, así lo puede reusar cualquier módulo.
 * Los mensajes de Facebook (Messenger) quedan apagados hasta que Meta apruebe
 * el permiso; el backend avisa con `mensajes_facebook`.
 */
export function ConexionCanalesMeta({ servicio, onCambio }) {
  const [estado, setEstado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [paginas, setPaginas] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      setEstado(await servicio.getCanales());
    } catch (e) {
      setError(mensajeDe(e, "No se pudo consultar la conexión de Instagram."));
    } finally {
      setCargando(false);
    }
  }, [servicio]);

  useEffect(() => {
    cargar();
    const params = new URLSearchParams(window.location.search);
    const igError = params.get("ig_error");
    const igAviso = params.get("ig_aviso");
    const igElegir = params.get("ig_elegir");
    const igConectado = params.get("ig_conectado");
    if (!igError && !igAviso && !igElegir && !igConectado) return;
    ["ig_error", "ig_aviso", "ig_elegir", "ig_conectado"].forEach((k) => params.delete(k));
    const limpia = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", limpia);
    if (igError) setError(igError);
    if (igAviso) setAviso(igAviso);
    if (igConectado === "1") onCambio?.();
    if (igElegir === "1") {
      servicio.conectarCanales({ pendientes: true })
        .then((r) => { if (r?.elegir?.length) setPaginas(r.elegir); })
        .catch((e) => setError(mensajeDe(e, "La selección venció. Volvé a conectar con Facebook.")));
    }
  }, [cargar, onCambio, servicio]);

  const terminar = async (r) => {
    if (r.elegir) {
      setPaginas(r.elegir);
      return;
    }
    setPaginas(null);
    const avisos = [];
    if (!r.instagram) {
      avisos.push(r.instagram_estado === "sin_permiso"
        ? "Se conectó la Página, pero no autorizaste el acceso a Instagram. Volvé a conectar y aceptá todos los permisos."
        : "Se conectó la Página, pero no tiene una cuenta profesional de Instagram vinculada. Vinculala desde Meta Business Suite y volvé a conectar.");
    }
    if (r.recepcion && r.recepcion.activa === false) {
      avisos.push("Meta no confirmó la recepción de mensajes de esta Página. Si no llegan en unos minutos, volvé a conectar.");
    }
    if (r.permisos_faltantes?.length) {
      avisos.push(`Faltan permisos (${r.permisos_faltantes.join(", ")}). Volvé a conectar y aceptalos para leer y responder mensajes.`);
    }
    setAviso(avisos.join(" "));
    await cargar();
    onCambio?.();
  };

  const conectar = async () => {
    setError("");
    setAviso("");
    setOcupado("conectar");
    try {
      const retorno = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      const cfg = await servicio.prepararCanales({ retorno });
      if (!cfg.listo) throw new Error(cfg.aviso || "La conexión con Facebook todavía no está lista en Gesicom.");
      if (cfg.auth_url) {
        window.location.href = cfg.auth_url;
        return;
      }
      const { code } = await abrirLoginPaginas(cfg);
      await terminar(await servicio.conectarCanales({ code }));
      setOcupado("");
    } catch (e) {
      setError(mensajeDe(e, "No se pudo conectar con Facebook."));
      setOcupado("");
    }
  };

  const elegir = async (pageId) => {
    setError("");
    setOcupado(`pagina-${pageId}`);
    try {
      await terminar(await servicio.conectarCanales({ page_id: pageId }));
    } catch (e) {
      setPaginas(null);
      setError(mensajeDe(e, "No se pudo conectar esa Página."));
    } finally {
      setOcupado("");
    }
  };

  const desconectar = async () => {
    if (!window.confirm("¿Desconectar la Página y su Instagram? Dejás de ver sus mensajes acá y también en Marca Personal.")) return;
    setError("");
    setAviso("");
    setOcupado("desconectar");
    try {
      await servicio.desconectarCanales();
      await cargar();
      onCambio?.();
    } catch (e) {
      setError(mensajeDe(e, "No se pudo desconectar la Página."));
    } finally {
      setOcupado("");
    }
  };

  if (cargando) {
    return <div className="gw-num" aria-busy="true"><Loader2 size={18} className="animate-spin" aria-hidden="true" /></div>;
  }

  const puedeCambiar = estado?.puede_cambiar !== false;
  const instagram = estado?.instagram;
  const pagina = estado?.facebook;

  return (
    <div className="gw-num wv-canales">
      {estado && !estado.disponible && (
        <p className="wv-canales-nota"><AlertCircle size={16} aria-hidden="true" /> La conexión con Facebook todavía no está configurada en Gesicom.</p>
      )}

      {pagina ? (
        <div className="gw-num-conectado">
          <div className="gw-num-datos">
            <strong className="wv-canales-titulo">
              <CheckCircle2 size={18} aria-hidden="true" className="wv-canales-ok" />
              {instagram ? `Instagram @${instagram.usuario || instagram.nombre}` : "Instagram sin vincular"}
            </strong>
            <span className="wv-canales-sub">Página de Facebook: {pagina.nombre}</span>
          </div>
          {puedeCambiar && (
            <div className="gw-num-acciones">
              <button type="button" className="gw-num-btn" onClick={conectar} disabled={!!ocupado}>
                {ocupado === "conectar" ? "Conectando…" : "Cambiar Página"}
              </button>
              <button type="button" className="gw-num-btn gw-num-btn-quieto" onClick={desconectar} disabled={!!ocupado}>
                {ocupado === "desconectar" ? "Desconectando…" : "Desconectar"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="gw-num-opcion">
          <span className="gw-num-opcion-icono"><Instagram size={18} /></span>
          <div className="gw-num-opcion-texto">
            <h4>Instagram de tu negocio</h4>
            <p>Entrás con Facebook, elegís la Página vinculada a tu Instagram y sus mensajes directos llegan a la misma bandeja, con la foto de cada persona.</p>
          </div>
          {puedeCambiar ? (
            <button type="button" className="gw-num-btn gw-num-btn-principal" onClick={conectar} disabled={!!ocupado || estado?.disponible === false}>
              {ocupado === "conectar" ? "Conectando…" : "Conectar con Facebook"}
            </button>
          ) : (
            <p className="wv-canales-sub">Solo la persona dueña de la cuenta puede conectarlo.</p>
          )}
        </div>
      )}

      {paginas && (
        <fieldset className="wv-canales-paginas">
          <legend>¿Qué Página querés conectar?</legend>
          {paginas.map((p) => (
            <button key={p.id} type="button" className="gw-num-btn" onClick={() => elegir(p.id)} disabled={!!ocupado}>
              {ocupado === `pagina-${p.id}` ? "Conectando…" : p.nombre}
              <span className="wv-canales-sub">{p.instagram ? "Con Instagram vinculado" : "Sin Instagram vinculado"}</span>
            </button>
          ))}
        </fieldset>
      )}

      {pagina && !estado?.mensajes_facebook && (
        <p className="wv-canales-nota">
          <MessageSquareOff size={16} aria-hidden="true" /> Los mensajes de Facebook (Messenger) todavía no están disponibles: Meta tiene que aprobar el permiso.
        </p>
      )}
      {aviso && <p className="wv-canales-nota" role="status">{aviso}</p>}
      {error && <p className="wv-canales-error" role="alert"><AlertCircle size={16} aria-hidden="true" /> {error}</p>}
    </div>
  );
}
