import { crearConexion } from '../realtime/conexion';

vi.mock('../../../../utils/apiBase', async (original) => ({ ...(await original()), apiOrigin: () => '' }));
vi.mock('../../../../utils/sesion', () => ({ renovarSesion: vi.fn(async () => true) }));

function socketFalso() {
  const handlers = {};
  const s = {
    recovered: false,
    connect: vi.fn(),
    disconnect: vi.fn(),
    removeAllListeners: vi.fn(),
    on: (ev, fn) => { handlers[ev] = fn; },
    emit: vi.fn((ev, datos, ack) => ack?.({ ok: true })),
    disparar: (ev, ...a) => handlers[ev]?.(...a),
  };
  return s;
}
const evento = (seq, tipo = 'message.received') => ({ v: 1, seq: String(seq), tipo, datos: {} });

test('una sola conexión compartida: se abre con el primer uso y se cierra con el último', () => {
  const sockets = [];
  const c = crearConexion({ crearSocket: (url, op) => { expect(op.transports).toEqual(['websocket']); const s = socketFalso(); sockets.push(s); return s; } });
  const liberar1 = c.adquirir();
  const liberar2 = c.adquirir();
  expect(sockets).toHaveLength(1);
  liberar1(); liberar1();
  expect(sockets[0].disconnect).not.toHaveBeenCalled();
  liberar2();
  expect(sockets[0].disconnect).toHaveBeenCalled();
  expect(c.estado()).toBe('desconectado');
});

test('deduplica eventos por seq', () => {
  const c = crearConexion({ crearSocket: socketFalso });
  const recibidos = [];
  c.escuchar((e) => recibidos.push(e.seq));
  c._entregar(evento(5)); c._entregar(evento(5)); c._entregar(evento(6));
  expect(recibidos).toEqual(['5', '6']);
});

test('una versión de contrato desconocida pide resincronizar', () => {
  const c = crearConexion({ crearSocket: socketFalso });
  const recibidos = [];
  c.escuchar((e) => recibidos.push(e.tipo));
  c._entregar({ ...evento(1), v: 2 });
  expect(recibidos).toEqual(['resincronizar']);
});

test('al reconectar sin recuperación del servidor, pide a la API los eventos perdidos desde el último visto', async () => {
  const s = socketFalso();
  const servicio = { sincronizarEventos: vi.fn(async () => ({ eventos: [evento(11), evento(12)] })) };
  const c = crearConexion({ crearSocket: () => s, servicio });
  const recibidos = [];
  c.escuchar((e) => recibidos.push(e.seq));
  c.adquirir();
  c.fijarBase('10');
  s.disparar('connect');
  expect(servicio.sincronizarEventos).not.toHaveBeenCalled(); // primera conexión: la base viene de la primera página
  s.disparar('disconnect', 'transport close');
  expect(c.estado()).toBe('reconectando');
  s.disparar('connect');
  await vi.waitFor(() => expect(recibidos).toEqual(['11', '12']));
  expect(servicio.sincronizarEventos).toHaveBeenCalledWith('10');
  expect(c.estado()).toBe('conectado');
});

test('si el hueco es demasiado grande, avisa resincronizar una vez', async () => {
  const s = socketFalso();
  const servicio = { sincronizarEventos: vi.fn(async () => ({ reiniciar: true, ultimo_evento: '900' })) };
  const c = crearConexion({ crearSocket: () => s, servicio });
  const recibidos = [];
  c.escuchar((e) => recibidos.push(e.tipo));
  c.adquirir(); c.fijarBase('1');
  s.disparar('connect'); s.disparar('disconnect', 'ping timeout'); s.disparar('connect');
  await vi.waitFor(() => expect(recibidos).toEqual(['resincronizar']));
});

test('si el servidor recuperó la sesión de Socket.IO no consulta la API', () => {
  const s = socketFalso();
  const servicio = { sincronizarEventos: vi.fn() };
  const c = crearConexion({ crearSocket: () => s, servicio });
  c.adquirir(); c.fijarBase('1');
  s.disparar('connect'); s.recovered = true; s.disparar('connect');
  expect(servicio.sincronizarEventos).not.toHaveBeenCalled();
});

test('sin WhatsApp conectado la suscripción se rechaza y se informa', () => {
  const s = socketFalso();
  s.emit = vi.fn((ev, d, ack) => ack({ ok: false, error: 'WHATSAPP_NO_CONECTADO' }));
  const c = crearConexion({ crearSocket: () => s });
  c.adquirir(); s.disparar('connect');
  expect(c.estado()).toBe('sin_whatsapp');
});

test('sesión vencida: renueva la cookie y reintenta (con backoff)', async () => {
  vi.useFakeTimers();
  const s = socketFalso();
  const renovar = vi.fn(async () => true);
  const c = crearConexion({ crearSocket: () => s, renovar });
  c.adquirir();
  s.disparar('connect_error', new Error('NO_AUTENTICADO'));
  await vi.advanceTimersByTimeAsync(2000);
  expect(renovar).toHaveBeenCalled();
  expect(s.connect).toHaveBeenCalled();
  vi.useRealTimers();
});
