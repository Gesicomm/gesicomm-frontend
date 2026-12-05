import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Mayor i con offsets[i] <= y (búsqueda binaria), acotado a [0, n-1]. */
export function buscarFila(offsets, y) {
  const n = offsets.length - 1;
  if (n <= 0) return 0;
  let lo = 0; let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] <= y) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/**
 * Virtualización con alturas variables: solo se montan las filas que se ven
 * (más un margen). Cada fila se mide con un ResizeObserver compartido; las que
 * nunca se vieron usan una estimación. `offsets[i]` es dónde empieza la fila i.
 * El que la usa decide el anclaje del scroll (quedarse al final, conservar la
 * fila visible al anteponer o cuando cambia una altura de arriba).
 */
export function useVirtualMessages({ filas, clave, estimar, scrollRef, overscan = 600, altoPorDefecto = 800, desdeElFinal = false }) {
  const alturas = useRef(new Map());
  const [version, setVersion] = useState(0);
  const [vista, setVista] = useState({ top: 0, alto: 0 });
  const observador = useRef(null);
  const observados = useRef(new Set());

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver((entradas) => {
      let cambio = false;
      for (const e of entradas) {
        const k = e.target.dataset.fila;
        const h = e.borderBoxSize?.[0]?.blockSize ?? e.target.getBoundingClientRect().height;
        if (k && h > 0 && Math.abs((alturas.current.get(k) ?? -1) - h) > 0.5) { alturas.current.set(k, h); cambio = true; }
      }
      if (cambio) setVersion((v) => v + 1);
    });
    observador.current = ro;
    observados.current.forEach((el) => ro.observe(el));
    return () => { ro.disconnect(); observador.current = null; };
  }, []);

  /** ref de cada fila (estable): `<div data-fila={clave} ref={medir}>`. */
  const medir = useCallback((el) => {
    if (!el || observados.current.has(el)) return;
    // Limpieza de filas que se desmontaron.
    for (const x of observados.current) if (!x.isConnected) { observador.current?.unobserve(x); observados.current.delete(x); }
    observados.current.add(el);
    if (observador.current) observador.current.observe(el);
    else {
      const h = el.getBoundingClientRect().height;
      if (h > 0) alturas.current.set(el.dataset.fila, h);
    }
  }, []);

  const offsets = useMemo(() => {
    const o = new Array(filas.length + 1);
    o[0] = 0;
    for (let i = 0; i < filas.length; i += 1) o[i + 1] = o[i] + (alturas.current.get(clave(filas[i])) ?? estimar(filas[i]));
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, version]);
  const indice = useMemo(() => new Map(filas.map((f, i) => [clave(f), i])), [filas, clave]);

  const total = offsets[filas.length] || 0;
  const alto = vista.alto || scrollRef.current?.clientHeight || altoPorDefecto;
  // Al final de la lista se calcula desde abajo (sirve antes de que haya scroll real).
  const top = desdeElFinal ? Math.max(0, total - alto) : vista.top;
  const inicio = filas.length ? buscarFila(offsets, Math.max(0, top - overscan)) : 0;
  const fin = filas.length ? Math.min(filas.length, buscarFila(offsets, top + alto + overscan) + 1) : 0;

  const alDesplazar = useCallback(() => {
    const el = scrollRef.current;
    if (el) setVista((v) => (v.top === el.scrollTop && v.alto === el.clientHeight ? v : { top: el.scrollTop, alto: el.clientHeight }));
  }, [scrollRef]);

  return { offsets, indice, total, inicio, fin, arriba: offsets[inicio] || 0, abajo: total - (offsets[fin] || 0), medir, alDesplazar, version };
}
