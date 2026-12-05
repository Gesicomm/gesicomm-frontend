import { fireEvent, render, screen } from '@testing-library/react';
import { VentaWhatsApp } from '../VentaWhatsApp';

vi.mock('../../ConexionWhatsapp', () => ({ ConexionWhatsapp: () => <div>Panel para conectar el número</div> }));

const servicio = (estado) => ({ estadoConexion: vi.fn(async () => estado) });

test('con el número conectado abre el panel de WhatsApp dentro de Gesicom', async () => {
  const onVolver = vi.fn();
  render(<VentaWhatsApp onVolver={onVolver} servicio={servicio({ conectado: true })} servicioConexion={{}} />);

  const marco = await screen.findByTitle('Bandeja de Venta por WhatsApp');
  expect(marco.tagName).toBe('IFRAME');
  expect(marco.getAttribute('src')).toBe('https://whatsapp.gesicomm.com/inbox');
  expect(screen.getByRole('link', { name: /abrir en otra pestaña/i })).toHaveAttribute('target', '_blank');
  expect(screen.queryByText('Panel para conectar el número')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /gestión comercial/i }));
  expect(onVolver).toHaveBeenCalled();
});

test('sin número conectado muestra la conexión y no abre el panel', async () => {
  render(<VentaWhatsApp onVolver={() => {}} servicio={servicio({ conectado: false, motivo: 'Conectá tu número.' })} servicioConexion={{}} />);

  expect(await screen.findByText('Panel para conectar el número')).toBeInTheDocument();
  expect(screen.queryByTitle('Bandeja de Venta por WhatsApp')).not.toBeInTheDocument();
});

vi.mock('../../ConexionCanalesMeta', () => ({ ConexionCanalesMeta: () => <div>Conectar Instagram</div> }));

test('con solo Instagram conectado también abre el panel, y Canales muestra las conexiones', async () => {
  const conexion = { getCanales: vi.fn(async () => ({ instagram: { usuario: 'tienda' } })) };
  render(<VentaWhatsApp onVolver={() => {}} servicio={servicio({ conectado: false })} servicioConexion={conexion} />);

  expect(await screen.findByTitle('Bandeja de Venta por WhatsApp')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /canales/i }));
  expect(screen.getByText('Conectar Instagram')).toBeInTheDocument();
  expect(screen.getByText('Panel para conectar el número')).toBeInTheDocument();
});

test('sin nada conectado ofrece WhatsApp e Instagram; si Instagram falla, WhatsApp sigue', async () => {
  const conexion = { getCanales: vi.fn(async () => { throw new Error('caído'); }) };
  render(<VentaWhatsApp onVolver={() => {}} servicio={servicio({ conectado: false })} servicioConexion={conexion} />);

  expect(await screen.findByText('Panel para conectar el número')).toBeInTheDocument();
  expect(screen.getByText('Conectar Instagram')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
