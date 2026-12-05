import { describe, it, expect } from 'vitest';
import { ofertaCruzadaVisible } from './datosRuntime';

// Regresión del bug reportado: un order bump creado en Productos → Ofertas
// comerciales quedaba activo, vigente y con precio, pero invisible en la
// ficha, en el carrito y en el checkout, porque nacía fuera de la lista
// blanca que solo escribe el wizard de Configurar venta.
describe('ofertaCruzadaVisible', () => {
  const bump = { id: 10, estrategia: 'order_bump' };

  it('una landing que nunca pasó por Configurar venta las muestra todas', () => {
    expect(ofertaCruzadaVisible(bump, null)).toBe(true);
    expect(ofertaCruzadaVisible(bump, { configurado: false })).toBe(true);
  });

  it('el interruptor general de ventas cruzadas las apaga a todas', () => {
    expect(ofertaCruzadaVisible(bump, { configurado: true, cross_sell: { activo: false, ocultas: [] } })).toBe(false);
  });

  it('con la lista de ocultas, se muestra todo lo que no esté ahí', () => {
    const venta = { configurado: true, cross_sell: { activo: true, ocultas: [99] } };
    expect(ofertaCruzadaVisible(bump, venta)).toBe(true);
    expect(ofertaCruzadaVisible({ id: 99 }, venta)).toBe(false);
  });

  it('una oferta nueva se ve sin tocar Configurar venta (el bug)', () => {
    // La tienda tiene ventas cruzadas configuradas y una oferta apagada a
    // mano; la recién creada no figura en ningún lado y aun así se muestra.
    const venta = { configurado: true, cross_sell: { activo: true, ofertas: [7], ocultas: [7] } };
    expect(ofertaCruzadaVisible({ id: 123 }, venta)).toBe(true);
  });

  it('lista blanca vieja vacía: ya no esconde nada', () => {
    expect(ofertaCruzadaVisible(bump, { configurado: true, cross_sell: { activo: true, ofertas: [] } })).toBe(true);
  });

  it('lista blanca vieja con contenido: sigue siendo una decisión del comercio', () => {
    const venta = { configurado: true, cross_sell: { activo: true, ofertas: [10] } };
    expect(ofertaCruzadaVisible(bump, venta)).toBe(true);
    expect(ofertaCruzadaVisible({ id: 11 }, venta)).toBe(false);
  });

  it('ocultas gana sobre la lista blanca vieja', () => {
    const venta = { configurado: true, cross_sell: { activo: true, ofertas: [], ocultas: [10] } };
    expect(ofertaCruzadaVisible(bump, venta)).toBe(false);
    expect(ofertaCruzadaVisible({ id: 11 }, venta)).toBe(true);
  });

  it('compara por número aunque los ids vengan como texto', () => {
    const venta = { configurado: true, cross_sell: { activo: true, ocultas: ['10'] } };
    expect(ofertaCruzadaVisible(bump, venta)).toBe(false);
  });
});
