import { useCallback, useEffect, useState } from 'react';

/**
 * Ventana de filas de alto fijo: solo se montan las visibles más un margen.
 * Suficiente para la lista de conversaciones (todas las filas miden lo mismo)
 * sin sumar una dependencia.
 */
export function useVirtualList({ total, altoFila, margen = 8, contenedor }) {
  const [ventana, setVentana] = useState({ inicio: 0, fin: Math.min(total, 30) });
  const recalcular = useCallback(() => {
    const el = contenedor.current;
    if (!el) return;
    const inicio = Math.max(0, Math.floor(el.scrollTop / altoFila) - margen);
    const fin = Math.min(total, Math.ceil((el.scrollTop + el.clientHeight) / altoFila) + margen);
    setVentana((v) => (v.inicio === inicio && v.fin === fin ? v : { inicio, fin }));
  }, [altoFila, margen, total, contenedor]);
  useEffect(() => {
    recalcular();
    const el = contenedor.current;
    if (!el) return undefined;
    el.addEventListener('scroll', recalcular, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recalcular) : null;
    ro?.observe(el);
    return () => { el.removeEventListener('scroll', recalcular); ro?.disconnect(); };
  }, [recalcular, contenedor]);
  return { ...ventana, altoTotal: total * altoFila, desplazamiento: ventana.inicio * altoFila };
}
