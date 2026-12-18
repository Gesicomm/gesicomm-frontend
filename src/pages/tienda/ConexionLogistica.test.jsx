import React from 'react';
import { beforeEach, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import ConexionLogistica from './ConexionLogistica';
import { rahaService } from '../../services/rahaService';
import { speedboxService } from '../../services/speedboxService';
import { vitrinaService } from '../../services/vitrinaService';

vi.mock('../../services/rahaService', () => ({ rahaService: { obtener: vi.fn() } }));
vi.mock('../../services/speedboxService', () => ({ speedboxService: { obtener: vi.fn() } }));
// La pantalla ahora lista varios proveedores: Móvil Express tiene su propia
// tarjeta y su propio servicio.
vi.mock('../../services/movilExpressService', () => ({ movilExpressService: { obtener: vi.fn() } }));
vi.mock('../../services/vitrinaService', () => ({ vitrinaService: { proveedores: vi.fn() } }));
const solicitud = { id: 1, estado: 'borrador', version: 1, datos: {}, documentos: [], historial: [] };
// Cada aserción se hace dentro de la tarjeta de su proveedor: los botones
// ('Validar cuenta', 'Actualizar estado…') se repiten una vez por tarjeta.
const tarjeta = nombre => screen.getByRole('heading', { name: nombre, level: 3 }).closest('article');
const enRaha = () => within(tarjeta('Rahá'));
// La lista de proveedores llega del backend: se espera a que aparezca Rahá.
const renderizar = async ui => { render(ui); await screen.findByRole('heading', { name: 'Rahá', level: 3 }); };
beforeEach(() => {
  cleanup(); vi.clearAllMocks();
  rahaService.obtener.mockResolvedValue({ ...solicitud });
  vitrinaService.proveedores.mockImplementation(async (q = '') => [...(q === '' || q === 'raha' ? [{ tipo: 'logistica', clave: 'raha', nombre: 'Rahá', descripcion: 'Productos y logística para abastecer tu tienda y entregar a tus clientes.', etiquetas: ['Mercadería', 'Logística', 'Almacenamiento', 'Fulfillment', 'Envíos y entregas'], dato_destacado: 'Más de 3.500 productos · Entregas estimadas de 24 a 48 horas' }] : []), ...(q === '' || q === 'vital' ? [{ tipo: 'gesicom', id: 21, nombre: 'MCG Vital', productos: 135, zonas: 1, envio_desde: 20000, a_la_venta: true, conectado: false }] : [])]);
  speedboxService.obtener.mockResolvedValue({ connections: [], checks: {}, events: [], orders: [], production_request_url: 'https://example.test/produccion' });
});

it('shows the provider and opens its existing document application on demand', async () => {
  await renderizar(<ConexionLogistica tienda={{ id: 1, nombre: 'Mi negocio' }} />);
  expect(screen.getByAltText('Rahá')).toHaveAttribute('src', '/providers/raha.png');
  for (const etiqueta of ['Mercadería', 'Logística', 'Almacenamiento', 'Fulfillment', 'Envíos y entregas']) {
    expect(enRaha().getByText(etiqueta)).toBeVisible();
  }
  expect(screen.getByText('Más de 3.500 productos · Entregas estimadas de 24 a 48 horas')).toBeVisible();
  expect(screen.queryByLabelText('Razón social')).not.toBeInTheDocument();
  const conectar = await enRaha().findByRole('button', { name: 'Iniciar afiliación a Rahá' });
  await waitFor(() => expect(conectar).toBeEnabled());
  fireEvent.click(conectar);
  expect(await screen.findByLabelText('Razón social')).toHaveValue('Mi negocio');
  expect(screen.getByLabelText('Adjuntar Constancia de RUC')).toBeInTheDocument();
  expect(screen.getByLabelText('Adjuntar Cédula del representante legal')).toBeInTheDocument();
});

it.each(['borrador', 'en_revision', 'enviada_raha', 'observada', 'rechazada'])('blocks validation for %s, including a legacy validation link', async estado => {
  rahaService.obtener.mockResolvedValue({ ...solicitud, estado });
  await renderizar(<ConexionLogistica abrirValidacion />);
  await waitFor(() => expect(rahaService.obtener).toHaveBeenCalled());
  expect(enRaha().getByRole('button', { name: 'Validar cuenta' })).toBeDisabled();
  expect(enRaha().getByRole('tooltip', { hidden: true })).toHaveTextContent('Rahá tiene que aprobar tu solicitud');
  expect(speedboxService.obtener).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Public key')).not.toBeInTheDocument();
});

it('unlocks the real keys and sandbox checks after approval', async () => {
  rahaService.obtener.mockResolvedValue({ ...solicitud, estado: 'aprobada' });
  await renderizar(<ConexionLogistica />);
  await enRaha().findByText('Validación pendiente');
  fireEvent.click(enRaha().getByRole('button', { name: 'Validar cuenta' }));
  expect(await screen.findByLabelText('Public key')).toBeVisible();
  expect(screen.getByLabelText('Private key')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Solicitar habilitación en producción' })).toBeDisabled();
});

it('refreshes approval and enables the next step without reloading the page', async () => {
  rahaService.obtener.mockResolvedValueOnce({ ...solicitud, estado: 'en_revision' }).mockResolvedValue({ ...solicitud, estado: 'aprobada' });
  await renderizar(<ConexionLogistica />);
  await screen.findByText('Enviada a Raha');
  fireEvent.click(enRaha().getByRole('button', { name: 'Actualizar estado de Rahá' }));
  await enRaha().findByText('Validación pendiente');
  expect(enRaha().getByRole('button', { name: 'Validar cuenta' })).toBeEnabled();
});

it('keeps validation locked when the status cannot be fetched and allows retrying', async () => {
  rahaService.obtener.mockRejectedValueOnce(new Error('offline'));
  await renderizar(<ConexionLogistica />);
  await enRaha().findByRole('alert');
  expect(enRaha().getByRole('button', { name: 'Validar cuenta' })).toBeDisabled();
  fireEvent.click(enRaha().getByRole('button', { name: 'Actualizar estado de Rahá' }));
  await screen.findByText('Trámite no iniciado');
  expect(enRaha().getByRole('button', { name: 'Iniciar afiliación a Rahá' })).toBeEnabled();
});

it('opens legacy validation links after approval and allows production only when all checks passed', async () => {
  rahaService.obtener.mockResolvedValue({ ...solicitud, estado: 'aprobada' });
  speedboxService.obtener.mockResolvedValue({ connections: [], checks: { spec: true, store: true, order: true, updates: true, webhook: true }, events: [], orders: [], production_request_url: 'https://example.test/produccion' });
  await renderizar(<ConexionLogistica abrirValidacion />);
  expect(await screen.findByLabelText('Public key')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Solicitar habilitación en producción' })).toHaveAttribute('href', 'https://example.test/produccion');
});

it('locks validation again if refreshing an approved application fails', async () => {
  rahaService.obtener.mockResolvedValueOnce({ ...solicitud, estado: 'aprobada' }).mockRejectedValue(new Error('offline'));
  await renderizar(<ConexionLogistica />);
  await enRaha().findByText('Validación pendiente');
  fireEvent.click(enRaha().getByRole('button', { name: 'Actualizar estado de Rahá' }));
  await enRaha().findByRole('alert');
  expect(enRaha().getByRole('button', { name: 'Validar cuenta' })).toBeDisabled();
});

it('un solo buscador arriba: manda la búsqueda al backend y muestra solo lo que devuelve', async () => {
  render(<ConexionLogistica tienda={{ id: 1 }} />);
  const buscador = screen.getByLabelText('Buscar proveedor');
  expect(await screen.findByRole('heading', { name: /MCG Vital/, level: 3 })).toBeTruthy();
  expect(tarjeta('Rahá')).toBeTruthy();
  expect(vitrinaService.proveedores).toHaveBeenLastCalledWith('');
  // El buscador va antes que cualquier proveedor.
  expect(buscador.compareDocumentPosition(tarjeta('Rahá')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.change(buscador, { target: { value: 'raha' } });
  await waitFor(() => expect(vitrinaService.proveedores).toHaveBeenLastCalledWith('raha'));
  await waitFor(() => expect(screen.queryByRole('heading', { name: /MCG Vital/, level: 3 })).toBeNull());
  expect(screen.getByRole('heading', { name: 'Rahá', level: 3 })).toBeTruthy();

  fireEvent.change(buscador, { target: { value: 'vital' } });
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Rahá', level: 3 })).toBeNull());
  expect(screen.getByRole('heading', { name: /MCG Vital/, level: 3 })).toBeTruthy();

  fireEvent.change(buscador, { target: { value: 'zzz' } });
  expect(await screen.findByText('No encontramos proveedores con "zzz".')).toBeTruthy();
});
