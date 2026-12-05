import { useCallback, useMemo, useState } from 'react';
import { whatsappVentasService, errorDe } from '../services/whatsappVentas.service';
import { idAleatorio } from '../utils/ids';

/**
 * Selección y acciones masivas. Dos modos que el usuario distingue:
 *  - "conversaciones": ids marcados uno a uno (o la página visible);
 *  - "filtro": todos los resultados del filtro actual, resueltos en el
 *    backend (el navegador no carga miles de registros).
 * El envío es UNA solicitud que crea la difusión; el progreso llega por tiempo real.
 */
export function useBulkActions({ filtros, servicio = whatsappVentasService } = {}) {
  const [seleccion, setSeleccion] = useState(() => new Set());
  const [todosLosResultados, setTodosLosResultados] = useState(false);
  const [difusiones, setDifusiones] = useState({});
  const [error, setError] = useState('');

  const alternar = useCallback((id) => {
    setTodosLosResultados(false);
    setSeleccion((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }, []);
  const seleccionarPagina = useCallback((ids) => { setTodosLosResultados(false); setSeleccion(new Set(ids)); }, []);
  const seleccionarTodo = useCallback(() => { setSeleccion(new Set()); setTodosLosResultados(true); }, []);
  const limpiar = useCallback(() => { setSeleccion(new Set()); setTodosLosResultados(false); }, []);

  const seleccionApi = useMemo(() => (todosLosResultados
    ? { tipo: 'filtro', filtros: { busqueda: filtros.busqueda, etiquetas: filtros.etiquetas, estados_comerciales: filtros.estados_comerciales, no_leidos: filtros.no_leidos } }
    : { tipo: 'conversaciones', ids: [...seleccion] }), [todosLosResultados, seleccion, filtros]);

  const activa = todosLosResultados || seleccion.size > 0;

  const crearDifusion = useCallback(async ({ tipo, faseIds, plantillaId }) => {
    setError('');
    try {
      const r = await servicio.crearDifusion({
        clave: idAleatorio(16), tipo, seleccion: seleccionApi,
        ...(tipo === 'flujos' ? { fase_ids: faseIds } : { plantilla_id: plantillaId }),
      });
      setDifusiones((d) => ({ ...d, [r.difusion.id]: r.difusion }));
      limpiar();
      return r.difusion;
    } catch (e) { setError(errorDe(e)); throw e; }
  }, [servicio, seleccionApi, limpiar]);

  const etiquetar = useCallback(async ({ agregar = [], quitar = [] }) => {
    setError('');
    try { const r = await servicio.etiquetasMasivas({ seleccion: seleccionApi, agregar, quitar }); limpiar(); return r; } catch (e) { setError(errorDe(e)); throw e; }
  }, [servicio, seleccionApi, limpiar]);

  const cancelar = useCallback(async (id) => {
    try { const r = await servicio.cancelarDifusion(id); setDifusiones((d) => ({ ...d, [id]: r.difusion })); } catch (e) { setError(errorDe(e)); }
  }, [servicio]);

  /** Progreso que llega por el evento bulk.progress. */
  const aplicarProgreso = useCallback((difusion) => setDifusiones((d) => ({ ...d, [difusion.id]: difusion })), []);

  /** Historial inicial (GET /difusiones); lo que llegó por tiempo real mientras tanto no se pisa. */
  const cargarLista = useCallback((items) => setDifusiones((d) => {
    const n = { ...d };
    for (const x of items) if (!n[x.id]) n[x.id] = x;
    return n;
  }), []);

  return { seleccion, todosLosResultados, activa, alternar, seleccionarPagina, seleccionarTodo, limpiar, crearDifusion, etiquetar, cancelar, difusiones, aplicarProgreso, cargarLista, error };
}
