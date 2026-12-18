import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CoberturaProveedor from './CoberturaProveedor';
import { vitrinaService } from '../../services/vitrinaService';

vi.mock('../../services/vitrinaService', () => ({ vitrinaService: { coberturaProveedor: vi.fn() } }));

beforeEach(() => vi.clearAllMocks());

describe('Mi catálogo: a dónde entrega el proveedor', () => {
  it('muestra sus zonas con el costo de envío', async () => {
    vitrinaService.coberturaProveedor.mockResolvedValue({
      proveedor: 'AMG',
      zonas: [{ zona: 'Lambaré (Central)', tipo_cobertura: 'CIUDAD', costo: 15000, tipo_pago: 'Ambos' }, { zona: 'Resto del país', tipo_cobertura: 'RESTO_PAIS', costo: 35000, tipo_pago: 'Contra entrega' }],
    });
    render(<CoberturaProveedor proveedor="AMG" />);
    expect(await screen.findByRole('heading', { name: 'A dónde entrega AMG' })).toBeTruthy();
    expect(screen.getByText('Lambaré (Central)')).toBeTruthy();
    expect(screen.getByText('Resto del país (solo contra entrega)')).toBeTruthy();
    expect(vitrinaService.coberturaProveedor).toHaveBeenCalledWith('AMG');
  });

  it('si no cargó zonas, avisa que se usan las ciudades de la tienda', async () => {
    vitrinaService.coberturaProveedor.mockResolvedValue({ proveedor: 'AMG', zonas: [] });
    render(<CoberturaProveedor proveedor="AMG" />);
    expect(await screen.findByText(/Todavía no cargó a dónde llega/)).toBeTruthy();
  });

  it('sin proveedor elegido no consulta nada', () => {
    const { container } = render(<CoberturaProveedor proveedor="" />);
    expect(container.textContent).toBe('');
    expect(vitrinaService.coberturaProveedor).not.toHaveBeenCalled();
  });

  it('si la tienda no está conectada, avisa y lleva a conectarse', async () => {
    vitrinaService.coberturaProveedor.mockResolvedValue({ proveedor: 'MCG Vital', conectado: false, zonas: [{ zona: 'Asunción', tipo_cobertura: 'CIUDAD', costo: 20000, tipo_pago: 'Ambos' }] });
    render(<MemoryRouter><CoberturaProveedor proveedor="MCG Vital" /></MemoryRouter>);
    expect(await screen.findByText(/primero conectá tu tienda con MCG Vital/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Conectar en Mi negocio → Proveedor' }).getAttribute('href')).toBe('/mi-tienda?tab=raha');
  });

  it('conectada no muestra el aviso', async () => {
    vitrinaService.coberturaProveedor.mockResolvedValue({ proveedor: 'MCG Vital', conectado: true, zonas: [] });
    render(<MemoryRouter><CoberturaProveedor proveedor="MCG Vital" /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'A dónde entrega MCG Vital' })).toBeTruthy();
    expect(screen.queryByText(/primero conectá/)).toBeNull();
  });
});
