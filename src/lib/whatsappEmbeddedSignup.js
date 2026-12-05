/**
 * Ventana de Meta para conectar un número de WhatsApp Business (Embedded Signup).
 *
 * Dos modos:
 *  - "coexistencia": el número sigue en la app WhatsApp Business del teléfono
 *    y además envía por la API.
 *  - "api": número nuevo, solo por la API.
 *
 * Meta entrega dos cosas por caminos distintos: el `code` (en la respuesta de
 * FB.login, vence en segundos) y qué cuenta y número se eligieron (un
 * postMessage WA_EMBEDDED_SIGNUP). Se espera a tener las dos.
 */

const SDK_URL = "https://connect.facebook.net/en_US/sdk.js";
let cargaSdk = null;

function cargarSdk({ app_id: appId, version }) {
  if (window.FB) {
    window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
    return Promise.resolve(window.FB);
  }
  if (!cargaSdk) {
    cargaSdk = new Promise((listo, falla) => {
      window.fbAsyncInit = () => {
        window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
        listo(window.FB);
      };
      const script = document.createElement("script");
      script.src = SDK_URL;
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.onerror = () => {
        cargaSdk = null;
        falla(new Error("No se pudo abrir la conexión con Meta. Revisá que ningún bloqueador de anuncios la esté frenando y volvé a intentar."));
      };
      document.body.appendChild(script);
    });
  }
  return cargaSdk;
}

const EVENTO_FIN = {
  coexistencia: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
  api: "FINISH",
};

/** Abre la ventana de Meta y resuelve { code, waba_id, phone_number_id }. */
export async function abrirEmbeddedSignup(cfg, modo) {
  const FB = await cargarSdk(cfg);
  return new Promise((listo, falla) => {
    let code = null;
    let sesion = null;
    let espera = null;

    const fin = (fn, valor) => {
      window.removeEventListener("message", alMensaje);
      clearTimeout(espera);
      fn(valor);
    };
    const seguir = () => {
      if (code && sesion) fin(listo, { code, waba_id: sesion.waba_id, phone_number_id: sesion.phone_number_id });
    };

    function alMensaje(ev) {
      let host = "";
      try { host = new URL(ev.origin).hostname; } catch { return; }
      if (host !== "facebook.com" && !host.endsWith(".facebook.com")) return;
      let d;
      try { d = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data; } catch { return; }
      if (d?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (d.event === EVENTO_FIN[modo]) {
        sesion = d.data || {};
        if (!sesion.phone_number_id) return fin(falla, new Error("Meta no informó qué número elegiste. Volvé a intentar y elegí un número."));
        seguir();
      } else if (d.event === "CANCEL") {
        fin(falla, new Error("Cerraste la ventana de Meta antes de terminar."));
      } else if (d.event === "ERROR") {
        fin(falla, new Error(`Meta informó un error: ${d.data?.error_message || "sin detalle"}.`));
      } else if (String(d.event).startsWith("FINISH")) {
        fin(falla, new Error(modo === "coexistencia"
          ? "Meta no hizo la conexión junto con la app del teléfono. Si querés usar un número nuevo, elegí «WhatsApp Cloud API: número nuevo»."
          : "Meta terminó sin un número listo para enviar. Volvé a intentar y agregá o elegí un número."));
      }
    }

    window.addEventListener("message", alMensaje);
    FB.login((r) => {
      code = r?.authResponse?.code || null;
      if (!code) return fin(falla, new Error("No se completó la autorización en Meta."));
      espera = setTimeout(() => fin(falla, new Error("Meta no confirmó qué número se conectó. Volvé a intentar.")), 20000);
      seguir();
    }, {
      config_id: cfg.config_id,
      response_type: "code",
      override_default_response_type: true,
      extras: modo === "coexistencia"
        ? { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" }
        : { setup: {}, sessionInfoVersion: "3" },
    });
  });
}

/**
 * Inicio de sesión de Facebook para elegir la Página (y su Instagram vinculado)
 * de Venta por WhatsApp. Resuelve el `code`; el backend lo canjea y guarda el
 * token: el navegador nunca lo ve.
 */
export async function abrirLoginPaginas(cfg) {
  const FB = await cargarSdk(cfg);
  return new Promise((listo, falla) => {
    FB.login((r) => {
      const code = r?.authResponse?.code || null;
      if (code) listo({ code });
      else falla(new Error("No se completó la autorización en Meta."));
    }, {
      scope: cfg.scope,
      response_type: "code",
      override_default_response_type: true,
      auth_type: "rerequest",
      return_scopes: true,
    });
  });
}
