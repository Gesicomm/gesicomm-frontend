import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Planes from './Planes';

/**
 * La venta de planes se hace solo por Hotmart, en el flujo estático de
 * gesicomm.com/solicitar-prueba (ver registro/README.md). Las rutas viejas del
 * checkout propio (/planes, /checkout/plan/:codigo, /checkout/public/:codigo)
 * llevaban a KunfuPay, que corría en sandbox y activaba suscripciones sin
 * cobro real, así que ahora redirigen ahí. Los enlaces de afiliado y los
 * accesos internos a /planes siguen funcionando.
 */
export const URL_CONTRATACION_HOTMART = 'https://gesicomm.com/solicitar-prueba';

// Planes que entiende el flujo de Hotmart (?plan=); cualquier otro va sin plan.
const PLANES_HOTMART = ['founder', 'starter', 'scaler', 'builder'];

export function destinoHotmart(search = '') {
  const plan = new URLSearchParams(search).get('plan');
  const url = new URL(URL_CONTRATACION_HOTMART);
  if (PLANES_HOTMART.includes(plan)) url.searchParams.set('plan', plan);
  return url.toString();
}

export default function ContratarEnHotmart() {
  const { search } = useLocation();
  // El admin sigue pudiendo ver la vista previa del catálogo.
  const previewAdmin = new URLSearchParams(search).get('preview') === 'admin';

  useEffect(() => {
    if (!previewAdmin) window.location.replace(destinoHotmart(search));
  }, [previewAdmin, search]);

  if (previewAdmin) return <Planes />;
  return (
    <p role="status" style={{ padding: '2rem', textAlign: 'center' }}>
      Te llevamos a la contratación… <a href={destinoHotmart(search)}>Continuar</a>
    </p>
  );
}
