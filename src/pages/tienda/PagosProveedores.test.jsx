import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PagosProveedores from './PagosProveedores';

const servicio = vi.hoisted(() => ({ pendientes: vi.fn(), pagar: vi.fn(async () => ({})), reenviar: vi.fn(async () => ({})), descargarComprobante: vi.fn() }));
vi.mock('../../services/proveedoresPagosService', () => ({ proveedoresPagosService: servicio }));
vi.mock('../../services/proveedoresLiquidacionesService', () => ({ proveedoresLiquidacionesService: {} }));

const cuenta = { banco: 'Banco Itaú', titular: 'MCG Vital SA', documento: '80012345-6', cuenta: '123456789', alias: null };
const manana = new Date(Date.now() + 20 * 3600e3).toISOString();
const pedido = (id, ref, importe, extra = {}) => ({ id, referencia: ref, cliente: 'Ana', unidades: 1, importe, total_pedido: 36300, pagar_antes: manana, pago_id: null, pago_estado: null, pago_observacion: null, ...extra });

beforeEach(() => vi.clearAllMocks());

describe('Pagos a proveedores', () => {
  it('sin nada pendiente no ocupa lugar', async () => {
    servicio.pendientes.mockResolvedValue({ proveedores: [] });
    const { container } = render(<PagosProveedores />);
    await waitFor(() => expect(servicio.pendientes).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('muestra a dónde transferir y paga varios pedidos con un comprobante', async () => {
    servicio.pendientes.mockResolvedValue({ proveedores: [{ proveedor_id: 17, proveedor: 'MCG Vital', logo_url: null, datos_cobro: cuenta,
      por_pagar: [pedido(4, 'SOM-1001', 60000), pedido(5, 'SOM-1002', 30000)], en_revision: [], total_por_pagar: 90000 }] });
    const { container } = render(<PagosProveedores />);
    expect(await screen.findByText('MCG Vital SA')).toBeTruthy();
    expect(screen.getByText('123456789')).toBeTruthy();
    const boton = screen.getByRole('button', { name: /Pagar .*90\.000 y enviar comprobante/ });
    fireEvent.click(screen.getByRole('checkbox', { name: /SOM-1002/ }));
    expect(screen.getByRole('button', { name: /Pagar .*60\.000/ })).toBe(boton);
    const archivo = new File(['%PDF-'], 'transferencia.pdf', { type: 'application/pdf' });
    fireEvent.change(container.querySelector('input[type=file]'), { target: { files: [archivo] } });
    fireEvent.submit(boton.closest('form'));
    await waitFor(() => expect(servicio.pagar).toHaveBeenCalledWith({ proveedor_id: 17, pedidos: [4], archivo }));
    expect(servicio.pendientes).toHaveBeenCalledTimes(2);
  });

  it('pago observado: muestra el motivo y deja subir otro comprobante; en revisión, espera', async () => {
    servicio.pendientes.mockResolvedValue({ proveedores: [{ proveedor_id: 17, proveedor: 'MCG Vital', logo_url: null, datos_cobro: null,
      por_pagar: [pedido(4, 'SOM-1001', 60000, { pago_id: 9, pago_estado: 'Observado', pago_observacion: 'Faltan 10.000' })],
      en_revision: [pedido(6, 'SOM-1003', 30000, { pago_id: 10, pago_estado: 'Enviado' })], total_por_pagar: 60000 }] });
    const { container } = render(<PagosProveedores />);
    expect(await screen.findByText(/«Faltan 10\.000»/)).toBeTruthy();
    expect(screen.getByText(/todavía no cargó su cuenta/)).toBeTruthy();
    expect(screen.getByText(/Pago #10: MCG Vital tiene que confirmar/)).toBeTruthy();
    const archivo = new File(['%PDF-'], 'nuevo.pdf', { type: 'application/pdf' });
    fireEvent.change(container.querySelector('.pp-observado input[type=file]'), { target: { files: [archivo] } });
    fireEvent.submit(container.querySelector('.pp-observado'));
    await waitFor(() => expect(servicio.reenviar).toHaveBeenCalledWith(9, archivo));
  });
});

describe('Alias de transferencia', () => {
  it('muestra el tipo del alias junto a la cuenta', async () => {
    servicio.pendientes.mockResolvedValue({ proveedores: [{ proveedor_id: 17, proveedor: 'MCG Vital', logo_url: null,
      datos_cobro: { ...cuenta, alias_tipo: 'CELULAR', alias: '0981123456' },
      por_pagar: [pedido(4, 'SOM-1001', 60000)], en_revision: [], total_por_pagar: 60000 }] });
    render(<PagosProveedores />);
    expect(await screen.findByText('Alias (celular)')).toBeTruthy();
    expect(screen.getByText('0981123456')).toBeTruthy();
  });
});
