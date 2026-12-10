import { act, render, screen } from '@testing-library/react';
import { VentaWhatsApp } from '../VentaWhatsApp';

const ORIGEN = 'https://chatbot.gesicomm.com';

function desdeElPanel(marco, data, origin = ORIGEN) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source: marco.contentWindow }));
  });
}

test('abre el panel de agentes a pantalla completa, sin encabezado ni pedir conectar antes', () => {
  render(<VentaWhatsApp onVolver={vi.fn()} />);
  const marco = screen.getByTitle('Bandeja de Venta por WhatsApp');
  expect(marco.tagName).toBe('IFRAME');
  expect(marco.getAttribute('src')).toBe(`${ORIGEN}/inbox`);
  expect(screen.queryByRole('link', { name: /abrir en otra pestaña/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByText(/conectá tus canales/i)).not.toBeInTheDocument();
});

test('"Volver a Gestión Comercial" llega desde el panel; otros orígenes se ignoran', () => {
  const onVolver = vi.fn();
  render(<VentaWhatsApp onVolver={onVolver} />);
  const marco = screen.getByTitle('Bandeja de Venta por WhatsApp');
  desdeElPanel(marco, { tipo: 'gesicom:volver' }, 'https://otro.example');
  expect(onVolver).not.toHaveBeenCalled();
  desdeElPanel(marco, { tipo: 'gesicom:volver' });
  expect(onVolver).toHaveBeenCalledTimes(1);
});

test('le pasa al panel el tema de Gesicom al abrir y cuando cambia', async () => {
  document.documentElement.setAttribute('data-theme', 'dark');
  render(<VentaWhatsApp onVolver={vi.fn()} />);
  const marco = screen.getByTitle('Bandeja de Venta por WhatsApp');
  const enviar = vi.spyOn(marco.contentWindow, 'postMessage').mockImplementation(() => {});
  desdeElPanel(marco, { tipo: 'gesicom:listo' });
  expect(enviar).toHaveBeenLastCalledWith({ tipo: 'gesicom:tema', tema: 'dark' }, ORIGEN);
  await act(async () => { document.documentElement.setAttribute('data-theme', 'light'); });
  expect(enviar).toHaveBeenLastCalledWith({ tipo: 'gesicom:tema', tema: 'light' }, ORIGEN);
});

test('"Crear pedido" usa el chat que avisó el panel; el panel también puede pedirlo con su propio cliente', async () => {
  const onCrearPedido = vi.fn();
  render(<VentaWhatsApp onVolver={vi.fn()} onCrearPedido={onCrearPedido} />);
  const marco = screen.getByTitle('Bandeja de Venta por WhatsApp');
  act(() => { marco.dispatchEvent(new Event('load')); });
  desdeElPanel(marco, { tipo: 'gesicom:chat', contacto: { nombre: 'Ana', telefono: '+595 981 123456' } });
  act(() => { screen.getByRole('button', { name: /crear pedido/i }).click(); });
  expect(onCrearPedido).toHaveBeenLastCalledWith({ nombre_cliente: 'Ana', telefono: '+595981123456', ciudad: '', direccion: '' });
  desdeElPanel(marco, { tipo: 'gesicom:crear-pedido', cliente: { nombre: 'Luis', telefono: '0981111222', ciudad: 'Luque' } });
  expect(onCrearPedido).toHaveBeenLastCalledWith({ nombre_cliente: 'Luis', telefono: '0981111222', ciudad: 'Luque', direccion: '' });
  desdeElPanel(marco, { tipo: 'gesicom:crear-pedido' }, 'https://otro.example');
  expect(onCrearPedido).toHaveBeenCalledTimes(2);
});

test('al estar listo le avisa al panel que puede crear y abrir pedidos', () => {
  render(<VentaWhatsApp onVolver={vi.fn()} onCrearPedido={vi.fn()} onAbrirPedido={vi.fn()} />);
  const marco = screen.getByTitle('Bandeja de Venta por WhatsApp');
  const enviar = vi.spyOn(marco.contentWindow, 'postMessage').mockImplementation(() => {});
  desdeElPanel(marco, { tipo: 'gesicom:listo' });
  expect(enviar).toHaveBeenCalledWith({ tipo: 'gesicom:capacidades', crear_pedido: true, abrir_pedido: true }, ORIGEN);
});

test('abre un pedido existente que pide el panel', () => {
  const onAbrirPedido = vi.fn(async () => {});
  render(<VentaWhatsApp onVolver={vi.fn()} onAbrirPedido={onAbrirPedido} />);
  const marco = screen.getByTitle('Bandeja de Venta por WhatsApp');
  desdeElPanel(marco, { tipo: 'gesicom:abrir-pedido', pedido: { id: 'x' } });
  expect(onAbrirPedido).not.toHaveBeenCalled();
  desdeElPanel(marco, { tipo: 'gesicom:abrir-pedido', pedido: { id: 55, numero: 'AND-55' } });
  expect(onAbrirPedido).toHaveBeenCalledWith({ id: 55, numero: 'AND-55' });
});
