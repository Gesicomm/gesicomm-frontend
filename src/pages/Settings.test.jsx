import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import Settings from './Settings';
import { verificarSesion } from '../utils/auth';

vi.mock('../utils/auth', () => ({ verificarSesion: vi.fn() }));
vi.mock('../components/PrivacidadDatosCard', () => ({ default: () => null }));
vi.mock('../components/PerfilModal', () => ({ default: () => null }));
vi.mock('../components/PersonasPermisos', () => ({ default: () => <p>Personas y permisos</p> }));

function DestinoIntegraciones() {
  const loc = useLocation();
  return <output data-testid="destino">{JSON.stringify({ ruta: `${loc.pathname}${loc.search}`, estado: loc.state })}</output>;
}

const renderizar = (url = '/configuracion') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/configuracion" element={<Settings />} />
      <Route path="/integraciones" element={<DestinoIntegraciones />} />
    </Routes>
  </MemoryRouter>,
);

describe('Configuración (sin integraciones)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verificarSesion.mockResolvedValue({ id: 1, nombre: 'Propietario', rol: 'usuario', tiendaId: 7 });
  });

  it('muestra solo cuenta y equipo, sin pestaña de Integraciones', async () => {
    renderizar();
    expect(await screen.findByText('Personas y permisos')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Configuración' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Integraciones/ })).toBeNull();
  });

  it('un enlace viejo a la pestaña de integraciones abre /integraciones con el proveedor en el estado', async () => {
    renderizar('/configuracion?tab=integracion&proveedor=shopify');
    const destino = await screen.findByTestId('destino');
    await waitFor(() => {
      const d = JSON.parse(destino.textContent);
      expect(d.ruta).toBe('/integraciones');
      expect(d.estado.proveedor).toBe('shopify');
    });
  });

  it('el aviso de Meta que llegue a /configuracion se reenvía a /integraciones', async () => {
    renderizar('/configuracion?meta_error=Sin%20permiso');
    const destino = await screen.findByTestId('destino');
    const d = JSON.parse(destino.textContent);
    expect(d.ruta).toBe('/integraciones');
    expect(d.estado).toMatchObject({ proveedor: 'meta', metaError: 'Sin permiso' });
  });
});
