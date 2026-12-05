import { useEffect, useState } from 'react';
import { whatsappVentasService, errorDe, esCancelacion } from '../services/whatsappVentas.service';

/**
 * Pedidos y flujos enviados de UN contacto (el panel y los indicadores del
 * chat comparten esta lectura). `clave` cambia cuando llega un evento de
 * pedido o de flujo de ese contacto: se vuelve a pedir solo ese resumen.
 */
export function useContactSummary(contacto, clave, servicio = whatsappVentasService) {
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { setResumen(null); setError(''); }, [contacto]);
  useEffect(() => {
    if (!contacto) return undefined;
    const ctrl = new AbortController();
    servicio.contactoResumen(contacto, { signal: ctrl.signal })
      .then((r) => { setResumen(r); setError(''); })
      .catch((e) => { if (!esCancelacion(e)) setError(errorDe(e)); });
    return () => ctrl.abort();
  }, [contacto, clave, servicio]);
  return { resumen, error };
}
