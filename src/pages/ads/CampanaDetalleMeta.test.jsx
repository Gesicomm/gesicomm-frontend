import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AdsEnVivo from './AdsEnVivo';
import { api } from '../../utils/api';
import { verificarSesion } from '../../utils/auth';

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../../utils/auth', () => ({ verificarSesion: vi.fn() }));

const meta = (gasto, compras) => ({ gasto, compras, valor: compras * 150000, mensajes: 0, costo_por_compra: compras ? gasto / compras : null, roas: compras ? (compras * 150000) / gasto : null });
const real = (entregados, gasto) => ({ pedidos: entregados + 1, confirmados: entregados + 1, entregados, cancelados: 1, facturacion: entregados * 150000, ganancia: entregados * 50000 - gasto, costo_por_venta: entregados ? gasto / entregados : null, ganancia_por_venta: null, roas: null });

const detalle = {
  currency: 'PYG',
  ventas_por_anuncio: false,
  sin_conjunto: null,
  campana: {
    id: '456', nombre: '7 | Crema | Web | CONVERSION | ABO', estado: 'ACTIVE', estado_editable: 'ACTIVE',
    objetivo_texto: 'Ventas', tipo_presupuesto: 'ABO', presupuesto: null, producto: 'Crema', canal: 'Web', fase: 'CONVERSION',
    meta: meta(132000, 20), reales: real(2, 132000),
  },
  conjuntos: [
    { id: '12', nombre: 'Hombres +40', estado: 'PAUSED', estado_editable: 'PAUSED', presupuesto: { monto: 100000, tipo: 'diario' },
      publico: { abierto: false, sexo: 'Hombres', edad: '40–65+', audiencias: [], intereses: [], excluidas: [], ubicacion: null },
      meta: meta(33000, 2), reales: real(0, 33000), anuncios: [] },
    { id: '11', nombre: 'Abierto', estado: 'ACTIVE', estado_editable: 'ACTIVE', presupuesto: { monto: 100000, tipo: 'diario' },
      publico: { abierto: true, ubicacion: 'PY', audiencias: [], intereses: [], excluidas: [] },
      meta: meta(99000, 18), reales: real(2, 99000),
      anuncios: [
        { id: '102', nombre: 'Anuncio B', estado: 'ACTIVE', estado_editable: 'ACTIVE', miniatura: null, meta: meta(44000, 8), reales: null },
        { id: '101', nombre: 'Anuncio A', estado: 'ACTIVE', estado_editable: 'ACTIVE', miniatura: null, meta: meta(55000, 10), reales: null },
      ] },
  ],
};

describe('Publicidad: detalle de campaña', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verificarSesion.mockResolvedValue({ id: 3, rol: 'usuario' });
    api.get.mockResolvedValue({ tiendas: [{ id: 7, nombre: 'Tienda', business_id: '10', business_name: 'BM' }] });
    api.post.mockImplementation(async (path) => {
      if (path === '/api/meta/filters') return { businesses: [{ id: '10', name: 'BM' }], ad_accounts: [{ id: 'act_123', name: 'Cuenta', business: { id: '10' } }] };
      if (path === '/api/meta/campaigns') return { campaigns: [{ id: '456', name: 'Campaña', status: 'ACTIVE', type: 'web', metrics: { presupuesto: 0, importe_gastado: 0, compras: 0, costo_por_compra: 0, roas: 0, valor_conversion: 0, porcentaje_conversion: 0 } }], paging: null };
      if (path === '/api/meta/campaign-detail') return detalle;
      if (path === '/api/meta/campaign-status') return { id: '11', status: 'PAUSED' };
      return {};
    });
  });

  it('muestra la ficha, los conjuntos del más rentable y las ventas de las dos fuentes', async () => {
    render(<AdsEnVivo />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver conjuntos y anuncios' }));
    expect(await screen.findByRole('heading', { name: detalle.campana.nombre })).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/api/meta/campaign-detail', expect.objectContaining({ store_id: 7, ad_account_id: 'act_123', campaign_id: '456' }));
    expect(screen.getByText('Ventas')).toBeTruthy();
    expect(screen.getByText('Conversión')).toBeTruthy();
    expect(screen.getAllByText('Según Meta').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Reales de Gesicom').length).toBeGreaterThan(0);

    const conjuntos = screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent).filter(t => ['Abierto', 'Hombres +40'].includes(t));
    expect(conjuntos).toEqual(['Abierto', 'Hombres +40']);
    // Dentro del conjunto, el anuncio con menor costo por compra va primero.
    const anuncios = screen.getAllByText(/^Anuncio [AB]$/).map(n => n.textContent);
    expect(anuncios).toEqual(['Anuncio B', 'Anuncio A']);
    expect(screen.getAllByText(/utm_term=\{\{ad\.id\}\}/).length).toBeGreaterThan(0);
  });

  it('apaga un conjunto con confirmación y vuelve a la lista', async () => {
    render(<AdsEnVivo />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver conjuntos y anuncios' }));
    const conjunto = (await screen.findByRole('heading', { name: 'Abierto', level: 4 })).closest('li');
    fireEvent.click(within(conjunto).getAllByRole('button', { name: 'Apagar' })[0]);
    expect(api.post).not.toHaveBeenCalledWith('/api/meta/campaign-status', expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Sí, apagar' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/meta/campaign-status', {
      store_id: 7, ad_account_id: 'act_123', nivel: 'adset', objeto_id: '11', status: 'PAUSED',
    }));
    fireEvent.click(screen.getByRole('button', { name: /Volver a campañas/ }));
    expect(await screen.findByRole('button', { name: 'Ver conjuntos y anuncios' })).toBeTruthy();
  });
});
