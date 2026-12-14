import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ProveedoresLiquidaciones from './ProveedoresLiquidaciones';

const servicio = vi.hoisted(() => ({
  listar: vi.fn(), detalle: vi.fn(), datosCobro: vi.fn(async () => null), guardarDatosCobro: vi.fn(),
}));
vi.mock('../../services/proveedoresLiquidacionesService', () => ({ proveedoresLiquidacionesService: servicio }));

const cuenta = { banco: 'Banco Itaú', titular: 'MCG Vital SA', documento: '80012345-6', cuenta: '123456789', alias: null };
const base = {
  id: 7, estado: 'Cerrada', periodo_desde: '2026-12-07T03:00:00Z', cerrada_en: '2026-12-11T19:00:00Z', proveedor: 'MCG Vital', tienda: 'Sommiix',
  saldo: 13700, comision_pct: 0, comision_monto: 0, cierre_automatico: null, observacion: null,
  totales: { cobrado_por_proveedor: 0, productos: 13700, envios: 0, viajes_en_falso: 0, ajustes: 0 },
  movimientos: [], comprobantes: [], eventos: [],
  acciones: { cerrar: false, ajustar: false, observar_pedido: true, subir_comprobante: true, confirmar: false, observar_pago: false },
};

beforeEach(() => vi.clearAllMocks());

describe('Liquidaciones con proveedores: datos de cobro', () => {
  it('cuando paga la tienda, muestra a qué cuenta del proveedor transferir', async () => {
    servicio.detalle.mockResolvedValue({ ...base, cobro: { de: 'PROVEEDOR', datos: cuenta } });
    render(<ProveedoresLiquidaciones abrir={7} />);
    expect(await screen.findByRole('heading', { name: 'A dónde transferir' })).toBeTruthy();
    expect(screen.getByText('123456789')).toBeTruthy();
    expect(screen.getByText('MCG Vital SA')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Copiar datos/ })).toBeTruthy();
  });

  it('si el proveedor no los cargó, lo dice en vez de dejar a la tienda sin saber', async () => {
    servicio.detalle.mockResolvedValue({ ...base, cobro: { de: 'PROVEEDOR', datos: null } });
    render(<ProveedoresLiquidaciones abrir={7} />);
    expect(await screen.findByText(/todavía no cargó sus datos de cobro/)).toBeTruthy();
  });

  it('cuando cobra la tienda y no tiene datos, los carga ahí mismo y se recarga el detalle', async () => {
    const pagaProveedor = { ...base, saldo: -5000, acciones: { ...base.acciones, subir_comprobante: false } };
    servicio.detalle
      .mockResolvedValueOnce({ ...pagaProveedor, cobro: { de: 'TIENDA', datos: null } })
      .mockResolvedValueOnce({ ...pagaProveedor, cobro: { de: 'TIENDA', datos: cuenta } });
    servicio.guardarDatosCobro.mockResolvedValue(cuenta);
    render(<ProveedoresLiquidaciones abrir={7} />);
    expect(await screen.findByText(/te tiene que pagar y no sabe a qué cuenta/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Banco'), { target: { value: cuenta.banco } });
    fireEvent.change(screen.getByLabelText('Titular de la cuenta'), { target: { value: cuenta.titular } });
    fireEvent.change(screen.getByLabelText('CI o RUC del titular'), { target: { value: cuenta.documento } });
    fireEvent.change(screen.getByLabelText('Número de cuenta'), { target: { value: cuenta.cuenta } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de cobro' }));
    await waitFor(() => expect(servicio.guardarDatosCobro).toHaveBeenCalledWith({ ...cuenta, alias: '', alias_tipo: '' }));
    expect(await screen.findByText('MCG Vital ve estos datos para transferirte.')).toBeTruthy();
    expect(servicio.detalle).toHaveBeenCalledTimes(2);
  });
});
