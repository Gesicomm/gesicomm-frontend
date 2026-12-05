import { useCallback, useEffect, useRef, useState } from 'react';
import { whatsappVentasService, errorDe, esCancelacion } from '../services/whatsappVentas.service';
import { crearCacheMensajes } from '../store/mensajes';
import { idAleatorio } from '../utils/ids';

const cacheCompartida = crearCacheMensajes();

/**
 * Historial del chat abierto: últimos 50 mensajes, anteriores por cursor,
 * caché LRU entre chats, mensajes en tiempo real sin recargar y envío
 * optimista reconciliado por `solicitud` (la misma que hace idempotente el
 * envío en el backend, así un reintento nunca duplica el mensaje).
 */
export function useMessages(contacto, { servicio = whatsappVentasService, cache = cacheCompartida, recarga = 0 } = {}) {
  const [chat, setChat] = useState(() => (contacto ? cache.obtener(contacto) : null));
  const [cargando, setCargando] = useState(false);
  const [cargandoAnteriores, setCargandoAnteriores] = useState(false);
  const [error, setError] = useState('');
  const [conversacion, setConversacion] = useState(null);
  const actual = useRef(contacto);
  actual.current = contacto;

  useEffect(() => {
    if (!contacto) { setChat(null); return undefined; }
    const enCache = cache.obtener(contacto);
    setChat(enCache); setError(''); setConversacion(null);
    const ctrl = new AbortController();
    // Con caché se muestra al instante; igual se trae la primera página una vez
    // (no se sondea) por si el chat estuvo fuera de la caché o hubo un hueco.
    setCargando(!enCache);
    servicio.mensajes({ contacto }, { signal: ctrl.signal })
      .then((r) => {
        if (actual.current !== contacto) return;
        setChat(cache.pagina(contacto, { items: r.items, cursorAnterior: r.paginacion.cursor_anterior, hayMas: r.paginacion.hay_mas }));
        setConversacion(r.conversacion);
      })
      .catch((e) => { if (!esCancelacion(e) && actual.current === contacto) setError(errorDe(e)); })
      .finally(() => { if (actual.current === contacto) setCargando(false); });
    return () => ctrl.abort();
  }, [contacto, servicio, cache, recarga]);

  const cargarAnteriores = useCallback(async () => {
    const c = actual.current;
    const vigente = c && cache.obtener(c);
    if (!vigente?.hayMas || !vigente.cursorAnterior || cargandoAnteriores) return;
    setCargandoAnteriores(true);
    try {
      const r = await servicio.mensajes({ contacto: c, paginacion: { cursor: vigente.cursorAnterior } });
      if (actual.current === c) setChat(cache.pagina(c, { items: r.items, cursorAnterior: r.paginacion.cursor_anterior, hayMas: r.paginacion.hay_mas, anteriores: true }));
    } catch (e) {
      if (actual.current === c) setError(errorDe(e));
    } finally { setCargandoAnteriores(false); }
  }, [servicio, cache, cargandoAnteriores]);

  /** Aplica un mensaje de un evento. Devuelve true si era del chat abierto. */
  const aplicarMensaje = useCallback((mensaje) => {
    const actualizado = cache.aplicar(mensaje.contacto, mensaje);
    if (mensaje.contacto === actual.current && actualizado) { setChat(actualizado); return true; }
    return false;
  }, [cache]);

  const enviar = useCallback(async (cuerpo, { solicitud = idAleatorio(), texto } = {}) => {
    const c = actual.current;
    if (!c) return;
    const optimista = { id: `tmp-${solicitud}`, solicitud, contacto: c, direccion: 'saliente', tipo: 'text', texto: texto ?? cuerpo.texto ?? '', estado: 'enviando', fecha: new Date().toISOString(), origen: 'gesicom', reintento: { cuerpo, texto } };
    if (!cache.obtener(c)?.mensajes.some((m) => m.solicitud === solicitud)) setChat(cache.agregarOptimista(c, optimista));
    else setChat(cache.aplicar(c, { ...optimista, estado: 'enviando' }));
    try {
      await servicio.enviar({ ...cuerpo, para: c, solicitud });
      // La confirmación (y su id real) llega por el evento message.sent.
    } catch (e) {
      const status = e?.response?.status;
      // 409 con la misma solicitud: el primer intento ya quedó registrado.
      const yaRegistrado = status === 409 && /ya se registró/i.test(errorDe(e));
      setChat(cache.aplicar(c, { ...optimista, estado: yaRegistrado ? 'aceptado' : 'fallido_local', error: yaRegistrado ? null : errorDe(e) }));
      if (!yaRegistrado) throw e;
    }
  }, [servicio, cache]);

  /**
   * Archivo: burbuja optimista con vista previa local y progreso de subida.
   * La confirmación llega por el evento message.sent (reconciliada por `solicitud`).
   */
  const enviarArchivo = useCallback(async ({ archivo, tipo, texto }, { solicitud = idAleatorio(), local } = {}) => {
    const c = actual.current;
    if (!c) return;
    const previa = local || URL.createObjectURL(archivo);
    const base = {
      id: `tmp-${solicitud}`, solicitud, contacto: c, direccion: 'saliente', tipo, texto: tipo === 'audio' ? '' : (texto || ''),
      fecha: new Date().toISOString(), origen: 'gesicom', media: { mime: archivo.type, nombre: archivo.name, local: previa, tamano: archivo.size },
      reintento: { archivo, tipo, texto, local: previa },
    };
    const poner = (extra) => setChat(cache.aplicar(c, { ...base, ...extra }) || cache.agregarOptimista(c, { ...base, ...extra }));
    if (!cache.obtener(c)?.mensajes.some((m) => m.solicitud === solicitud)) setChat(cache.agregarOptimista(c, { ...base, estado: 'enviando', progreso: 0 }));
    else poner({ estado: 'enviando', progreso: 0, error: null });
    try {
      await servicio.enviarArchivo({ archivo, nombre: archivo.name, para: c, solicitud, texto }, {
        alProgreso: (progreso) => { if (actual.current === c) setChat(cache.aplicar(c, { id: base.id, solicitud, progreso, estado: 'enviando' })); },
      });
    } catch (e) {
      const yaRegistrado = e?.response?.status === 409 && /ya se registró/i.test(errorDe(e));
      poner({ estado: yaRegistrado ? 'aceptado' : 'fallido_local', error: yaRegistrado ? null : errorDe(e), progreso: null });
      if (!yaRegistrado) throw e;
    }
  }, [servicio, cache]);

  /** Reintento seguro: misma solicitud, el backend descarta el duplicado. */
  const reintentar = useCallback((mensaje) => (mensaje.reintento?.archivo
    ? enviarArchivo(mensaje.reintento, { solicitud: mensaje.solicitud, local: mensaje.reintento.local })
    : enviar(mensaje.reintento.cuerpo, { solicitud: mensaje.solicitud, texto: mensaje.reintento.texto })).catch(() => {}), [enviar, enviarArchivo]);

  return { mensajes: chat?.mensajes || [], hayAnteriores: !!chat?.hayMas, cargando, cargandoAnteriores, error, conversacion, cargarAnteriores, aplicarMensaje, enviar, enviarArchivo, reintentar };
}

export { cacheCompartida };
