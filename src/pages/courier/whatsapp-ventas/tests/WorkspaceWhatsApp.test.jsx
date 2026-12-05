import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkspaceWhatsApp } from '../WorkspaceWhatsApp';
import { crearConexion } from '../realtime/conexion';
import { cacheCompartida } from '../hooks/useMessages';

vi.mock('../../../../utils/apiBase', async (original) => ({ ...(await original()), apiOrigin: () => '' }));
vi.mock('../../../../utils/sesion', () => ({ renovarSesion: vi.fn(async () => true) }));

const ahora = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const conv = (id, extra = {}) => ({
  id: String(id), contacto: `5959810000${id}`, nombre: `Cliente ${id}`, ultima_actividad: iso(ahora - id * 60000), no_leidos: 0, etiquetas: [],
  ultimo_mensaje: { id: id * 10, texto: `hola ${id}`, tipo: 'text', direccion: 'entrante', estado: 'recibido' },
  ventana_expira_en: iso(ahora + 3600000), version: '1', estado_comercial: null, referencia_anuncio: null, ...extra,
});

function socketFalso() {
  const h = {};
  return { recovered: false, connect: vi.fn(), disconnect: vi.fn(), removeAllListeners: vi.fn(), on: (e, fn) => { h[e] = fn; }, emit: vi.fn((e, d, ack) => ack?.({ ok: true })), disparar: (e, ...a) => h[e]?.(...a) };
}

function servicioFalso(items) {
  return {
    buscarConversaciones: vi.fn(async () => ({ items, paginacion: { hay_mas: false, cursor_siguiente: null }, ultimo_evento: '100' })),
    mensajes: vi.fn(async ({ contacto }) => ({ contacto, items: [{ id: 1, contacto, direccion: 'entrante', tipo: 'text', texto: 'Quiero comprar', estado: 'recibido', fecha: iso(ahora - 60000), media: null }], paginacion: { hay_mas: false, cursor_anterior: null }, conversacion: null })),
    marcarLeida: vi.fn(async () => ({})),
    enviar: vi.fn(async () => ({ ok: true })),
    contactoResumen: vi.fn(async (contacto) => ({ contacto, pedidos: [], seguimientos: [] })),
    flujos: vi.fn(async () => []), plantillas: vi.fn(async () => []), etiquetas: vi.fn(async () => [{ id: 7, nombre: 'VIP', activo: true }]),
    sincronizarEventos: vi.fn(async () => ({ eventos: [] })),
    crearDifusion: vi.fn(), etiquetasMasivas: vi.fn(), listarDifusiones: vi.fn(async () => ({ items: [] })), cancelarDifusion: vi.fn(),
    reemplazarEtiquetas: vi.fn(async () => ({})), buscarClientes: vi.fn(), mediaUrl: (id) => `/media/${id}`,
  };
}

function montar(items = [conv(1), conv(2, { no_leidos: 3 })]) {
  const socket = socketFalso();
  const servicio = servicioFalso(items);
  const conexion = crearConexion({ crearSocket: () => socket, servicio });
  const utils = render(<WorkspaceWhatsApp servicio={servicio} conexion={conexion} onVolver={vi.fn()} onCrearPedido={vi.fn()} onAbrirPedido={vi.fn()} />);
  act(() => socket.disparar('connect'));
  return { ...utils, socket, servicio, conexion };
}
const evento = (seq, tipo, datos) => ({ v: 1, seq: String(seq), tipo, ocurrido_en: iso(Date.now()), datos });

beforeEach(() => { cacheCompartida.vaciar(); Element.prototype.scrollIntoView = vi.fn(); });

test('carga la primera página desde el backend (sin lista de pedidos del navegador) y muestra el estado en vivo', async () => {
  const { servicio } = montar();
  expect(await screen.findByText('Cliente 1')).toBeInTheDocument();
  expect(screen.getByText('Cliente 2')).toBeInTheDocument();
  expect(servicio.buscarConversaciones).toHaveBeenCalledTimes(1);
  expect(servicio.buscarConversaciones.mock.calls[0][0]).toEqual({ filtros: { busqueda: '', etiquetas: [], estados_comerciales: [], no_leidos: false } });
  expect(screen.getByRole('status', { name: '' })).toBeTruthy();
  expect(screen.getByText('En vivo')).toBeInTheDocument();
});

