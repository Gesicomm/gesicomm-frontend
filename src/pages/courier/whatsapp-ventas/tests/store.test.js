import { reducir, estadoInicial, conversacionesDeEvento } from '../store/conversaciones';
import { crearCacheMensajes } from '../store/mensajes';

const conv = (id, minuto, version = 1, extra = {}) => ({ id: String(id), contacto: `5959${id}`, ultima_actividad: `2026-12-05T10:${String(minuto).padStart(2, '0')}:00.000Z`, version: String(version), etiquetas: [], no_leidos: 0, ...extra });
const pagina = (estado, items, extra = {}) => reducir(estado, { tipo: 'pagina', items, cursor: 'c', hayMas: true, ...extra });

describe('reductor de conversaciones', () => {
  test('ordena por última actividad DESC y desempata por id DESC', () => {
    const e = pagina(estadoInicial, [conv(1, 5), conv(3, 9), conv(2, 9)], { primera: true });
    expect(e.ids).toEqual(['3', '2', '1']);
  });

  test('una versión vieja o repetida no pisa la nueva (eventos desordenados)', () => {
    let e = pagina(estadoInicial, [conv(1, 5, 4, { no_leidos: 2 })], { primera: true });
    e = reducir(e, { tipo: 'conversacion', conversacion: conv(1, 4, 3, { no_leidos: 9 }) });
    expect(e.items['1'].no_leidos).toBe(2);
    e = reducir(e, { tipo: 'conversacion', conversacion: conv(1, 7, 5, { no_leidos: 0 }) });
    expect(e.items['1'].no_leidos).toBe(0);
  });

  test('una conversación que se movió durante la paginación no se duplica', () => {
    let e = pagina(estadoInicial, [conv(1, 9), conv(2, 8)], { primera: true });
    e = reducir(e, { tipo: 'conversacion', conversacion: conv(5, 59, 2) }); // llegó por tiempo real
    e = pagina(e, [conv(5, 1, 1), conv(6, 0)]); // la página siguiente la trae con versión vieja
    expect(e.ids).toEqual(['5', '1', '2', '6']);
    expect(e.items['5'].version).toBe('2');
  });

  test('con filtros, una conversación nueva no se inserta: se ofrece actualizar', () => {
    let e = pagina(estadoInicial, [conv(1, 9)], { primera: true });
    e = reducir(e, { tipo: 'conversacion', conversacion: conv(2, 10), conFiltros: true });
    expect(e.ids).toEqual(['1']);
    expect(e.actividadFueraDeFiltro).toBe(1);
    // pero una que ya está visible sí se actualiza
    e = reducir(e, { tipo: 'conversacion', conversacion: conv(1, 11, 2, { no_leidos: 1 }), conFiltros: true });
    expect(e.items['1'].no_leidos).toBe(1);
  });

  test('el resumen de pedidos del listado se conserva al aplicar un evento', () => {
    let e = pagina(estadoInicial, [conv(1, 9, 1, { pedidos: { cantidad: 3 } })], { primera: true });
    e = reducir(e, { tipo: 'conversacion', conversacion: conv(1, 10, 2) });
    expect(e.items['1'].pedidos).toEqual({ cantidad: 3 });
  });

  test('extrae conversaciones de eventos simples y por lotes', () => {
    expect(conversacionesDeEvento({ datos: { conversacion: conv(1, 1) } })).toHaveLength(1);
    expect(conversacionesDeEvento({ datos: { conversaciones: [conv(1, 1), conv(2, 2)] } })).toHaveLength(2);
    expect(conversacionesDeEvento({ datos: {} })).toEqual([]);
  });
});

describe('caché de mensajes', () => {
  const msg = (id, seg, extra = {}) => ({ id, contacto: 'a', direccion: 'saliente', estado: 'enviado', fecha: `2026-12-05T10:00:${String(seg).padStart(2, '0')}.000Z`, ...extra });

  test('acota la cantidad de chats en memoria (LRU)', () => {
    const cache = crearCacheMensajes(2);
    cache.pagina('a', { items: [], hayMas: false });
    cache.pagina('b', { items: [], hayMas: false });
    cache.obtener('a');
    cache.pagina('c', { items: [], hayMas: false });
    expect(cache.obtener('b')).toBeNull();
    expect(cache.obtener('a')).not.toBeNull();
    expect(cache.tamano()).toBe(2);
  });

  test('el optimista se reconcilia por solicitud y no se duplica', () => {
    const cache = crearCacheMensajes();
    cache.pagina('a', { items: [msg(1, 1)], hayMas: false });
    cache.agregarOptimista('a', { id: 'tmp-x', solicitud: 'x', contacto: 'a', direccion: 'saliente', estado: 'enviando', fecha: '2026-12-05T10:00:05.000Z' });
    const r = cache.aplicar('a', msg(2, 5, { solicitud: 'x', estado: 'aceptado' }));
    expect(r.mensajes.map((m) => m.id)).toEqual([1, 2]);
  });

  test('el estado solo avanza: un "entregado" tardío no pisa "leído"', () => {
    const cache = crearCacheMensajes();
    cache.pagina('a', { items: [msg(1, 1, { estado: 'leido' })], hayMas: false });
    expect(cache.aplicar('a', msg(1, 1, { estado: 'entregado' })).mensajes[0].estado).toBe('leido');
  });

  test('anteponer mensajes anteriores mantiene el orden y deduplica', () => {
    const cache = crearCacheMensajes();
    cache.pagina('a', { items: [msg(3, 3), msg(4, 4)], hayMas: true, cursorAnterior: 'k' });
    const r = cache.pagina('a', { items: [msg(1, 1), msg(2, 2), msg(3, 3)], hayMas: false, anteriores: true });
    expect(r.mensajes.map((m) => m.id)).toEqual([1, 2, 3, 4]);
    expect(r.hayMas).toBe(false);
  });

  test('un mensaje de un chat que no está en caché se ignora (se pedirá al abrirlo)', () => {
    expect(crearCacheMensajes().aplicar('z', msg(1, 1))).toBeNull();
  });
});
