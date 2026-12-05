import React from 'react';
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const actualizar = vi.fn().mockResolvedValue({ id: 55 });
vi.mock('../../services/ofertaService', () => ({
  ofertaService: {
    listarPorProducto: vi.fn(),
    actualizar: (...args) => actualizar(...args),
    crear: vi.fn().mockResolvedValue({ id: 99 }),
    eliminar: vi.fn(),
  },
}));
vi.mock('../../components/OfertaImagenPicker', () => ({
  default: () => <div data-testid="imagen-picker" />,
  subirImagenPendiente: vi.fn().mockResolvedValue(null),
}));
vi.mock('./ProductPicker', () => ({ default: () => <div data-testid="product-picker" /> }));

import ProductCheckoutOfertas from './ProductCheckoutOfertas';
import { ofertaService } from '../../services/ofertaService';

const producto = { id: 7, nombre: 'MAG 7', precio_efectivo: 134000, imagen: 'mag.jpg' };
const melatonina = { id: 8, nombre: 'Melatonina', precio_efectivo: 139000, imagen: 'mela.jpg' };

// Pack x2 del mismo producto: es el que puede disparar el regalo.
const packX2 = {
  id: 20, nombre: 'Pack x2', estrategia: 'normal', precio_normal: 268000,
  componentes: [{ producto_id: 7, cantidad: 2 }],
};
// El regalo: 0 Gs, condicionado al pack x2.
const regalo = {
  id: 55, nombre: 'Melatonina de regalo', estrategia: 'order_bump',
  precio_normal: 139000, precio_order_bump: 0, imagen_url: 'mela.jpg',
  condicion_tipo: 'oferta', condicion_oferta_ids: [20], condicion_valor: null,
  componentes: [{ producto_id: 8, cantidad: 1 }],
  producto_complementario: { nombre: 'Melatonina', imagen: 'mela.jpg', precio: 139000, precio_efectivo: 139000 },
};

function montar() {
  return render(
    <ProductCheckoutOfertas
      producto={producto}
      config={{ ofertas_carrito: [55], ofertas_producto_vista: [55] }}
      onChange={vi.fn()}
      catalogo={{ productos: [producto, melatonina], combos: [] }}
      onOfertasChange={vi.fn()}
      onPreviewOferta={vi.fn()}
    />,
  );
}

/** El panel lista el pack y el bump: hay un "Editar oferta" por cada uno. */
async function abrirRegalo() {
  const titulo = await screen.findByText(/Melatonina de regalo/);
  const tarjeta = titulo.closest('div.bg-\\[var\\(--vit-bg\\)\\]') || titulo.parentElement.parentElement.parentElement;
  fireEvent.click(within(tarjeta).getByTitle('Editar oferta'));
}

beforeEach(() => {
  vi.clearAllMocks();
  ofertaService.listarPorProducto.mockResolvedValue([packX2, regalo]);
});
afterEach(cleanup);

describe('Panel del armador: condición y regalo de una venta cruzada', () => {
  it('abre la oferta con su condición cargada y lista los paquetes que la disparan', async () => {
    montar();
    await abrirRegalo();

    const cuando = await screen.findByDisplayValue('Solo a partir de ciertos paquetes (x2, x3…)');
    expect(cuando).toBeInTheDocument();
    // El pack x2 aparece tildado; el propio regalo no se ofrece a sí mismo.
    const casillaPack = screen.getByLabelText(/Pack x2/);
    expect(casillaPack).toBeChecked();
  });

  it('guardar conserva la condición y el regalo de 0 Gs', async () => {
    montar();
    await abrirRegalo();
    await screen.findByDisplayValue('Solo a partir de ciertos paquetes (x2, x3…)');

    fireEvent.click(screen.getByRole('button', { name: /Guardar/i }));

    await waitFor(() => expect(actualizar).toHaveBeenCalled());
    const [id, payload] = actualizar.mock.calls.at(-1);
    expect(id).toBe(55);
    // El 0 no se convierte en "sin promo" al abrir y guardar.
    expect(payload.precio_order_bump).toBe(0);
    expect(payload.condicion_tipo).toBe('oferta');
    expect(payload.condicion_oferta_ids).toEqual([20]);
  });

  it('pasar a "siempre" limpia los paquetes que la disparaban', async () => {
    montar();
    await abrirRegalo();
    const cuando = await screen.findByDisplayValue('Solo a partir de ciertos paquetes (x2, x3…)');

    fireEvent.change(cuando, { target: { value: 'siempre' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar/i }));

    await waitFor(() => expect(actualizar).toHaveBeenCalled());
    const payload = actualizar.mock.calls.at(-1)[1];
    expect(payload.condicion_tipo).toBe('siempre');
    expect(payload.condicion_oferta_ids).toEqual([]);
  });
});
