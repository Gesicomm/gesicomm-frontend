import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useSesion from '../../hooks/useSesion';
import useRutasPlan from '../../hooks/useRutasPlan';
import Planes from './Planes';

/**
 * La venta de planes se hace solo por Hotmart (ver registro/README.md). Las
 * rutas viejas del checkout propio (/planes, /checkout/plan/:codigo,
 * /checkout/public/:codigo) llevaban a KunfuPay, que corría en sandbox y
 * activaba suscripciones sin cobro real, así que ahora llevan a Hotmart:
 *
 * - Visitante sin sesión: al registro, gesicomm.com/solicitar-prueba.
 * - Cuenta logueada sin plan: directo al checkout de Hotmart con su correo.
 *   Usa el "acceso directo" de crear-cuenta.html: con los datos en
 *   sessionStorage y ?origen=portada se salta el formulario y abre el pago.
 *   Cuando Hotmart confirma, el webhook vincula la compra a la cuenta por
 *   correo y la página la manda al login.
 * - Cuenta con plan pago: no se la manda a pagar de nuevo.
 */
export const URL_CONTRATACION_HOTMART = 'https://gesicomm.com/solicitar-prueba';
export const URL_CHECKOUT_DIRECTO = 'https://gesicomm.com/crear-cuenta?origen=portada';
const CLAVE_ACCESO_DIRECTO = 'gesicom:prueba:portada';

// Planes que entiende el flujo de Hotmart (?plan=); cualquier otro va sin plan.
const PLANES_HOTMART = ['founder', 'starter', 'scaler', 'builder'];

export function destinoHotmart(search = '') {
  const plan = new URLSearchParams(search).get('plan');
  const url = new URL(URL_CONTRATACION_HOTMART);
  if (PLANES_HOTMART.includes(plan)) url.searchParams.set('plan', plan);
  return url.toString();
}

/** Destino para una cuenta logueada sin plan: el checkout directo, si hay datos. */
export function destinoCuentaSinPlan(usuario) {
  const correo = String(usuario?.email || '').trim().toLowerCase();
  const telefono = String(usuario?.telefono || '').trim();
  if (!correo || !telefono) return URL_CONTRATACION_HOTMART;
  try {
    sessionStorage.setItem(CLAVE_ACCESO_DIRECTO, JSON.stringify({ correo, telefono }));
  } catch {
    return URL_CONTRATACION_HOTMART;
  }
  // sessionStorage es por origen: en gesicomm.com o www.gesicomm.com se va a
  // la misma página relativa para que los datos lleguen.
  const mismoSitio = /^(www\.)?gesicomm\.com$/i.test(window.location.hostname);
  return mismoSitio ? '/crear-cuenta?origen=portada' : URL_CHECKOUT_DIRECTO;
}

export default function ContratarEnHotmart() {
  const { search } = useLocation();
  // El admin sigue pudiendo ver la vista previa del catálogo.
  const previewAdmin = new URLSearchParams(search).get('preview') === 'admin';
  const sesion = useSesion();
  const logueado = sesion.estado === 'autenticado' && !!sesion.usuario;
  const acceso = useRutasPlan(logueado ? sesion.usuario : null);
  const tienePlan = logueado && (acceso.rutas.fisico || acceso.rutas.personal);

  // null = todavía no se sabe adónde va.
  let destino = null;
  if (!previewAdmin && sesion.estado !== 'verificando') {
    if (!logueado) destino = destinoHotmart(search);
    else if (acceso.estado === 'error') destino = destinoHotmart(search);
    else if (acceso.estado === 'listo' && !tienePlan) destino = 'cuenta-sin-plan';
  }

  useEffect(() => {
    if (!destino) return;
    window.location.replace(destino === 'cuenta-sin-plan' ? destinoCuentaSinPlan(sesion.usuario) : destino);
  }, [destino, sesion.usuario]);

  if (previewAdmin) return <Planes />;
  if (tienePlan && acceso.estado === 'listo') {
    return (
      <p role="status" style={{ padding: '2rem', textAlign: 'center' }}>
        Tu plan ya está activo. <Link to="/seleccionar-modulo">Ir a mis espacios</Link>
      </p>
    );
  }
  return (
    <p role="status" style={{ padding: '2rem', textAlign: 'center' }}>
      Te llevamos al pago en Hotmart…
    </p>
  );
}
