import { describe, it, expect } from 'vitest';
import { ofertaAplicaAlCarrito } from './ofertasCheckout';

// "Sería un producto de regalo a partir de cierto pack del producto
// principal, pero tampoco me da la opción de a partir de cuál": antes un
// order bump colgaba solo del producto ancla y abarcaba las 3 presentaciones.
describe('ofertaAplicaAlCarrito', () => {
  const producto = {
    content_id: 'mag7',
    ofertas: [
      { id: 1, estrategia: 'normal', unidades: 1 },
      { id: 2, estrategia: 'normal', unidades: 2 },
      { id: 3, estrategia: 'normal', unidades: 3 },
    ],
  };
  const linea = (ofertaId, cantidad = 1, precio = 0) => ({ contentId: 'mag7', ofertaId, cantidad, precio });

  it('sin condición se ofrece como siempre', () => {
    expect(ofertaAplicaAlCarrito({ id: 9 }, [linea(1)], producto)).toBe(true);
    expect(ofertaAplicaAlCarrito({ id: 9, condicion: { tipo: 'siempre' } }, [linea(1)], producto)).toBe(true);
  });

  it('a partir de ciertos paquetes: solo con esos', () => {
    const oferta = { id: 9, condicion: { tipo: 'oferta', oferta_ids: [2, 3] } };
    expect(ofertaAplicaAlCarrito(oferta, [linea(1)], producto)).toBe(false);
    expect(ofertaAplicaAlCarrito(oferta, [linea(2)], producto)).toBe(true);
    expect(ofertaAplicaAlCarrito(oferta, [linea(3)], producto)).toBe(true);
    // Una unidad suelta (sin oferta) tampoco lo dispara.
    expect(ofertaAplicaAlCarrito(oferta, [linea(null, 5)], producto)).toBe(false);
  });

  it('por cantidad: un pack aporta sus unidades', () => {
    const oferta = { id: 9, condicion: { tipo: 'cantidad_min', valor: 4 } };
    expect(ofertaAplicaAlCarrito(oferta, [linea(2)], producto)).toBe(false);
    expect(ofertaAplicaAlCarrito(oferta, [linea(2, 2)], producto)).toBe(true);
    expect(ofertaAplicaAlCarrito(oferta, [linea(null, 4)], producto)).toBe(true);
    // Suma entre líneas del mismo producto: 3 + 1 = 4.
    expect(ofertaAplicaAlCarrito(oferta, [linea(3), linea(null, 1)], producto)).toBe(true);
  });

  it('por monto: cuenta solo lo de este producto', () => {
    const oferta = { id: 9, condicion: { tipo: 'monto_min', valor: 300000 } };
    expect(ofertaAplicaAlCarrito(oferta, [linea(2, 1, 268000)], producto)).toBe(false);
    expect(ofertaAplicaAlCarrito(oferta, [linea(2, 2, 268000)], producto)).toBe(true);
    const ajeno = { contentId: 'otro', ofertaId: null, cantidad: 1, precio: 900000 };
    expect(ofertaAplicaAlCarrito(oferta, [linea(2, 1, 268000), ajeno], producto)).toBe(false);
  });

  it('carrito sin este producto: no se ofrece', () => {
    const oferta = { id: 9, condicion: { tipo: 'cantidad_min', valor: 1 } };
    expect(ofertaAplicaAlCarrito(oferta, [{ contentId: 'otro', cantidad: 9 }], producto)).toBe(false);
  });

  it('una condición que este frontend no sabe leer no esconde la oferta', () => {
    expect(ofertaAplicaAlCarrito({ id: 9, condicion: { tipo: 'futuro', valor: 1 } }, [linea(1)], producto)).toBe(true);
  });
});