test('un mensaje entrante en tiempo real sube la conversación y actualiza el contador, sin recargar la lista', async () => {
  const { socket, servicio } = montar();
  await screen.findByText('Cliente 1');
  act(() => socket.disparar('whatsapp:evento', evento(101, 'message.received', {
    conversacion: conv(2, { ultima_actividad: iso(ahora), no_leidos: 4, version: '2', ultimo_mensaje: { id: 99, texto: '¿Tienen stock?', tipo: 'text', direccion: 'entrante', estado: 'recibido' } }),
    mensaje: { id: 99, contacto: '59598100002', direccion: 'entrante', tipo: 'text', texto: '¿Tienen stock?', estado: 'recibido', fecha: iso(ahora) },
  })));
  const filas = screen.getAllByRole('listitem');
  expect(within(filas[0]).getByText('Cliente 2')).toBeInTheDocument();
  expect(within(filas[0]).getByLabelText('4 sin leer')).toBeInTheDocument();
  // Evento duplicado: no cambia nada.
  act(() => socket.disparar('whatsapp:evento', evento(101, 'message.received', { conversacion: conv(2, { no_leidos: 9, version: '1' }) })));
  expect(within(screen.getAllByRole('listitem')[0]).getByLabelText('4 sin leer')).toBeInTheDocument();
  expect(servicio.buscarConversaciones).toHaveBeenCalledTimes(1);
});

test('abrir un chat trae los últimos mensajes y lo marca como leído', async () => {
  const { servicio } = montar();
  fireEvent.click(await screen.findByText('Cliente 2'));
  expect(await screen.findByText('Quiero comprar')).toBeInTheDocument();
  expect(servicio.mensajes).toHaveBeenCalledWith({ contacto: '59598100002' }, expect.objectContaining({ signal: expect.anything() }));
  await waitFor(() => expect(servicio.marcarLeida).toHaveBeenCalledWith('2'));
});

test('envío optimista con solicitud idempotente, reconciliado por el evento message.sent', async () => {
  const { socket, servicio } = montar();
  fireEvent.click(await screen.findByText('Cliente 1'));
  await screen.findByText('Quiero comprar');
  fireEvent.change(screen.getByLabelText('Mensaje'), { target: { value: 'Sí, hay stock' } });
  fireEvent.keyDown(screen.getByLabelText('Mensaje'), { key: 'Enter' });
  expect(await screen.findByText('Sí, hay stock')).toBeInTheDocument();
  expect(screen.getByLabelText('Enviando')).toBeInTheDocument();
  await waitFor(() => expect(servicio.enviar).toHaveBeenCalled());
  const { solicitud, para, texto } = servicio.enviar.mock.calls[0][0];
  expect(para).toBe('59598100001');
  expect(texto).toBe('Sí, hay stock');
  expect(solicitud).toMatch(/^[a-f0-9]{48}$/);
  act(() => socket.disparar('whatsapp:evento', evento(102, 'message.sent', {
    mensaje: { id: 500, solicitud, contacto: '59598100001', direccion: 'saliente', tipo: 'text', texto: 'Sí, hay stock', estado: 'aceptado', fecha: iso(Date.now()), origen: 'gesicom' },
  })));
  act(() => socket.disparar('whatsapp:evento', evento(103, 'message.status_updated', {
    mensaje: { id: 500, solicitud, contacto: '59598100001', direccion: 'saliente', tipo: 'text', texto: 'Sí, hay stock', estado: 'leido', fecha: iso(Date.now()), origen: 'gesicom' },
  })));
  expect(screen.getAllByText('Sí, hay stock')).toHaveLength(1);
  expect(screen.getByLabelText('Leído')).toBeInTheDocument();
});

test('un envío fallido se puede reintentar con la misma solicitud', async () => {
  const { servicio } = montar();
  servicio.enviar.mockRejectedValueOnce({ response: { status: 502, data: { error: 'WhatsApp no respondió' } } });
  fireEvent.click(await screen.findByText('Cliente 1'));
  await screen.findByText('Quiero comprar');
  fireEvent.change(screen.getByLabelText('Mensaje'), { target: { value: 'Hola' } });
  fireEvent.click(screen.getByLabelText('Enviar mensaje'));
  fireEvent.click(await screen.findByRole('button', { name: /Reintentar/ }));
  await waitFor(() => expect(servicio.enviar).toHaveBeenCalledTimes(2));
  expect(servicio.enviar.mock.calls[1][0].solicitud).toBe(servicio.enviar.mock.calls[0][0].solicitud);
});

