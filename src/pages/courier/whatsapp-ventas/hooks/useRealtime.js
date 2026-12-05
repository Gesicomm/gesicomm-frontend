import { useEffect, useRef, useState } from 'react';
import { conexionWhatsapp } from '../realtime/conexion';

/**
 * Usa la conexión compartida mientras el componente está montado y entrega
 * cada evento a `alEvento` (la referencia más reciente, sin re-suscribir).
 * Devuelve el estado de la conexión para mostrarlo en la interfaz.
 */
export function useRealtime(alEvento, conexion = conexionWhatsapp) {
  const ref = useRef(alEvento);
  ref.current = alEvento;
  const [estado, setEstado] = useState(conexion.estado());
  useEffect(() => {
    const liberar = conexion.adquirir();
    const quitarOyente = conexion.escuchar((e) => ref.current?.(e));
    const quitarEstado = conexion.escucharEstado(setEstado);
    return () => { quitarOyente(); quitarEstado(); liberar(); };
  }, [conexion]);
  return estado;
}
