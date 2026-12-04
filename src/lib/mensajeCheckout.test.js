import { describe, expect, it, vi } from 'vitest';
import {
  MENSAJE_CHECKOUT_DEFAULT,
  VARIABLES_CHECKOUT,
  confirmacionCheckout,
  contactoCheckoutDeData,
  generarMensajeCheckout,
  previewMensajeCheckout,
  redirigirAWhatsapp,
} from './mensajeCheckout';

describe('mensajeCheckout', () => {
  const items = [
    { nombre: 'Magnesium Complex', varianteNombre: '60 cápsulas', cantidad: 1, precio: 149000 },
    { nombre: 'Vitamina D3', ofertaNombre: 'Pack × 2', cantidad: 2, precio: 80000 },
  ];
  const pedido = { numero_pedido_visible: 'ALI-1001', monto: 289000 };
  const cliente = {
    nombre_cliente: 'Ulises',
    telefono: '0984551647',
    departamento: 'Asunción',
    ciudad: 'Asunción',
    direccion: 'Tte. Gadea 291 y Av. Dr. Semidei',
    referencia: 'Barrio Loma Pyta, 1 cuadra antes del túnel',
    notas: 'Entregar de tarde',
  };

  it('arma la plantilla por defecto con todos los placeholders del pedido y entrega', () => {
    const texto = generarMensajeCheckout('', items, pedido, cliente, 'https://tienda.test');

    expect(texto).toContain('Pedido: ALI-1001');
    expect(texto).toContain('• 1x Magnesium Complex (60 cápsulas)');
    expect(texto).toContain('• 2x Vitamina D3 — Pack × 2');
    expect(texto).toContain('Cantidad: 3');
    expect(texto).toContain('Total: 289.000 Gs');
    expect(texto).toContain('Nombre: Ulises');
    expect(texto).toContain('Celular: 0984551647');
    expect(texto).toContain('Departamento: Asunción');
    expect(texto).toContain('Ciudad: Asunción');
    expect(texto).toContain('Dirección: Tte. Gadea 291 y Av. Dr. Semidei');
    expect(texto).toContain('Referencia: Barrio Loma Pyta, 1 cuadra antes del túnel');
  });

  it('soporta {notas}, {url}, {producto}, alias y acentos en placeholders', () => {
    const plantilla = 'Hola, soy {nombre} ({teléfono}) en {dirección}. Llevo {producto}. Notas: {notas}. Ver: {url}';
    const texto = generarMensajeCheckout(plantilla, items, pedido, cliente, 'https://mitienda.com');

    expect(texto).toBe(
      'Hola, soy Ulises (0984551647) en Tte. Gadea 291 y Av. Dr. Semidei. Llevo Magnesium Complex (60 cápsulas), Vitamina D3 — Pack × 2. Notas: Entregar de tarde. Ver: https://mitienda.com',
    );
  });

  it('toma referencia desde notas o desde los datos normalizados del pedido cuando falta en el formulario', () => {
    const sinRef = generarMensajeCheckout(
      'Depto: {departamento} | Ref: {referencia}',
      items,
      { numero_pedido_visible: 'ALI-1002', departamento: 'Central', referencia: 'Portón azul' },
      { nombre_cliente: 'Ana', telefono: '098111222', ciudad: 'Luque', direccion: 'Ruta 1' },
    );
    expect(sinRef).toBe('Depto: Central | Ref: Portón azul');

    const desdeNotas = generarMensajeCheckout(
      'Ref: {referencia}',
      items,
      pedido,
      { nombre_cliente: 'Ana', notas: 'Al lado de la farmacia' },
    );
    expect(desdeNotas).toBe('Ref: Al lado de la farmacia');
  });

  it('normaliza el WhatsApp del negocio y omite el botón si está desactivado o sin número', () => {
    const ok = confirmacionCheckout(
      { whatsapp: '0981 222 333', mensaje_checkout: 'Pedido {pedido} - {referencia}' },
      items,
      pedido,
      cliente,
    );
    expect(ok.whatsapp_mensaje).toBe('Pedido ALI-1001 - Barrio Loma Pyta, 1 cuadra antes del túnel');
    expect(ok.whatsapp_url).toBe(`https://wa.me/595981222333?text=${encodeURIComponent(ok.whatsapp_mensaje)}`);

    expect(confirmacionCheckout({ whatsapp: '0981222333', confirmacion_checkout_whatsapp_activa: false }, items, pedido, cliente))
      .toEqual({ whatsapp_mensaje: null, whatsapp_url: null });

    expect(confirmacionCheckout({ whatsapp: '' }, items, pedido, cliente))
      .toEqual({ whatsapp_mensaje: null, whatsapp_url: null });
  });

  it('previewMensajeCheckout usa ejemplos reales y la URL y tienda recibidas', () => {
    const preview = previewMensajeCheckout('Pedido {pedido} en {url} ({referencia})', { url: 'sommix.gesicomm.com' });
    expect(preview).toBe('Pedido TUT-1001 en sommix.gesicomm.com (Casa con portón verde)');
    const conTienda = previewMensajeCheckout('Pedido {pedido} ({referencia})', { url: 'sommix.gesicomm.com', tienda: 'SomMix' });
    expect(conTienda).toBe('Pedido SOM-1001 (Casa con portón verde)');
    expect(MENSAJE_CHECKOUT_DEFAULT).toContain('{referencia}');
    expect(VARIABLES_CHECKOUT.map(v => v.variable)).toContain('{referencia}');
  });

  it('contactoCheckoutDeData prioriza contacto_landing.whatsapp y respeta el flag de activación', () => {
    expect(contactoCheckoutDeData({
      contacto_landing: { whatsapp: '595982000111' },
      contacto: { whatsapp: null, mensaje_checkout: 'Hola {pedido}', confirmacion_checkout_whatsapp_activa: false },
    })).toEqual({
      whatsapp: '595982000111',
      mensaje_checkout: 'Hola {pedido}',
      confirmacion_checkout_whatsapp_activa: false,
    });
  });

  it('redirigirAWhatsapp abre una nueva pestaña, limpia opener y rechaza URLs inválidas', () => {
    const navegar = vi.fn();
    expect(redirigirAWhatsapp('https://wa.me/595981222333?text=Hola', navegar)).toBe(true);
    expect(navegar).toHaveBeenCalledWith('https://wa.me/595981222333?text=Hola');

    navegar.mockClear();
    expect(redirigirAWhatsapp('', navegar)).toBe(false);
    expect(redirigirAWhatsapp('https://evil.test/phish', navegar)).toBe(false);
    expect(navegar).not.toHaveBeenCalled();

    const nuevaPestana = { opener: window };
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(nuevaPestana);
    const uaSpy = vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Chrome/120.0');
    try {
      expect(redirigirAWhatsapp('https://wa.me/595981222333?text=Hola')).toBe(true);
      expect(openSpy).toHaveBeenCalledWith('https://wa.me/595981222333?text=Hola', '_blank');
      expect(nuevaPestana.opener).toBeNull();
    } finally {
      uaSpy.mockRestore();
      openSpy.mockRestore();
    }
  });
});