test('fuera de la ventana de 24 h no se puede escribir texto libre', async () => {
  montar([conv(1, { ventana_expira_en: null })]);
  fireEvent.click(await screen.findByText('Cliente 1'));
  expect(await screen.findByText(/Pasaron más de 24 h/)).toBeInTheDocument();
  expect(screen.queryByLabelText('Mensaje')).not.toBeInTheDocument();
});

test('resincronizar recarga la lista y el chat abierto una sola vez', async () => {
  const { socket, servicio } = montar();
  fireEvent.click(await screen.findByText('Cliente 1'));
  await screen.findByText('Quiero comprar');
  servicio.sincronizarEventos.mockResolvedValueOnce({ reiniciar: true, ultimo_evento: '999' });
  act(() => { socket.disparar('disconnect', 'transport close'); socket.disparar('connect'); });
  await waitFor(() => expect(servicio.buscarConversaciones).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(servicio.mensajes).toHaveBeenCalledTimes(2));
});

test('la selección de "todos los resultados" crea una sola difusión con el filtro, no una solicitud por contacto', async () => {
  const items = Array.from({ length: 3 }, (_, i) => conv(i + 1));
  const socket = socketFalso();
  const servicio = servicioFalso(items);
  servicio.buscarConversaciones.mockResolvedValue({ items, paginacion: { hay_mas: true, cursor_siguiente: 'x' }, ultimo_evento: '1' });
  servicio.flujos.mockResolvedValue([{ id: 1, nombre: 'Postventa', fases: [{ id: 11, nombre: 'Gracias', mensaje: 'Gracias!', orden: 1 }] }]);
  servicio.crearDifusion.mockResolvedValue({ difusion: { id: '9', tipo: 'flujos', estado: 'en_cola', total: 1200, enviados: 0, fallidos: 0, omitidos: 0, cancelados: 0, creada: iso(ahora) } });
  const conexion = crearConexion({ crearSocket: () => socket, servicio });
  render(<WorkspaceWhatsApp servicio={servicio} conexion={conexion} onVolver={vi.fn()} />);
  fireEvent.click(await screen.findByLabelText('Seleccionar Cliente 1'));
  fireEvent.click(screen.getByText('Todos los resultados del filtro'));
  fireEvent.click(screen.getByLabelText('Enviar flujo o plantilla'));
  fireEvent.click(await screen.findByText('Postventa'));
  fireEvent.click(screen.getByRole('checkbox', { name: /Gracias/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar envío' }));
  await waitFor(() => expect(servicio.crearDifusion).toHaveBeenCalledTimes(1));
  const body = servicio.crearDifusion.mock.calls[0][0];
  expect(body).toMatchObject({ tipo: 'flujos', fase_ids: [11], seleccion: { tipo: 'filtro' } });
  expect(body.clave).toMatch(/^[a-f0-9]{32}$/);
  expect(servicio.enviar).not.toHaveBeenCalled();
  // Progreso en tiempo real
  act(() => socket.disparar('connect'));
  act(() => socket.disparar('whatsapp:evento', evento(200, 'bulk.progress', { difusion: { id: '9', tipo: 'flujos', estado: 'procesando', total: 1200, enviados: 600, fallidos: 2, omitidos: 1, cancelados: 0, creada: iso(ahora) } })));
  expect(await screen.findByText(/600 enviados · 2 fallidos · 1 omitidos/)).toBeInTheDocument();
  expect(screen.getByLabelText('Progreso 50%')).toBeInTheDocument();
});

describe('archivos y fotos', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:previa');
    URL.revokeObjectURL = vi.fn();
  });

  test('elegir una foto muestra la vista previa y la envía como burbuja optimista con progreso, reconciliada por message.sent', async () => {
    const { socket, servicio } = montar();
    let progreso;
    let terminar;
    servicio.enviarArchivo = vi.fn((datos, { alProgreso }) => { progreso = alProgreso; return new Promise((r) => { terminar = r; }); });
    fireEvent.click(await screen.findByText('Cliente 1'));
    await screen.findByText('Quiero comprar');
    const foto = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'remera.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('wv-input-galeria'), { target: { files: [foto] } });
    const dialogo = await screen.findByRole('dialog', { name: 'Enviar archivos' });
    fireEvent.change(within(dialogo).getByLabelText('Descripción'), { target: { value: 'Talle M' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar archivo' }));
    await waitFor(() => expect(servicio.enviarArchivo).toHaveBeenCalled());
    const datos = servicio.enviarArchivo.mock.calls[0][0];
    expect(datos).toMatchObject({ archivo: foto, para: '59598100001', texto: 'Talle M' });
    expect(datos.solicitud).toMatch(/^[a-f0-9]{48}$/);
    expect(screen.queryByRole('dialog', { name: 'Enviar archivos' })).toBeNull();
    expect(screen.getByText('Talle M')).toBeInTheDocument();
    expect(screen.getByAltText('Talle M')).toHaveAttribute('src', 'blob:previa');
    act(() => progreso(40));
    expect(screen.getByRole('progressbar', { name: 'Subiendo archivo' })).toHaveAttribute('aria-valuenow', '40');
    await act(async () => terminar({ ok: true }));
    act(() => socket.disparar('whatsapp:evento', evento(102, 'message.sent', {
      mensaje: { id: 600, solicitud: datos.solicitud, contacto: '59598100001', direccion: 'saliente', tipo: 'image', texto: 'Talle M', estado: 'aceptado', fecha: iso(Date.now()), origen: 'gesicom', media: { mime: 'image/png' } },
    })));
    expect(screen.getAllByText('Talle M')).toHaveLength(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
    // Conserva la vista previa local (sin parpadeo) aunque ya tenga id real.
    expect(screen.getByAltText('Talle M')).toHaveAttribute('src', 'blob:previa');
  });

  test('un archivo que no se pudo subir se reintenta con la misma solicitud', async () => {
    const { servicio } = montar();
    servicio.enviarArchivo = vi.fn()
      .mockRejectedValueOnce({ response: { status: 502, data: { error: 'WhatsApp no respondió' } } })
      .mockResolvedValueOnce({ ok: true });
    fireEvent.click(await screen.findByText('Cliente 1'));
    await screen.findByText('Quiero comprar');
    const pdf = new File(['%PDF-1.4'], 'catalogo.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('wv-input-documento'), { target: { files: [pdf] } });
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enviar archivos' })).getByRole('button', { name: 'Enviar archivo' }));
    fireEvent.click(await screen.findByRole('button', { name: /Reintentar/ }));
    await waitFor(() => expect(servicio.enviarArchivo).toHaveBeenCalledTimes(2));
    expect(servicio.enviarArchivo.mock.calls[1][0].solicitud).toBe(servicio.enviarArchivo.mock.calls[0][0].solicitud);
    expect(screen.getByText('catalogo.pdf')).toBeInTheDocument();
  });

  test('un archivo de tipo no admitido se avisa antes de subir', async () => {
    const { servicio } = montar();
    servicio.enviarArchivo = vi.fn();
    fireEvent.click(await screen.findByText('Cliente 1'));
    await screen.findByText('Quiero comprar');
    fireEvent.change(screen.getByTestId('wv-input-documento'), { target: { files: [new File(['x'], 'virus.exe', { type: 'application/x-msdownload' })] } });
    const dialogo = await screen.findByRole('dialog', { name: 'Enviar archivos' });
    expect(within(dialogo).getByRole('alert')).toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: 'Enviar archivo' })).toBeDisabled();
    expect(servicio.enviarArchivo).not.toHaveBeenCalled();
  });
});

test('historial virtualizado: un chat de 2000 mensajes monta solo una parte, empezando por los más nuevos', async () => {
  const { servicio } = montar();
  servicio.mensajes.mockImplementation(async ({ contacto }) => ({
    contacto,
    items: Array.from({ length: 2000 }, (_, i) => ({ id: i + 1, contacto, direccion: i % 2 ? 'saliente' : 'entrante', tipo: 'text', texto: `mensaje ${i + 1}`, estado: 'leido', fecha: iso(ahora - (2000 - i) * 1000), media: null })),
    paginacion: { hay_mas: false, cursor_anterior: null }, conversacion: null,
  }));
  fireEvent.click(await screen.findByText('Cliente 1'));
  expect(await screen.findByText('mensaje 2000')).toBeInTheDocument();
  expect(screen.queryByText('mensaje 1')).toBeNull();
  const montadas = document.querySelectorAll('.wv-bubble').length;
  expect(montadas).toBeGreaterThan(5);
  expect(montadas).toBeLessThan(100);
});
