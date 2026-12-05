/**
 * Caché de mensajes por contacto (sin React), acotada:
 *  - hasta MAX_CHATS conversaciones en memoria (LRU);
 *  - mensajes deduplicados por id; el optimista se reconcilia por `solicitud`;
 *  - el estado de un mensaje solo avanza (un "entregado" tardío no pisa "leído").
 */
export const MAX_CHATS = 20;

const RANGO = { enviando: 0, fallido_local: 0, aceptado: 1, incierto: 1, enviado: 2, error: 3, entregado: 4, leido: 5, recibido: 5 };
const rango = (e) => RANGO[e] ?? 1;

const ordenar = (a, b) => (Date.parse(a.fecha) - Date.parse(b.fecha)) || (Number(a.id) || Infinity) - (Number(b.id) || Infinity);

export function crearCacheMensajes(max = MAX_CHATS) {
  const chats = new Map();

  function tocar(contacto) {
    const chat = chats.get(contacto);
    if (chat) { chats.delete(contacto); chats.set(contacto, chat); }
    while (chats.size > max) chats.delete(chats.keys().next().value);
    return chat;
  }

  function fusionar(lista, m) {
    const i = lista.findIndex((x) => x.id === m.id || (m.solicitud && x.solicitud === m.solicitud));
    if (i === -1) return [...lista, m].sort(ordenar);
    const previo = lista[i];
    const estado = rango(m.estado) >= rango(previo.estado) || previo.id !== m.id ? m.estado : previo.estado;
    const copia = lista.slice();
    // El mensaje confirmado conserva la vista previa local del optimista (evita un parpadeo).
    const media = m.media && previo.media?.local ? { ...m.media, local: previo.media.local } : (m.media ?? previo.media);
    copia[i] = { ...previo, ...m, estado, media };
    return copia.sort(ordenar);
  }

  return {
    obtener: (contacto) => tocar(contacto) || null,
    /** Primera página (reemplaza) o mensajes anteriores (antepone). */
    pagina(contacto, { items, cursorAnterior, hayMas, anteriores }) {
      const previo = chats.get(contacto);
      let mensajes = anteriores && previo ? previo.mensajes : (previo?.mensajes || []).filter((m) => String(m.id).startsWith('tmp-'));
      for (const m of items) mensajes = fusionar(mensajes, m);
      chats.set(contacto, { mensajes, cursorAnterior, hayMas });
      return tocar(contacto);
    },
    /** Mensaje que llegó por tiempo real o por la respuesta de un envío. Solo si el chat está en caché. */
    aplicar(contacto, mensaje) {
      const chat = chats.get(contacto);
      if (!chat) return null;
      const actualizado = { ...chat, mensajes: fusionar(chat.mensajes, mensaje) };
      chats.set(contacto, actualizado);
      return actualizado;
    },
    agregarOptimista(contacto, mensaje) {
      const chat = chats.get(contacto) || { mensajes: [], cursorAnterior: null, hayMas: false };
      const actualizado = { ...chat, mensajes: [...chat.mensajes, mensaje] };
      chats.set(contacto, actualizado);
      return actualizado;
    },
    olvidar: (contacto) => chats.delete(contacto),
    vaciar: () => chats.clear(),
    tamano: () => chats.size,
  };
}
