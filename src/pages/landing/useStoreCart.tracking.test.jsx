import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const trackearEvento = vi.fn();
const registrarEventoLanding = vi.fn().mockResolvedValue(undefined);

vi.mock('../../lib/metaPixel', () => ({
  generarEventId: () => 'ev-1',
  leerCookiesFacebook: () => ({ fbc: null, fbp: 'fb.1.2.3' }),
  trackearEvento: (...a) => trackearEvento(...a),
}));
vi.mock('../../lib/googleAnalytics', () => ({ trackearEventoGA: vi.fn() }));
vi.mock('../../lib/tiktokPixel', () => ({ trackearEventoTikTok: vi.fn() }));
vi.mock('../../services/landingPublicaService', () => ({
  registrarEventoLanding: (...a) => registrarEventoLanding(...a),
  recalcularCarritoLanding: vi.fn().mockResolvedValue({ total: 100000, descuentos_aplicados: [] }),
  crearCheckoutLanding: vi.fn().mockResolvedValue({ pedido_id: 9, numero_pedido: 12, numero_pedido_tienda: 1, tienda_id: 9, tienda_nombre: 'Alibaguay', numero_pedido_visible: 'ALI-1001', monto: 100000, seguimiento_url: 'https://proveedores.example.test/seguimiento-pedido#9.1234.firma' }),
  validarCuponLanding: vi.fn(),
}));

const { useStoreCart } = await import('./useStoreCart');
const { crearCheckoutLanding, recalcularCarritoLanding } = await import('../../services/landingPublicaService');

const item = { tipo: 'producto', referencia_id: 7, content_id: 'producto-7', nombre: 'Remera', precio: 50000, imagenes: [] };
const wrapper = ({ children }) => <MemoryRouter>{children}</MemoryRouter>;

function nombresTrackeados() {
  return trackearEvento.mock.calls.map(c => c[0]);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  trackearEvento.mockClear();
  registrarEventoLanding.mockClear();
});

