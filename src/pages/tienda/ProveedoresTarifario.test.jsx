import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import ProveedoresTarifario from './ProveedoresTarifario';
import { vitrinaService } from '../../services/vitrinaService';

vi.mock('../../services/vitrinaService', () => ({ vitrinaService: { proveedoresDelivery: vi.fn() } }));
afterEach(() => vi.clearAllMocks());

const mcg = {
  id: 21, nombre: 'MCG Vital', logo_url: null, productos: 135, a_la_venta: true,
  tarifas: [
    { zona: 'Asunción (Asunción)', tipo_cobertura: 'CIUDAD', costo: 20000, tipo_pago: 'Ambos', rango_min: 1, rango_max: null, tiempo_entrega_min_hs: 24, tiempo_entrega_max_hs: 48 },
    { zona: 'Resto de Central', tipo_cobertura: 'RESTO_DEPARTAMENTO', costo: 30000, tipo_pago: 'Al Recibir', rango_min: 1, rango_max: 5 },
  ],
};

test('muestra el tarifario de delivery de cada proveedor por zona', async () => {
  vitrinaService.proveedoresDelivery.mockResolvedValue([mcg, { id: 30, nombre: 'Sin Zonas', productos: 4, a_la_venta: false, tarifas: [] }]);
  render(<ProveedoresTarifario />);
  expect(await screen.findByText('MCG Vital')).toBeInTheDocument();
  expect(screen.getByText(/Entrega en 2 zonas · envío desde/)).toBeInTheDocument();
  expect(screen.getByText(/Sus productos no se pueden vender hasta que lo haga/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ver tarifario de delivery' }));
  const filas = screen.getAllByRole('row');
  expect(filas[1]).toHaveTextContent('Asunción (Asunción)');
  expect(filas[1]).toHaveTextContent('Contra entrega o pagado antes');
  expect(filas[1]).toHaveTextContent('24 a 48 h');
  expect(filas[1]).toHaveTextContent('20.000');
  expect(filas[2]).toHaveTextContent('Resto del departamento');
  expect(filas[2]).toHaveTextContent('Solo contra entrega');
  expect(filas[2]).toHaveTextContent('1 a 5');
});

test('con un solo proveedor el tarifario arranca abierto', async () => {
  vitrinaService.proveedoresDelivery.mockResolvedValue([mcg]);
  render(<ProveedoresTarifario />);
  expect(await screen.findByRole('table', { name: 'Tarifario de delivery de MCG Vital' })).toBeInTheDocument();
});

test('sin proveedores no muestra nada', async () => {
  vitrinaService.proveedoresDelivery.mockResolvedValue([]);
  const { container } = render(<ProveedoresTarifario />);
  await Promise.resolve();
  expect(container).toBeEmptyDOMElement();
});
