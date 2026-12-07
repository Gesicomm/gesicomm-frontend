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
