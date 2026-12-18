import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { RendicionTab } from './RendicionTab';
import { getSaldosPendientesRendicion, previsualizarLiquidacion, confirmarLiquidacion } from '../../services/courierApi';
import { proveedoresLiquidacionesService } from '../../services/proveedoresLiquidacionesService';
import { movilExpressService } from '../../services/movilExpressService';

vi.mock('../../services/courierApi', () => ({
  getSaldosPendientesRendicion: vi.fn(),
  previsualizarLiquidacion: vi.fn(),
  confirmarLiquidacion: vi.fn(),
  getLiquidacionesPorCourier: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../services/proveedoresLiquidacionesService', () => ({
  proveedoresLiquidacionesService: { couriers: vi.fn(), listar: vi.fn(), detalle: vi.fn(), billetera: vi.fn() },
}));
vi.mock('../../services/movilExpressService', () => ({
  movilExpressService: { obtener: vi.fn(), rendiciones: vi.fn() },
}));

afterEach(() => vi.clearAllMocks());

const propio = { courier_id: 7, nombre: 'propio', cantidad_pedidos: 1, saldo_final: 89000, desde: '2026-11-18' };
const movil = { courier_id: 277, nombre: 'Móvil Express', cantidad_pedidos: 3, saldo_final: -60000, desde: '2026-11-24' };
const desglose = {
  cantidad_pedidos: 1, total_dinero_courier: 109000, total_costo_servicios: 20000, total_cargos_perdida: 0, ajuste_manual: 0, saldo_final: 89000,
  detalle: [{ envio_id: 1, numero_pedido_visible: 'SOM-1001', cliente: 'Ana', estado: 'Entregado', metodo_pago: 'Efectivo', dinero_courier: 109000, costo_servicio: 20000, cargo_perdida_courier: 0 }],
};

function preparar({ saldos = [propio, movil], deliveries = [], conexion = { activo: true }, courier = { id: 277, nombre: 'Móvil Express' } } = {}) {
  getSaldosPendientesRendicion.mockResolvedValue(saldos);
  proveedoresLiquidacionesService.couriers.mockResolvedValue(deliveries);
  movilExpressService.obtener.mockResolvedValue({ conexion, courier });
  movilExpressService.rendiciones.mockResolvedValue({ rendiciones: [] });
  previsualizarLiquidacion.mockResolvedValue(desglose);
}
const fila = nombre => screen.getByText(nombre, { selector: 'strong' }).closest('li');

test('una sola lista: cada courier una vez, con Ajuste manual, Detalle y Rendir', async () => {
  preparar({ deliveries: [{ proveedor_id: 21, nombre: 'Delivery de MCG Vital', saldo: 20000, por_saldar: 0, pedidos_en_curso: 1 }] });
  render(<RendicionTab />);
  expect(await screen.findByText('Delivery de MCG Vital')).toBeInTheDocument();
  expect(screen.getAllByText('Móvil Express', { selector: 'strong' })).toHaveLength(1);
  for (const nombre of ['propio', 'Móvil Express', 'Delivery de MCG Vital']) {
    const li = fila(nombre);
    for (const boton of ['Ajuste manual', 'Detalle', 'Rendir']) expect(within(li).getByRole('button', { name: boton })).toBeInTheDocument();
  }
  // Ya no hay selector de courier ni fechas.
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.queryByText('Seleccionar courier...')).toBeNull();
  // Ni la sección suelta de Móvil Express.
  expect(screen.queryByText('Rendiciones de Móvil Express')).toBeNull();
});

test('Detalle lista los pedidos, costo de servicio, pérdidas, ajuste y el saldo final', async () => {
  preparar();
  render(<RendicionTab />);
  await screen.findByText('propio');
  fireEvent.click(within(fila('propio')).getByRole('button', { name: 'Detalle' }));
  await waitFor(() => expect(previsualizarLiquidacion).toHaveBeenCalledWith(expect.objectContaining({ courier_id: 7, fecha_desde: '2026-11-18', ajuste_manual: 0 })));
  expect(await screen.findByText('SOM-1001')).toBeInTheDocument();
  expect(screen.getByText('− Costo de servicio')).toBeInTheDocument();
  expect(screen.getByText('+ Cargos por pérdida')).toBeInTheDocument();
  expect(screen.getByText('± Ajuste manual')).toBeInTheDocument();
  expect(screen.getByText('Saldo de la liquidación')).toBeInTheDocument();
});

test('el detalle de Móvil Express incluye sus rendiciones adentro de la fila', async () => {
  preparar();
  render(<RendicionTab />);
  await screen.findByText('Móvil Express', { selector: 'strong' });
  fireEvent.click(within(fila('Móvil Express')).getByRole('button', { name: 'Detalle' }));
  expect(await screen.findByText('Rendiciones que informó Móvil Express')).toBeInTheDocument();
});

test('el ajuste manual se suma al saldo y se manda al rendir con la observación', async () => {
  preparar();
  confirmarLiquidacion.mockResolvedValue({ id: 1 });
  render(<RendicionTab />);
  await screen.findByText('propio');
  fireEvent.click(within(fila('propio')).getByRole('button', { name: 'Ajuste manual' }));
  fireEvent.change(screen.getByLabelText('Monto (Gs.)'), { target: { value: '5000' } });
  fireEvent.click(screen.getByLabelText('propio'));
  fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Peaje del viaje' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar ajuste' }));
  expect(await screen.findByText(/Incluye ajuste manual de −/)).toBeInTheDocument();
  await waitFor(() => expect(previsualizarLiquidacion).toHaveBeenLastCalledWith(expect.objectContaining({ ajuste_manual: -5000 })));

  fireEvent.click(within(fila('propio')).getByRole('button', { name: 'Rendir' }));
  const observacion = await screen.findByLabelText('Observación (opcional)');
  expect(observacion).toHaveValue('Peaje del viaje');
  fireEvent.change(observacion, { target: { value: 'Transferido el 18/12' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar rendición' }));
  await waitFor(() => expect(confirmarLiquidacion).toHaveBeenCalledWith(expect.objectContaining({
    courier_id: 7, fecha_desde: '2026-11-18', ajuste_manual: -5000, observacion: 'Transferido el 18/12',
  })));
  expect(await screen.findByText('Rendición con propio registrada.')).toBeInTheDocument();
});

test('sin nada pendiente lo dice', async () => {
  preparar({ saldos: [], conexion: null, courier: null });
  render(<RendicionTab />);
  expect(await screen.findByText('No hay pedidos entregados ni perdidos pendientes de rendir.')).toBeInTheDocument();
});
