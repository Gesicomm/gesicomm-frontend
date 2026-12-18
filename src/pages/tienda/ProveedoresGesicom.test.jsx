import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import ProveedoresGesicom from './ProveedoresGesicom';
import { vitrinaService } from '../../services/vitrinaService';

vi.mock('../../services/vitrinaService', () => ({
  vitrinaService: { proveedores: vi.fn(), proveedor: vi.fn(), conectarProveedor: vi.fn(), desconectarProveedor: vi.fn() },
}));
afterEach(() => vi.clearAllMocks());

const mcg = { id: 21, nombre: 'MCG Vital', logo_url: null, productos: 135, zonas: 2, envio_desde: 20000, a_la_venta: true, conectado: false };
const detalle = {
  id: 21, nombre: 'MCG Vital', productos: 135, a_la_venta: true, conectado: false, conectado_en: null,
  tarifas: [
    { zona: 'Asunción (Asunción)', tipo_cobertura: 'CIUDAD', costo: 20000, tipo_pago: 'Ambos', rango_min: 1, rango_max: null, tiempo_entrega_min_hs: 24, tiempo_entrega_max_hs: 48 },
    { zona: 'Central', tipo_cobertura: 'RESTO_DEPARTAMENTO', costo: 30000, tipo_pago: 'Al Recibir', rango_min: 1, rango_max: 5 },
  ],
  entrega: { delivery_propio: true, dias_de_salida: ['lunes', 'martes', 'sábado'], horarios_de_salida: ['14:00', '18:00'], corte_minutos: 30, notas: 'Sábados solo a la mañana' },
  cobro: { modo: 'LIQUIDACION', dias_de_liquidacion: ['lunes'] },
};

test('busca proveedores por nombre', async () => {
  vitrinaService.proveedores.mockResolvedValue([mcg]);
  render(<ProveedoresGesicom />);
  expect(await screen.findByText('MCG Vital')).toBeInTheDocument();
  expect(screen.getByText('Sin conectar')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Buscar proveedor'), { target: { value: 'vital' } });
  await waitFor(() => expect(vitrinaService.proveedores).toHaveBeenLastCalledWith('vital'));
});

test('ver detalles muestra tarifario y condiciones; conectar exige aceptar', async () => {
  vitrinaService.proveedores.mockResolvedValue([mcg]);
  vitrinaService.proveedor.mockResolvedValue(detalle);
  vitrinaService.conectarProveedor.mockResolvedValue({ ...detalle, conectado: true, conectado_en: '2026-12-18T18:00:00Z' });
  render(<ProveedoresGesicom />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver detalles y conectar' }));

  const tabla = await screen.findByRole('table', { name: 'Tarifario de delivery de MCG Vital' });
  expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent('Asunción (Asunción)');
  expect(within(tabla).getAllByRole('row')[2]).toHaveTextContent('Solo contra entrega');
  expect(screen.getByText('lunes, martes y sábado')).toBeInTheDocument();
  expect(screen.getByText(/14:00 y 18:00 · lo que confirmás hasta 30 minutos antes/)).toBeInTheDocument();
  expect(screen.getByText('Sábados solo a la mañana')).toBeInTheDocument();
  expect(screen.getByText(/se cierra los lunes/)).toBeInTheDocument();

  const conectar = screen.getByRole('button', { name: 'Conectar con MCG Vital' });
  expect(conectar).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/Revisé el tarifario y las condiciones de entrega de MCG Vital/));
  fireEvent.click(conectar);
  await waitFor(() => expect(vitrinaService.conectarProveedor).toHaveBeenCalledWith(21));
  expect(await screen.findByText(/Ya podés publicar sus productos/)).toBeInTheDocument();
  expect(screen.getByText('Conectado')).toBeInTheDocument();
});

test('desconectar pide confirmación', async () => {
  vitrinaService.proveedores.mockResolvedValue([{ ...mcg, conectado: true }]);
  vitrinaService.proveedor.mockResolvedValue({ ...detalle, conectado: true, conectado_en: '2026-12-18T18:00:00Z' });
  vitrinaService.desconectarProveedor.mockResolvedValue({ ...detalle, conectado: false });
  render(<ProveedoresGesicom />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver detalles' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Desconectar' }));
  expect(vitrinaService.desconectarProveedor).not.toHaveBeenCalled();
  expect(screen.getByText(/dejan de verse y venderse en tu e-commerce/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sí, desconectar de MCG Vital' }));
  await waitFor(() => expect(vitrinaService.desconectarProveedor).toHaveBeenCalledWith(21));
  expect(await screen.findByText('Te desconectaste de MCG Vital.')).toBeInTheDocument();
});

test('sin proveedores en el catálogo no muestra nada', async () => {
  vitrinaService.proveedores.mockResolvedValue([]);
  const { container } = render(<ProveedoresGesicom />);
  await waitFor(() => expect(vitrinaService.proveedores).toHaveBeenCalled());
  await Promise.resolve();
  expect(container).toBeEmptyDOMElement();
});
