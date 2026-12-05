import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Smartphone, Server } from "lucide-react";
import { abrirEmbeddedSignup } from "../../lib/whatsappEmbeddedSignup";

const mensajeDe = (e, porDefecto) => e?.response?.data?.error || e?.message || porDefecto;

/**
 * El número de WhatsApp Business por el que salen los flujos. Se conecta acá,
 * en Flujos de mensajes, con la ventana de Meta:
 *  - coexistencia: el número sigue en la app del teléfono;
 *  - número nuevo: queda solo para la API.
 */
export function ConexionWhatsapp({ servicio, onCambio, reconectar = false }) {
  const [estado, setEstado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [historialPendiente, setHistorialPendiente] = useState(false);
  const [cambiando, setCambiando] = useState(reconectar);
  // Solo si el número ya tenía verificación en dos pasos Meta exige su PIN.
  const [pidePin, setPidePin] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setEstado(await servicio.getWhatsapp());
    } catch (e) {
      setError(mensajeDe(e, "No se pudo consultar el número de WhatsApp."));
    } finally {
      setCargando(false);
    }
  }, [servicio]);

  useEffect(() => { cargar(); }, [cargar]);

  const conectar = async (modo) => {
    setError("");
    setAviso("");
    if (modo === "api" && pidePin && !/^\d{6}$/.test(pin)) {
      setError("Escribí el PIN de 6 números de la verificación en dos pasos.");
      return;
    }
    setOcupado(modo);
    try {
      const cfg = await servicio.prepararWhatsapp(modo);
      if (!cfg.listo) throw new Error(cfg.aviso || "La conexión con WhatsApp todavía no está lista en Gesicom.");
      const meta = await abrirEmbeddedSignup(cfg, modo);
      const r = await servicio.conectarWhatsapp({ modo, ...meta, ...(modo === "api" && pidePin ? { pin } : {}) });
      const avisos = [];
      if (r.recepcion && r.recepcion.activa === false) avisos.push(r.recepcion.aviso);
      if (r.historial?.estado === "error") {
        avisos.push(r.historial.aviso);
        setHistorialPendiente(true);
      }
      setAviso(avisos.filter(Boolean).join(" "));
      setPin("");
      setPidePin(false);
      setCambiando(false);
      await cargar();
      onCambio?.();
    } catch (e) {
      if (e?.response?.data?.codigo === "PIN_REQUERIDO") setPidePin(true);
      setError(mensajeDe(e, "No se pudo conectar el número."));
    } finally {
      setOcupado("");
    }
  };

  const desconectar = async () => {
    if (!window.confirm("¿Desconectar este número? Los mensajes de los flujos dejan de salir solos hasta que conectes otro.")) return;
    setError("");
    setAviso("");
    setOcupado("desconectar");
    try {
      await servicio.desconectarWhatsapp();
      await cargar();
      onCambio?.();
    } catch (e) {
      setError(mensajeDe(e, "No se pudo desconectar el número."));
    } finally {
      setOcupado("");
    }
  };

  const reintentarHistorial = async () => {
    setError("");
    setOcupado("historial");
    try {
      const r = await servicio.pedirHistorialWhatsapp();
      if (r.estado === "error") throw new Error(r.aviso);
      setHistorialPendiente(false);
      setAviso("Listo: Meta va a enviar el historial de tus chats en los próximos minutos.");
    } catch (e) {
      setError(mensajeDe(e, "No se pudo pedir el historial."));
    } finally {
      setOcupado("");
    }
  };

  if (cargando) {
    return <div className="gw-num" aria-busy="true"><Loader2 size={18} className="animate-spin" /></div>;
  }

  const conexion = estado?.conexion;
  const puedeCambiar = estado?.puede_cambiar !== false;
  const coexistencia = conexion?.coexistencia;
  // El número de prueba que Meta da al crear la app: solo escribe a los
  // destinatarios cargados a mano, no sirve para clientes.
  const esNumeroDePrueba = !!conexion && (/^test number$/i.test(conexion.nombre || "") || /^\+?1\s*555/.test(conexion.numero || ""));
  const verOpciones = !conexion || cambiando || esNumeroDePrueba;

  const opciones = (
    <div className="gw-num-opciones">
      <div className="gw-num-opcion">
        <span className="gw-num-opcion-icono"><Smartphone size={18} /></span>
        <div className="gw-num-opcion-texto">
          <h4>Coexistencia: mi número ya está en la app WhatsApp Business</h4>
          <p>Lo seguís usando en el teléfono como siempre y además los flujos salen solos. Se trae el historial de tus chats.</p>
        </div>
        <button type="button" className="gw-num-btn gw-num-btn-principal" onClick={() => conectar("coexistencia")} disabled={!!ocupado}>
          {ocupado === "coexistencia" ? "Conectando…" : "Conectar coexistencia"}
        </button>
      </div>

      <div className="gw-num-opcion">
        <span className="gw-num-opcion-icono"><Server size={18} /></span>
        <div className="gw-num-opcion-texto">
          <h4>WhatsApp Cloud API: número nuevo</h4>
          <p>Un número que no está en la app del teléfono (o que dejás de usar ahí). Los mensajes salen solo por Gesicom.</p>
          {pidePin && (
          <label className="gw-num-pin">
            <span>PIN de 6 números</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              disabled={!!ocupado}
            />
          </label>
          )}
        </div>
        <button type="button" className="gw-num-btn" onClick={() => conectar("api")} disabled={!!ocupado}>
          {ocupado === "api" ? "Conectando…" : "Conectar Cloud API"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="gw-num" aria-label="Número de WhatsApp">
      {conexion ? (
        <div className="gw-num-conectado">
          <div className="gw-num-datos">
            <span className="gw-auto-ok">
              <CheckCircle2 size={15} />
              Sale desde {[conexion.nombre, conexion.numero].filter(Boolean).join(" · ") || "tu número conectado"}
            </span>
            <span className="gw-auto-help">
              {coexistencia
                ? "Coexistencia: el número sigue funcionando en la app WhatsApp Business de tu teléfono."
                : "Número conectado por la API de WhatsApp."}
            </span>
            {coexistencia && coexistencia.activa === false && (
              <span className="gw-auto-warn">
                <AlertCircle size={15} />
                Meta cortó la coexistencia ({coexistencia.motivo || "sin detalle"}). Abrí la app WhatsApp Business en el teléfono y volvé a conectar el número.
              </span>
            )}
            {esNumeroDePrueba && (
              <span className="gw-auto-warn">
                <AlertCircle size={15} />
                Es el número de prueba de Meta: solo escribe a los destinatarios cargados a mano en Meta. Conectá tu número real abajo; reemplaza a este.
              </span>
            )}
          </div>
          {puedeCambiar && (
            <div className="gw-num-acciones">
              {historialPendiente && (
                <button type="button" className="gw-num-btn" onClick={reintentarHistorial} disabled={!!ocupado}>
                  {ocupado === "historial" ? "Pidiendo…" : "Reintentar historial"}
                </button>
              )}
              {!esNumeroDePrueba && (
                <button type="button" className="gw-num-btn" onClick={() => setCambiando((v) => !v)} disabled={!!ocupado} aria-expanded={cambiando}>
                  {cambiando ? "Cancelar" : "Cambiar número"}
                </button>
              )}
              <button type="button" className="gw-num-btn gw-num-btn-quieto" onClick={desconectar} disabled={!!ocupado}>
                {ocupado === "desconectar" ? "Desconectando…" : "Desconectar"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          <p className="gw-auto-warn">
            <AlertCircle size={15} />
            {estado?.disponible === false ? 'Para conectar tu número, primero hay que completar la integración de WhatsApp de Gesicom.' : 'Todavía no conectaste un número. Elegí cómo conectarlo:'}
          </p>
          {estado?.disponible === false ? (
            <div className="gw-num-pendiente">
              <p className="gw-auto-help">La administración de Gesicom debe completar lo siguiente para habilitar la conexión:</p>
              {estado.configuracion_pendiente?.length > 0 && <ul>{estado.configuracion_pendiente.map(pendiente => <li key={pendiente}>{pendiente}</li>)}</ul>}
              <button type="button" className="gw-num-btn" onClick={cargar}>Volver a comprobar</button>
            </div>
          ) : !puedeCambiar ? (
            <p className="gw-auto-help">Solo la persona dueña de la cuenta puede conectar el número.</p>
          ) : (
            opciones
          )}
        </>
      )}
      {conexion && verOpciones && puedeCambiar && estado?.disponible !== false && opciones}
      {aviso && <p className="gw-auto-warn" role="status"><AlertCircle size={15} /> {aviso}</p>}
      {error && <p className="gw-auto-error" role="alert"><AlertCircle size={15} /> {error}</p>}
    </div>
  );
}
