import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, Hand, Loader2, Zap } from "lucide-react";
import { ConexionWhatsapp } from "./ConexionWhatsapp";

const fechaHora = (valor) => (valor
  ? new Date(valor).toLocaleString("es-PY", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
  : "");

/**
 * Cómo salen los mensajes de los flujos, en dos pasos:
 *  1. el número de WhatsApp por el que salen;
 *  2. el modo: manual (la persona los manda desde el Tablero) o automático
 *     (salen solos por el número conectado, con la espera de cada fase).
 * Cada cuenta elige su modo. El backend decide qué toca y cuándo.
 */
export function EnvioAutomaticoWhatsapp({ servicio, onCambio }) {
  const [config, setConfig] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  // Un servicio sin configuración (bancos de prueba viejos) no muestra el panel.
  const disponible = typeof servicio?.getConfiguracion === "function";

  useEffect(() => {
    if (!disponible) return undefined;
    let activo = true;
    servicio.getConfiguracion()
      .then((c) => { if (activo) { setConfig(c); onCambio?.(c); } })
      .catch(() => { if (activo) setError("No se pudo cargar cómo se envían los mensajes."); });
    return () => { activo = false; };
  }, [servicio, onCambio, disponible]);

  // Al conectar o desconectar el número cambia si el modo automático se puede usar.
  const recargar = useCallback(() => {
    servicio.getConfiguracion().then((c) => { setConfig(c); onCambio?.(c); }).catch(() => {});
  }, [servicio, onCambio]);

  const elegir = async (automatico) => {
    if (automatico === !!config?.envio_automatico_whatsapp) return;
    setGuardando(true);
    setError("");
    try {
      const c = await servicio.updateConfiguracion({ envio_automatico_whatsapp: automatico });
      setConfig(c);
      onCambio?.(c);
    } catch (e) {
      setError(e?.response?.data?.error || "No se pudo guardar el cambio.");
    } finally {
      setGuardando(false);
    }
  };

  if (!disponible) return null;

  if (!config && !error) {
    return (
      <div className="gw-auto" aria-busy="true">
        <Loader2 size={18} className="animate-spin" />
      </div>
    );
  }

  const automatico = !!config?.envio_automatico_whatsapp;
  const conectado = !!config?.whatsapp?.conectado;
  const conConexion = typeof servicio?.getWhatsapp === "function";
  const frenado = config?.envio_automatico_disponible === false;

  return (
    <section className="gw-auto" data-on={automatico} aria-labelledby="gw-auto-titulo">
      <div className="gw-auto-titles">
        <h3 id="gw-auto-titulo">Cómo se envían los mensajes</h3>
        <p>Elegí si los mensajes de los flujos los mandás vos o salen solos por tu número de WhatsApp.</p>
      </div>

      <div className="gw-auto-paso">
        <h4 className="gw-auto-paso-titulo"><span className="gw-auto-num">1</span> Tu número de WhatsApp</h4>
        {conConexion ? (
          <ConexionWhatsapp servicio={servicio} onCambio={recargar} />
        ) : (
          <p className={conectado ? "gw-auto-ok" : "gw-auto-warn"}>
            {conectado
              ? `Conectado: ${[config.whatsapp.nombre, config.whatsapp.numero].filter(Boolean).join(" · ")}`
              : "Tu número de WhatsApp Business no está conectado."}
          </p>
        )}
      </div>

      <div className="gw-auto-paso">
        <h4 className="gw-auto-paso-titulo" id="gw-auto-modo"><span className="gw-auto-num">2</span> Modo de envío</h4>
        <div className="gw-modos" role="radiogroup" aria-labelledby="gw-auto-modo">
          <label className="gw-modo" data-activo={!automatico}>
            <input
              type="radio"
              name="gw-modo-envio"
              checked={!automatico}
              disabled={guardando || !config}
              onChange={() => elegir(false)}
            />
            <span className="gw-modo-icono"><Hand size={18} /></span>
            <span className="gw-modo-texto">
              <strong>Manual</strong>
              <span>Vos los mandás desde el Tablero: con un toque se abre WhatsApp con el mensaje listo.</span>
            </span>
          </label>
          <label className="gw-modo" data-activo={automatico} data-bloqueado={!conectado && !automatico}>
            <input
              type="radio"
              name="gw-modo-envio"
              checked={automatico}
              disabled={guardando || !config || (!conectado && !automatico)}
              onChange={() => elegir(true)}
            />
            <span className="gw-modo-icono"><Zap size={18} /></span>
            <span className="gw-modo-texto">
              <strong>Automático</strong>
              <span>
                {conectado || automatico
                  ? "Salen solos por tu número: el primero cuando el pedido entra a la etapa y los siguientes con la espera de cada fase."
                  : "Conectá tu número en el paso 1 para poder elegirlo."}
              </span>
            </span>
          </label>
        </div>
        {guardando && <p className="gw-auto-help" role="status">Guardando…</p>}
        {automatico && config?.envio_automatico_desde && (
          <p className="gw-auto-help">Se envían solos los pedidos que llegaron desde el {fechaHora(config.envio_automatico_desde)}</p>
        )}
        {automatico && !conectado && (
          <p className="gw-auto-warn"><AlertCircle size={15} /> El modo automático está elegido pero no hay número conectado: no sale ningún mensaje.</p>
        )}
        {frenado && (
          <p className="gw-auto-warn" role="note"><AlertCircle size={15} /> El envío automático está frenado en este servidor: no sale ningún mensaje solo.</p>
        )}
      </div>

      <details className="gw-auto-ayuda">
        <summary><ChevronDown size={16} aria-hidden="true" /> ¿Cómo funciona el envío automático?</summary>
        <ul className="gw-auto-reglas">
          <li>Si el cliente te escribió en las últimas 24 horas, el mensaje sale tal cual lo escribiste.</li>
          <li>Pasadas las 24 horas, WhatsApp solo acepta plantillas aprobadas. Gesicom manda cada fase a revisión de Meta y te muestra su estado al editar el flujo.</li>
          <li>Si el cliente responde, los mensajes automáticos de ese pedido se pausan y te avisamos para que sigas vos la conversación.</li>
        </ul>
      </details>

      {error && <p className="gw-auto-error" role="alert"><AlertCircle size={15} /> {error}</p>}
    </section>
  );
}

const ESTADOS_PLANTILLA = {
  APPROVED: { tono: "ok", texto: "Aprobada por WhatsApp: puede salir aunque pasen más de 24 h." },
  PENDING: { tono: "espera", texto: "En revisión de WhatsApp. Mientras tanto sale solo dentro de las 24 h." },
  IN_APPEAL: { tono: "espera", texto: "En apelación en WhatsApp. Mientras tanto sale solo dentro de las 24 h." },
  NO_CREADA: { tono: "espera", texto: "Se manda a revisión de WhatsApp al guardar el flujo." },
  REJECTED: { tono: "mal", texto: "WhatsApp rechazó esta fase como plantilla: fuera de las 24 h no sale sola." },
  PAUSED: { tono: "mal", texto: "WhatsApp pausó esta plantilla: fuera de las 24 h no sale sola." },
  DISABLED: { tono: "mal", texto: "WhatsApp desactivó esta plantilla: fuera de las 24 h no sale sola." },
  NO_VALIDA: { tono: "mal", texto: "Así como está, no puede ser plantilla de WhatsApp." },
  ERROR: { tono: "mal", texto: "No se pudo consultar a WhatsApp." },
};

/** Una línea bajo el mensaje de la fase: si puede salir sola fuera de las 24 h. */
export function EstadoPlantillaFase({ estado, editada }) {
  if (!estado && !editada) return null;
  const info = editada ? ESTADOS_PLANTILLA.NO_CREADA : (ESTADOS_PLANTILLA[estado.estado] || { tono: "espera", texto: `Estado en WhatsApp: ${estado.estado}` });
  return (
    <p className="gw-plantilla" data-tono={info.tono}>
      {info.tono === "ok" ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
      <span>
        {info.texto}
        {!editada && estado?.motivo && <> {estado.motivo}</>}
      </span>
    </p>
  );
}
