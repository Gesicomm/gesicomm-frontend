import { io } from 'socket.io-client';
import { apiOrigin } from '../../../../utils/apiBase';
import { renovarSesion } from '../../../../utils/sesion';
import { whatsappVentasService } from '../services/whatsappVentas.service';

/**
 * Conexión Socket.IO compartida por toda la app (una por pestaña, nunca una
 * por componente o por chat). Los componentes se suscriben con `escuchar()`
 * y la conexión se abre con el primer `adquirir()` y se cierra con el último.
 *
 * - Solo WebSocket; reconexión automática con backoff exponencial y jitter.
 * - Heartbeat: ping/pong de Socket.IO (25 s); si se corta, reconecta.
 * - Deduplicación por `seq` (id del outbox en Postgres).
 * - Tras reconectar, si el servidor no pudo recuperar el estado de la conexión,
 *   pide a la API los eventos posteriores al último visto; si son demasiados,
 *   avisa `resincronizar` para que la vista recargue lo visible una vez.
 *   No hay sondeos periódicos: solo se consulta al reconectar.
 */
const VERSION_CONTRATO = 1;
const MAX_SEQ_VISTOS = 2000;

function crearConexion({ crearSocket = (url, opciones) => io(url, opciones), servicio = whatsappVentasService, renovar = renovarSesion } = {}) {
  let socket = null;
  let referencias = 0;
  let ultimoSeq = null;
  let conectoAntes = false;
  let reintentoManual = null;
  let espera = 1000;
  const vistos = new Set();
  const oyentes = new Set();
  const oyentesEstado = new Set();
  let estado = 'desconectado';

  const fijarEstado = (nuevo) => { estado = nuevo; oyentesEstado.forEach((fn) => fn(nuevo)); };
  const avisar = (mensaje) => oyentes.forEach((fn) => { try { fn(mensaje); } catch (e) { console.error('[whatsapp] oyente', e); } });

  function recordar(seq) {
    vistos.add(seq);
    if (vistos.size > MAX_SEQ_VISTOS) vistos.delete(vistos.values().next().value);
    if (ultimoSeq === null || BigInt(seq) > BigInt(ultimoSeq)) ultimoSeq = seq;
  }

  function entregar(evento) {
    if (!evento || typeof evento.seq !== 'string') return;
    if (evento.v !== VERSION_CONTRATO) { avisar({ tipo: 'resincronizar', motivo: 'version' }); return; }
    if (vistos.has(evento.seq)) return;
    recordar(evento.seq);
    avisar(evento);
  }

  async function recuperar() {
    if (ultimoSeq === null) { avisar({ tipo: 'resincronizar', motivo: 'sin_base' }); return; }
    try {
      const r = await servicio.sincronizarEventos(ultimoSeq);
      if (r.reiniciar) { ultimoSeq = r.ultimo_evento; avisar({ tipo: 'resincronizar', motivo: 'hueco' }); return; }
      r.eventos.forEach(entregar);
    } catch {
      avisar({ tipo: 'resincronizar', motivo: 'error' });
    }
  }

  // Un rechazo del middleware (sesión vencida) o un corte forzado por el
  // servidor no reconecta solo: se renueva la cookie y se reintenta con backoff.
  function reintentar(renovarAntes) {
    if (reintentoManual || !socket) return;
    const demora = espera * (0.75 + Math.random() * 0.5);
    espera = Math.min(espera * 2, 30000);
    reintentoManual = setTimeout(async () => {
      reintentoManual = null;
      if (!socket) return;
      if (renovarAntes && !(await renovar())) { fijarEstado('sin_sesion'); return; }
      socket.connect();
    }, demora);
  }

  function conectar() {
    const origen = apiOrigin();
    socket = crearSocket(origen || undefined, {
      path: '/api/socket.io',
      transports: ['websocket'],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      randomizationFactor: 0.5,
    });
    fijarEstado('conectando');
    socket.on('connect', () => {
      espera = 1000;
      socket.emit('whatsapp:suscribir', {}, (r) => {
        if (!r?.ok) { fijarEstado(r?.error === 'WHATSAPP_NO_CONECTADO' ? 'sin_whatsapp' : 'sin_permiso'); return; }
        fijarEstado('conectado');
        if (conectoAntes && !socket.recovered) recuperar();
        conectoAntes = true;
      });
    });
    socket.on('whatsapp:evento', entregar);
    socket.on('connect_error', (err) => {
      fijarEstado('reconectando');
      // El middleware rechaza: Socket.IO no reintenta solo en este caso.
      if (err?.message === 'NO_AUTENTICADO') reintentar(true);
      else if (err?.message === 'NO_AUTORIZADO') fijarEstado('sin_permiso');
    });
    socket.on('disconnect', (motivo) => {
      fijarEstado('reconectando');
      if (motivo === 'io server disconnect') reintentar(true);
    });
  }

  return {
    /** Abre (o reutiliza) la conexión. Devuelve la función que la libera. */
    adquirir() {
      referencias += 1;
      if (!socket) conectar();
      let liberada = false;
      return () => {
        if (liberada) return;
        liberada = true;
        referencias -= 1;
        if (referencias === 0 && socket) {
          clearTimeout(reintentoManual); reintentoManual = null;
          socket.removeAllListeners();
          socket.disconnect();
          socket = null;
          conectoAntes = false;
          fijarEstado('desconectado');
        }
      };
    },
    escuchar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); },
    escucharEstado(fn) { oyentesEstado.add(fn); fn(estado); return () => oyentesEstado.delete(fn); },
    /** Línea base que trae la primera página: desde acá se piden los perdidos. */
    fijarBase(seq) { if (seq != null && (ultimoSeq === null || BigInt(seq) > BigInt(ultimoSeq))) ultimoSeq = String(seq); },
    estado: () => estado,
    // Para pruebas.
    _entregar: entregar,
    _recuperar: recuperar,
  };
}

export const conexionWhatsapp = crearConexion();
export { crearConexion };