describe('useStoreCart — InitiateCheckout', () => {
  it.each(['efectivo', 'contra_entrega'])('confirma sin descuento anticipado con el método %s', async (metodo) => {
    const { result } = renderHook(() => useStoreCart('tienda', {}, [item]), { wrapper });
    act(() => result.current.agregarAlCarrito({ item, cantidad: 1, precio: 45000, descuentoBotonPct: 10, precioAntesBoton: 50000 }));
    // La confirmación vuelve a comprobar el método, incluso sin un evento change previo.
    await act(async () => result.current.confirmarPedido({ nombre_cliente: 'Ana', payment_method: metodo }));
    const pct = undefined;
    expect(recalcularCarritoLanding).toHaveBeenLastCalledWith('tienda', [expect.objectContaining({ descuento_boton_pct: pct })]);
    expect(crearCheckoutLanding).toHaveBeenLastCalledWith('tienda', expect.objectContaining({
      payment_method: metodo, items: [expect.objectContaining({ descuento_boton_pct: pct })],
    }));
  });

  it('sale al iniciar el checkout, con el valor del carrito, y una sola vez por carrito', () => {
    const { result } = renderHook(() => useStoreCart('tienda', {}, [item]), { wrapper });
    act(() => result.current.agregarAlCarrito({ item, cantidad: 2, precio: 50000 }));
    trackearEvento.mockClear();

    act(() => result.current.iniciarCheckout());
    act(() => result.current.iniciarCheckout());

    expect(nombresTrackeados()).toEqual(['InitiateCheckout']);
    expect(trackearEvento.mock.calls[0][2]).toEqual(expect.objectContaining({
      content_ids: ['producto-7'], value: 100000, currency: 'PYG', num_items: 2,
    }));
    expect(registrarEventoLanding).toHaveBeenCalledWith('tienda', expect.objectContaining({ event_name: 'InitiateCheckout', fbp: 'fb.1.2.3' }));
  });

  it('si cambia el carrito, es otro inicio', () => {
    const { result } = renderHook(() => useStoreCart('tienda', {}, [item]), { wrapper });
    act(() => result.current.agregarAlCarrito({ item, cantidad: 1, precio: 50000 }));
    act(() => result.current.iniciarCheckout());
    act(() => result.current.agregarAlCarrito({ item, cantidad: 1, precio: 50000 }));
    trackearEvento.mockClear();
    act(() => result.current.iniciarCheckout());
    expect(nombresTrackeados()).toEqual(['InitiateCheckout']);
  });

  it('con el carrito vacío no sale nada', () => {
    const { result } = renderHook(() => useStoreCart('tienda', {}, [item]), { wrapper });
    act(() => result.current.iniciarCheckout());
    expect(trackearEvento).not.toHaveBeenCalled();
  });

  it('confirmar el pedido no manda Purchase de Meta: sale del servidor al entregarse', async () => {
    const { result } = renderHook(() => useStoreCart('tienda', {}, [item]), { wrapper });
    act(() => result.current.agregarAlCarrito({ item, cantidad: 2, precio: 50000 }));
    trackearEvento.mockClear();
    let checkout;
    await act(async () => { checkout = await result.current.confirmarPedido({ nombre_cliente: 'Ana' }); });
    expect(checkout).toMatchObject({ numero_pedido_visible: 'ALI-1001', numero_pedido_tienda: 1, tienda_id: 9, seguimiento_url: 'https://proveedores.example.test/seguimiento-pedido#9.1234.firma' });
    expect(nombresTrackeados()).toEqual([]);
  });

  it('conserva los IDs de campaña, conjunto y anuncio del enlace hasta el checkout', async () => {
    window.history.replaceState({}, '', '/?utm_source=meta&utm_campaign=123456&utm_content=789012&utm_term=345678');
    const { result } = renderHook(() => useStoreCart('tienda', {}, [item]), { wrapper });
    act(() => result.current.agregarAlCarrito({ item, cantidad: 1, precio: 50000 }));
    window.history.replaceState({}, '', '/producto');
    await act(async () => result.current.confirmarPedido({ nombre_cliente: 'Ana' }));
    expect(crearCheckoutLanding).toHaveBeenLastCalledWith('tienda', expect.objectContaining({
      utm_source: 'meta', utm_campaign: '123456', utm_content: '789012', utm_term: '345678',
    }));
  });

  it('genera el mensaje y enlace de WhatsApp del checkout usando contacto_landing y todos los placeholders', async () => {
    const dataConContacto = {
      contacto_landing: { whatsapp: '0981 555 666' },
      contacto: {
        whatsapp: null,
        mensaje_checkout: 'Pedido {pedido} | {cliente} | {departamento} | {ciudad} | {direccion} | {referencia}',
        confirmacion_checkout_whatsapp_activa: true,
      },
    };
    const { result } = renderHook(() => useStoreCart('tienda', dataConContacto, [item]), { wrapper });
    act(() => result.current.agregarAlCarrito({ item, cantidad: 1, precio: 50000 }));

    let checkout;
    await act(async () => {
      checkout = await result.current.confirmarPedido({
        nombre_cliente: 'Ulises',
        telefono: '0984551647',
        departamento: 'Asunción',
        ciudad: 'Asunción',
        direccion: 'Tte. Gadea 291',
        referencia: '1 cuadra antes del túnel',
      });
    });

    expect(checkout.whatsapp_mensaje).toBe('Pedido ALI-1001 | Ulises | Asunción | Asunción | Tte. Gadea 291 | 1 cuadra antes del túnel');
    expect(checkout.whatsapp_url).toBe(`https://wa.me/595981555666?text=${encodeURIComponent(checkout.whatsapp_mensaje)}`);
    expect(checkout.redirigido).toBe(true);
    expect(localStorage.getItem('gesicomm-carrito-tienda')).toBe('[]');
  });

  it('omite el mensaje de WhatsApp del checkout cuando confirmacion_checkout_whatsapp_activa es false', async () => {
    const dataDesactivado = {
      contacto: {
        whatsapp: '595981555666',
        mensaje_checkout: 'Hola {pedido}',
        confirmacion_checkout_whatsapp_activa: false,
      },
    };
    const { result } = renderHook(() => useStoreCart('tienda', dataDesactivado, [item]), { wrapper });
    act(() => result.current.agregarAlCarrito({ item, cantidad: 1, precio: 50000 }));

    let checkout;
    await act(async () => {
      checkout = await result.current.confirmarPedido({ nombre_cliente: 'Ulises' });
    });

    expect(checkout.whatsapp_mensaje).toBeNull();
    expect(checkout.whatsapp_url).toBeNull();
    expect(checkout.redirigido).toBe(false);
  });
});
