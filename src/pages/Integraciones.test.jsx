import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import Integraciones from './Integraciones';
import { api } from '../utils/api';
import { verificarSesion } from '../utils/auth';

vi.mock('../utils/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));
vi.mock('../utils/auth', () => ({ verificarSesion: vi.fn() }));
vi.mock('./ShopifyIntegration', () => ({ default: () => <p>Shopify</p> }));
vi.mock('../components/integraciones/CanalesIntegracionHub', () => ({ default: () => <p>Hub de canales</p> }));

function UbicacionActual() {
  const loc = useLocation();
  return <output data-testid="url">{`${loc.pathname}${loc.search}`}</output>;
}

const renderizar = (entrada = { pathname: '/integraciones', state: { proveedor: 'meta' } }) => render(
  <MemoryRouter initialEntries={[entrada]}>
    <Routes>
      <Route path="/integraciones" element={<><Integraciones /><UbicacionActual /></>} />
    </Routes>
  </MemoryRouter>,
);

describe('Integraciones: elegir portafolios de Meta', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    verificarSesion.mockResolvedValue({ id: 1, nombre: 'Propietario', rol: 'usuario' });
    api.get.mockImplementation(async (ruta) => {
      if (ruta === '/api/meta/stores') return { tiendas: [] };
      if (ruta === '/api/meta/pendiente') {
        return {
          pendiente: true,
          portafolios: [
            { id: '10', nombre: 'Callback Dev', conectado: false },
            { id: '20', nombre: 'Tienda Asunción', conectado: false },
          ],
        };
      }
      return {};
    });
    api.post.mockResolvedValue({ conectados: 1 });
  });

  it('permite elegir solo un portafolio y empieza sin selección', async () => {
    renderizar();
    expect(await screen.findByText('Elegí el portafolio de tu tienda')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);

    const conectar = screen.getByRole('button', { name: 'Conectar portafolio' });
    expect(conectar).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/Callback Dev/));
    fireEvent.click(screen.getByLabelText(/Tienda Asunción/));
    expect(screen.getByLabelText(/Callback Dev/)).not.toBeChecked();
    fireEvent.click(conectar);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/meta/pendiente/confirmar', { business_ids: ['20'] }));
    expect(await screen.findByText('Tienda conectada exitosamente.')).toBeTruthy();
    expect(screen.queryByText('Elegí el portafolio de tu tienda')).toBeNull();
  });

  it('sin nada pendiente no muestra el selector', async () => {
    api.get.mockImplementation(async (ruta) => (ruta === '/api/meta/stores' ? { tiendas: [] } : { pendiente: false }));
    renderizar();
    expect(await screen.findByText('No tenés ninguna tienda de Meta conectada todavía.')).toBeTruthy();
    expect(screen.queryByText('Elegí el portafolio de tu tienda')).toBeNull();
  });

  it('solo lectura no permite conectar', async () => {
    verificarSesion.mockResolvedValue({ id: 2, rol: 'colaborador', tiendaId: 7, accesos: { configuracion: 'ver' } });
    renderizar();
    expect(await screen.findByRole('button', { name: 'Conectar portafolio' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Conectar tienda' })).toBeDisabled();
  });

  it('al volver de Meta muestra el aviso y deja la URL limpia', async () => {
    api.get.mockImplementation(async (ruta) => (ruta === '/api/meta/stores' ? { tiendas: [] } : { pendiente: false }));
    renderizar({ pathname: '/integraciones', search: '?meta_error=Permiso%20denegado' });
    expect(await screen.findByText('Permiso denegado')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/integraciones'));
  });
});

describe('Integraciones: pestañas sin estado en la URL', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    verificarSesion.mockResolvedValue({ id: 1, rol: 'usuario' });
    api.get.mockResolvedValue({ tiendas: [] });
  });

  it('abre en conexiones externas por defecto y recuerda la pestaña en la sesión', async () => {
    renderizar({ pathname: '/integraciones' });
    expect(await screen.findByText('Hub de canales')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Shopify/ }));
    expect(await screen.findByText('Shopify', { selector: 'p' })).toBeTruthy();
    expect(screen.getByTestId('url').textContent).toBe('/integraciones');
    expect(sessionStorage.getItem('gc-integraciones-tab')).toBe('shopify');
  });
});
