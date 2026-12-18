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
    { zona: 'Luque (Central)', ciudad: 'Luque', departamento: 'Central', tipo_cobertura: 'CIUDAD', costo: 25000, tipo_pago: 'Ambos', rango_min: 1, rango_max: null },
    { zona: 'Asunción (Asunción)', ciudad: 'Asunción', departamento: 'Asunción', tipo_cobertura: 'CIUDAD', costo: 20000, tipo_pago: 'Ambos', rango_min: 1, rango_max: null, tiempo_entrega_min_hs: 24, tiempo_entrega_max_hs: 48 },
    { zona: 'Central', ciudad: 'Central', departamento: 'Central', tipo_cobertura: 'RESTO_DEPARTAMENTO', costo: 30000, tipo_pago: 'Al Recibir', rango_min: 1, rango_max: 5 },
    { zona: 'Resto del país', ciudad: 'Resto del país', departamento: null, tipo_cobertura: 'RESTO_PAIS', costo: 45000, tipo_pago: 'Ambos', rango_min: 1, rango_max: null },
  ],
  entrega: { delivery_propio: true, dias_de_salida: ['lunes', 'martes', 'sábado'], horarios_de_salida: ['14:00', '18:00'], corte_minutos: 30, notas: 'Sábados solo a la mañana' },
  cobro: { modo: 'LIQUIDACION', dias_de_liquidacion: ['lunes'] },
};

test('busca con el texto que recibe y avisa cuántos encontró', async () => {
  vitrinaService.proveedores.mockResolvedValue([mcg]);
  const onResultados = vi.fn();
  const { rerender } = render(<ProveedoresGesicom busqueda="" onResultados={onResultados} />);
  expect(await screen.findByText('MCG Vital')).toBeInTheDocument();
  expect(screen.getByText('Sin conectar')).toBeInTheDocument();
  expect(onResultados).toHaveBeenLastCalledWith(1);
  vitrinaService.proveedores.mockResolvedValue([]);
  rerender(<ProveedoresGesicom busqueda="vital" onResultados={onResultados} />);
  await waitFor(() => expect(vitrinaService.proveedores).toHaveBeenLastCalledWith('vital'));
  await waitFor(() => expect(onResultados).toHaveBeenLastCalledWith(0));
});

test('ver detalles muestra tarifario y condiciones; conectar exige aceptar', async () => {
  vitrinaService.proveedores.mockResolvedValue([mcg]);
  vitrinaService.proveedor.mockResolvedValue(detalle);
  vitrinaService.conectarProveedor.mockResolvedValue({ ...detalle, conectado: true, conectado_en: '2026-12-18T18:00:00Z' });
  render(<ProveedoresGesicom />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver detalles y conectar' }));

  const asuncion = await screen.findByRole('list', { name: 'Envíos en Asunción' });
  expect(asuncion).toHaveTextContent('Asunción');
  expect(asuncion).toHaveTextContent('Llega en 1 a 2 días');
  const central = screen.getByRole('list', { name: 'Envíos en Central' });
  const filas = within(central).getAllByRole('listitem');
  expect(filas[0]).toHaveTextContent('Luque');
  expect(filas[1]).toHaveTextContent('Otras ciudades de Central');
  expect(filas[1]).toHaveTextContent('Solo contra entrega');
  expect(filas[1]).toHaveTextContent('Hasta 5 unidades');
  const grupos = screen.getAllByRole('heading', { level: 5 }).map(h => h.textContent);
  expect(grupos).toEqual(['Asunción', 'Central', 'Resto del país']);
  expect(screen.getByText('Gs. 20.000', { selector: 'dd' })).toBeInTheDocument();
  expect(screen.getByText('lunes, martes y sábado', { exact: false })).toBeInTheDocument();
  expect(screen.getByText('Sábados solo a la mañana', { exact: false })).toBeInTheDocument();
  expect(screen.getByText(/liquidación que se cierra los lunes/)).toBeInTheDocument();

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
