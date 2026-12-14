// Solo un identificador transitorio de consentimiento, nunca una URL ni una clave.
const clave = 'gesicom.teamai.solicitud';
const valido = /^[A-Za-z0-9_-]{43}$/;

export function prepararSolicitudTeamAI(ventana) {
  const { pathname, hash } = ventana.location;
  if (pathname !== '/team-ai' || !hash.startsWith('#autorizar=')) return;
  const solicitud = hash.slice('#autorizar='.length);
  ventana.history.replaceState(ventana.history.state, '', '/team-ai');
  try {
    ventana.sessionStorage.removeItem(clave);
    if (valido.test(solicitud)) ventana.sessionStorage.setItem(clave, solicitud);
  } catch {
    // Si el navegador bloquea este almacenamiento, no se inicia la solicitud.
  }
}

export function solicitudPendiente() {
  try {
    const id = window.sessionStorage.getItem(clave);
    return valido.test(id) ? id : null;
  } catch { return null; }
}

export function olvidarSolicitud() {
  try { window.sessionStorage.removeItem(clave); } catch { /* Almacenamiento bloqueado */ }
}

export function retomarTeamAI(navigate, usuario, origen) {
  if (!solicitudPendiente()) return false;
  if (usuario?.rol !== 'usuario' || origen === '/proveedor' || usuario.tipo_ingreso_inicial === 'proveedor') {
    olvidarSolicitud();
    return false;
  }
  if (usuario.tipo_ingreso_inicial == null) {
    navigate('/primer-ingreso', { replace: true, state: { destino: '/team-ai' } });
  } else {
    navigate('/team-ai', { replace: true });
  }
  return true;
}
