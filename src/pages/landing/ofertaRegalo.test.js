import { describe, it, expect } from 'vitest';
import { esRegaloCheckout, ofertaCheckoutPublicable, precioOfertaCheckout } from './ofertasCheckout';

// "Sería un producto de regalo": con precio 0 la oferta se descartaba en
// silencio, así que los comercios cargaban 1 Gs para que apareciera.
describe('Venta cruzada de regalo (0 Gs)', () => {
  const complemento = { nombre: 'Melatonina', imagen: 'x.jpg', precio: 139000, precio_efectivo: 139000 };
  const regalo = {
    id: 1, estrategia: 'order_bump', precio_normal: 139000, precio_order_bump: 0, precio_efectivo: 0,
    producto_complementario: complemento,
  };

  it('un regalo se puede publicar', () => {
    expect(ofertaCheckoutPublicable(regalo)).toBe(true);
    expect(precioOfertaCheckout(regalo)).toBe(0);
    expect(esRegaloCheckout(regalo)).toBe(true);
  });

  it('sin promo cargada (null) no es un regalo: se cobra el normal', () => {
    const sinPromo = { ...regalo, precio_order_bump: null, precio_efectivo: 139000 };
    expect(esRegaloCheckout(sinPromo)).toBe(false);
    expect(precioOfertaCheckout(sinPromo)).toBe(139000);
    expect(ofertaCheckoutPublicable(sinPromo)).toBe(true);
  });

  it('sin ningún precio no hay nada que mostrar', () => {
    const vacia = { id: 2, estrategia: 'order_bump', precio_normal: 0, precio_order_bump: 0, precio_efectivo: 0,
      producto_complementario: { nombre: 'Algo', imagen: 'y.jpg', precio: 0, precio_efectivo: 0 } };
    expect(ofertaCheckoutPublicable(vacia)).toBe(false);
  });

  it('sin el producto que se suma tampoco se publica, aunque sea gratis', () => {
    expect(ofertaCheckoutPublicable({ ...regalo, producto_complementario: null, productos_incluidos: [] })).toBe(false);
  });

  it('un precio mayor al normal sigue sin publicarse', () => {
    expect(ofertaCheckoutPublicable({ ...regalo, precio_order_bump: 200000, precio_efectivo: 200000 })).toBe(false);
  });

  it('un paquete no es un regalo aunque su precio dé 0', () => {
    expect(esRegaloCheckout({ id: 3, estrategia: 'normal', precio_efectivo: 0 })).toBe(false);
  });
});
