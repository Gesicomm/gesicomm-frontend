import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { ConexionWhatsapp } from "./ConexionWhatsapp";

const fechaHora = (valor) => (valor
  ? new Date(valor).toLocaleString("es-PY", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
  : "");

/**
 * Interruptor del envío automático de los flujos por el WhatsApp conectado.
 * El backend decide todo (qué toca, cuándo, texto o plantilla): acá solo se
 * prende o apaga y se muestra si el número está listo.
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
      .catch(() => { if (activo) setError("No se pudo cargar la configuración del envío automático."); });
    return () => { activo = false; };
  }, [servicio, onCambio, disponible]);

  // Al conectar o desconectar el número cambia si el envío puede salir.
  const recargar = useCallback(() => {
    servicio.getConfiguracion().then((c) => { setConfig(c); onCambio?.(c); }).catch(() => {});
  }, [servicio, onCambio]);

  const cambiar = async (prender) => {
    setGuardando(true);
    setError("");
    try {
      const c = await servicio.updateConfiguracion({ envio_automatico_whatsapp: prender });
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

  const prendido = !!config?.envio_automatico_whatsapp;
  const whatsapp = config?.whatsapp || {};
  // Bancos de prueba viejos sin los métodos de conexión: solo el estado.
  const conConexion = typeof servicio?.getWhatsapp === "function";

  return (
    <section className="gw-auto" data-on={prendido} aria-label="Envío automático por WhatsApp">
      <div className="gw-auto-head">
        <span className="gw-auto-icon"><Send size={18} /></span>
        <div className="gw-auto-titles">
          <h3>Envío automático por WhatsApp</h3>
          <p>
            {prendido
              ? "Los mensajes salen solos: el primero cuando el pedido entra a la etapa y los siguientes con la espera de cada fase."
              : "Prendelo y los mensajes de cada flujo salen solos, sin que nadie tenga que estar mandándolos."}
          </p>
        </div>
        <label className="gw-switch">
          <input
            type="checkbox"
            role="switch"
            checked={prendido}
            disabled={guardando || !config}
            onChange={(e) => cambiar(e.target.checked)}
            aria-label="Envío automático por WhatsApp"
          />
          <span className="gw-switch-track" aria-hidden="true"><span className="gw-switch-thumb" /></span>
          <span className="gw-switch-text">{guardando ? "Guardando…" : prendido ? "Prendido" : "Apagado"}</span>
        </label>
      </div>

      {conConexion && <ConexionWhatsapp servicio={servicio} onCambio={recargar} />}

      <div className="gw-auto-estado">
        {conConexion ? null : whatsapp.conectado ? (
          <span className="gw-auto-ok">
            <CheckCircle2 size={15} />
            Sale desde {[whatsapp.nombre, whatsapp.numero].filter(Boolean).join(" · ") || "tu número conectado"}
          </span>
        ) : (
          <span className="gw-auto-warn">
            <AlertCircle size={15} />
            Tu número de WhatsApp Business no está conectado.
          </span>
        )}
        {prendido && config?.envio_automatico_desde && (
          <span className="gw-auto-help">Toma los pedidos que llegaron desde el {fechaHora(config.envio_automatico_desde)}.</span>
        )}
      </div>

      <ul className="gw-auto-reglas">
        <li>Si el cliente escribió en las últimas 24 horas, el mensaje sale tal cual lo escribiste.</li>
        <li>Pasadas las 24 horas, WhatsApp solo acepta plantillas aprobadas: Gesicom manda cada fase a revisión de Meta y muestra su estado al editar el flujo.</li>
        <li>Si el cliente responde, los mensajes automáticos de ese pedido se pausan y te avisamos para que sigas la conversación.</li>
      </ul>

      {config && config.envio_automatico_disponible === false && (
        <p className="gw-auto-warn" role="note">
          <AlertCircle size={15} />
          En este entorno el envío está desactivado: la opción se guarda pero no sale ningún mensaje.
        </p>
      )}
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
