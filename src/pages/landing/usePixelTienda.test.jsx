import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';

vi.mock('../../services/landingPublicaService', () => ({ registrarEventoLanding: vi.fn() }));
import { registrarEventoLanding } from '../../services/landingPublicaService';
import { usePixelTienda } from './usePixelTienda';

const data = { meta: { pixel_id: '123' } };
let navegar;
function Pagina({ datos = data, listo = true }) {
  navegar = useNavigate();
  usePixelTienda(undefined, datos, listo);
  return null;
}
const montar = (props) => render(<MemoryRouter initialEntries={['/catalogo']}><Pagina {...props} /></MemoryRouter>);
const pageviews = () => window.fbq.mock.calls.filter(c => c[0] === 'trackSingle' && c[2] === 'PageView');

beforeEach(() => {
  document.cookie = '_fbp=fb.1.6.789; path=/';
  window.fbq = vi.fn();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); delete window.fbq; });

describe('usePixelTienda', () => {
  it('apaga el PageView automático de Meta, que duplicaba el de la tienda', () => {
    montar();
    expect(window.fbq.disablePushState).toBe(true);
  });

  it('manda un PageView por página, con el mismo event_id al Pixel y al servidor', async () => {
    montar();
    expect(pageviews()).toHaveLength(1);
    await waitFor(() => expect(registrarEventoLanding).toHaveBeenCalledTimes(1));
    expect(registrarEventoLanding.mock.calls[0][1]).toMatchObject({
      event_name: 'PageView', event_id: pageviews()[0][4].eventID, fbp: 'fb.1.6.789',
    });
    act(() => navegar('/producto'));
    expect(pageviews()).toHaveLength(2);
  });

  it('cambiar un filtro de la misma página no cuenta otra vista', () => {
    montar();
    act(() => navegar('/catalogo?categoria=cocina'));
    expect(pageviews()).toHaveLength(1);
  });

  it('no manda nada hasta que la página está lista', () => {
    montar({ datos: null, listo: false });
    expect(window.fbq).not.toHaveBeenCalled();
  });
});
