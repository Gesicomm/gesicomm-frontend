import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { whatsappVentasService, errorDe, esCancelacion } from '../services/whatsappVentas.service';
import { reducir, estadoInicial } from '../store/conversaciones';
import { useDebouncedValue } from './useDebouncedValue';

const FILTROS_VACIOS = { busqueda: '', etiquetas: [], estados_comerciales: [], no_leidos: false };
export const hayFiltros = (f) => Boolean(f.busqueda.trim() || f.etiquetas.length || f.estados_comerciales.length || f.no_leidos);

/**
 * Lista de conversaciones: búsqueda y filtros en el backend (debounce 300 ms),
 * paginación por cursor, cancelación de la solicitud anterior y descarte de
 * respuestas viejas. Las actualizaciones en tiempo real llegan por `aplicarEvento`.
 */
export function useConversations({ servicio = whatsappVentasService, alBase } = {}) {
  const [estado, dispatch] = useReducer(reducir, estadoInicial);
  const [filtros, setFiltros] = useReducer((f, cambio) => ({ ...f, ...cambio }), FILTROS_VACIOS);
  const busqueda = useDebouncedValue(filtros.busqueda, 300);
  const efectivos = useMemo(() => ({ ...filtros, busqueda }), [filtros, busqueda]);
  const controlador = useRef(null);
  const generacion = useRef(0);
  const cargandoMas = useRef(false);

  const cargar = useCallback(async (f) => {
    controlador.current?.abort();
    const ctrl = new AbortController();
    controlador.current = ctrl;
    const mia = ++generacion.current;
    dispatch({ tipo: 'cargar_inicio' });
    try {
      const r = await servicio.buscarConversaciones({ filtros: f }, { signal: ctrl.signal });
      if (mia !== generacion.current) return;
      if (r.ultimo_evento) alBase?.(r.ultimo_evento);
      dispatch({ tipo: 'pagina', primera: true, items: r.items, cursor: r.paginacion.cursor_siguiente, hayMas: r.paginacion.hay_mas, aviso: r.aviso || null });
    } catch (e) {
      if (!esCancelacion(e) && mia === generacion.current) dispatch({ tipo: 'error', error: errorDe(e) });
    }
  }, [servicio, alBase]);

  // Cambiar filtros reinicia el cursor.
  useEffect(() => { cargar(efectivos); return () => controlador.current?.abort(); }, [cargar, efectivos]);

  const cargarMas = useCallback(async () => {
    if (!estado.hayMas || !estado.cursor || cargandoMas.current || estado.cargando) return;
    cargandoMas.current = true;
    const mia = generacion.current;
    dispatch({ tipo: 'cargar_mas_inicio' });
    try {
      const r = await servicio.buscarConversaciones({ filtros: efectivos, paginacion: { cursor: estado.cursor } }, { signal: controlador.current?.signal });
      if (mia === generacion.current) dispatch({ tipo: 'pagina', items: r.items, cursor: r.paginacion.cursor_siguiente, hayMas: r.paginacion.hay_mas });
    } catch (e) {
      if (!esCancelacion(e) && mia === generacion.current) dispatch({ tipo: 'error', error: errorDe(e) });
    } finally { cargandoMas.current = false; }
  }, [estado.hayMas, estado.cursor, estado.cargando, servicio, efectivos]);

  const conFiltros = hayFiltros(efectivos);
  const aplicarConversacion = useCallback((conversacion) => dispatch({ tipo: 'conversacion', conversacion, conFiltros }), [conFiltros]);
  const recargar = useCallback(() => cargar(efectivos), [cargar, efectivos]);
  const lista = useMemo(() => estado.ids.map((id) => estado.items[id]), [estado.ids, estado.items]);

  return { estado, lista, filtros, setFiltros, cargarMas, recargar, aplicarConversacion, conFiltros, filtrosEfectivos: efectivos, limpiarFiltros: () => setFiltros(FILTROS_VACIOS) };
}
