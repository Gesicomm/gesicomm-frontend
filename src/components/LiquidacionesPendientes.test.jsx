import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LiquidacionesPendientes from './LiquidacionesPendientes';

const servicio = vi.hoisted(() => ({
  listar: vi.fn(), detalle: vi.fn(), confirmar: vi.fn(), observarPago: vi.fn(), subirComprobante: vi.fn(), descargarComprobante: vi.fn(),
}));
vi.mock('../services/proveedoresLiquidacionesService', () => ({ proveedoresLiquidacionesService: servicio }));

const fila = (extra) => ({ id: 9, saldo: 55000, contraparte: 'AMG', accion: null, pagar_antes: '2026-12-20T15:00:00Z', vencida: false, tienda_bloqueada: false, ...extra });
const mostrar = () => render(<MemoryRouter><LiquidacionesPendientes /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom no abre <dialog> con showModal.
  HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
});

describe('Liquidaciones pendientes en el panel de la tienda', () => {
  it('si le toca pagar, muestra el aviso con el botón de enviar comprobante', async () => {
    servicio.listar.mockResolvedValue({ items: [fila({ accion: 'PAGAR' })] });
    servicio.subirComprobante.mockResolvedValue({});
    mostrar();
    expect(await screen.findByRole('heading', { name: /Tenés que pagarle Gs.\s55\.000 a AMG/ })).toBeInTheDocument();
    const archivo = new File(['x'], 'pago.png', { type: 'image/png' });
    servicio.listar.mockResolvedValue({ items: [] });
    fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [archivo] } });
    await waitFor(() => expect(servicio.subirComprobante).toHaveBeenCalledWith(9, archivo));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Tenés que pagarle/ })).not.toBeInTheDocument());
  });

  it('vencido el plazo, dice que no puede vender productos de ese proveedor', async () => {
    servicio.listar.mockResolvedValue({ items: [fila({ accion: 'PAGAR', vencida: true })] });
    mostrar();
    expect(await screen.findByRole('heading', { name: 'No podés vender productos de AMG' })).toBeInTheDocument();
  });

  it('si el proveedor le pagó, pide confirmar el pago en grande', async () => {
    servicio.listar.mockResolvedValue({ items: [fila({ accion: 'CONFIRMAR', saldo: -10000 })] });
    servicio.confirmar.mockResolvedValue({});
    mostrar();
    expect(await screen.findByRole('heading', { name: 'Confirmá el pago de AMG' })).toBeInTheDocument();
    expect(screen.getByText(/^Gs.\s10\.000$/)).toBeInTheDocument();
    servicio.listar.mockResolvedValue({ items: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Sí, recibí el pago' }));
    await waitFor(() => expect(servicio.confirmar).toHaveBeenCalledWith(9));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Confirmá el pago de AMG' })).not.toBeInTheDocument());
  });

  it('puede avisar que el pago no llegó', async () => {
    servicio.listar.mockResolvedValue({ items: [fila({ accion: 'CONFIRMAR' })] });
    servicio.observarPago.mockResolvedValue({});
    mostrar();
    fireEvent.click(await screen.findByRole('button', { name: 'No me llegó' }));
    fireEvent.change(screen.getByLabelText('¿Qué pasó con el pago?'), { target: { value: 'No llegó la transferencia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Avisar que no llegó' }));
    await waitFor(() => expect(servicio.observarPago).toHaveBeenCalledWith(9, 'No llegó la transferencia'));
  });

  it('sin nada pendiente no muestra nada, y si falla la carga tampoco', async () => {
    servicio.listar.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }));
    const { container } = mostrar();
    await waitFor(() => expect(servicio.listar).toHaveBeenCalledWith({ estado: 'pendientes' }));
    expect(container).toBeEmptyDOMElement();
  });
});
