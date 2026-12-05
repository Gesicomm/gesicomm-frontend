import { describe, it, expect } from 'vitest';
import { JSDOM } from 'jsdom';
import { construirDocumentoCodigo } from './construirDocumentoCodigo';
import { datosRuntimePublico, datosRuntimePreview } from './datosRuntime';
import { PLANTILLA_INICIO, PLANTILLA_PRODUCTO, PLANTILLA_ESTRELLA, PLANTILLA_COMBOS, PLANTILLA_CHECKOUT, PLANTILLA_CATALOGO, plantillaInicioPara, formatoDeBase, esCheckoutBase } from './plantillasBaseCodigo';

/**
 * El runtime corre dentro del iframe del lienzo en blanco y es lo único
 * que convierte el HTML del comercio en una tienda que vende: si una lista
 * no se pinta o un clic no llega al contenedor, la landing se ve bien y no
 * vende nada, sin ningún error visible. Por eso se prueba con el documento
 * REAL (construirDocumentoCodigo + plantillas base), no con el runtime suelto.
 */

const airFryer = {
  id: 'air-fryer-26l', referencia_id: 10, tipo: 'producto', nombre: 'Air Fryer 2.6L',
  descripcion: 'Rápida y práctica', precio: 145735, precio_antes: 180000, descuento_pct: 19,
  imagen: 'https://cdn.test/air.jpg', imagenes_url: ['https://cdn.test/air.jpg', 'https://cdn.test/air2.jpg'],
  categoria: 'Cocina', stock: 5, agotado: false, variantes: [], ofertas: [], url: '/air-fryer-26l',
  botones_pago: [{ label: 'Pago contra entrega', tipo: 'checkout', valor: '' }],
};
const remera = {
  id: 'remera', referencia_id: 11, tipo: 'producto', nombre: 'Remera', precio: 50000, imagen: null,
  imagenes_url: [], categoria: 'Ropa', stock: 3, agotado: false,
  variantes: [{ id: 1, nombre: 'S', stock: 0, precio_efectivo: 50000 }, { id: 2, nombre: 'M', stock: 3, precio_efectivo: 55000 }],
  ofertas: [{ id: 77, nombre: 'Llevá 2', estrategia: 'normal', precio_efectivo: 90000, precio_normal: 100000, imagen: null }],
  url: '/remera',
  botones_pago: [{ label: 'Pago contra entrega', tipo: 'checkout', valor: '' }],
};
const malicioso = {
  id: 'malo', referencia_id: 12, tipo: 'producto', nombre: '<img src=x onerror="window.__xss=1"></script><b>x</b>',
  precio: 1000, imagen: 'javascript:alert(1)', imagenes_url: [], categoria: 'Cocina', stock: null,
  agotado: false, variantes: [], ofertas: [], url: '/malo',
};

const PLANTILLA_CATALOGO_TEST = {
  html: `<section id="productos">
    <input type="search" data-gesicomm-buscar>
    <select data-gesicomm-filtro="categoria"><option value="">Todas</option></select>
    <select data-gesicomm-filtro="marca"><option value="">Todas</option></select>
    <select data-gesicomm-filtro="etiqueta"><option value="">Todas</option></select>
    <select data-gesicomm-filtro="disponibilidad"><option value="todos">Todos</option><option value="en_stock">En stock</option><option value="agotado">Agotados</option></select>
    <select data-gesicomm-filtro="orden"><option value="">Destacados</option><option value="max-min">Mayor precio</option><option value="min-max">Menor precio</option><option value="az">A-Z</option></select>
    <input data-gesicomm-filtro="precioMin">
    <input data-gesicomm-filtro="precioMax">
    <div data-gesicomm-total></div>
    <div data-gesicomm-lista="catalogo" data-gesicomm-si-vacio="mostrar">
      <template>
        <article class="product-card">
          <div class="product-image"><img data-gesicomm-bind="imagen" alt=""></div>
          <div class="product-content">
            <h3 data-gesicomm-bind="nombre" data-gesicomm-ver></h3>
            <div class="product-footer">
              <span class="price" data-gesicomm-bind="precio"></span>
              <button type="button" data-gesicomm-comprar>Comprar</button>
            </div>
          </div>
        </article>
      </template>
    </div>
    <button type="button" data-gesicomm-pagina="anterior">Anterior</button>
    <span data-gesicomm-paginacion></span>
    <button type="button" data-gesicomm-pagina="siguiente">Siguiente</button>
  </section>`,
  css: '',
  js: '',
};

function montar(plantilla, datos) {
  const html = construirDocumentoCodigo(plantilla, { datos });
  const mensajes = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      // En jsdom parent === window: se captura lo que el runtime le manda
      // al contenedor.
      window.postMessage = m => mensajes.push(m);
      window.scrollTo = () => {};
      window.HTMLElement.prototype.scrollIntoView = function () { window.__scrolleado = this.id || true; };
    },
  });
  const { document } = dom.window;
  const click = sel => document.querySelector(sel).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  return { dom, window: dom.window, document, mensajes, click };
}

describe('catálogo: presentación compartida', () => {
  const datos = { vista: 'catalogo', tienda: { nombre: 'Tienda QA' }, productos: [airFryer, remera], catalogo: { paginado: false } };

  it('mantiene la vista elegida, el contador y un único encabezado al filtrar o actualizar el preview', () => {
    const { document, window, click, dom } = montar(PLANTILLA_CATALOGO, datos);
    const pagina = document.querySelector('.lv-shop-page');
    click('[data-gesicomm-catalogo-vista="lista"]');
    expect(pagina.getAttribute('data-catalogo-vista')).toBe('lista');
    expect(document.querySelector('[data-gesicomm-catalogo-vista="lista"]').getAttribute('aria-pressed')).toBe('true');
    const categoria = document.querySelector('[data-gesicomm-filtro="categoria"]');
    categoria.value = 'Cocina';
    categoria.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.querySelectorAll('.lv-shop-card')).toHaveLength(1);
    expect(document.querySelector('.gc-catalog-count').textContent).toBe('1 producto disponible');
    window.dispatchEvent(new window.MessageEvent('message', { source: window, data: { tipo: 'gesicomm:datos', datos } }));
    expect(document.querySelectorAll('[data-gesicomm-catalogo-tools]')).toHaveLength(1);
    expect(pagina.getAttribute('data-catalogo-vista')).toBe('lista');
    click('[data-gesicomm-catalogo-vista="grilla"]');
    expect(pagina.getAttribute('data-catalogo-vista')).toBe('grilla');
    dom.window.close();
  });

  it('abre los filtros y los cierra con Escape devolviendo el foco al botón', () => {
    const { document, window, click, dom } = montar(PLANTILLA_CATALOGO, datos);
    const pagina = document.querySelector('.lv-shop-page');
    const boton = document.querySelector('.gc-catalog-filter-toggle');
    click('.gc-catalog-filter-toggle');
    expect(pagina.getAttribute('data-catalogo-filtros')).toBe('abiertos');
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    document.querySelector('.lv-filters').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(pagina.getAttribute('data-catalogo-filtros')).toBe('cerrados');
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(boton);
    dom.window.close();
  });

  it('mantiene el marco de una foto ausente o rota y recupera la imagen al cargar', () => {
    const { document, window, dom } = montar(PLANTILLA_CATALOGO, datos);
    const tarjetas = document.querySelectorAll('.lv-shop-card');
    const foto = tarjetas[0].querySelector('img');
    const marco = foto.closest('.lv-shop-media');
    foto.dispatchEvent(new window.Event('error'));
    expect(marco.classList.contains('is-missing-image')).toBe(true);
    expect(foto.style.display).toBe('none');
    foto.dispatchEvent(new window.Event('load'));
    expect(marco.classList.contains('is-missing-image')).toBe(false);
    expect(foto.style.display).toBe('');
    expect(tarjetas[1].querySelector('.lv-shop-media').classList.contains('is-missing-image')).toBe(true);
    dom.window.close();
  });
});

describe('runtime del lienzo en blanco — inicio', () => {
  const datos = { vista: 'inicio', tienda: { nombre: 'Mi Tienda', whatsapp: '0981 123' }, productos: [airFryer, remera, malicioso], producto: null, recomendados: [] };

  it('pinta banners configurados con video y permite enlaces internos a secciones', () => {
    const { document } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        inicio: {
          banners: [{
            id: 'promo-video',
            activo: true,
            titulo: 'Promo con video',
            subtitulo: 'Campaña editable',
            etiqueta: 'Oferta',
            cta_texto: 'Ver ofertas',
            enlace: '#ofertas',
            imagen: '/uploads/banner.mp4',
            tipo_medio: 'video',
          }],
        },
      },
    });

    const banner = document.querySelector('.hero-banner');
    expect(banner).toBeTruthy();
    expect(document.querySelector('.hero-shell').classList.contains('has-banner')).toBe(true);
    expect(banner.querySelector('video').getAttribute('src')).toBe('/uploads/banner.mp4');
    expect(banner.querySelector('video').style.display).not.toBe('none');
    expect(banner.querySelector('img').style.display).toBe('none');
    expect(banner.querySelector('a').getAttribute('href')).toBe('#ofertas');
  });

  it('filtra por cada etiqueta, marca, precio y disponibilidad sin perder las opciones del catálogo', () => {
    const { window, document, dom } = montar(PLANTILLA_CATALOGO_TEST, { ...datos, vista: 'catalogo', productos: [
      { ...airFryer, etiqueta: 'Cocina, Oferta', marca: 'Marca A' }, { ...remera, marca: 'Marca B', etiqueta: 'Oferta', stock: 0 },
    ] });
    const ids = () => [...document.querySelectorAll('#productos [data-gesicomm-item]')].map(el => el.getAttribute('data-gesicomm-item'));
    function filtrar(campo, valor) {
      const el = document.querySelector('[data-gesicomm-filtro="' + campo + '"]');
      el.value = valor;
      el.dispatchEvent(new window.Event('change', { bubbles: true }));
    }
    filtrar('etiqueta', 'Cocina');
    expect(ids()).toEqual(['air-fryer-26l']);
    expect([...document.querySelector('[data-gesicomm-filtro="etiqueta"]').options].map(o => o.value)).toEqual(['', 'Oferta', 'Cocina']);
    filtrar('etiqueta', 'Oferta'); filtrar('marca', 'Marca B');
    expect(ids()).toEqual(['remera']);
    filtrar('marca', ''); filtrar('precioMin', '100000');
    expect(ids()).toEqual(['air-fryer-26l']);
    filtrar('precioMin', ''); filtrar('disponibilidad', 'agotado');
    expect(ids()).toEqual(['remera']);
    dom.window.close();
  });

  it('permite cambiar la categoría y actualiza el título de la página', () => {
    const plantillaCategoria = {
      ...PLANTILLA_CATALOGO_TEST,
      html: PLANTILLA_CATALOGO_TEST.html.replace(
        '<div data-gesicomm-total></div>',
        '<h1 data-gesicomm-categoria="nombre">Todos los productos</h1><div data-gesicomm-total></div>',
      ),
    };
    const { window, document, dom } = montar(plantillaCategoria, {
      ...datos,
      vista: 'categoria',
      categoria: { nombre: 'Cocina', slug: 'cocina', url: '#' },
    });
    const ids = () => [...document.querySelectorAll('#productos [data-gesicomm-item]')].map(el => el.getAttribute('data-gesicomm-item'));
    const select = document.querySelector('[data-gesicomm-filtro="categoria"]');
    const dropdown = select.nextElementSibling;

    expect(select.disabled).toBe(false);
    expect(select.value).toBe('Cocina');
    expect(dropdown?.getAttribute('data-gesicomm-select-ui')).toBe('true');
    expect(dropdown.querySelector('.gc-select-ui-button').textContent).toBe('Cocina');
    expect(select.style.opacity).toBe('0');
    expect(document.querySelector('[data-gesicomm-categoria="nombre"]').textContent).toBe('Cocina');
    expect(ids()).toEqual(['air-fryer-26l', 'malo']);

    select.value = 'Ropa';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));

    expect(select.value).toBe('Ropa');
    expect(document.querySelector('[data-gesicomm-categoria="nombre"]').textContent).toBe('Ropa');
    expect(ids()).toEqual(['remera']);
    dom.window.close();
  });

  it('aplica el rango de precios mientras se escribe sin necesitar salir del campo', async () => {
    const { window, document, dom } = montar(PLANTILLA_CATALOGO_TEST, { ...datos, vista: 'catalogo' });
    const campo = document.querySelector('[data-gesicomm-filtro="precioMax"]');
    campo.value = '60000';
    campo.dispatchEvent(new window.Event('input', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 400));
    expect([...document.querySelectorAll('#productos [data-gesicomm-item]')].map(el => el.getAttribute('data-gesicomm-item'))).toEqual(['remera', 'malo']);
    dom.window.close();
  });

  it('respeta los productos ocultos del inicio en destacados sin renderizar catálogo completo', () => {
    const { document, dom } = montar(PLANTILLA_INICIO, { ...datos,
      productos: [{ ...airFryer, mostrar_en_inicio: false }, remera],
    });
    expect(document.querySelector('[data-gesicomm-lista="catalogo"]')).toBeNull();
    expect(document.querySelector('#destacados .product-card [data-gesicomm-bind="nombre"]').textContent).toBe('Remera');
    dom.window.close();
  });

  it('filtra el catálogo con botones rápidos por etiquetas comerciales', () => {
    const plantilla = {
      ...PLANTILLA_CATALOGO_TEST,
      html: PLANTILLA_CATALOGO_TEST.html.replace(
        '<div data-gesicomm-total></div>',
        '<div class="lv-quick-filters" aria-label="Filtros rápidos"></div><div data-gesicomm-total></div>',
      ),
    };
    const { document, click, dom } = montar(plantilla, {
      ...datos,
      vista: 'catalogo',
      productos: [
        { ...airFryer, etiqueta: 'Novedades, Outlet' },
        { ...remera, etiqueta: 'Más vendidos' },
        { ...malicioso, etiqueta: 'Oferta' },
      ],
    });
    const ids = () => [...document.querySelectorAll('#productos [data-gesicomm-item]')].map(el => el.getAttribute('data-gesicomm-item'));

    click('[data-gesicomm-filtro-etiqueta="Novedades"]');
    expect(ids()).toEqual(['air-fryer-26l']);
    expect(document.querySelector('[data-gesicomm-filtro-etiqueta="Novedades"]').getAttribute('aria-pressed')).toBe('true');

    click('[data-gesicomm-filtro-etiqueta="Novedades"]');
    expect(ids()).toEqual(['air-fryer-26l', 'remera', 'malo']);

    click('[data-gesicomm-filtro-etiqueta="Outlet"]');
    expect(ids()).toEqual(['air-fryer-26l']);
    dom.window.close();
  });

  it('trata Ofertas como filtro virtual para productos con precio tachado', () => {
    const plantilla = {
      ...PLANTILLA_CATALOGO_TEST,
      html: PLANTILLA_CATALOGO_TEST.html.replace(
        '<div data-gesicomm-total></div>',
        '<div class="lv-quick-filters" aria-label="Filtros rápidos"></div><div data-gesicomm-total></div>',
      ),
    };
    const { document, click, dom } = montar(plantilla, {
      ...datos,
      vista: 'catalogo',
      productos: [
        { ...airFryer, etiqueta: '' },
        { ...remera, etiqueta: '', precio_antes: null, descuento_pct: 0, ofertas: [] },
      ],
    });
    const ids = () => [...document.querySelectorAll('#productos [data-gesicomm-item]')].map(el => el.getAttribute('data-gesicomm-item'));

    expect(document.querySelector('[data-gesicomm-filtro-etiqueta="Oferta"]')).toBeTruthy();
    click('[data-gesicomm-filtro-etiqueta="Oferta"]');
    expect(ids()).toEqual(['air-fryer-26l']);
    dom.window.close();
  });

  it('el catálogo completo mantiene el título conectado a la categoría filtrada', () => {
    const { window, document, dom } = montar(PLANTILLA_CATALOGO, { ...datos, vista: 'catalogo' });
    const select = document.querySelector('select[data-gesicomm-filtro="categoria"]');
    select.value = 'Ropa';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));

    expect(document.querySelector('[data-gesicomm-categoria="nombre"]').textContent).toBe('Ropa');
    dom.window.close();
  });

  it('manda los filtros al servidor cuando el catálogo está paginado', () => {
    const { window, document, mensajes, dom } = montar(PLANTILLA_CATALOGO_TEST, { ...datos, vista: 'catalogo', catalogo: { paginado: true, total: 80 }, productos: [{ ...airFryer, marca: 'Marca A', etiqueta: 'Oferta' }] });
    const pedido = mensajes.find(m => m.tipo === 'gesicomm:catalogo');
    window.dispatchEvent(new window.MessageEvent('message', { source: window, data: { tipo: 'gesicomm:catalogo-respuesta', id: pedido.id, productos: [airFryer], marcas: ['Marca A'], etiquetas: ['Oferta'], total: 80 } }));
    const el = document.querySelector('[data-gesicomm-filtro="etiqueta"]');
    el.value = 'Oferta'; el.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(mensajes.filter(m => m.tipo === 'gesicomm:catalogo').at(-1)).toMatchObject({ etiqueta: 'Oferta', soloInicio: false, pagina: 1 });
    const descuento = document.createElement('input');
    descuento.type = 'checkbox';
    descuento.setAttribute('data-gesicomm-filtro', 'soloDescuento');
    document.body.appendChild(descuento);
    descuento.checked = true;
    descuento.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(mensajes.filter(m => m.tipo === 'gesicomm:catalogo').at(-1)).toMatchObject({ soloDescuento: true, pagina: 1 });
    dom.window.close();
  });

  it('muestra el selector estilizado desde el primer render y lo mantiene al cargar el catálogo publicado paginado', () => {
    const { window, document, mensajes, click, dom } = montar(PLANTILLA_CATALOGO_TEST, {
      ...datos,
      vista: 'catalogo',
      catalogo: { paginado: true, total: 80 },
      productos: [{ ...airFryer, categoria: 'Cocina' }],
    });
    const select = document.querySelector('select[data-gesicomm-filtro="categoria"]');
    const dropdownInicial = select.nextElementSibling;

    expect(dropdownInicial?.getAttribute('data-gesicomm-select-ui')).toBe('true');
    expect(dropdownInicial.querySelector('.gc-select-ui-button').textContent).toBe('Todas');
    expect(select.style.opacity).toBe('0');

    const pedido = mensajes.find(m => m.tipo === 'gesicomm:catalogo');
    window.dispatchEvent(new window.MessageEvent('message', {
      source: window,
      data: {
        tipo: 'gesicomm:catalogo-respuesta',
        id: pedido.id,
        productos: [airFryer],
        categorias: ['Cocina', 'Ropa'],
        total: 80,
      },
    }));

    expect([...document.querySelectorAll('.gc-select-ui-option')].map(op => op.textContent)).toContain('Ropa');
    click('[data-gesicomm-select-value="Ropa"]');
    expect(select.value).toBe('Ropa');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:catalogo').at(-1)).toMatchObject({ categoria: 'Ropa', soloInicio: false, pagina: 1 });
    dom.window.close();
  });

  it('pinta una tarjeta por producto, los destacados y el contador', () => {
    const { document } = montar(PLANTILLA_CATALOGO_TEST, { ...datos, vista: 'catalogo' });
    const tarjetas = document.querySelectorAll('#productos [data-gesicomm-item]');
    expect(tarjetas).toHaveLength(3);
    expect(tarjetas[0].querySelector('[data-gesicomm-bind="nombre"]').textContent).toBe('Air Fryer 2.6L');
    expect(tarjetas[0].querySelector('[data-gesicomm-bind="precio"]').textContent).toMatch(/^Gs 145\.735$/);
    expect(document.querySelector('[data-gesicomm-total]').textContent).toBe('3 productos disponibles');
  });

  it('usa solo los productos destacados configurados en la vitrina', () => {
    const { document } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: { destacados: ['remera', 'air-fryer-26l'] },
    });
    const destacados = [...document.querySelectorAll('#destacados .product-card [data-gesicomm-bind="nombre"]')]
      .map(el => el.textContent);
    expect(destacados).toEqual(['Remera', 'Air Fryer 2.6L']);
  });

  it('marca productos clickeables y rota la galería de la tarjeta al pasar el mouse', async () => {
    const espera = ms => new Promise(r => setTimeout(r, ms));
    const { window, document } = montar(PLANTILLA_CATALOGO_TEST, { ...datos, vista: 'catalogo' });
    const tarjeta = document.querySelector('#productos [data-gesicomm-item="air-fryer-26l"]');
    const img = tarjeta.querySelector('img[data-gesicomm-bind="imagen"]');

    expect(tarjeta.style.cursor).toBe('pointer');
    expect(tarjeta.hasAttribute('data-gesicomm-carrusel')).toBe(true);
    expect(img.hasAttribute('data-gesicomm-carrusel')).toBe(true);

    tarjeta.dispatchEvent(new window.MouseEvent('mouseenter', { bubbles: true, cancelable: true }));
    expect(tarjeta.classList.contains('is-previewing')).toBe(true);
    expect(img.getAttribute('src')).toBe('https://cdn.test/air2.jpg');

    await espera(950);
    expect(img.getAttribute('src')).toBe('https://cdn.test/air.jpg');

    tarjeta.dispatchEvent(new window.MouseEvent('mouseleave', { bubbles: true, cancelable: true }));
    expect(tarjeta.classList.contains('is-previewing')).toBe(false);
    expect(img.getAttribute('src')).toBe('https://cdn.test/air.jpg');
  });

  it('oculta la sección de combos entera si no hay combos, sin duplicar tarjetas', () => {
    const { document } = montar(PLANTILLA_INICIO, datos);
    expect(document.querySelector('#combos').style.display).toBe('none');
    const conCombo = montar(PLANTILLA_INICIO, { ...datos, productos: [...datos.productos, { ...airFryer, id: 'combo-3', tipo: 'combo', nombre: 'Pack', productos_incluidos: ['A', 'B'] }] });
    expect(conCombo.document.querySelector('#combos').style.display).toBe('');
    expect(conCombo.document.querySelectorAll('#combos [data-gesicomm-item]')).toHaveLength(1);
    expect([...conCombo.document.querySelectorAll('#combos [data-combo="incluye"] li')].map(el => el.textContent)).toEqual(['A', 'B']);
  });

  it('muestra el bloque propio de combos con su ficha y respeta el control Mostrar', () => {
    const combo = { ...airFryer, id: 'combo-3', tipo: 'combo', nombre: 'Pack cocina', productos_incluidos: ['A', 'B'] };
    const configurados = { ...datos, productos: [...datos.productos, combo], venta: { inicio: { bloques: [{ tipo: 'combos', visible: true }] } } };
    const { document, click, mensajes, dom } = montar(PLANTILLA_INICIO, configurados);
    expect(document.querySelector('#combos').hidden).toBe(false);
    expect(document.querySelector('#combos h2').textContent).toBe('Juntos convienen más.');
    expect(document.querySelectorAll('#combos .home-combo-card')).toHaveLength(1);
    click('#combos h3[data-gesicomm-ver]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:navegar', destino: 'producto', producto: 'combo-3' }));
    const oculto = montar(PLANTILLA_INICIO, { ...configurados, venta: { inicio: { bloques: [{ tipo: 'combos', visible: false }] } } });
    expect(oculto.document.querySelector('#combos').hidden).toBe(true);
    dom.window.close();
    oculto.dom.window.close();
  });

  it('Ver todos los combos navega al catálogo filtrado y las tarjetas solo muestran ahorro real', () => {
    const combo = { ...airFryer, id: 'combo-3', tipo: 'combo', precio: 240000, precio_antes: 320000, productos_incluidos: ['Auriculares', 'Reloj'] };
    const { document, click, mensajes, dom } = montar(PLANTILLA_INICIO, { ...datos, productos: [combo] });
    expect(document.querySelector('[data-combo="descuento"]').textContent).toBe('AHORRÁ 25%');
    expect(document.querySelector('[data-combo="ahorro"]').textContent).toBe('Ahorrás Gs 80.000');
    click('.home-combos-explore');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:navegar', pagina: 'catalogo', filtro: { tipo: 'combo' } }));
    dom.window.close();
    const sinAhorro = montar(PLANTILLA_INICIO, { ...datos, productos: [{ ...combo, precio_antes: null, precio_separado: null }] });
    expect(sinAhorro.document.querySelector('[data-combo="ahorro"]').hidden).toBe(true);
    expect(sinAhorro.document.querySelector('[data-combo="descuento"]').hidden).toBe(true);
    sinAhorro.dom.window.close();
  });

  it('respeta textos, selección manual, orden, columnas, filas y máximo del bloque de combos', () => {
    const combos = Array.from({ length: 6 }, (_, i) => ({ id: 20 + i, tipo: 'combo', nombre: `Pack ${i}`, precio_efectivo: 100000,
      producto_padre: { id: 1, nombre: 'Cacerola', imagen: 'https://cdn.test/cacerola.png', precio: 80000 },
      items: [{ cantidad: 2, producto_incluido: { id: 2, nombre: 'Utensilios', imagen: 'https://cdn.test/utensilio.png', precio: 30000 } }],
    }));
    const cfg = { kicker: '', titulo: 'Para tu casa', descripcion: 'Armá tu pedido', enlace_texto: 'Explorar packs', pie: '',
      modo: 'manual', items: ['combo-24', 'combo-20', 'combo-22', 'combo-21', 'combo-23'], columnas: 2, filas: 2, limite: 4, imagen_modo: 'componentes' };
    const entrada = datosRuntimePreview({ productos: combos, vista: 'inicio', venta: { inicio: { combos: cfg } } });
    const { document, dom } = montar(PLANTILLA_INICIO, entrada);
    expect(document.querySelector('#combos h2').textContent).toBe('Para tu casa');
    expect(document.querySelector('.home-combos-eyebrow').hidden).toBe(true);
    expect(document.querySelector('.home-combos-note').hidden).toBe(true);
    expect([...document.querySelectorAll('.home-combo-card h3')].map(el => el.textContent)).toEqual(['Pack 4', 'Pack 0', 'Pack 2', 'Pack 1']);
    expect(document.querySelector('.home-combo-grid').style.getPropertyValue('--combo-columnas')).toBe('2');
    expect(document.querySelector('.home-combo-meta').textContent).toBe('COMBO · 3 PRODUCTOS');
    expect(document.querySelector('[data-combo="incluye"]').textContent).toContain('Utensilios · x2');
    expect(document.querySelectorAll('.home-combo-card:first-child .home-combo-tile img')).toHaveLength(2);
    dom.window.close();
    const vacio = montar(PLANTILLA_INICIO, { ...entrada, venta: { inicio: { combos: { ...cfg, items: [] } } } });
    expect(vacio.document.querySelector('#combos').style.display).toBe('none');
    vacio.dom.window.close();
  });

  it('usa la imagen propia del combo y reemplaza la composición anterior sin tocar qué incluye', () => {
    const combo = { id: 33, tipo: 'combo', nombre: 'Pack completo', precio: 100000,
      imagen: 'https://cdn.test/combo-portada.webp', productos_combo: [{ id: 1, nombre: 'Cacerola', imagen: 'https://cdn.test/cacerola.webp' }] };
    const entrada = datosRuntimePreview({ productos: [combo], vista: 'inicio', venta: { inicio: { combos: { imagen_modo: 'componentes' } } } });
    const { document, dom } = montar(PLANTILLA_INICIO, entrada);
    const fotos = document.querySelectorAll('.home-combo-card .home-combo-tile img');
    expect(fotos).toHaveLength(1);
    expect(fotos[0].getAttribute('src')).toBe('https://cdn.test/combo-portada.webp');
    expect(document.querySelector('.home-combo-pictures').classList.contains('is-cover')).toBe(true);
    expect(document.querySelector('[data-combo="incluye"]').textContent).toContain('Cacerola');
    dom.window.close();
  });

  it('actualiza las tarjetas genéricas guardadas y respeta incluye, ahorro y descripción al repintar', () => {
    const codigo = { html: `<main><section id="otra">Diseño propio</section><section data-gesicomm-bloque="combos"><div class="section-heading"><div><h2>Combos</h2></div></div>
      <div class="product-grid" data-gesicomm-lista="combos"><template><article class="product-card"><span>AHORRÁ MÁS</span><div class="product-content"><h3 data-gesicomm-bind="nombre"></h3></div></article></template></div></section></main>`, css: '.product-grid { display:flex; }', js: '' };
    const combo = { id: 33, tipo: 'combo', nombre: 'Combo cocina', descripcion: 'Tres piezas para tu cocina.', precio_efectivo: 200000, precio_ancla: 250000,
      imagen: 'https://cdn.test/combo.webp', productos_combo: [{ id: 1, nombre: 'Cacerola', cantidad: 1, precio: 150000 }, { id: 2, nombre: 'Utensilios', cantidad: 2, precio: 50000 }] };
    const entrada = datosRuntimePreview({ productos: [combo], vista: 'inicio', venta: { inicio: { bloques: [{ tipo: 'productos_categoria', visible: true }, { tipo: 'confianza', visible: true }], combos: { mostrar_incluidos: true, mostrar_ahorro: true, mostrar_descripcion: true } } } });
    const { document, window, dom } = montar(codigo, entrada);
    expect(document.querySelector('.home-combo-includes').hidden).toBe(false);
    expect(document.querySelector('[data-combo="incluye"]').textContent).toContain('Utensilios · x2');
    expect(document.querySelector('[data-combo="ahorro"]').textContent).toBe('Ahorrás Gs 50.000');
    expect(document.querySelector('[data-combo="descuento"]').textContent).toBe('AHORRÁ 20%');
    expect(document.querySelector('.home-combo-description').textContent).toBe(combo.descripcion);
    expect(document.querySelector('.home-combo-footer button').textContent).toContain('Comprar combo');
    expect(document.querySelector('.gc-product-availability')).toBeNull();
    expect(document.querySelector('[data-gesicomm-bloque="combos"]').hidden).toBe(false);
    expect(document.querySelector('.home-combos-explore').textContent).toBe('Ver todos los combos');
    expect(document.querySelector('.home-combos-note').textContent).toBe('Varios productos juntos en un solo pedido');
    expect(document.body.textContent).not.toContain('AHORRÁ MÁS');
    expect(document.querySelector('#otra').textContent).toBe('Diseño propio');
    window.dispatchEvent(new window.MessageEvent('message', { source: window.parent, data: { tipo: 'gesicomm:datos', datos: { ...entrada,
      venta: { inicio: { combos: { mostrar_incluidos: false, mostrar_ahorro: false, mostrar_descripcion: false } } } } } }));
    expect(document.querySelector('.home-combo-includes').hidden).toBe(true);
    expect(document.querySelector('[data-combo="ahorro"]').hidden).toBe(true);
    expect(document.querySelector('[data-combo="descuento"]').hidden).toBe(true);
    expect(document.querySelector('.home-combo-description').hidden).toBe(true);
    expect(document.querySelectorAll('.home-combo-card')).toHaveLength(1);
    dom.window.close();
  });

  it('solo combos se aplica al catálogo local y se mantiene en pedidos paginados', () => {
    const combo = { ...airFryer, id: 'combo-3', tipo: 'combo' };
    const contexto = { ...datos, vista: 'catalogo', productos: [airFryer, combo], filtro: { tipo: 'combo' } };
    const { document, dom, window } = montar(PLANTILLA_CATALOGO, contexto);
    expect(document.querySelector('[data-gesicomm-filtro-tipo="combo"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.lv-shop-card')).toHaveLength(1);
    window.dispatchEvent(new window.MessageEvent('message', { source: window.parent, data: { tipo: 'gesicomm:datos', datos: { ...contexto, filtro: null } } }));
    expect(document.querySelector('[data-gesicomm-filtro-tipo=""]').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.lv-shop-card')).toHaveLength(2);
    dom.window.close();
    const paginado = montar(PLANTILLA_CATALOGO, { ...contexto, catalogo: { paginado: true, total: 80 } });
    expect(paginado.mensajes.filter(m => m.tipo === 'gesicomm:catalogo').at(-1)).toMatchObject({ filtroTipo: 'combo' });
    paginado.dom.window.close();
  });

  it('permite pasar de combos a productos y todos desde los botones visibles, también en catálogos anteriores', () => {
    const combo = { ...airFryer, id: 'combo-3', tipo: 'combo' };
    const anterior = { ...PLANTILLA_CATALOGO, html: PLANTILLA_CATALOGO.html.replace('<h2>Filtros</h2>', '<h2>Filtros</h2><label>Mostrar<select data-gesicomm-filtro="tipo"><option value="">Todos: productos y combos</option><option value="combo">Combos</option></select></label>') };
    const contexto = { ...datos, vista: 'catalogo', productos: [airFryer, combo], filtro: { tipo: 'combo' } };
    const { document, dom, click } = montar(anterior, contexto);
    expect(document.querySelector('[data-gesicomm-filtro-tipo="combo"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.lv-shop-card')).toHaveLength(1);
    click('[data-gesicomm-filtro-tipo="producto"]');
    expect(document.querySelector('.lv-shop-card').getAttribute('data-gesicomm-item')).toBe(airFryer.id);
    expect(document.querySelector('select[data-gesicomm-filtro="tipo"]')).toBeNull();
    expect(document.querySelector('[data-gesicomm-filtro-tipo="producto"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.lv-results [data-gesicomm-buscar]')).toHaveLength(1);
    click('[data-gesicomm-filtro-tipo=""]');
    expect(document.querySelectorAll('.lv-shop-card')).toHaveLength(2);
    expect(document.querySelector('[data-gesicomm-filtro-tipo=""]').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.gc-catalog-types')).toHaveLength(1);
    dom.window.close();
    const paginado = montar(anterior, { ...contexto, catalogo: { paginado: true, total: 80 } });
    paginado.click('[data-gesicomm-filtro-tipo="producto"]');
    expect(paginado.mensajes.filter(m => m.tipo === 'gesicomm:catalogo').at(-1)).toMatchObject({ filtroTipo: 'producto', pagina: 1 });
    paginado.click('[data-gesicomm-filtro-tipo=""]');
    expect(paginado.mensajes.filter(m => m.tipo === 'gesicomm:catalogo').at(-1).filtroTipo).toBe('');
    paginado.dom.window.close();
  });

  it('"Comprar ahora" en una tarjeta agrega al carrito y lleva a la ficha', () => {
    const plantillaConDescripcion = {
      ...PLANTILLA_CATALOGO_TEST,
      html: PLANTILLA_CATALOGO_TEST.html.replace(
        '<div class="product-footer">',
        '<p class="product-description" data-gesicomm-bind="descripcion"></p><div class="product-footer">',
      ),
    };
    const { document, mensajes, click } = montar(plantillaConDescripcion, {
      ...datos,
      vista: 'catalogo',
      productos: [{ ...airFryer, mensaje_comercial: 'Copy interno de la ficha', insignia_principal: 'Muebles' }, remera, malicioso],
    });
    const tarjeta = document.querySelector('#productos [data-gesicomm-item="air-fryer-26l"]');
    const boton = document.querySelector('#productos [data-gesicomm-item="air-fryer-26l"] [data-gesicomm-comprar]');
    expect(boton.textContent).toBe('Comprar ahora');
    expect(boton.hasAttribute('data-gesicomm-comprar-ver')).toBe(true);
    expect(tarjeta.classList.contains('has-card-offer')).toBe(true);
    expect(tarjeta.classList.contains('has-card-cta')).toBe(true);
    expect(tarjeta.querySelector('.gc-product-availability').textContent).toBe('Disponible');
    expect(tarjeta.querySelector('.gc-card-media-badges').textContent).toBe('-19,04%');
    expect(tarjeta.querySelector('.gc-commercial-badges')).toBeNull();
    expect(tarjeta.querySelector('.gc-card-media-badges').parentElement.classList.contains('product-image')).toBe(true);
    expect(document.defaultView.getComputedStyle(boton).display).toBe('flex');
    expect(tarjeta.querySelector('.product-description').textContent).toBe('Copy interno de la ficha');
    expect(tarjeta.querySelector('.product-description').style.display).not.toBe('none');
    expect(tarjeta.querySelector('.gc-commercial-copy')).toBeNull();
    expect(tarjeta.querySelector('.gc-commercial-details')).toBeNull();
    expect(tarjeta.querySelector('.gc-commercial-saving').compareDocumentPosition(boton) & document.defaultView.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    click('#productos [data-gesicomm-item="air-fryer-26l"] [data-gesicomm-comprar]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'air-fryer-26l', cantidad: 1, abrir: false }));
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:navegar', destino: 'producto', producto: 'air-fryer-26l' });
  });

  it('un producto con variantes comprado desde la grilla lleva a su ficha', () => {
    const { mensajes, click } = montar(PLANTILLA_CATALOGO_TEST, { ...datos, vista: 'catalogo' });
    click('#productos [data-gesicomm-item="remera"] [data-gesicomm-comprar]');
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:navegar', destino: 'producto', producto: 'remera' });
    expect(mensajes.some(m => m.tipo === 'gesicomm:checkout')).toBe(false);
  });

  it('un link #ancla scrollea adentro en vez de navegar la ventana de afuera', () => {
    const { window, click } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: { inicio: { menu_links: [{ texto: 'Productos seleccionados', destino: '#productos-categoria' }] } },
    });
    let scrollPedido = null;
    window.scrollTo = (opts) => { scrollPedido = opts; };
    click('a[href="#productos-categoria"]');
    // scrollIntoView se propaga al editor que contiene el iframe: no se usa.
    expect(window.__scrolleado).toBeUndefined();
    expect(scrollPedido).toEqual(expect.objectContaining({ behavior: 'smooth' }));
  });

  it('el texto del catálogo nunca se interpreta como HTML', () => {
    const { window, document } = montar(PLANTILLA_CATALOGO_TEST, { ...datos, vista: 'catalogo' });
    const nombre = document.querySelector('[data-gesicomm-item="malo"] [data-gesicomm-bind="nombre"]');
    expect(nombre.textContent).toContain('<img src=x');
    expect(nombre.querySelector('img, b')).toBeNull();
    expect(window.__xss).toBeUndefined();
    // Una imagen con esquema peligroso no se carga.
    expect(document.querySelector('[data-gesicomm-item="malo"] img').getAttribute('src')).toBeNull();
    // Y el `</script>` del nombre no cortó el documento: el resto se pintó.
    expect(document.querySelectorAll('#productos [data-gesicomm-item]')).toHaveLength(3);
  });

  it('el formulario de contacto registra un Lead', () => {
    const { window, document, mensajes } = montar(PLANTILLA_INICIO, datos);
    window.open = () => null;
    document.querySelector('#nombre').value = 'Ana';
    document.querySelector('#telefono').value = '0981';
    document.querySelector('#mensaje').value = 'Hola';
    document.querySelector('[data-gesicomm-form]').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:evento', nombre: 'Lead' }));
  });

  it('el botón flotante de WhatsApp abre el enlace aunque exista sección de contacto', () => {
    const { window, document, mensajes } = montar(PLANTILLA_INICIO, datos);
    const flotante = document.querySelector('[data-gesicomm-contacto-flotante]');
    const evento = new window.MouseEvent('click', { bubbles: true, cancelable: true });

    expect(flotante).toBeTruthy();
    expect(flotante.getAttribute('href')).toContain('https://wa.me/595981123');
    expect(flotante.getAttribute('target')).toBe('_blank');

    flotante.dispatchEvent(evento);

    expect(evento.defaultPrevented).toBe(false);
    expect(window.__scrolleado).toBeUndefined();
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:evento', nombre: 'Contact' }));
  });

  it.each([2, 7, 24])('Flash: respeta %s horas con ocho productos en preview y publicada, incluso en HTML guardado con límite cuatro', horas => {
    const finAt = new Date(Date.now() + (horas * 60 + 2) * 60000).toISOString();
    const panel = Array.from({ length: 8 }, (_, i) => ({
      tipo: 'producto', id: i + 1, slug: 'flash-' + i, nombre: 'Oferta ' + i,
      categoria: 'Cocina', stock: 10, precio_efectivo: 80000, precio_tachado: 100000,
    }));
    const venta = { urgencia: { activo: true, productos: panel.map(p => p.slug), fin_at: finAt, estado: 'demo' } };
    const versiones = [
      datosRuntimePreview({ productos: panel, venta, vista: 'inicio' }),
      datosRuntimePublico({ items: panel.map(p => ({ ...p, content_id: p.slug, precio: 80000, precio_antes: 100000, descuento_pct: 20 })), content: { venta } }, 'tienda', null, { vista: 'inicio' }),
    ];
    for (const datosVersion of versiones) {
      const codigo = { ...PLANTILLA_INICIO, html: PLANTILLA_INICIO.html.replace('class="limited-offer-products"', 'data-gesicomm-limite="4" class="limited-offer-products"') };
      const { dom, document, window, click } = montar(codigo, datosVersion);
      const flash = document.querySelector('[data-gesicomm-bloque="ofertas_urgencia"]');
      const lista = flash.querySelector('[data-gesicomm-flash-carrusel]');
      expect(flash.querySelector('[data-gesicomm-countdown-parte="horas"]').textContent).toBe(String(horas).padStart(2, '0'));
      expect(flash.getAttribute('data-gesicomm-countdown-fin')).toBe(finAt);
      expect(lista.querySelectorAll('[data-gesicomm-item]')).toHaveLength(8);
      const pasos = [];
      Object.defineProperty(lista, 'clientWidth', { value: 1000 });
      lista.scrollBy = opciones => pasos.push(opciones.left);
      click('[aria-label="Ofertas siguientes"]');
      click('[aria-label="Ofertas anteriores"]');
      expect(pasos).toEqual([1000, -1000]);
      const nuevaFecha = new Date(Date.now() + 47 * 3600000).toISOString();
      window.dispatchEvent(new window.MessageEvent('message', { source: window, data: {
        tipo: 'gesicomm:datos', datos: { ...datosVersion, venta: { ...venta, urgencia: { ...venta.urgencia, fin_at: nuevaFecha } } },
      } }));
      expect(flash.getAttribute('data-gesicomm-countdown-fin')).toBe(nuevaFecha);
      expect(flash.querySelectorAll('[data-gesicomm-flash-controles]')).toHaveLength(1);
      dom.window.close();
    }
  });

  it.each([1, 3, 6, 8])('Flash: ajusta el contenedor a %s productos y recalcula al cambiar la selección', cantidad => {
    const panel = Array.from({ length: cantidad }, (_, i) => ({ tipo: 'producto', id: i + 1, slug: 'flash-' + i, nombre: 'Oferta ' + i, precio_efectivo: 80000, precio_tachado: 100000 }));
    const venta = { urgencia: { activo: true, productos: panel.map(p => p.slug), estado: 'demo' } };
    const datosFlash = datosRuntimePreview({ productos: panel, venta, vista: 'inicio' });
    const { dom, document, window } = montar(PLANTILLA_INICIO, datosFlash);
    const seccion = document.querySelector('[data-gesicomm-bloque="ofertas_urgencia"]');
    expect(seccion.style.getPropertyValue('--gc-flash-tarjetas')).toBe(String(Math.min(6, cantidad)));
    expect(seccion.hasAttribute('data-gesicomm-flash-compacto')).toBe(cantidad <= 2);
    window.dispatchEvent(new window.MessageEvent('message', { source: window, data: {
      tipo: 'gesicomm:datos', datos: { ...datosFlash, venta: { ...venta, urgencia: { ...venta.urgencia, productos: [panel[0].slug] } } },
    } }));
    expect(seccion.style.getPropertyValue('--gc-flash-tarjetas')).toBe('1');
    expect(seccion.hasAttribute('data-gesicomm-flash-compacto')).toBe(true);
    expect(seccion.querySelector('[data-gesicomm-flash-controles]').hidden).toBe(true);
    dom.window.close();
  });

  it('Flash: una fecha vencida oculta la sección entera en vez de quedar clavada en cero', () => {
    const { dom, document } = montar(PLANTILLA_INICIO, {
      ...datos, venta: { urgencia: { activo: true, productos: ['air-fryer-26l'], fin_at: new Date(Date.now() - 1000).toISOString() } },
    });
    const flash = document.querySelector('[data-gesicomm-bloque="ofertas_urgencia"]');
    expect(flash.style.display).toBe('none');
    dom.window.close();
  });

  it('Flash: vence sin recargar y quita el descuento del catálogo, conservando otros productos', async () => {
    const fin = Date.now() + 60000;
    const { dom, document } = montar(PLANTILLA_INICIO, {
      ...datos, productos: [{ ...airFryer, etiqueta: 'Oferta, Cocina' }, { ...remera, precio_antes: 70000, descuento_pct: 28 }],
      venta: { urgencia: { activo: true, productos: [airFryer.id], fin_at: new Date(fin).toISOString() } },
    });
    try {
      expect(document.querySelector('[data-gesicomm-bloque="ofertas_urgencia"]').style.display).not.toBe('none');
      dom.window.Date.now = () => fin + 1;
      await new Promise(resolve => setTimeout(resolve, 400));
      const productos = dom.window.Gesicomm.datos.productos;
      expect(productos[0]).toMatchObject({ precio_antes: null, descuento_pct: 0, etiqueta: ' Cocina' });
      expect(productos[1].descuento_pct).toBe(28);
      expect(document.querySelector('[data-gesicomm-bloque="ofertas_urgencia"]').style.display).toBe('none');
    } finally { dom.window.close(); }
  });

  it('Flash: renueva repetidamente una duración de segundos sin perder el descuento', async () => {
    const ahora = Date.now();
    const { dom, document } = montar(PLANTILLA_INICIO, {
      ...datos, venta: { urgencia: { activo: true, renovar_cada_visita: true, productos: [airFryer.id], duracion_horas: 0, duracion_minutos: 0, duracion_segundos: 2 } },
    });
    try {
      const flash = document.querySelector('[data-gesicomm-bloque="ofertas_urgencia"]');
      const inicioFin = Date.parse(flash.getAttribute('data-gesicomm-countdown-fin'));
      expect(inicioFin - ahora).toBeLessThan(3000);
      for (const salto of [3000, 6000]) {
        dom.window.Date.now = () => ahora + salto;
        await new Promise(resolve => setTimeout(resolve, 1100));
        expect(Date.parse(flash.getAttribute('data-gesicomm-countdown-fin'))).toBe(ahora + salto + 2000);
        expect(flash.style.display).not.toBe('none');
        expect(dom.window.Gesicomm.datos.productos[0].descuento_pct).toBe(19);
      }
    } finally { dom.window.close(); }
  });

  it('Flash: "renovar cada visita" no le importa que el "fin_at" guardado ya haya pasado', () => {
    const venta = {
      urgencia: {
        activo: true, productos: ['air-fryer-26l'], renovar_cada_visita: true, duracion_horas: 2,
        fin_at: new Date(Date.now() - 1000).toISOString(),
      },
    };
    const { dom, document } = montar(PLANTILLA_INICIO, { ...datos, venta });
    const flash = document.querySelector('[data-gesicomm-bloque="ofertas_urgencia"]');
    expect(flash.style.display).not.toBe('none');
    // "01" o "02" según el milisegundo exacto en que arrancó el ancla de
    // las 2 horas configuradas: lo que importa es que NO arrancó en cero.
    expect(['01', '02']).toContain(flash.querySelector('[data-gesicomm-countdown-parte="horas"]').textContent);
    expect(flash.getAttribute('data-gesicomm-countdown-vencido')).toBe('false');
    dom.window.close();
  });

  it('usa la fecha real del countdown global en Inicio', () => {
    const finAt = new Date(Date.now() + (7 * 60 + 10) * 60 * 1000).toISOString();
    const { document } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        urgencia: {
          activo: true,
          fin_at: finAt,
          titulo: 'Ofertas que terminan pronto',
          texto: 'Aprovechá antes de que se agoten',
          cta_texto: 'Ver todos',
        },
      },
    });

    expect(document.querySelector('[data-gesicomm-countdown-parte="horas"]').textContent).toBe('07');
  });

  it('ofertas: Ver todos abre catálogo con todas las categorías y filtro Oferta', () => {
    const { mensajes, click } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        urgencia: {
          activo: true,
          titulo: 'Ofertas que terminan pronto',
          texto: 'Aprovechá antes de que se agoten',
          cta_texto: 'Ver todos',
        },
      },
    });

    click('.limited-offer-see-all');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:navegar').at(-1)).toMatchObject({
      destino: 'pagina',
      pagina: 'catalogo',
      filtro: { categoria: '', etiqueta: 'Oferta' },
    });
  });

  it('anuncios y zona de confianza traen contenido de ejemplo sin configurar nada', () => {
    const { document } = montar(PLANTILLA_INICIO, datos);
    const anuncios = [...document.querySelectorAll('.trust-bar .trust-item strong')].map(el => el.textContent);
    expect(anuncios).toEqual(Array.from({ length: 6 }).flatMap(() => [
      'Envío a todo Paraguay',
      'Pago seguro',
      'Atención personalizada',
      'Cambios y devoluciones',
    ]));
    const confianza = [...document.querySelectorAll('.trust-card h3')].map(el => el.textContent);
    expect(confianza).toEqual(['Opciones de pago', 'Cambios y devoluciones', 'Envíos a tu zona']);
  });

  it('anuncios y confianza configurados reemplazan el contenido de ejemplo', () => {
    const { document } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        inicio: {
          anuncios: ['Hecho en Paraguay'],
          confianza: [{ icono: 'truck', titulo: 'Envío rápido', texto: 'A todo el país' }],
        },
      },
    });
    expect([...document.querySelectorAll('.trust-bar .trust-item strong')].map(el => el.textContent)).toEqual(Array(6).fill('Hecho en Paraguay'));
    const tarjetas = document.querySelectorAll('.trust-card');
    expect(tarjetas).toHaveLength(1);
    expect(tarjetas[0].querySelector('h3').textContent).toBe('Envío rápido');
    expect(tarjetas[0].querySelector('.trust-card-icon').textContent).toBe('🚚');
    expect(tarjetas[0].querySelector('.trust-card-icon svg')).toBeNull();
    expect(tarjetas[0].closest('.trust-section').getAttribute('data-trust-style')).toBe('compacta');
  });

  it.each(['compacta', 'tarjetas', 'destacada'])('conserva emojis Unicode compuestos como texto en confianza %s', estilo => {
    const emoji = '👩🏽‍💻👨‍👩‍👧‍👦🏳️‍🌈';
    const { document, dom } = montar(PLANTILLA_INICIO, { ...datos, venta: { inicio: {
      confianza_estilo: estilo, confianza: [{ icono: emoji, titulo: 'Atención personal', texto: 'Consultá las condiciones.' }, { icono: '', titulo: 'Sin emoji', texto: '' }],
    } } });
    expect(document.querySelector('.trust-card-icon').textContent).toBe(emoji);
    expect(document.querySelector('.trust-card-icon svg')).toBeNull();
    expect(document.querySelectorAll('.trust-card-icon')[1].hidden).toBe(true);
    expect([...document.querySelectorAll('.trust-card h3')].map(el => el.textContent)).toEqual(['Atención personal', 'Sin emoji']);
    dom.window.close();
  });

  it('anuncios vacíos guardados no vuelven a rellenarse con ejemplos', () => {
    const { document } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: { inicio: { anuncios: [] } },
    });
    expect(document.querySelector('.trust-bar .trust-track').style.display).toBe('none');
    expect(document.querySelectorAll('.trust-bar .trust-item')).toHaveLength(0);
  });

  it('anuncios elimina texto hardcodeado antes de pintar la barra configurada', () => {
    const plantilla = {
      html: `<div class="trust-bar" data-gesicomm-bloque="anuncios">
        <div class="hardcoded">Pago seguro online o al recibir Envio rapido a tu ciudad Atencion por WhatsApp</div>
        <div class="trust-track" data-gesicomm-lista="anuncios">
          <span class="legacy-item">Oferta por tiempo limitado</span>
          <template><div class="trust-item"><span data-gesicomm-bind="icono"></span><strong data-gesicomm-bind="texto"></strong></div></template>
        </div>
      </div>`,
      css: '',
      js: '',
    };
    const { document } = montar(plantilla, {
      ...datos,
      venta: { inicio: { anuncios: [{ texto: 'Solo esto', icono: 'lock' }] } },
    });

    expect(document.querySelector('.hardcoded')).toBeNull();
    expect(document.querySelector('.legacy-item')).toBeNull();
    expect([...document.querySelectorAll('.trust-item strong')].map(el => el.textContent)).toEqual(Array(6).fill('Solo esto'));
  });

  it('cada anuncio puede elegir su propio ícono; sin elegir, ciclan los genéricos', () => {
    const { document } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        inicio: {
          anuncios: [
            { texto: 'Envío rápido', icono: 'truck' },
            { texto: 'Pago seguro', icono: 'card' },
            { texto: 'Sin ícono elegido' }, // icono vacío/ausente: cae al genérico por posición
            { texto: 'Atención personalizada', icono: '👩🏽‍💻✨' },
            { texto: 'Hecho en Paraguay', icono: '🇵🇾' },
          ],
        },
      },
    });
    const items = [...document.querySelectorAll('.trust-bar .trust-item')].slice(0, 5);
    expect(items.map(el => el.querySelector('.trust-icon').textContent)).toEqual(['🚚', '💳', '◉', '👩🏽‍💻✨', '🇵🇾']);
    expect(items.map(el => el.querySelector('strong').textContent)).toEqual(['Envío rápido', 'Pago seguro', 'Sin ícono elegido', 'Atención personalizada', 'Hecho en Paraguay']);
  });

  it('"Nuestra marca" queda oculta sin configurar, y se pinta completa cuando está activa', () => {
    const sinMarca = montar(PLANTILLA_INICIO, datos);
    expect(sinMarca.document.querySelector('#marca').hidden).toBe(true);

    const conMarca = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        inicio: {
          marca: {
            activo: true, kicker: 'Conocé', titulo: 'Lo cotidiano puede ser más simple.', texto: 'Hola\n\nSegundo párrafo',
            badges: ['Utilidad', 'Simplicidad'],
            medios: [{ tipo: 'imagen', url: 'https://cdn.test/marca.jpg' }],
          },
        },
      },
    });
    const { document } = conMarca;
    expect(document.querySelector('#marca').hidden).toBe(false);
    expect(document.querySelector('#marca').style.display).not.toBe('none');
    expect(document.querySelector('[data-gesicomm-venta="marca_titulo"]').textContent).toBe('Lo cotidiano puede ser más simple.');
    expect(document.querySelector('[data-gesicomm-venta="marca_texto"]').textContent).toBe('Hola\n\nSegundo párrafo');
    expect(getComputedStyle(document.querySelector('[data-gesicomm-venta="marca_texto"]').parentElement.querySelector('p:not(.eyebrow)')).whiteSpace).toBe('pre-line');
    expect([...document.querySelectorAll('.brand-badge')].map(el => el.textContent)).toEqual(['Utilidad', 'Simplicidad']);
    expect(document.querySelector('.brand-medio img').getAttribute('src')).toBe('https://cdn.test/marca.jpg');
    const css = [...document.querySelectorAll('style')].map(el => el.textContent).join('\n');
    expect(css).toContain('.brand-section .brand-layout { width: min(100%, 1120px); margin: 0 auto; padding: 0 clamp(28px, 4vw, 42px);');
    expect(css).toContain('main[data-gesicomm-base="catalogo"] > .page-content > .brand-section > .brand-layout');
  });

  it('testimonios del inicio se ocultan sin datos y pintan opiniones configuradas', () => {
    const sinTestimonios = montar(PLANTILLA_INICIO, datos);
    expect(sinTestimonios.document.querySelector('#testimonios').hidden).toBe(true);

    const soloEncabezado = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        inicio: {
          testimonios: {
            kicker: 'Clientes reales',
            titulo: 'Lo que dicen de la tienda',
            subtitulo: 'Opiniones cargadas por el comercio.',
            items: [],
          },
        },
      },
    });
    expect(soloEncabezado.document.querySelector('#testimonios').hidden).toBe(false);
    expect(soloEncabezado.document.querySelector('[data-gesicomm-venta="testimonios_titulo"]').textContent).toBe('Lo que dicen de la tienda');
    expect(soloEncabezado.document.querySelector('.testimonials-grid').style.display).toBe('none');

    const { document } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        inicio: {
          testimonios: {
            kicker: 'Clientes reales',
            titulo: 'Lo que dicen de la tienda',
            subtitulo: 'Opiniones cargadas por el comercio.',
            items: [
              {
                nombre: 'María López',
                detalle: 'Compra verificada',
                comentario: 'Me respondieron rápido y el producto llegó perfecto.',
                foto: 'https://cdn.test/maria.webp',
                calificacion: 4,
              },
            ],
          },
        },
      },
    });

    expect(document.querySelector('#testimonios').hidden).toBe(false);
    expect(document.querySelector('[data-gesicomm-venta="testimonios_kicker"]').textContent).toBe('Clientes reales');
    expect(document.querySelector('[data-gesicomm-venta="testimonios_titulo"]').textContent).toBe('Lo que dicen de la tienda');
    expect(document.querySelector('[data-gesicomm-venta="testimonios_subtitulo"]').textContent).toBe('Opiniones cargadas por el comercio.');
    expect(document.querySelector('.testimonial-stars').textContent).toBe('★★★★★');
    expect(document.querySelectorAll('.testimonial-stars .gc-star')).toHaveLength(5);
    expect(document.querySelector('.testimonial-stars .gc-star:nth-child(5)').getAttribute('style')).toContain('0.00');
    expect(document.querySelector('.testimonial-name').textContent).toBe('María López');
    expect(document.querySelector('.testimonial-detail').textContent).toBe('Compra verificada');
    expect(document.querySelector('.testimonial-quote').textContent).toBe('Me respondieron rápido y el producto llegó perfecto.');
    expect(document.querySelector('.testimonial-avatar img').getAttribute('src')).toBe('https://cdn.test/maria.webp');
    const estilos = [...document.querySelectorAll('style')].map(el => el.textContent).join('\n');
    expect(estilos).toContain('.testimonials-section img[data-gesicomm-bind="imagen"]');
    expect(estilos).toContain('var(--gc-primario, var(--tienda-primario');
  });

  it('productos por categoría: sin selección usa catálogo visible, filtra por tab y respeta el límite', () => {
    const sinItems = montar(PLANTILLA_INICIO, datos);
    expect(sinItems.document.querySelector('#productos-categoria').hidden).toBe(false);
    expect([...sinItems.document.querySelectorAll('#productos-categoria [data-gesicomm-bind="nombre"]')].map(el => el.textContent)).toEqual(['Air Fryer 2.6L', 'Remera', '<img src=x onerror="window.__xss=1"></script><b>x</b>']);

    const { document, click } = montar(PLANTILLA_INICIO, {
      ...datos,
      productos: [airFryer, remera, malicioso],
      venta: { inicio: { productos_categoria: { activo: true, items: ['air-fryer-26l', 'remera', 'malo'], limite: 1 } } },
    });
    expect(document.querySelector('#productos-categoria').hidden).toBe(false);
    // Límite 1: solo el primero de la lista configurada se pinta...
    expect([...document.querySelectorAll('#productos-categoria [data-gesicomm-bind="nombre"]')].map(el => el.textContent)).toEqual(['Air Fryer 2.6L']);
    // ...pero las tabs salen de TODA la selección curada, no de lo limitado:
    // así se puede navegar a una categoría que el límite dejó afuera.
    const tabs = [...document.querySelectorAll('[data-gesicomm-pc-categoria]')].map(el => el.textContent);
    expect(tabs).toEqual(['Todos', 'Cocina', 'Ropa']);
  });

  it.each(['filas', 'carrusel'])('productos: aplica %s en preview y en la página pública, y permite cambiar sin recargar', formato => {
    const venta = { inicio: { productos_categoria: { formato, columnas: 4, limite: 20 } } };
    const productosPanel = Array.from({ length: 20 }, (_, i) => ({
      tipo: 'producto', id: i + 1, slug: 'p-' + i, nombre: 'Producto ' + i,
      precio_efectivo: 10000, categoria: 'Cocina', stock: 10,
    }));
    const versiones = [
      datosRuntimePreview({ productos: productosPanel, venta, vista: 'inicio' }),
      datosRuntimePublico({ items: productosPanel.map(p => ({ ...p, content_id: p.slug })), content: { venta } }, 'tienda', null, { vista: 'inicio' }),
    ];
    for (const version of versiones) {
      const { dom, document, window, click } = montar(PLANTILLA_INICIO, version);
      const seccion = document.querySelector('#productos-categoria');
      const lista = seccion.querySelector('[data-gesicomm-lista="productos_categoria"]');
      expect(seccion.getAttribute('data-pc-formato')).toBe(formato);
      expect(lista.querySelectorAll('.product-card')).toHaveLength(20);
      expect(seccion.querySelector('[data-gesicomm-pc-controles]').hidden).toBe(formato !== 'carrusel');
      if (formato === 'carrusel') {
        const pasos = [];
        lista.scrollBy = opciones => pasos.push(opciones.left);
        Object.defineProperty(lista, 'clientWidth', { value: 1000 });
        click('[aria-label="Productos siguientes"]');
        click('[aria-label="Productos anteriores"]');
        expect(pasos).toEqual([1000, -1000]);
      }
      const nuevo = formato === 'filas' ? 'carrusel' : 'filas';
      window.dispatchEvent(new window.MessageEvent('message', { source: window, data: {
        tipo: 'gesicomm:datos', datos: { ...version, venta: { inicio: { productos_categoria: { ...venta.inicio.productos_categoria, formato: nuevo } } } },
      } }));
      expect(seccion.getAttribute('data-pc-formato')).toBe(nuevo);
      expect(seccion.querySelectorAll('[data-gesicomm-pc-controles]')).toHaveLength(1);
      expect(seccion.querySelector('[data-gesicomm-pc-controles]').hidden).toBe(nuevo !== 'carrusel');
      dom.window.close();
    }
  });

  it('productos por categoría: muestra veinte productos con ocho columnas y conserva el límite al buscar', () => {
    const productos = Array.from({ length: 25 }, (_, i) => ({ ...airFryer, id: 'producto-' + i, nombre: 'Producto ' + i }));
    const { document, window } = montar(PLANTILLA_INICIO, {
      ...datos, productos,
      venta: { inicio: { productos_categoria: { columnas: 8, limite: 20 } } },
    });
    const seccion = document.querySelector('#productos-categoria');
    expect(seccion.querySelectorAll('.product-card')).toHaveLength(20);
    expect(seccion.style.getPropertyValue('--pc-columnas')).toBe('8');
    expect(seccion.style.getPropertyValue('--pc-columnas-mobile')).toBe('2');
    const input = seccion.querySelector('input');
    input.value = 'Producto 2';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(seccion.querySelectorAll('.product-card')).toHaveLength(6);
    expect(seccion.style.getPropertyValue('--pc-columnas')).toBe('8');
  });

  it('productos por categoría: la tab de una categoría filtra sin tocar el estado del catálogo completo', () => {
    const { document, click } = montar(PLANTILLA_INICIO, {
      ...datos,
      productos: [airFryer, remera],
      venta: { inicio: { productos_categoria: { activo: true, items: ['air-fryer-26l', 'remera'], limite: 8 } } },
    });
    const nombres = () => [...document.querySelectorAll('#productos-categoria [data-gesicomm-bind="nombre"]')].map(el => el.textContent);
    expect(nombres()).toEqual(['Air Fryer 2.6L', 'Remera']);
    expect([...document.querySelectorAll('[data-gesicomm-pc-categoria]')].map(el => el.textContent)).toEqual(['Todos', 'Cocina', 'Ropa']);

    click('[data-gesicomm-pc-categoria="Ropa"]');
    expect(nombres()).toEqual(['Remera']);
    expect(document.querySelector('[data-gesicomm-pc-categoria="Ropa"]').classList.contains('is-active')).toBe(true);

    click('[data-gesicomm-pc-categoria=""]');
    expect(nombres()).toEqual(['Air Fryer 2.6L', 'Remera']);
  });

  it('productos por categoría: las colecciones (etiquetas) son pestañas que filtran, antes de las categorías', () => {
    const { document, click } = montar(PLANTILLA_INICIO, {
      ...datos,
      productos: [
        { ...airFryer, etiqueta: 'Novedades', precio_antes: null, descuento_pct: 0, ofertas: [] },
        { ...remera, etiqueta: 'Ofertas del día, Novedades', precio_antes: null, descuento_pct: 0, ofertas: [] },
        { ...airFryer, id: 'licuadora', nombre: 'Licuadora', etiqueta: '', precio_antes: null, descuento_pct: 0, ofertas: [] },
      ],
      venta: { inicio: { productos_categoria: { activo: true, items: ['air-fryer-26l', 'remera', 'licuadora'], limite: 8 } } },
    });
    const nombres = () => [...document.querySelectorAll('#productos-categoria [data-gesicomm-bind="nombre"]')].map(el => el.textContent);
    const tabs = () => [...document.querySelectorAll('[data-gesicomm-pc-tabs] button')].map(el => el.textContent);
    expect(tabs()).toEqual(['Todos', 'Novedades', 'Ofertas del día', 'Cocina', 'Ropa']);

    click('[data-gesicomm-pc-coleccion="Novedades"]');
    expect(nombres()).toEqual(['Air Fryer 2.6L', 'Remera']);
    expect(document.querySelector('[data-gesicomm-pc-coleccion="Novedades"]').classList.contains('is-active')).toBe(true);
    expect(document.querySelector('[data-gesicomm-pc-categoria=""]').classList.contains('is-active')).toBe(false);

    click('[data-gesicomm-pc-coleccion="Ofertas del día"]');
    expect(nombres()).toEqual(['Remera']);

    // Una categoría reemplaza a la colección, no se suman.
    click('[data-gesicomm-pc-categoria="Cocina"]');
    expect(nombres()).toEqual(['Air Fryer 2.6L', 'Licuadora']);

    click('[data-gesicomm-pc-categoria=""]');
    expect(nombres()).toEqual(['Air Fryer 2.6L', 'Remera', 'Licuadora']);
  });

  describe('bloque Colecciones del inicio', () => {
    it.each(['Audio, TV y video', 'Bienestar', 'Diversion', 'Hogar'])('abre la categoría %s desde la tarjeta y no el catálogo completo', categoria => {
      const productos = ['Audio, TV y video', 'Bienestar', 'Diversion', 'Hogar'].map((nombre, indice) => ({
        ...airFryer, id: `producto-categoria-${indice}`, nombre: `Producto de ${nombre}`, categoria: nombre,
      }));
      const { click, mensajes, dom } = montar(PLANTILLA_INICIO, {
        ...datos, productos,
        venta: { inicio: { colecciones: { modo: 'categorias', items: [categoria], limite: 4 } } },
      });
      click('[data-gesicomm-bloque="colecciones"] .collection-card h3');
      expect(mensajes.filter(mensaje => mensaje.tipo === 'gesicomm:navegar')).toEqual([
        { tipo: 'gesicomm:navegar', destino: 'categoria', categoria },
      ]);
      const catalogo = montar(PLANTILLA_CATALOGO_TEST, {
        ...datos, vista: 'categoria', categoria: { nombre: mensajes.at(-1).categoria }, productos,
      });
      expect([...catalogo.document.querySelectorAll('[data-gesicomm-lista="catalogo"] [data-gesicomm-bind="nombre"]')].map(elemento => elemento.textContent))
        .toEqual([`Producto de ${categoria}`]);
      catalogo.dom.window.close();
      dom.window.close();
    });

    it('publica la imagen guardada de una categoría sin productos en la primera página', () => {
      const nombre = 'Accesorios Tech';
      const imagen = 'https://cdn.test/coleccion-tech.webp';
      const publico = datosRuntimePublico({
        catalogo_items: [],
        categorias_catalogo: [{ nombre, cantidad: 1, imagen: 'https://cdn.test/automatica.webp' }],
        content: { venta: { inicio: { colecciones: {
          modo: 'categorias', items: [nombre], limite: 4,
          imagenes: { categorias: { [nombre]: imagen } },
        } } } },
      }, 'sommix', null, { vista: 'inicio' });
      const { document, dom } = montar(PLANTILLA_INICIO, publico);
      const tarjeta = document.querySelector('[data-gesicomm-bloque="colecciones"] .collection-card');
      expect(tarjeta).not.toBeNull();
      expect(tarjeta.style.backgroundImage).toContain(imagen);
      expect(tarjeta.textContent).toContain(nombre);
      expect(tarjeta.getAttribute('data-gesicomm-categoria-ir')).toBe(nombre);
      dom.window.close();
    });

    it.each(['categorias', 'colecciones'])('usa la imagen propia en modo %s y conserva la automática al quitarla', modo => {
      const nombre = modo === 'categorias' ? 'Cocina' : 'Novedades';
      const datosColeccion = { ...datos, productos: [{ ...airFryer, etiqueta: 'Novedades' }],
        venta: { inicio: { colecciones: { modo, items: [nombre], limite: 4, imagenes: { [modo]: { [nombre]: 'https://cdn.test/coleccion-propia.webp' } } } } } };
      const propia = montar(PLANTILLA_INICIO, datosColeccion);
      const tarjeta = propia.document.querySelector('[data-gesicomm-bloque="colecciones"] .collection-card');
      expect(tarjeta.style.backgroundImage).toContain('coleccion-propia.webp');
      propia.dom.window.close();
      datosColeccion.venta.inicio.colecciones.imagenes[modo][nombre] = '';
      const automatica = montar(PLANTILLA_INICIO, datosColeccion);
      expect(automatica.document.querySelector('[data-gesicomm-bloque="colecciones"] .collection-card').style.backgroundImage).toContain('air.jpg');
      automatica.dom.window.close();
    });
    const productosCol = [
      { ...airFryer, etiqueta: 'Novedades', precio_antes: null, descuento_pct: 0 },
      { ...remera, etiqueta: 'Ofertas del día', precio_antes: null, descuento_pct: 0 },
      { ...airFryer, id: 'licuadora', nombre: 'Licuadora', etiqueta: 'Novedades', precio_antes: null, descuento_pct: 0 },
    ];
    const tarjetas = document => [...document.querySelectorAll('[data-gesicomm-bloque="colecciones"] [data-gesicomm-lista="categorias"] > :not(template)')];

    it('sin configurar sigue mostrando categorías, sin tocar la grilla', () => {
      const { document } = montar(PLANTILLA_INICIO, { ...datos, productos: productosCol });
      const bloque = document.querySelector('[data-gesicomm-bloque="colecciones"]');
      expect(bloque).toBeTruthy();
      expect(tarjetas(document).map(t => t.getAttribute('data-gesicomm-categoria-ir'))).toEqual(['Cocina', 'Ropa']);
      expect(bloque.hasAttribute('data-col-columnas')).toBe(false);
    });

    it('muestra mis colecciones elegidas con su total y columnas, y la tarjeta abre el catálogo filtrado', () => {
      const { document, click, mensajes } = montar(PLANTILLA_INICIO, {
        ...datos,
        productos: productosCol,
        venta: { inicio: { colecciones: { modo: 'colecciones', items: ['Novedades', 'Ofertas del día', 'Vacía'], columnas: 3, limite: 2 } } },
      });
      const lista = tarjetas(document);
      expect(lista.map(t => t.getAttribute('data-gesicomm-coleccion-ir'))).toEqual(['Novedades', 'Ofertas del día']);
      expect(lista[0].textContent).toContain('Novedades');
      const bloque = document.querySelector('[data-gesicomm-bloque="colecciones"]');
      expect(bloque.getAttribute('data-col-columnas')).toBe('3');
      expect(bloque.style.getPropertyValue('--col-columnas-mobile')).toBe('2');

      click('[data-gesicomm-coleccion-ir="Novedades"]');
      expect(mensajes.filter(m => m.tipo === 'gesicomm:navegar').at(-1)).toEqual({
        tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'catalogo', filtro: { etiqueta: 'Novedades', categoria: '' },
      });
    });

    it('en modo categorías respeta cuáles y en qué orden', () => {
      const { document } = montar(PLANTILLA_INICIO, {
        ...datos,
        productos: productosCol,
        venta: { inicio: { colecciones: { modo: 'categorias', items: ['Ropa'], columnas: 4, limite: 8 } } },
      });
      expect(tarjetas(document).map(t => t.getAttribute('data-gesicomm-categoria-ir'))).toEqual(['Ropa']);
    });

    it('muestra categorías fuera del recorte de productos y los textos editados', () => {
      const categorias = ['Audio, TV y video', 'Automotor y movilidad', 'Bebés', 'Belleza'];
      const preview = datosRuntimePreview({
        productos: [{ tipo: 'producto', id: 1, nombre: 'Auricular', categoria: categorias[0], precio_efectivo: 10 }],
        productosCategorias: categorias.map((categoria, idx) => ({ tipo: 'producto', id: idx + 1, categoria })),
        venta: { inicio: { colecciones: { modo: 'categorias', items: categorias, limite: 4, columnas: 4, titulo: 'Explorá nuestras categorías', subtitulo: 'Todo para tu casa' } } },
      });
      const { document, dom } = montar(PLANTILLA_INICIO, preview);
      expect(tarjetas(document).map(t => t.getAttribute('data-gesicomm-categoria-ir'))).toEqual(categorias);
      const bloque = document.querySelector('[data-gesicomm-bloque="colecciones"]');
      expect(bloque.querySelector('h2').textContent).toBe('Explorá nuestras categorías');
      expect(bloque.querySelector('.section-heading p').textContent).toBe('Todo para tu casa');
      dom.window.close();
    });
  });

  it('productos por categoría: incluye buscador propio sin tocar el catálogo completo', () => {
    const { document, window } = montar(PLANTILLA_INICIO, {
      ...datos,
      productos: [airFryer, remera],
      venta: { inicio: { productos_categoria: { activo: true, items: ['air-fryer-26l', 'remera'], limite: 8 } } },
    });
    const nombres = () => [...document.querySelectorAll('#productos-categoria [data-gesicomm-bind="nombre"]')].map(el => el.textContent);
    const buscador = document.querySelector('[data-gesicomm-pc-buscar]');
    expect(buscador).toBeTruthy();

    buscador.value = 'remera';
    buscador.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(nombres()).toEqual(['Remera']);
    expect(document.querySelector('[data-gesicomm-pc-vacio]').hidden).toBe(true);

    buscador.value = 'no existe';
    buscador.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(nombres()).toEqual([]);
    expect(document.querySelector('[data-gesicomm-pc-vacio]').hidden).toBe(false);
  });

  it('carruseles y listas por categoría: data-gesicomm-categoria en una lista filtra los productos y no es vaciado por renderizar', () => {
    const htmlConCarrusel = `
      <section id="cat-cocina">
        <h2>Cocina</h2>
        <div data-gesicomm-lista="productos" data-gesicomm-categoria="Cocina">
          <template>
            <div class="card"><span data-gesicomm-bind="nombre"></span></div>
          </template>
        </div>
      </section>
    `;
    const { document, dom } = montar({ html: htmlConCarrusel, css: '', js: '' }, {
      ...datos,
      vista: 'inicio',
      productos: [airFryer, remera],
    });
    const lista = document.querySelector('[data-gesicomm-lista="productos"]');
    expect(lista).toBeTruthy();
    expect(lista.style.display).not.toBe('none');
    const nombres = [...lista.querySelectorAll('[data-gesicomm-bind="nombre"]')].map(el => el.textContent);
    expect(nombres).toEqual(['Air Fryer 2.6L']);
    dom.window.close();
  });

  it('bloques MCP: reordena un diseño libre conservando contenedores y enlaces fijos', () => {
    const codigo = { html: '<main class="libre"><section data-gesicomm-bloque="historia">Historia</section><a id="fijo">Enlace fijo</a><article data-gesicomm-bloque="vitrina">Vitrina</article></main>', css: '', js: '' };
    const { document, dom } = montar(codigo, { ...datos, vista: 'inicio', venta: { inicio: { bloques: [{ tipo: 'vitrina', visible: true }, { tipo: 'historia', visible: false }] } } });
    expect([...document.querySelector('main').children].map(n => n.getAttribute('data-gesicomm-bloque') || n.id)).toEqual(['vitrina', 'fijo', 'historia']);
    expect(document.querySelector('[data-gesicomm-bloque="historia"]').hidden).toBe(true);
    expect(document.querySelector('[data-gesicomm-bloque="vitrina"]').hidden).toBe(false);
    dom.window.close();
  });

  it.each(['categoria', 'checkout', 'producto'])('bloques: en %s no oculta un bloque propio que no está en la lista del Inicio', vista => {
    const codigo = { html: '<main><section data-gesicomm-bloque="banner_mcp">Banner propio</section><section data-gesicomm-bloque="anuncios">Anuncios</section></main>', css: '', js: '' };
    const { document, dom } = montar(codigo, { ...datos, vista, venta: { inicio: { bloques: [{ tipo: 'anuncios', visible: false }] } } });
    expect(document.querySelector('[data-gesicomm-bloque="banner_mcp"]').hidden).toBe(false);
    // El ocultar manual del Inicio sigue valiendo para los globales heredados.
    expect(document.querySelector('[data-gesicomm-bloque="anuncios"]').hidden).toBe(true);
    dom.window.close();
  });

  it('bloques: en el Inicio sigue ocultando un bloque que no está en la lista', () => {
    const codigo = { html: '<main><section data-gesicomm-bloque="vitrina">Vitrina</section><section data-gesicomm-bloque="suelto">Suelto</section></main>', css: '', js: '' };
    const { document, dom } = montar(codigo, { ...datos, vista: 'inicio', venta: { inicio: { bloques: [{ tipo: 'vitrina', visible: true }] } } });
    expect(document.querySelector('[data-gesicomm-bloque="suelto"]').hidden).toBe(true);
    dom.window.close();
  });

  it('bloques: reordena y oculta secciones del body sin lista guardada (compatibilidad total)', () => {
    const { document } = montar(PLANTILLA_INICIO, datos);
    // Sin venta.inicio.bloques, el orden original del HTML queda intacto.
    const orden = [...document.querySelectorAll('.page-content > [data-gesicomm-bloque]')].map(el => el.getAttribute('data-gesicomm-bloque'));
    expect(orden[0]).toBe('banner');
    expect(orden.indexOf('destacados')).toBeGreaterThan(orden.indexOf('categorias'));

    const { document: reordenado } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: {
        inicio: {
          bloques: [
            { tipo: 'destacados', visible: true },
            { tipo: 'banner', visible: true },
            { tipo: 'categorias', visible: false },
          ],
        },
      },
    });
    // Los bloques movidos van al final del contenedor, en el orden dado —
    // los que la config no menciona quedan donde ya estaban (no es una
    // lista parcial real: el editor siempre guarda los 17 completos).
    const ordenNuevo = [...reordenado.querySelectorAll('.page-content > [data-gesicomm-bloque]')].map(el => el.getAttribute('data-gesicomm-bloque'));
    const pos = tipo => ordenNuevo.indexOf(tipo);
    expect(pos('destacados')).toBeLessThan(pos('banner'));
    expect(pos('banner')).toBeLessThan(pos('categorias'));
    expect(reordenado.querySelector('#categorias').hidden).toBe(true);
    // "destacados" no estaba apagado y la vitrina tenía producto: igual se ve.
    expect(reordenado.querySelector('#destacados').hidden).toBe(false);
    expect(reordenado.querySelector('.commerce-header').hidden).toBe(false);
  });

  it('bloques: un bloque oculto manualmente vuelve a mostrarse al prender Mostrar', () => {
    const banner = {
      id: 'hero',
      activo: true,
      titulo: 'Promo visible',
      subtitulo: 'Texto del banner',
      imagen: '/uploads/banner.webp',
    };
    const base = {
      ...datos,
      venta: {
        inicio: {
          banners: [banner],
          bloques: [{ tipo: 'banner', visible: false }],
        },
      },
    };
    const { document, window } = montar(PLANTILLA_INICIO, base);
    const hero = document.querySelector('[data-gesicomm-bloque="banner"]');
    expect(hero.hidden).toBe(true);
    expect(hero.getAttribute('data-gesicomm-oculto-manual')).toBe('1');

    window.dispatchEvent(new window.MessageEvent('message', {
      data: {
        tipo: 'gesicomm:datos',
        datos: {
          ...base,
          venta: { inicio: { banners: [banner], bloques: [{ tipo: 'banner', visible: true }] } },
        },
      },
      source: window.parent,
    }));

    expect(hero.hidden).toBe(false);
    expect(hero.hasAttribute('data-gesicomm-oculto-manual')).toBe(false);
  });
});

describe('runtime del lienzo en blanco — ficha de producto', () => {
  it.each(['preview', 'publicada'])('la edición conjunta oculta incluye y muestra la confianza compartida en %s', origen => {
    const venta = { ficha_compartida: { ficha_bloques: { incluye: false }, confianza: [{ icono: '✓', titulo: 'Garantía de la tienda', texto: 'Atención directa' }] } };
    const item = { tipo: 'producto', id: 801, referencia_id: 801, slug: 'producto-801', content_id: 'producto-801', nombre: 'Producto 801', precio: 10000, precio_efectivo: 10000,
      ficha_datos: { presentacion: { incluye_pedido: [{ texto: 'Cable USB' }] } }, confianza: [{ titulo: 'Confianza original' }] };
    const runtime = origen === 'preview'
      ? datosRuntimePreview({ productos: [item], venta, vista: 'producto', productoId: 'producto-801' })
      : datosRuntimePublico({ content: { venta }, catalogo_items: [] }, 'tienda', item, { vista: 'producto' });
    const { document, dom } = montar(PLANTILLA_PRODUCTO, runtime);
    expect(dom.window.getComputedStyle(document.querySelector('[data-gesicomm-ficha-bloque="incluye"]')).display).toBe('none');
    expect(document.querySelector('[data-gesicomm-ficha-bloque="confianza"]').textContent).toContain('Garantía de la tienda');
    expect(document.querySelector('[data-gesicomm-ficha-bloque="confianza"]').textContent).not.toContain('Confianza original');
    dom.window.close();
  });

  // El bloque "Oferta por tiempo limitado" trae textos de ejemplo y un
  // contador generado para que el comercio lo vea y lo edite en el panel.
  // En la tienda publicada, sin una oferta de verdad, eso es una
  // instrucción interna y un reloj inventado frente al comprador.
  describe('oferta por tiempo limitado', () => {
    const producto = { tipo: 'producto', id: 901, referencia_id: 901, slug: 'producto-901', content_id: 'producto-901',
      nombre: 'Producto 901', precio: 10000, precio_efectivo: 10000 };
    const bloqueOferta = document => document.querySelector('[data-gesicomm-ficha-bloque="oferta"]');
    const oculto = (dom, el) => !el || el.hasAttribute('data-gesicomm-ficha-oculto') || dom.window.getComputedStyle(el).display === 'none';

    it('sin oferta configurada no se dibuja en la tienda publicada', () => {
      const runtime = datosRuntimePublico({ content: { venta: {} }, catalogo_items: [] }, 'tienda', producto, { vista: 'producto' });
      const { document, dom } = montar(PLANTILLA_PRODUCTO, runtime);
      expect(oculto(dom, bloqueOferta(document))).toBe(true);
      // El texto de respaldo sigue en el HTML (se oculta por CSS, no se
      // borra), pero queda dentro del bloque oculto: nadie lo ve.
      const textoRespaldo = document.querySelector('[data-gesicomm-ficha-bloque="oferta_texto"]');
      expect(textoRespaldo.closest('[data-gesicomm-ficha-oculto]')).not.toBeNull();
      expect(oculto(dom, document.querySelector('[data-gesicomm-ficha-bloque="oferta_duracion"]'))).toBe(true);
      dom.window.close();
    });

    it('con una oferta vigente sí se dibuja', () => {
      const fin = new Date(Date.now() + 3600 * 1000).toISOString();
      const venta = { urgencia: { activo: true, fin_at: fin } };
      const runtime = datosRuntimePublico({ content: { venta }, catalogo_items: [] }, 'tienda', producto, { vista: 'producto' });
      const { document, dom } = montar(PLANTILLA_PRODUCTO, runtime);
      expect(oculto(dom, bloqueOferta(document))).toBe(false);
      dom.window.close();
    });

    it('una oferta de otro producto no lo dibuja en este', () => {
      const fin = new Date(Date.now() + 3600 * 1000).toISOString();
      const venta = { urgencia: { activo: true, fin_at: fin, productos: ['producto-777'] } };
      const runtime = datosRuntimePublico({ content: { venta }, catalogo_items: [] }, 'tienda', producto, { vista: 'producto' });
      const { document, dom } = montar(PLANTILLA_PRODUCTO, runtime);
      expect(oculto(dom, bloqueOferta(document))).toBe(true);
      dom.window.close();
    });

    it('en el editor se sigue viendo, para poder configurarlo', () => {
      const runtime = datosRuntimePreview({ productos: [producto], venta: {}, vista: 'producto', productoId: 'producto-901' });
      const { document, dom } = montar(PLANTILLA_PRODUCTO, { ...runtime, editor_bloques: { oferta: '6 · Oferta por tiempo limitado' } });
      expect(oculto(dom, bloqueOferta(document))).toBe(false);
      dom.window.close();
    });
  });

  const datos = { vista: 'producto', tienda: {}, productos: [airFryer, remera], producto: remera, recomendados: [airFryer] };

  it('pinta variantes, ofertas y recomendados del producto', () => {
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    expect(document.querySelector('h1[data-gesicomm-bind="nombre"]').textContent).toBe('Remera');
    expect(document.querySelectorAll('[data-gesicomm-variante-id]')).toHaveLength(2);
    expect(document.querySelector('[data-gesicomm-variante-id="1"]').hasAttribute('data-agotado')).toBe(true);
    // El paquete de la remera aparece en "Elegí tu oferta", junto a 1 unidad.
    expect(document.querySelectorAll('.paquete')).toHaveLength(2);
    expect(document.querySelectorAll('#relacionados [data-gesicomm-item]')).toHaveLength(1);
  });

  it('cambia la imagen principal al posar el mouse sobre una miniatura', () => {
    const { document, dom } = montar(PLANTILLA_PRODUCTO, {
      ...datos,
      productos: [airFryer],
      producto: airFryer,
      recomendados: [],
    });
    const principal = document.querySelector('[data-gesicomm-imagen-principal]');
    const thumbs = document.querySelectorAll('[data-gesicomm-lista="imagenes"] [data-gesicomm-imagen-idx]');

    expect(thumbs).toHaveLength(2);
    expect(thumbs[0].classList.contains('is-selected')).toBe(true);
    expect(principal.getAttribute('src')).toContain('air.jpg');

    thumbs[1].dispatchEvent(new dom.window.Event('pointerover', { bubbles: true, cancelable: true }));

    expect(principal.getAttribute('src')).toContain('air2.jpg');
    expect(thumbs[0].classList.contains('is-selected')).toBe(false);
    expect(thumbs[1].classList.contains('is-selected')).toBe(true);
    expect(thumbs[1].getAttribute('aria-current')).toBe('true');
  });

  it('muestra siempre el countdown y filtra las estadísticas por producto', () => {
    const plantilla = {
      html: `
        <section class="timer" data-gesicomm-countdown>
          <b data-gesicomm-countdown-parte="horas"></b>
          <b data-gesicomm-countdown-parte="minutos"></b>
          <b data-gesicomm-countdown-parte="segundos"></b>
        </section>
        <section class="stats" data-gesicomm-lista="estadisticas">
          <template><article><b data-gesicomm-bind="valor"></b><span data-gesicomm-bind="etiqueta"></span></article></template>
        </section>`,
      css: '',
      js: '',
    };
    const venta = {
      urgencia: { activo: true, producto_id: 'remera', fin_at: new Date(Date.now() + 3600 * 1000).toISOString() },
      prueba_social: { activo: true, producto_id: 'remera', items: [{ valor: '94%', etiqueta: 'compradores satisfechos' }] },
    };

    const coincide = montar(plantilla, { ...datos, venta });
    expect(coincide.document.querySelector('.timer').style.display).toBe('');
    expect(coincide.document.querySelector('[data-gesicomm-countdown-parte="horas"]').textContent).toMatch(/^\d{2}$/);
    expect(coincide.document.querySelectorAll('.stats article')).toHaveLength(1);

    const noCoincide = montar(plantilla, {
      ...datos,
      venta: {
        urgencia: { ...venta.urgencia, producto_id: 'air-fryer-26l' },
        prueba_social: { ...venta.prueba_social, producto_id: 'air-fryer-26l' },
      },
    });
    expect(noCoincide.document.querySelector('.timer').style.display).toBe('');
    expect(noCoincide.document.querySelector('.stats').style.display).toBe('none');

    const sinDatos = montar(plantilla, { ...datos, venta: null });
    expect(sinDatos.document.querySelector('.timer').style.display).toBe('');
    expect(sinDatos.document.querySelector('[data-gesicomm-countdown-parte="horas"]').textContent).toMatch(/^\d{2}$/);
  });

  it('no deja comprar sin elegir variante, y con variante manda variante y cantidad', () => {
    // Sin paquetes, para que la cantidad salga del campo de cantidad.
    const remeraSola = { ...remera, ofertas: [] };
    const { document, mensajes, click } = montar(PLANTILLA_PRODUCTO, { ...datos, productos: [airFryer, remeraSola], producto: remeraSola });
    click('.buy-row [data-gesicomm-pago-promovido]');
    expect(mensajes.some(m => m.tipo === 'gesicomm:checkout')).toBe(false);

    click('[data-gesicomm-variante-id="2"]');
    expect(document.querySelector('[data-gesicomm-variante-id="2"]').classList.contains('is-selected')).toBe(true);
    // El precio suelto de la ficha pasa a ser el de la variante.
    expect(document.querySelector('.pdp-prices [data-gesicomm-bind="precio"]').textContent).toMatch(/55\.000/);

    document.querySelector('[data-gesicomm-cantidad-input]').value = '3';
    click('.buy-row [data-gesicomm-pago-promovido]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'remera', variante: 2, cantidad: 3 }));
  });

  it('comprar un paquete manda su id (y pide el talle antes)', () => {
    const { mensajes, click } = montar(PLANTILLA_PRODUCTO, datos);
    click('.paquete[data-gesicomm-paquete="77"]');
    click('.buy-row [data-gesicomm-pago-promovido]');
    expect(mensajes.some(m => m.tipo === 'gesicomm:checkout')).toBe(false);
    click('[data-gesicomm-variante-id="2"]');
    click('.buy-row [data-gesicomm-pago-promovido]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'remera', oferta: 77, variante: 2 }));
  });

  it('una variante sin stock no se puede elegir', () => {
    const { document, click } = montar(PLANTILLA_PRODUCTO, datos);
    click('[data-gesicomm-variante-id="1"]');
    expect(document.querySelector('[data-gesicomm-variante-id="1"]').classList.contains('is-selected')).toBe(false);
  });

  it('en recomendados la tarjeta abre la ficha aunque la IA solo haya puesto botón Agregar', () => {
    const plantilla = {
      html: `
        <section data-gesicomm-lista="recomendados">
          <template>
            <article class="rec-card">
              <h3 data-gesicomm-bind="nombre"></h3>
              <span data-gesicomm-bind="precio"></span>
              <button type="button" data-gesicomm-agregar>Agregar</button>
            </article>
          </template>
        </section>`,
      css: '',
      js: '',
    };
    const { document, mensajes, click } = montar(plantilla, datos);
    expect(document.querySelector('.rec-card').hasAttribute('data-gesicomm-ver')).toBe(true);

    click('.rec-card h3');
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:navegar', destino: 'producto', producto: 'air-fryer-26l' });

    click('.rec-card [data-gesicomm-agregar]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'air-fryer-26l', abrir: false }));
  });
});

describe('runtime — compatibilidad', () => {
  it('data-gesicomm-checkout sin datos inyectados se reenvía crudo (Page Builder)', () => {
    const { mensajes, click } = montar({ html: '<button data-gesicomm-checkout="producto:5" data-gesicomm-cantidad="2">x</button>', css: '', js: '' }, null);
    click('button');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'producto:5', cantidad: 2 }));
  });
});

describe('runtime — catálogo navegable', () => {
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const base = { vista: 'catalogo', tienda: {}, producto: null, recomendados: [] };

  it('catálogo chico: busca sin tildes, filtra por categoría y ordena sin ir al servidor', async () => {
    const productos = [
      { ...airFryer, id: 'a', nombre: 'Café molido', categoria: 'Cocina', precio: 30000 },
      { ...airFryer, id: 'b', nombre: 'Mancuerna', categoria: 'Fitness', precio: 90000 },
      { ...airFryer, id: 'c', nombre: 'Cafetera', categoria: 'Cocina', precio: 120000 },
    ];
    const { window, document, mensajes } = montar(PLANTILLA_CATALOGO_TEST, { ...base, productos });
    const ids = () => Array.from(document.querySelectorAll('#productos [data-gesicomm-item]')).map(e => e.getAttribute('data-gesicomm-item'));

    const buscador = document.querySelector('[data-gesicomm-buscar]');
    buscador.value = 'cafe';
    buscador.dispatchEvent(new window.Event('input', { bubbles: true }));
    await espera(400);
    expect(ids()).toEqual(['a', 'c']);

    buscador.value = '';
    buscador.dispatchEvent(new window.Event('input', { bubbles: true }));
    await espera(400);
    const cat = document.querySelector('select[data-gesicomm-filtro="categoria"]');
    expect(Array.from(cat.options).map(o => o.value)).toEqual(['', 'Cocina', 'Fitness']);
    cat.value = 'Cocina';
    cat.dispatchEvent(new window.Event('change', { bubbles: true }));
    const orden = document.querySelector('select[data-gesicomm-filtro="orden"]');
    orden.value = 'max-min';
    orden.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(ids()).toEqual(['c', 'a']);
    expect(document.querySelector('[data-gesicomm-total]').textContent).toBe('2 productos disponibles');
    expect(mensajes.some(m => m.tipo === 'gesicomm:catalogo')).toBe(false);
  });

  it('catálogo grande: pide cada página al contenedor y se puede comprar desde cualquier página', () => {
    const datos = { ...base, productos: [airFryer], catalogo: { total: 60, por_pagina: 20, paginado: true } };
    const { window, document, mensajes, click } = montar(PLANTILLA_CATALOGO_TEST, datos);
    const responder = extra => {
      const pedido = [...mensajes].reverse().find(m => m.tipo === 'gesicomm:catalogo');
      window.dispatchEvent(new window.MessageEvent('message', {
        source: window,
        data: { tipo: 'gesicomm:catalogo-respuesta', id: pedido.id, modo: pedido.modo, ...extra },
      }));
      return pedido;
    };

    const inicial = responder({ productos: [airFryer], pagina: 1, totalPaginas: 3, total: 60, categorias: ['Cocina', 'Ropa'] });
    expect(inicial).toEqual(expect.objectContaining({ pagina: 1, porPagina: 25 }));
    expect(document.querySelector('[data-gesicomm-paginacion]').textContent).toBe('Página 1 de 3');
    expect(document.querySelector('[data-gesicomm-total]').textContent).toBe('60 productos disponibles');
    expect(document.querySelector('[data-gesicomm-pagina="anterior"]').disabled).toBe(true);

    click('[data-gesicomm-pagina="siguiente"]');
    const lejano = { ...airFryer, id: 'licuadora', nombre: 'Licuadora' };
    const conTalles = { ...airFryer, id: 'zapatilla', nombre: 'Zapatilla', tiene_variantes: true };
    const p2 = responder({ productos: [lejano, conTalles], pagina: 2, totalPaginas: 3, total: 60 });
    expect(p2.pagina).toBe(2);
    expect(document.querySelectorAll('#productos [data-gesicomm-item]')).toHaveLength(2);

    click('[data-gesicomm-item="licuadora"] [data-gesicomm-comprar]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'licuadora' }));
    // Un producto liviano con variantes lleva a la ficha en vez de comprarse sin talle.
    click('[data-gesicomm-item="zapatilla"] [data-gesicomm-comprar]');
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:navegar', destino: 'producto', producto: 'zapatilla' });
  });

  it('descarta respuestas viejas cuando el visitante ya pidió otra cosa', () => {
    const datos = { ...base, productos: [airFryer], catalogo: { total: 60, por_pagina: 20, paginado: true } };
    const { window, document, mensajes } = montar(PLANTILLA_CATALOGO_TEST, datos);
    const viejo = mensajes.find(m => m.tipo === 'gesicomm:catalogo');
    const cat = document.querySelector('select[data-gesicomm-filtro="orden"]');
    cat.value = 'az';
    cat.dispatchEvent(new window.Event('change', { bubbles: true }));
    window.dispatchEvent(new window.MessageEvent('message', {
      source: window,
      data: { tipo: 'gesicomm:catalogo-respuesta', id: viejo.id, productos: [], pagina: 1, totalPaginas: 1, total: 0 },
    }));
    expect(document.querySelectorAll('#productos [data-gesicomm-item]')).toHaveLength(1);
  });

  const muchos = n => Array.from({ length: n }, (_, i) => ({ ...airFryer, id: `p${i + 1}`, nombre: `Producto ${String(i + 1).padStart(3, '0')}` }));
  const itemsDe = document => Array.from(document.querySelectorAll('#productos [data-gesicomm-item]')).map(e => e.getAttribute('data-gesicomm-item'));
  const elegirTamano = (window, document, valor) => {
    const select = document.querySelector('select[data-gesicomm-filtro="porPagina"]');
    select.value = String(valor);
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  };

  it('categoría con todo en memoria (preview del editor): pagina de a 25 y deja elegir 50, 75 o 100', () => {
    const datos = { ...base, vista: 'categoria', categoria: { nombre: 'Cocina', slug: 'cocina', url: '#' }, productos: muchos(60), catalogo: { total: 60, por_pagina: 20, paginado: false } };
    const { window, document, mensajes, click } = montar(PLANTILLA_CATALOGO_TEST, datos);
    const select = document.querySelector('select[data-gesicomm-filtro="porPagina"]');
    expect(Array.from(select.options).map(o => o.textContent)).toEqual(['Mostrar 25', 'Mostrar 50', 'Mostrar 75', 'Mostrar 100']);
    expect(select.value).toBe('25');
    expect(itemsDe(document)).toHaveLength(25);
    expect(document.querySelector('[data-gesicomm-paginacion]').textContent).toBe('Página 1 de 3');
    expect(document.querySelector('[data-gesicomm-total]').textContent).toBe('60 productos disponibles');

    click('[data-gesicomm-pagina="siguiente"]');
    expect(itemsDe(document)[0]).toBe('p26');
    click('[data-gesicomm-pagina="siguiente"]');
    expect(itemsDe(document)).toHaveLength(10);
    expect(document.querySelector('[data-gesicomm-pagina="siguiente"]').disabled).toBe(true);

    // Cambiar el tamaño vuelve a la primera página.
    elegirTamano(window, document, 50);
    expect(itemsDe(document)).toHaveLength(50);
    expect(itemsDe(document)[0]).toBe('p1');
    expect(document.querySelector('[data-gesicomm-paginacion]').textContent).toBe('Página 1 de 2');
    elegirTamano(window, document, 100);
    expect(itemsDe(document)).toHaveLength(60);
    expect(document.querySelector('[data-gesicomm-pagina="siguiente"]').style.display).toBe('none');
    // Todo en memoria: nunca se le pide nada al contenedor.
    expect(mensajes.some(m => m.tipo === 'gesicomm:catalogo')).toBe(false);
  });

  it('catálogo paginado por el servidor: el tamaño elegido viaja en el pedido y sobrevive a un reenvío de datos', () => {
    const datos = { ...base, productos: muchos(25), catalogo: { total: 300, por_pagina: 25, paginado: true } };
    const { window, document, mensajes } = montar(PLANTILLA_CATALOGO_TEST, datos);
    const pedidos = () => mensajes.filter(m => m.tipo === 'gesicomm:catalogo');
    expect(pedidos().at(-1)).toMatchObject({ pagina: 1, porPagina: 25 });

    elegirTamano(window, document, 75);
    expect(pedidos().at(-1)).toMatchObject({ pagina: 1, porPagina: 75, modo: 'reemplazar' });
    // Un valor que no es de la lista (HTML manipulado) no llega al servidor.
    const select = document.querySelector('select[data-gesicomm-filtro="porPagina"]');
    select.appendChild(Object.assign(document.createElement('option'), { value: '5000', textContent: 'Todo' }));
    const antes = pedidos().length;
    elegirTamano(window, document, 5000);
    expect(pedidos()).toHaveLength(antes);

    // El contenedor reenvía datos (p. ej. cambió el carrito): se conserva la elección.
    window.dispatchEvent(new window.MessageEvent('message', { source: window, data: { tipo: 'gesicomm:datos', datos } }));
    expect(pedidos().at(-1)).toMatchObject({ porPagina: 75 });
  });

  it('con 25 productos o menos el selector no aparece, y el inicio sigue con el tamaño del servidor', () => {
    const pocos = montar(PLANTILLA_CATALOGO_TEST, { ...base, vista: 'categoria', productos: muchos(8), catalogo: { total: 8, paginado: false } });
    expect(pocos.document.querySelector('.gc-page-size').style.display).toBe('none');

    const inicio = montar(PLANTILLA_CATALOGO_TEST, { ...base, vista: 'inicio', productos: muchos(40), catalogo: { total: 300, por_pagina: 20, paginado: true } });
    expect(inicio.document.querySelector('select[data-gesicomm-filtro="porPagina"]')).toBeNull();
    expect(inicio.mensajes.filter(m => m.tipo === 'gesicomm:catalogo').at(-1)).toMatchObject({ porPagina: 20, soloInicio: true });
  });

  it('un listado propio sin paginación la recibe igual (Anterior / Siguiente + selector)', () => {
    const sinPaginas = { html: PLANTILLA_CATALOGO_TEST.html.replace(/<button type="button" data-gesicomm-pagina="anterior">[\s\S]*?data-gesicomm-pagina="siguiente">Siguiente<\/button>/, ''), css: '', js: '' };
    expect(sinPaginas.html).not.toContain('data-gesicomm-pagina');
    const { document, click } = montar(sinPaginas, { ...base, vista: 'catalogo', productos: muchos(40), catalogo: { total: 40, paginado: false } });
    expect(itemsDe(document)).toHaveLength(25);
    expect(document.querySelector('.gc-pages [data-gesicomm-paginacion]').textContent).toBe('Página 1 de 2');
    click('.gc-pages [data-gesicomm-pagina="siguiente"]');
    expect(itemsDe(document)).toHaveLength(15);
  });
});

describe('pie de la tienda', () => {
  it('los rótulos de contacto ("Atiende:", "WhatsApp:") toman el color del pie en todas las vistas', () => {
    const doc = construirDocumentoCodigo(PLANTILLA_INICIO, { datos: { vista: 'inicio', tienda: {}, productos: [], producto: null, recomendados: [] } });
    // ::before adentro de :where() es inválido: el navegador descarta la regla entera.
    expect(doc).not.toMatch(/:where\([^)]*footer-dato::before[^)]*\)/);
    expect(doc).toContain(':where(.site-footer .footer-dato)::before');
  });
});

describe('runtime — páginas de la tienda (legales y contacto)', () => {
  const paginas = {
    contacto: '/l/mi-promo/contacto',
    'politica-privacidad': '/l/mi-promo/politica-privacidad',
    'terminos-servicio': '/l/mi-promo/terminos-servicio',
    'politica-reembolso': '/l/mi-promo/politica-reembolso',
    'politica-envio': '/l/mi-promo/politica-envio',
    'aviso-legal': '/l/mi-promo/aviso-legal',
    catalogo: '/l/mi-promo/catalogo',
  };
  const datos = { vista: 'inicio', tienda: {}, productos: [airFryer], producto: null, recomendados: [], paginas };

  it('el footer base reescribe cada link a la URL real de la landing y navega sin recargar', () => {
    const { document, mensajes, click } = montar(PLANTILLA_INICIO, datos);
    const links = Array.from(document.querySelectorAll('.footer-links a'));
    expect(links.map(a => a.getAttribute('href'))).toEqual([
      '/l/mi-promo/contacto', '/l/mi-promo/politica-privacidad', '/l/mi-promo/politica-reembolso',
      '/l/mi-promo/terminos-servicio', '/l/mi-promo/politica-envio', '/l/mi-promo/aviso-legal',
    ]);
    click('.footer-links a[data-gesicomm-link="politica-privacidad"]');
    expect(mensajes).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'politica-privacidad' }),
    ]));
  });

  it('un href escrito a mano (sin data-gesicomm-link) también se reconoce; uno externo no se toca', () => {
    const html = '<a id="a" href="/contacto">Contacto</a><a id="b" href="https://otro.com/contacto">Otro</a>';
    const { document, mensajes, click } = montar({ html, css: '', js: '' }, datos);
    expect(document.querySelector('#a').getAttribute('href')).toBe('/l/mi-promo/contacto');
    expect(document.querySelector('#b').getAttribute('href')).toBe('https://otro.com/contacto');
    click('#a');
    expect(mensajes).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'contacto' }),
    ]));
    click('#b');
    expect(mensajes.filter(m => m.destino === 'pagina')).toHaveLength(1);
  });

  it('el menú principal generado navega al checkout desde cualquier vista', () => {
    const plantilla = {
      html: '<nav id="nav-links"></nav>',
      css: '',
      js: '',
    };
    const { document, mensajes, click } = montar(plantilla, {
      ...datos,
      vista: 'checkout',
      venta: { inicio: { menu_links: [{ texto: 'Checkout', destino: '/checkout' }] } },
      paginas: { ...paginas, checkout: '/l/mi-promo/checkout' },
    });
    const link = [...document.querySelectorAll('#nav-links a')].find(a => a.textContent === 'Checkout');
    expect(link.textContent).toBe('Checkout');
    expect(link.getAttribute('data-gesicomm-link')).toBe('checkout');
    expect(link.className).toBe('active');
    link.click();
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:navegar', destino: 'pagina', pagina: 'checkout', filtro: {} });
  });

  it('el menú principal generado puede apuntar a la sección de ofertas flash', () => {
    const plantilla = {
      html: '<section id="ofertas"></section><nav id="nav-links"></nav>',
      css: '',
      js: '',
    };
    const { document } = montar(plantilla, {
      ...datos,
      vista: 'inicio',
      venta: { inicio: { menu_links: [{ texto: 'Ofertas', destino: '#ofertas' }] } },
    });
    const links = [...document.querySelectorAll('#nav-links a')];
    // "Inicio" es lo único que se garantiza; lo demás es lo que cargó el comercio.
    expect(links.map(l => l.textContent)).toEqual(['Inicio', 'Ofertas']);
    const link = links[1];
    expect(link.getAttribute('href')).toBe('#ofertas');
    expect(link.className).toBe('');
  });

  it('el menú principal marca Productos en catálogo y no agrega links que el comercio no cargó', () => {
    const plantilla = {
      html: '<main class="lv-shop-page"></main><nav id="nav-links"></nav>',
      css: '',
      js: '',
    };
    const { document } = montar(plantilla, {
      ...datos,
      vista: 'catalogo',
      venta: {
        inicio: {
          menu_links: [
            { texto: 'Inicio', destino: '#inicio' },
            { texto: 'Productos', destino: '/catalogo' },
            { texto: 'Colecciones', destino: '#colecciones' },
          ],
        },
      },
    });

    const links = [...document.querySelectorAll('#nav-links a')];
    // "Colecciones" es una sección del Inicio: desde el catálogo no lleva a ningún lado.
    expect(links.map(link => link.textContent)).toEqual(['Inicio', 'Productos']);
    expect(links.find(link => link.textContent === 'Productos').className).toBe('active');
    expect(links.find(link => link.textContent === 'Inicio').className).toBe('');
  });

  it('el menú de producto no queda vacío cuando Inicio solo tiene anchors internos', () => {
    const plantilla = {
      html: '<main data-gesicomm-producto-detalle></main><nav id="nav-links"></nav>',
      css: '',
      js: '',
    };
    const { document } = montar(plantilla, {
      ...datos,
      vista: 'producto',
      venta: {
        inicio: {
          menu_links: [
            { texto: 'Ofertas', destino: '#ofertas' },
            { texto: 'Combos', destino: '#combos' },
          ],
        },
      },
    });

    const links = [...document.querySelectorAll('#nav-links a')];
    expect(links.map(link => link.textContent)).toEqual(['Inicio']);
    expect(links[0].hasAttribute('data-gesicomm-inicio')).toBe(true);
    expect(document.querySelector('#nav-links').style.display).toBe('');
  });

  it('el menú es el mismo en todas las vistas: solo lo que cargó el comercio', () => {
    // Caso Llevalofacil: menú de dos links; la ficha le sumaba Descuentos,
    // Nosotros y Contacto, que el comercio nunca puso.
    const plantilla = {
      html: '<header class="commerce-header"><nav><div id="nav-links"><a href="/">Inicio</a><a href="/catalogo">Productos</a><a href="/catalogo?etiqueta=Oferta">Descuentos</a><a href="/#marca">Nosotros</a><a href="/contacto">Contacto</a></div></nav></header>',
      css: '',
      js: '',
    };
    const menu = [
      { texto: 'Inicio', destino: '#inicio', visible: true },
      { texto: 'Productos', destino: '/catalogo', visible: true },
      { texto: 'Descuentos', destino: '/catalogo?etiqueta=Oferta', visible: false },
    ];
    for (const vista of ['inicio', 'catalogo', 'producto', 'checkout']) {
      const { document } = montar(plantilla, { ...datos, vista, venta: { inicio: { menu_links: menu } } });
      expect([...document.querySelectorAll('#nav-links a')].map(a => a.textContent)).toEqual(['Inicio', 'Productos']);
    }
  });

  it('sin menú cargado el header de la tienda muestra solo Inicio', () => {
    const plantilla = {
      html: '<header class="commerce-header"><nav><div id="nav-links"><a href="/">Inicio</a><a href="/catalogo">Productos</a><a href="/catalogo?etiqueta=Oferta">Descuentos</a><a href="/#marca">Nosotros</a><a href="/contacto">Contacto</a></div></nav></header><nav data-gesicomm-menu-principal><a href="/mi-link">Mi link</a></nav>',
      css: '',
      js: '',
    };
    for (const inicio of [{}, { menu_links: [] }]) {
      const { document } = montar(plantilla, { ...datos, vista: 'producto', venta: { inicio } });
      expect([...document.querySelectorAll('#nav-links a')].map(a => a.textContent)).toEqual(['Inicio']);
      // Un <nav> escrito a mano fuera del header de la tienda no se toca.
      expect(document.querySelector('[data-gesicomm-menu-principal] a').textContent).toBe('Mi link');
    }
  });

  it('el buscador del header abre catálogo con la búsqueda aplicada cuando no hay grilla en la vista', () => {
    const plantilla = {
      html: '<form role="search"><input type="search" data-gesicomm-buscar value="cafetera"><button type="submit">Buscar</button></form>',
      css: '',
      js: '',
    };
    const { document, mensajes } = montar(plantilla, datos);
    document.querySelector('form').dispatchEvent(new document.defaultView.Event('submit', { bubbles: true, cancelable: true }));
    expect(mensajes).toContainEqual({
      tipo: 'gesicomm:navegar',
      destino: 'pagina',
      pagina: 'catalogo',
      filtro: { busqueda: 'cafetera' },
    });
  });

  it('la lupa del header despliega el buscador y deja escribir', () => {
    const { document, click } = montar(PLANTILLA_INICIO, datos);
    const wrap = document.querySelector('.commerce-header .search-wrap');
    const toggle = document.querySelector('[data-gesicomm-search-toggle]');
    const panel = document.querySelector('#gesicomm-search-panel');
    const input = panel.querySelector('[data-gesicomm-buscar]');

    expect(panel.hidden).toBe(true);
    expect(wrap.classList.contains('is-open')).toBe(false);
    click('[data-gesicomm-search-toggle]');

    expect(panel.hidden).toBe(false);
    expect(wrap.classList.contains('is-open')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(input);
  });

  it.each(['inicio', 'catalogo', 'categoria', 'producto', 'checkout'])('respeta el nombre oculto y el menú completo en preview y publicada: %s', vista => {
    const venta = { inicio: {
      encabezado: { mostrar_nombre: false, logo_tamano: 100 },
      menu_links: ['INICIO', 'PRODUCTOS', 'PROMOCIONES', 'NOSOTROS', 'CONTACTO'].map((texto, i) => ({ texto, destino: i === 1 ? '/catalogo' : '#inicio', visible: true })),
    } };
    const versiones = [
      datosRuntimePreview({ tienda: { nombre: 'Llevalofacil' }, venta, vista }),
      datosRuntimePublico({ tienda: { nombre: 'Llevalofacil' }, content: { venta } }, null, null, { vista }),
    ];
    for (const datosVersion of versiones) {
      const { document, dom } = montar(PLANTILLA_INICIO, datosVersion);
      expect(document.querySelector('.commerce-header [data-gesicomm-tienda="nombre"]').style.display).toBe('none');
      expect([...document.querySelectorAll('#nav-links a')].map(a => a.textContent)).toEqual(['INICIO', 'PRODUCTOS', 'PROMOCIONES', 'NOSOTROS', 'CONTACTO']);
      dom.window.close();
    }
  });

  it('recupera la lupa en un encabezado guardado que solo trae el formulario', () => {
    const codigo = {
      html: '<header class="commerce-header aliba-encabezado"><div class="header-main"><div class="header-actions"><div class="search-wrap"><form id="gesicomm-search-panel" class="search-box"><input type="search" data-gesicomm-buscar><button type="submit">Buscar</button></form></div></div></div></header>',
      css: '.aliba-encabezado #gesicomm-search-panel.search-box{display:flex!important;position:relative!important;inset:auto!important}',
      js: '',
    };
    const { document, click, dom } = montar(codigo, datos);
    const panel = document.querySelector('#gesicomm-search-panel');
    const toggle = document.querySelector('[data-gesicomm-search-toggle]');
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.hidden).toBe(true);
    click('[data-gesicomm-search-toggle]');
    expect(panel.hidden).toBe(false);
    expect(document.activeElement).toBe(panel.querySelector('input'));
    click('[data-gesicomm-search-toggle]');
    expect(panel.hidden).toBe(true);
    dom.window.close();
  });

  it.each([null, '', undefined])('usa el tamaño predeterminado del logo cuando el valor guardado es %s', logo_tamano => {
    const { document, dom } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: { inicio: { encabezado: { logo_tamano } } },
    });
    expect(document.querySelector('.commerce-header').style.getPropertyValue('--gc-logo-tamano')).toBe('76px');
    dom.window.close();
  });

  it('conserva el tamaño elegido para el logo al actualizar los datos del preview', () => {
    const { document, window, dom } = montar(PLANTILLA_INICIO, {
      ...datos,
      venta: { inicio: { encabezado: { logo_tamano: 128 } } },
    });
    const header = document.querySelector('.commerce-header');
    expect(header.style.getPropertyValue('--gc-logo-tamano')).toBe('128px');
    window.dispatchEvent(new window.MessageEvent('message', {
      source: window,
      data: { tipo: 'gesicomm:datos', datos: { ...datos, venta: { inicio: { encabezado: { logo_tamano: 100 } } } } },
    }));
    expect(header.style.getPropertyValue('--gc-logo-tamano')).toBe('100px');
    dom.window.close();
  });

  it('abre el buscador debajo de la lupa para no tapar el encabezado', () => {
    const { document } = montar(PLANTILLA_INICIO, datos);
    const estilos = [...document.querySelectorAll('style')].map(el => el.textContent).join('\n');

    expect(estilos).toMatch(/search-wrap\.is-open[\s\S]*top: calc\(100% \+ 10px\) !important;/);
    expect(estilos).toMatch(/\[data-gesicomm-search-results\][\s\S]*top: calc\(100% \+ 60px\) !important;/);
    // Lo que no puede volver es el buscador centrado vertical. Se mira solo
    // en sus reglas: la hoja entera tiene otros elementos que sí se centran
    // así, y mirándola completa este caso fallaba por culpa de ellos.
    const reglasDelBuscador = estilos
      .split('}')
      .filter(regla => regla.includes('search-wrap') || regla.includes('data-gesicomm-search-results'))
      .join('\n');
    expect(reglasDelBuscador).not.toContain('transform: translateY(-50%) !important;');
  });

  it('oculta el panel vacío del buscador si una landing guardada viene sin hidden', () => {
    const plantilla = {
      html: `<header class="commerce-header">
        <div class="search-wrap is-open">
          <button type="button" data-gesicomm-search-toggle aria-expanded="true">Buscar</button>
          <form id="gesicomm-search-panel" class="search-box" role="search">
            <input type="search" data-gesicomm-buscar>
          </form>
          <div class="search-results" data-gesicomm-search-results></div>
        </div>
      </header>`,
      css: '',
      js: '',
    };
    const { document } = montar(plantilla, datos);
    const wrap = document.querySelector('.commerce-header .search-wrap');
    const panel = document.querySelector('#gesicomm-search-panel');
    const resultados = document.querySelector('[data-gesicomm-search-results]');
    const toggle = document.querySelector('[data-gesicomm-search-toggle]');

    expect(wrap.classList.contains('is-open')).toBe(false);
    expect(panel.hidden).toBe(true);
    expect(resultados.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('el buscador del header lista coincidencias parciales y navega al producto', () => {
    const { window, document, mensajes, click } = montar(PLANTILLA_INICIO, datos);
    click('[data-gesicomm-search-toggle]');
    const input = document.querySelector('#gesicomm-search-panel [data-gesicomm-buscar]');
    input.value = 'fry';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));

    const resultados = [...document.querySelectorAll('[data-gesicomm-search-result]')];
    expect(resultados.map(el => el.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Air Fryer 2.6L')]));
    expect(resultados[0].querySelector('img').getAttribute('src')).toBe('https://cdn.test/air.jpg');

    resultados[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:navegar', destino: 'producto', producto: 'air-fryer-26l' });
  });

  it('tienda grande: el buscador del header le pregunta al servidor y muestra lo que encontró', async () => {
    const grande = { ...datos, catalogo: { total: 366, paginado: true } };
    const { window, document, mensajes, click } = montar(PLANTILLA_INICIO, grande);
    click('[data-gesicomm-search-toggle]');
    const input = document.querySelector('#gesicomm-search-panel [data-gesicomm-buscar]');
    input.value = 'licu';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    // En memoria no hay ninguna licuadora: sin el servidor, "no existe".
    expect(document.querySelectorAll('[data-gesicomm-search-result]')).toHaveLength(0);

    await new Promise(r => setTimeout(r, 400));
    const pedido = mensajes.filter(m => m.tipo === 'gesicomm:buscar').at(-1);
    expect(pedido).toMatchObject({ busqueda: 'licu' });
    const licuadora = { ...airFryer, id: 'licuadora-turbo', nombre: 'Licuadora Turbo', url: '/licuadora-turbo' };
    window.dispatchEvent(new window.MessageEvent('message', {
      source: window,
      data: { tipo: 'gesicomm:buscar-respuesta', id: pedido.id, busqueda: 'licu', productos: [licuadora] },
    }));
    const resultados = [...document.querySelectorAll('[data-gesicomm-search-result]')];
    expect(resultados.map(el => el.getAttribute('data-gesicomm-search-result'))).toEqual(['licuadora-turbo']);
    resultados[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:navegar', destino: 'producto', producto: 'licuadora-turbo' });

    // Una respuesta vieja (el visitante ya escribió otra cosa) no pisa nada.
    input.value = 'licuad';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    window.dispatchEvent(new window.MessageEvent('message', {
      source: window,
      data: { tipo: 'gesicomm:buscar-respuesta', id: pedido.id, busqueda: 'licuad', productos: [airFryer] },
    }));
    expect(document.querySelector('[data-gesicomm-search-result="air-fryer-26l"]')).toBeNull();
  });

  it('catálogo chico: el buscador del header resuelve en memoria, sin pedirle nada al servidor', async () => {
    const { window, document, mensajes, click } = montar(PLANTILLA_INICIO, datos);
    click('[data-gesicomm-search-toggle]');
    const input = document.querySelector('#gesicomm-search-panel [data-gesicomm-buscar]');
    input.value = 'fry';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    expect(mensajes.some(m => m.tipo === 'gesicomm:buscar')).toBe(false);
  });

  it('tienda grande: las categorías salen de las que manda el servidor, no de los productos recibidos', () => {
    const grande = {
      ...datos,
      catalogo: { total: 366, paginado: true },
      categorias: [
        { nombre: 'Audio', cantidad: 100, imagen: 'https://cdn.test/audio.webp' },
        { nombre: 'Cocina', cantidad: 200, imagen: null },
      ],
    };
    const { window } = montar(PLANTILLA_INICIO, grande);
    const html = window.document.querySelector('[data-gesicomm-lista="menu_categorias"]').innerHTML;
    // "Audio" no tiene ningún producto entre los recibidos y aparece igual, con su cantidad real.
    expect(html).toContain('Audio');
    expect(html).toContain('100 productos');
    expect(html).toContain('200 productos');
    expect(html).toContain('https://cdn.test/audio.webp');
  });

  it('el header móvil abre/cierra búsqueda completa y menú lateral', () => {
    const { document, click } = montar(PLANTILLA_INICIO, datos);
    const estilos = [...document.querySelectorAll('style')].map(el => el.textContent).join('\n');

    expect(estilos).toContain('height: 64px !important;');
    expect(estilos).toContain('height: 44px !important;');
    expect(estilos).toContain('top: calc(env(safe-area-inset-top, 0px) + var(--gc-trust-bar-alto, 0px) + var(--gc-header-alto, 64px) + 8px) !important;');
    expect(estilos).toContain('top: calc(env(safe-area-inset-top, 0px) + var(--gc-trust-bar-alto, 0px) + var(--gc-header-alto, 64px) + 70px) !important;');
    click('[data-gesicomm-search-toggle]');

    expect(document.querySelector('[data-gesicomm-search-result]')).toBeTruthy();
    expect(document.querySelector('[data-gesicomm-search-close]')).toBeTruthy();

    click('[data-gesicomm-search-close]');
    expect(document.querySelector('#gesicomm-search-panel').hidden).toBe(true);

    click('.menu-toggle');
    expect(document.querySelector('.commerce-header').classList.contains('menu-open')).toBe(true);
    expect(document.querySelector('.header-nav').classList.contains('is-open')).toBe(true);
    expect(document.querySelector('.menu-toggle').getAttribute('aria-expanded')).toBe('true');

    document.dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.commerce-header').classList.contains('menu-open')).toBe(false);
    expect(document.querySelector('.header-nav').classList.contains('is-open')).toBe(false);
  });

  it('el carrito del header muestra badge solo cuando hay productos', () => {
    const conCarrito = montar(PLANTILLA_INICIO, { ...datos, carrito: { cantidad: 3, items: [{ id: 'x' }] } });
    const estilos = [...conCarrito.document.querySelectorAll('style')].map(el => el.textContent).join('\n');

    expect(estilos).toContain(':where(.commerce-header .cart-button)::before');
    expect(estilos).toContain(':where(.commerce-header .menu-toggle)::before');
    expect(estilos).toContain('flex: 0 0 44px !important;');
    expect(conCarrito.document.querySelector('[data-gesicomm-cart-badge]').textContent).toBe('3');
    expect(conCarrito.document.querySelector('[data-gesicomm-cart-badge]').hidden).toBe(false);
    expect(conCarrito.document.querySelector('[data-gesicomm-carrito]').getAttribute('aria-label')).toContain('3 productos');
    conCarrito.dom.window.close();

    const vacio = montar(PLANTILLA_INICIO, { ...datos, carrito: { cantidad: 0, items: [] } });
    expect(vacio.document.querySelector('[data-gesicomm-cart-badge]').hidden).toBe(true);
    vacio.dom.window.close();
  });

  it('el preview móvil y la página publicada comparten el padding de contenido', () => {
    const publico = construirDocumentoCodigo(PLANTILLA_INICIO, { datos });
    expect(publico).toContain('<html lang="es">');
    expect(publico).not.toContain('<html lang="es" data-gesicomm-preview-device="mobile">');
    expect(publico).toContain('padding: 0px 16px 30px !important;');

    const preview = construirDocumentoCodigo(PLANTILLA_INICIO, { datos, previewDevice: 'mobile' });
    expect(preview).toContain('<html lang="es" data-gesicomm-preview-device="mobile">');
    expect(preview).toContain('html[data-gesicomm-preview-device="mobile"]');
    expect(preview).toContain('padding: 0px 16px 30px !important;');
  });
});

describe('ficha: imágenes y descripciones legibles', () => {
  it('conserva el contenedor centrado de una ficha sin dejar estrecho el fondo completo', () => {
    const { window, document, dom } = montar({
      html: '<main class="container"></main><footer></footer>',
      css: '.container{width:1180px;min-width:0}', js: '',
    }, { tienda: {} });
    expect(window.getComputedStyle(document.querySelector('main')).minWidth).toBe('0px');
    expect(window.getComputedStyle(document.querySelector('footer')).minWidth).toBe('100%');
    dom.window.close();
  });

  it('respeta el tamaño de miniaturas, imágenes principales y fotos de tarjetas guardadas', () => {
    const { window, document, dom } = montar({
      html: '<img class="mini" data-gesicomm-bind="imagen"><img class="principal" data-gesicomm-bind="imagen"><img class="tarjeta" data-gesicomm-bind="imagen">',
      css: '.mini{width:72px;height:72px}.principal{width:100%;height:440px}.tarjeta{width:100%;height:auto}',
      js: '',
    }, { vista: 'producto', productos: [airFryer], producto: airFryer, tienda: {} });
    const estilo = selector => window.getComputedStyle(document.querySelector(selector));
    expect(estilo('.mini').width).toBe('72px');
    expect(estilo('.mini').height).toBe('72px');
    expect(estilo('.principal').height).toBe('440px');
    expect(estilo('.tarjeta').height).toBe('auto');
    expect(estilo('.principal').objectFit).toBe('contain');
    dom.window.close();
  });

  it('una foto ausente se mantiene oculta y no ocupa el lugar del texto', () => {
    const { window, document, dom } = montar(PLANTILLA_PRODUCTO, {
      vista: 'producto', productos: [remera], producto: remera, tienda: {}, recomendados: [],
    });
    expect(window.getComputedStyle(document.querySelector('img[data-gesicomm-bind="imagen"]')).display).toBe('none');
    dom.window.close();
  });

  it('muestra la descripción una sola vez, arriba, sin sección "Detalles"', () => {
    const producto = { ...airFryer, sobre: 'Una opción práctica.', descripcion_larga: 'Primer párrafo.\n\nSegundo párrafo.' };
    const { document, dom } = montar(PLANTILLA_PRODUCTO, {
      vista: 'producto', productos: [producto], producto, tienda: {}, recomendados: [],
    });
    // La descripcion principal va arriba, junto al nombre; el header queda global.
    expect(document.querySelector('.pdp-lead').textContent).toBe(producto.descripcion_larga);
    expect(document.querySelector('#descripcion')).toBeNull();
    expect(document.querySelector('a[href="#descripcion"]')).toBeNull();
    expect(document.querySelector('section.description')).toBeNull();
    expect([...document.querySelectorAll('h2')].map(h => h.textContent)).not.toContain('Todo lo que tenés que saber.');
    dom.window.close();
  });

  it('oculta la sección "Detalles" de una ficha guardada, aunque tenga descripción', () => {
    const producto = { ...airFryer, descripcion: 'Freidora de aire.', descripcion_larga: 'Freidora de aire de 6,6 L.' };
    const { document, dom } = montar({
      html: `<header><nav><a href="#descripcion">Detalles</a><a href="#relacionados">Te puede gustar</a></nav></header>
<main class="container"><section class="pdp"><div class="pdp-info"><h1 data-gesicomm-bind="nombre"></h1><p class="pdp-lead" data-gesicomm-bind="descripcion"></p></div></section></main>
<section id="descripcion" class="description"><div class="container">
  <div class="section-heading"><p class="eyebrow">Detalles</p><h2>Todo lo que tenés que saber.</h2></div>
  <p class="description-body" data-gesicomm-bind="descripcion_larga"></p>
</div></section>
<section id="relacionados" class="related"><h2>Completá tu compra.</h2></section>`,
      css: '',
      js: '',
    }, { vista: 'producto', productos: [producto], producto, tienda: {}, recomendados: [] });
    expect(document.querySelector('#descripcion').style.display).toBe('none');
    expect(document.querySelector('a[href="#descripcion"]').style.display).toBe('none');
    expect(document.querySelector('.pdp-lead').textContent).toBe(producto.descripcion);
    expect(document.querySelector('#relacionados').style.display).toBe('');
    expect(document.querySelector('a[href="#relacionados"]').style.display).toBe('');
    dom.window.close();
  });

});

describe('páginas base por formato', () => {
  const combo = { ...airFryer, id: 'combo-3', referencia_id: 3, tipo: 'combo', nombre: 'Pack cocina', productos_incluidos: ['Air Fryer', 'Canasto'], descuento_pct: 15 };

  it('hay un solo inicio base (la tienda); las bases viejas se siguen reconociendo', () => {
    // "Combos primero" es orden y "Directo en un producto" abre la ficha:
    // ningún formato tiene ya su propio inicio.
    expect(plantillaInicioPara('catalogo')).toBe(PLANTILLA_INICIO);
    expect(plantillaInicioPara('producto_unico')).toBe(PLANTILLA_INICIO);
    expect(plantillaInicioPara('combos')).toBe(PLANTILLA_INICIO);
    expect(formatoDeBase(PLANTILLA_ESTRELLA.html)).toBe('producto_unico');
    expect(formatoDeBase('<h1>mío</h1>')).toBeNull();
  });

  it('Producto estrella: el hero es el principal y "Comprar" lo compra', () => {
    const { document, mensajes, click } = montar(PLANTILLA_ESTRELLA, {
      vista: 'inicio', tienda: {}, productos: [airFryer, remera], producto: null, recomendados: [remera],
    });
    expect(document.querySelector('.star-hero h1').textContent).toBe('Air Fryer 2.6L');
    click('.star-hero [data-gesicomm-comprar]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'air-fryer-26l' }));
    // Complementos: el resto de la selección.
    expect(Array.from(document.querySelectorAll('[data-gesicomm-lista="recomendados"] [data-gesicomm-item]')).map(e => e.getAttribute('data-gesicomm-item'))).toEqual(['remera']);
  });

  it('Combos: primero el combo destacado y la grilla de combos, después los productos sueltos', () => {
    const { document } = montar(PLANTILLA_COMBOS, {
      vista: 'inicio', tienda: {}, productos: [combo, airFryer], producto: null, recomendados: [],
    });
    expect(document.querySelector('.hero-card [data-gesicomm-bind="nombre"]').textContent).toBe('Pack cocina');
    expect(document.querySelector('#combos [data-gesicomm-bind="incluye"]').textContent).toBe('Air Fryer, Canasto');
    expect(document.querySelectorAll('#productos [data-gesicomm-item]')).toHaveLength(1);
  });
});

describe('runtime — order bump en la ficha', () => {
  const bump = { id: 90, nombre: 'Sumá el canasto con 30% OFF', estrategia: 'order_bump', precio_efectivo: 63000, precio_normal: 90000, ahorro: 27000, descuento_pct: 30, imagen: null };
  const upsell = { id: 91, nombre: 'Kit de moldes', estrategia: 'upsell', precio_efectivo: 55000, precio_normal: null, ahorro: 0, imagen: null };
  const fryer = { ...airFryer, ofertas: [bump, upsell] };
  const datos = { vista: 'producto', tienda: {}, productos: [fryer], producto: fryer, recomendados: [] };

  it('el bump es una casilla arriba del botón de compra; el upsell no se renderiza en la ficha', () => {
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    const casilla = document.querySelector('.bump input[data-gesicomm-bump]');
    expect(casilla).not.toBeNull();
    expect(casilla.checked).toBe(false); // nunca marcada de antemano
    expect(document.querySelector('.bump [data-gesicomm-bind="ahorro"]').textContent).toBe('Ahorrás Gs 27.000');
    // Orden en la página: bump → botón de compra. El upsell va en checkout.
    const bumpEl = document.querySelector('.bumps');
    const comprar = document.querySelector('.buy-row [data-gesicomm-pago-promovido]');
    expect(bumpEl.compareDocumentPosition(comprar) & 4).toBeTruthy();
    expect(document.querySelector('[data-gesicomm-lista="ofertas_upsell"]')).toBeNull();
    expect(document.querySelector('.upsell')).toBeNull();
  });

  it('marcado, se suma al tocar Comprar (antes que el producto); desmarcado, no', () => {
    const { window, document, mensajes, click } = montar(PLANTILLA_PRODUCTO, datos);
    const casilla = document.querySelector('input[data-gesicomm-bump]');
    casilla.checked = true;
    casilla.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.querySelector('.bump').classList.contains('is-checked')).toBe(true);
    click('.buy-row [data-gesicomm-pago-promovido]');
    const compras = mensajes.filter(m => m.tipo === 'gesicomm:checkout');
    expect(compras).toEqual([
      expect.objectContaining({ producto: 'air-fryer-26l', oferta: 90, abrir: false }),
      expect.objectContaining({ producto: 'air-fryer-26l', oferta: null, abrir: true }),
    ]);

    mensajes.length = 0;
    casilla.checked = false;
    casilla.dispatchEvent(new window.Event('change', { bubbles: true }));
    click('.buy-row [data-gesicomm-pago-promovido]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:checkout')).toEqual([
      expect.objectContaining({ producto: 'air-fryer-26l', oferta: null, abrir: true }),
    ]);
  });

  it('el botón muestra el total en vivo: cantidad + bumps marcados', () => {
    const { window, document } = montar(PLANTILLA_PRODUCTO, datos);
    const total = () => document.querySelector('.buy-row [data-gesicomm-total]').textContent;
    const precio = datos.producto.precio;
    const bump = datos.producto.ofertas.find(o => o.estrategia === 'order_bump');
    const gs = n => 'Gs ' + Math.round(n).toLocaleString('es-PY');
    expect(total()).toBe(gs(precio));

    const casilla = document.querySelector('input[data-gesicomm-bump]');
    casilla.checked = true;
    casilla.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(total()).toBe(gs(precio + bump.precio_efectivo));

    const cantidad = document.querySelector('[data-gesicomm-cantidad-input]');
    cantidad.value = '2';
    cantidad.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(total()).toBe(gs(precio * 2 + bump.precio_efectivo));
  });

  it('el botón principal (pago anticipado) queda oculto y sube el contra entrega a su lugar', () => {
    const fryer = { id: 'air', tipo: 'producto', nombre: 'Air Fryer', slug: 'air', precio_efectivo: 145735, imagen: 'https://cdn.test/air.jpg' };
    const vista = datosRuntimePreview({ productos: [fryer], venta: {}, vista: 'producto', productoId: 'air' });
    const { document, mensajes, click } = montar(PLANTILLA_PRODUCTO, vista);
    const principal = document.querySelector('.buy-row [data-gesicomm-boton-principal-pago]');
    expect(principal.style.display).toBe('none');
    click('.buy-row [data-gesicomm-boton-principal-pago]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:checkout')).toEqual([]);
    const fila = document.querySelector('.buy-row');
    const contraEntrega = fila.querySelector('[data-gesicomm-accion-pago="checkout"]');
    expect(contraEntrega.textContent).toMatch(/Pago contra entrega/);
    expect(fila.querySelector('[data-gesicomm-cantidad-input]').nextElementSibling).toBe(contraEntrega);
    fila.querySelector('[data-gesicomm-cantidad-input]').value = '3';
    contraEntrega.dispatchEvent(new fila.ownerDocument.defaultView.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(mensajes.filter(m => m.tipo === 'gesicomm:checkout').at(-1)).toMatchObject({ producto: 'air', cantidad: 3, payment_method: 'efectivo' });
  });

  it('sin pago anticipado, el contra entrega muestra el total y lo actualiza al tildar el bump', () => {
    const vista = datosRuntimePreview({ productos: [{ id: 'air', tipo: 'producto', nombre: 'Air Fryer', slug: 'air', precio_efectivo: 250000, imagen: 'https://cdn.test/air.jpg' }], venta: {}, vista: 'producto', productoId: 'air' });
    const conBump = { ...vista, producto: { ...vista.producto, ofertas: [bump] }, productos: [{ ...vista.producto, ofertas: [bump] }] };
    const { window, document } = montar(PLANTILLA_PRODUCTO, conBump);
    const contraEntrega = () => document.querySelector('.buy-row [data-gesicomm-pago-promovido]');
    expect(contraEntrega().textContent).toMatch(/Pago contra entrega\s+· Gs 250\.000$/);
    const casilla = document.querySelector('input[data-gesicomm-bump]');
    casilla.checked = true;
    casilla.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(contraEntrega().textContent).toMatch(/· Gs 313\.000$/);
    // La barra fija de abajo dice lo mismo que el botón.
    const barra = document.querySelector('.sticky-compra [data-gesicomm-bind="precio"]');
    expect(barra).not.toBeNull();
    expect(barra.textContent).toBe('Gs 313.000');
    casilla.checked = false;
    casilla.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(barra.textContent).toBe('Gs 250.000');
    // Solo el botón que reemplaza al principal lleva el total.
    expect(document.querySelectorAll('[data-gesicomm-total-pago]')).toHaveLength(1);
  });
});

describe('filtro "Ofertas" con ofertas de la ficha', () => {
  it('cuenta un producto con paquete u order bump aunque su precio no tenga descuento; el upsell solo no', () => {
    const { document } = montar(PLANTILLA_INICIO, {
      vista: 'inicio', tienda: { nombre: 'Mi Tienda' }, producto: null, recomendados: [],
      productos: [
        { ...airFryer, etiqueta: '', precio_antes: null, descuento_pct: 0, ofertas: [{ id: 1, estrategia: 'normal' }] },
        { ...remera, etiqueta: '', precio_antes: null, descuento_pct: 0, ofertas: [{ id: 2, estrategia: 'upsell' }] },
      ],
      venta: { inicio: { productos_categoria: { activo: true, items: ['air-fryer-26l', 'remera'], limite: 8 } } },
    });
    const tabs = [...document.querySelectorAll('[data-gesicomm-pc-tabs] button')].map(el => el.textContent);
    expect(tabs).toContain('Ofertas');
  });
});

describe('colores por botón de la ficha', () => {
  it('cada botón lleva sus propios colores, normal y al pasar el mouse', () => {
    const fryer = { id: 'air', tipo: 'producto', nombre: 'Air Fryer', slug: 'air', precio_efectivo: 145735, imagen: 'https://cdn.test/air.jpg',
      botones_pago: [
        { label: 'Rojo', tipo: 'checkout', valor: '', colores: { fondo: '#dc2626', texto: '#ffffff', fondo_hover: '#991b1b' } },
        { label: 'Blanco', tipo: 'url', valor: 'https://x.test', colores: { fondo: '#ffffff', texto_hover: '#111111' } },
        { label: 'Sin color', tipo: 'url', valor: 'https://y.test' },
      ] };
    const { document } = montar(PLANTILLA_PRODUCTO, datosRuntimePreview({ productos: [fryer], venta: {}, vista: 'producto', productoId: 'air' }));
    const boton = texto => [...document.querySelectorAll('[data-gesicomm-accion-pago]')].find(b => b.textContent.includes(texto));
    expect(boton('Rojo').style.getPropertyValue('--gc-btn-fondo')).toBe('#dc2626');
    expect(boton('Rojo').style.getPropertyValue('--gc-btn-fondo-hover')).toBe('#991b1b');
    expect(boton('Rojo').hasAttribute('data-gc-btn-texto-hover')).toBe(false);
    expect(boton('Blanco').style.getPropertyValue('--gc-btn-fondo')).toBe('#ffffff');
    expect(boton('Blanco').style.getPropertyValue('--gc-btn-texto-hover')).toBe('#111111');
    expect(boton('Sin color').hasAttribute('data-gc-btn-fondo')).toBe(false);
    expect(document.getElementById('gc-botones-colores').textContent).toContain('[data-gc-btn-fondo-hover]:hover');
  });
});

describe('checkout propio: solo contra entrega', () => {
  const mouse = { content_id: 'mouse', referencia_id: 1, tipo: 'producto', nombre: 'Mouse', precio: 89000, imagen: 'https://cdn.test/m.jpg', stock: 4, ofertas: [] };
  const carrito = [{ clave: 'm', tipo: 'producto', contentId: 'mouse', nombre: 'Mouse', precio: 89000, cantidad: 1 }];
  const radio = (document, valor) => document.querySelector(`input[name="payment_method"][value="${valor}"]`);

  it('la plantilla base trae marcado el contra entrega', () => {
    const { document, dom } = montar(PLANTILLA_CHECKOUT, datosRuntimePublico({ catalogo_items: [mouse], content: {}, checkout: {} }, 'tienda', null, { vista: 'checkout', carrito }));
    expect(radio(document, 'contra_entrega').checked).toBe(true);
    expect(document.querySelectorAll('input[name="payment_method"]')).toHaveLength(1);
    dom.window.close();
  });

  it('una landing guardada con la opción vieja de pago anticipado la oculta y marca contra entrega', () => {
    const vieja = { ...PLANTILLA_CHECKOUT, html: PLANTILLA_CHECKOUT.html.replace(
      '<input type="radio" name="payment_method" value="contra_entrega" checked>',
      '<input type="radio" name="payment_method" value="pagopar" checked></label><label><input type="radio" name="payment_method" value="contra_entrega">',
    ) };
    const { document, dom } = montar(vieja, datosRuntimePublico({ catalogo_items: [mouse], content: {}, checkout: { pasarelas: [{ provider: 'pagopar' }] } }, 'tienda', null, { vista: 'checkout', carrito }));
    expect(radio(document, 'pagopar').disabled).toBe(true);
    expect(radio(document, 'pagopar').checked).toBe(false);
    expect(radio(document, 'contra_entrega').checked).toBe(true);
    dom.window.close();
  });
});

describe('order bump y upsell de punta a punta (datos del backend → ficha)', () => {
  // Forma exacta que arma LandingService.obtenerPublica para un producto con
  // un bump y un upsell ya marcados en Configurar venta.
  const itemBackend = {
    content_id: 'air-fryer-26l', referencia_id: 10, tipo: 'producto', nombre: 'Air Fryer 2.6L',
    precio: 145735, imagen: 'https://cdn.test/air.jpg', imagenes: ['https://cdn.test/air.jpg'], stock: 5, variantes: [],
    ofertas: [
      {
        id: 90, nombre: 'Canasto extra', estrategia: 'order_bump', precio_normal: 90000, precio_order_bump: 63000,
        precio_efectivo: 63000, imagen: null,
        producto_complementario: { nombre: 'Canasto', imagen: 'https://cdn.test/canasto.jpg' },
      },
      {
        id: 91, nombre: 'Kit de moldes', estrategia: 'upsell', precio_normal: 70000, precio_order_bump: 55000,
        precio_efectivo: 55000, imagen: null,
        producto_complementario: { nombre: 'Moldes', imagen: 'https://cdn.test/moldes.jpg' },
      },
    ],
  };
  const data = (ofertasMarcadas) => ({
    content: { venta: { configurado: true, tipo: 'catalogo', cross_sell: { activo: true, ofertas: ofertasMarcadas } } },
    catalogo_items: [itemBackend],
  });
  const dataOcultando = (ocultas) => ({
    content: { venta: { configurado: true, tipo: 'catalogo', cross_sell: { activo: true, ocultas } } },
    catalogo_items: [itemBackend],
  });

  it('marcadas: el bump se pinta en la ficha con su foto y precio, el upsell llega a los datos', () => {
    const datos = datosRuntimePublico(data([90, 91]), 'tienda', itemBackend);
    expect(datos.producto.ofertas.map(o => o.id)).toEqual([90, 91]);
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    const casilla = document.querySelector('.bump input[data-gesicomm-bump]');
    expect(casilla).not.toBeNull();
    expect(document.querySelector('.bump').textContent).toContain('Canasto extra');
    expect(document.querySelector('.bump img').getAttribute('src')).toBe('https://cdn.test/canasto.jpg');
  });

  // Las ventas cruzadas se deciden por exclusión: una oferta creada en
  // Productos → Ofertas comerciales no pasa por Configurar venta y antes
  // quedaba invisible en la ficha, el carrito y el checkout sin ningún aviso.
  it('sin nada elegido en la landing: aparecen igual', () => {
    const datos = datosRuntimePublico(data([]), 'tienda', itemBackend);
    expect(datos.producto.ofertas.map(o => o.id)).toEqual([90, 91]);
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    expect(document.querySelector('.bump input[data-gesicomm-bump]')).not.toBeNull();
  });

  it('apagada a mano en Configurar venta: esa no aparece y la otra sí', () => {
    const datos = datosRuntimePublico(dataOcultando([90]), 'tienda', itemBackend);
    expect(datos.producto.ofertas.map(o => o.id)).toEqual([91]);
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    expect(document.querySelector('.bump input[data-gesicomm-bump]')).toBeNull();
  });

  it('en publicación, los paquetes normales aparecen aunque no estén en cross_sell; si se desmarcan, vuelve cantidad', () => {
    const pack = {
      id: 92, nombre: 'Llevá 2', estrategia: 'normal', tipo_contenido: 'pack',
      precio_normal: 250000, precio_efectivo: 250000, unidades: 2, imagen: null,
    };
    const itemConPack = { ...itemBackend, ofertas: [pack] };
    const dataPack = (paquetes = {}) => ({
      content: { venta: { configurado: true, tipo: 'catalogo', paquetes, cross_sell: { activo: true, ofertas: [] } } },
      catalogo_items: [itemConPack],
    });

    const publicado = datosRuntimePublico(dataPack(), 'tienda', itemConPack);
    expect(publicado.producto.ofertas.map(o => o.id)).toEqual([92]);
    const conPack = montar(PLANTILLA_PRODUCTO, publicado);
    expect(conPack.document.querySelectorAll('.paquete')).toHaveLength(2);
    expect(conPack.document.querySelector('[data-gesicomm-cantidad-input]').style.display).toBe('none');

    const oculto = datosRuntimePublico(dataPack({ 92: { activo: false } }), 'tienda', itemConPack);
    expect(oculto.producto.ofertas).toEqual([]);
    const sinPack = montar(PLANTILLA_PRODUCTO, oculto);
    expect(sinPack.document.querySelector('.paquetes').style.display).toBe('none');
    expect(sinPack.document.querySelector('[data-gesicomm-cantidad-input]').style.display).toBe('');
  });
});

describe('preview del editor con ofertas del panel', () => {
  it('muestra el bump marcado con la foto del producto que suma y el upsell con su precio promocional', () => {
    const productos = [
      { id: 10, tipo: 'producto', slug: 'air', nombre: 'Air', precio_efectivo: 145000, imagen: 'https://cdn.test/air.jpg' },
      { id: 20, tipo: 'producto', slug: 'canasto', nombre: 'Canasto', precio_efectivo: 160000, imagen: 'https://cdn.test/canasto.jpg' },
    ];
    const ofertas = [
      {
        id: 90,
        estrategia: 'order_bump',
        nombre: 'Canasto',
        producto_ancla_id: 10,
        precio_normal: 170000,
        precio_order_bump: 120000,
        componentes: [{ producto_id: 20, producto: productos[1] }],
      },
      { id: 91, estrategia: 'upsell', nombre: 'Otra', producto_ancla_id: 10, precio_normal: 70000, precio_order_bump: 55000, componentes: [{ producto_id: 10 }] },
    ];
    const venta = { configurado: true, cross_sell: { activo: true, ofertas: [90, 91] } };
    const datos = datosRuntimePreview({ productos, venta, vista: 'producto', productoId: 'air', ofertas });
    const [bump, upsell] = datos.producto.ofertas;
    expect(bump.imagen).toBe('https://cdn.test/canasto.jpg');
    expect(bump.precio_efectivo).toBe(120000);
    expect(bump.precio_normal).toBe(160000);
    expect(upsell.precio_efectivo).toBe(55000);
    expect(upsell.imagen).toBe('https://cdn.test/air.jpg');
  });

  it('alimenta el carrusel de recomendados en el checkout del preview', () => {
    const productos = [
      { id: 10, tipo: 'producto', slug: 'air', nombre: 'Air', categoria: 'Tech', precio_efectivo: 145000, imagen: 'https://cdn.test/air.jpg' },
      { id: 20, tipo: 'producto', slug: 'teclado', nombre: 'Teclado', categoria: 'Tech', precio_efectivo: 120000, imagen: 'https://cdn.test/t.jpg' },
      { id: 30, tipo: 'producto', slug: 'sarten', nombre: 'Sartén', categoria: 'Cocina', precio_efectivo: 90000, imagen: 'https://cdn.test/s.jpg' },
    ];
    const datos = datosRuntimePreview({ productos, venta: {}, vista: 'checkout' });
    expect(datos.checkout_recomendados.map(p => p.nombre)).toEqual(['Teclado', 'Sartén']);
    const { document, dom } = montar(PLANTILLA_CHECKOUT, datos);
    expect(document.querySelectorAll('[data-gesicomm-reco-carrusel] .lv-reco-card')).toHaveLength(2);
    dom.window.close();
  });

  it('permite elegir recomendados manuales y textos propios solo para checkout', () => {
    const productos = [
      { id: 10, tipo: 'producto', slug: 'air', nombre: 'Air', categoria: 'Tech', precio_efectivo: 145000, imagen: 'https://cdn.test/air.jpg' },
      { id: 20, tipo: 'producto', slug: 'teclado', nombre: 'Teclado', categoria: 'Tech', precio_efectivo: 120000, imagen: 'https://cdn.test/t.jpg' },
      { id: 30, tipo: 'producto', slug: 'sarten', nombre: 'Sartén', categoria: 'Cocina', precio_efectivo: 90000, imagen: 'https://cdn.test/s.jpg' },
    ];
    const datos = datosRuntimePreview({
      productos,
      venta: {
        checkout_recomendados: {
          items: ['sarten'],
          precio_antes: { sarten: 120000 },
          kicker: 'Oferta final',
          titulo: 'Sumá esto antes de pagar',
          subtitulo: 'Solo en este checkout.',
          cta_texto: 'Sumar',
        },
      },
      vista: 'checkout',
    });
    expect(datos.checkout_recomendados.map(p => [p.id, p.precio_antes, p.descuento_pct])).toEqual([['sarten', 120000, 25]]);
    const { document, dom } = montar(PLANTILLA_CHECKOUT, datos);
    expect(document.querySelector('.lv-reco-kicker').textContent).toBe('Oferta final');
    expect(document.querySelector('.lv-checkout-reco h2').textContent).toBe('Sumá esto antes de pagar');
    expect(document.querySelector('.lv-reco-subtitle').textContent).toBe('Solo en este checkout.');
    expect(document.querySelector('.lv-reco-card .lv-primary').textContent).toBe('Sumar');
    expect(document.querySelector('.lv-reco-title').textContent).toBe('Sartén');
    dom.window.close();
  });
});

describe('redes de la tienda (data-gesicomm-redes)', () => {
  it('pinta un link por red cargada en Mi Tienda y arma URLs seguras', () => {
    const { document } = montar(PLANTILLA_INICIO, {
      productos: [airFryer],
      tienda: { nombre: 'Ecom', whatsapp: '0981 123 456', instagram: '@ecom.py', facebook: 'https://facebook.com/ecompy', tiktok: 'javascript:alert(1)' },
    });
    const redes = [...document.querySelectorAll('[data-gesicomm-redes] .gc-red')];
    expect(redes.map(a => a.getAttribute('aria-label'))).toEqual(['WhatsApp', 'Instagram', 'Facebook']);
    expect(redes.every(a => a.querySelector('svg.gc-red__icon'))).toBe(true);
    expect(redes[0].getAttribute('href')).toContain('https://wa.me/595981123456?text=');
    expect(redes[1].getAttribute('href')).toBe('https://instagram.com/ecom.py');
    expect(redes[2].getAttribute('href')).toBe('https://facebook.com/ecompy');
    expect(redes[1].className).toBe('gc-red gc-red--instagram');
    expect(redes[1].getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('sin redes el contenedor se oculta: nada de títulos vacíos', () => {
    const { document } = montar(PLANTILLA_INICIO, { productos: [airFryer], tienda: { nombre: 'Ecom' } });
    const cont = document.querySelector('[data-gesicomm-redes]');
    expect(cont.children).toHaveLength(0);
    expect(cont.style.display).toBe('none');
  });
});

describe('secciones de Gesicom dentro del documento', () => {
  it('van antes del footer de la landing, no debajo', () => {
    const html = construirDocumentoCodigo(
      { html: '<main>hola</main><footer class="pie">pie</footer>' },
      { extras: { html: '<section id="contacto">contacto</section>', css: '' } },
    );
    expect(html.indexOf('id="contacto"')).toBeLessThan(html.indexOf('<footer class="pie"'));
  });

  it('sin footer propio van al final del contenido', () => {
    const html = construirDocumentoCodigo(
      { html: '<main>hola</main>' },
      { extras: { html: '<footer class="gcx-footer">legal</footer>', css: '' } },
    );
    expect(html.indexOf('<main>hola</main>')).toBeLessThan(html.indexOf('gcx-footer">legal'));
  });
});

describe('ficha: combos que traen el producto', () => {
  it('muestra solo los combos que incluyen el producto de la ficha', () => {
    const producto = { ...airFryer, referencia_id: 10 };
    const conFryer = { id: 'combo-1', referencia_id: 1, tipo: 'combo', nombre: 'Kit fryer + canasto', precio: 200000, imagen: null, imagenes_url: [], combo_productos: [10, 8], variantes: [], ofertas: [], url: '/combo-1' };
    const sinFryer = { id: 'combo-2', referencia_id: 2, tipo: 'combo', nombre: 'Kit remeras', precio: 90000, imagen: null, imagenes_url: [], combo_productos: [11], variantes: [], ofertas: [], url: '/combo-2' };
    const datos = { vista: 'producto', tienda: {}, productos: [producto, conFryer, sinFryer], producto, recomendados: [] };
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    const tarjetas = document.querySelectorAll('#combos-producto [data-gesicomm-item]');
    expect(tarjetas).toHaveLength(1);
    expect(tarjetas[0].querySelector('[data-gesicomm-bind="nombre"]').textContent).toBe('Kit fryer + canasto');
  });

  it('sin combos para ese producto, la sección no se ve', () => {
    const datos = { vista: 'producto', tienda: {}, productos: [airFryer], producto: airFryer, recomendados: [] };
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    expect(document.querySelector('#combos-producto').style.display).toBe('none');
  });
});

describe('ficha que vende: contenido real del producto', () => {
  const img = 'https://cdn.test/a.jpg';
  const data = (items) => ({ content: { venta: { configurado: true } }, catalogo_items: items });
  const producto = {
    content_id: 'adelfit', referencia_id: 8, tipo: 'producto', nombre: 'AdelFit', precio: 169000, precio_antes: 210000,
    imagen: img, imagenes: [img], variantes: [], ofertas: [],
    propuesta_valor: 'Controlá el apetito.',
    beneficios: [{ titulo: 'Menos ansiedad' }, { titulo: 'Más energía', texto: 'Todo el día' }, { titulo: '' }],
    confianza: [{ texto: 'Registro sanitario' }],
    preguntas_frecuentes: [{ pregunta: '¿Dosis?', respuesta: 'Dos por día' }, { pregunta: 'sin respuesta', respuesta: '' }],
  };

  it('pinta promesa, beneficios junto a la compra, garantías y preguntas; el ahorro barato va en %', () => {
    const datos = datosRuntimePublico(data([producto]), 'x', producto);
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    expect(document.querySelector('.pdp-promesa').textContent).toBe('Controlá el apetito.');
    expect([...document.querySelectorAll('.highlights li')].map(l => l.textContent)).toEqual(['Menos ansiedad', 'Más energía']);
    expect(document.querySelectorAll('#confianza-producto .pdp-trust-card')).toHaveLength(1);
    expect(document.querySelector('#confianza-producto [data-gesicomm-bind="titulo"]').textContent).toBe('Registro sanitario');
    expect([...document.querySelectorAll('.faq-item summary')].some(l => l.textContent.includes('Dosis'))).toBe(true);
    expect(document.querySelector('.pdp-price-badge').textContent).toBe('Ahorrás 19,52%');
    // No es combo: lo propio de un combo no se ve.
    expect(document.querySelector('.pdp-separado').style.display).toBe('none');
    expect(document.querySelector('#incluye').style.display).toBe('none');
  });

  it('producto caro (≥ Gs 750.000): el ahorro se dice en guaraníes', () => {
    const caro = { ...producto, precio: 900000, precio_antes: 1200000 };
    const datos = datosRuntimePublico(data([caro]), 'x', caro);
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    expect(document.querySelector('.pdp-price-badge').textContent).toBe('Ahorrás Gs 300.000');
  });

  it('combo: precio por separado como ancla y qué incluye cada producto', () => {
    const combo = { content_id: 'combo-3', referencia_id: 3, tipo: 'combo', nombre: 'Kit', precio: 288000, imagen: img, imagenes: [img], variantes: [], ofertas: [],
      productos_combo: [{ id: 8, nombre: 'AdelFit', precio: 169000, cantidad: 1, imagen: img }, { id: 9, nombre: 'Articumina', precio: 170000, cantidad: 2, imagen: img }] };
    const datos = datosRuntimePublico(data([combo]), 'x', combo);
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    expect(document.querySelector('.pdp-separado').textContent).toBe('Por separado: Gs 509.000');
    expect(document.querySelectorAll('.incluye-card')).toHaveLength(2);
    expect(document.querySelector('.incluye-total').textContent).toMatch(/Por separado: Gs 509\.000 · En combo: Gs 288\.000/);
  });

  it('lienzo blanco: un HTML pegado para combo pinta incluidos, navega y compra el combo', () => {
    const htmlPegado = {
      html: `
        <main class="combo-page">
          <section class="combo-hero" data-gesicomm-si="combo_incluye">
            <p class="eyebrow">Combo armado</p>
            <h1 data-gesicomm-bind="nombre"></h1>
            <p class="promise" data-gesicomm-bind="propuesta_valor"></p>
            <div class="price-row">
              <s data-gesicomm-bind="precio_separado"></s>
              <strong data-gesicomm-bind="precio"></strong>
              <em data-gesicomm-bind="ahorro_texto"></em>
            </div>

            <div class="kit-list" data-gesicomm-lista="combo_incluye">
              <template>
                <article class="kit-item">
                  <img data-gesicomm-bind="imagen" alt="">
                  <strong data-gesicomm-bind="nombre"></strong>
                  <span data-gesicomm-bind="cantidad"></span>
                  <small data-gesicomm-bind="precio"></small>
                  <button type="button" data-gesicomm-ver>Ver producto</button>
                </article>
              </template>
            </div>

            <button class="buy-combo" data-gesicomm-comprar>
              <span data-gesicomm-cta>Comprar combo</span>
              <b data-gesicomm-total></b>
            </button>
          </section>
        </main>
      `,
      css: '.kit-item.is-ready{outline:1px solid #10b981}.price-row{display:flex;gap:8px}',
      js: `
        document.querySelectorAll('.kit-item').forEach(function (item) {
          item.classList.add('is-ready');
        });
      `,
    };
    const combo = {
      content_id: 'combo-3',
      referencia_id: 3,
      tipo: 'combo',
      nombre: 'Kit adelgazante',
      precio: 288000,
      imagen: img,
      imagenes: [img],
      variantes: [],
      ofertas: [],
      propuesta_valor: 'Dos productos en una sola compra.',
      productos_combo: [
        { id: 8, slug: 'adelfit', nombre: 'AdelFit', precio: 169000, cantidad: 1, imagen: img },
        { id: 9, slug: 'articumina', nombre: 'Articumina', precio: 170000, cantidad: 2, imagen: img },
      ],
    };
    const articumina = {
      content_id: 'articumina',
      referencia_id: 9,
      tipo: 'producto',
      nombre: 'Articumina',
      precio: 170000,
      imagen: img,
      imagenes: [img],
      variantes: [],
      ofertas: [],
    };
    const datos = datosRuntimePublico(data([producto, articumina, combo]), 'x', combo);

    const { document, mensajes, click } = montar(htmlPegado, datos);

    expect(document.querySelector('[data-gesicomm-bind="nombre"]').textContent).toBe('Kit adelgazante');
    expect(document.querySelector('[data-gesicomm-bind="precio_separado"]').textContent).toBe('Gs 509.000');
    expect(document.querySelector('[data-gesicomm-bind="precio"]').textContent).toBe('Gs 288.000');
    expect(document.querySelector('[data-gesicomm-bind="ahorro_texto"]').textContent).toBe('Ahorrás 43,42%');
    expect([...document.querySelectorAll('.kit-item [data-gesicomm-bind="nombre"]')].map(el => el.textContent)).toEqual(['AdelFit', 'Articumina']);
    expect(document.querySelectorAll('.kit-item.is-ready')).toHaveLength(2);
    expect(document.querySelector('.kit-item').getAttribute('data-gesicomm-item')).toBe('adelfit');
    expect(document.querySelector('.buy-combo [data-gesicomm-total]').textContent).toBe('Gs 288.000');

    click('.kit-item [data-gesicomm-ver]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:navegar').at(-1)).toMatchObject({
      destino: 'producto',
      producto: 'adelfit',
    });

    click('.buy-combo');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:checkout').at(-1)).toMatchObject({
      producto: 'combo-3',
      cantidad: 1,
      oferta: null,
      abrir: true,
    });
  });
});

describe('ficha: elegí tu oferta (paquetes por cantidad)', () => {
  const pack2 = { id: 21, nombre: 'Lleva 2 por un descuento imperdible', estrategia: 'normal', precio_efectivo: 250000, unidades: 2 };
  const pack3 = { id: 22, nombre: 'Lleva 3', estrategia: 'normal', precio_efectivo: 349000, unidades: 3 };
  const prod = { ...airFryer, precio: 169000, precio_antes: null, descuento_pct: 0, ofertas: [pack3, pack2] };
  const datos = { vista: 'producto', tienda: {}, productos: [prod], producto: prod, recomendados: [] };

  it('1 unidad + los paquetes ordenados, con precio por unidad, ahorro y "Mejor precio"; arranca en Pack x2', () => {
    const { document } = montar(PLANTILLA_PRODUCTO, datos);
    const opciones = [...document.querySelectorAll('.paquete')];
    expect(opciones.map(o => o.querySelector('.paquete-titulo').textContent)).toEqual(['1 unidad', 'Pack x2', 'Pack x3']);
    expect(opciones[1].getAttribute('aria-checked')).toBe('true');
    expect(opciones[1].querySelector('.paquete-unidad').textContent).toBe('Gs 125.000 c/u');
    expect(opciones[1].querySelector('.paquete-ahorro span').textContent).toBe('Ahorrás Gs 88.000');
    expect(opciones[1].querySelector('s').textContent).toBe('Gs 338.000');
    // Sin etiquetas configuradas: solo "Mayor ahorro", que se calcula.
    expect(opciones[2].querySelector('.paquete-etiqueta').textContent).toBe('Mayor ahorro');
    expect(opciones[1].querySelector('.paquete-etiqueta').style.display).toBe('none');
    expect(opciones[1].querySelector('.paquete-ahorro em').textContent).toBe('26% OFF');
    expect(opciones[1].querySelector('.paquete-x').textContent).toBe('x2');
    expect(opciones[1].querySelector('.paquete-foto img').getAttribute('src')).toBe(prod.imagen);
    expect(document.querySelector('.buy-row [data-gesicomm-cta]').textContent).toBe('Comprar Pack x2');
    // Con paquetes no hay campo de cantidad: la cantidad la da el paquete.
    expect(document.querySelector('[data-gesicomm-cantidad-input]').style.display).toBe('none');
    expect(document.querySelector('.buy-row [data-gesicomm-total]').textContent).toBe('Gs 250.000');
  });

  it('elegir otra opción cambia el total, y comprar lleva el paquete elegido', () => {
    const { document, mensajes, click } = montar(PLANTILLA_PRODUCTO, datos);
    click('.paquete[data-gesicomm-paquete="22"]');
    expect(document.querySelector('.buy-row [data-gesicomm-total]').textContent).toBe('Gs 349.000');
    click('.buy-row [data-gesicomm-pago-promovido]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:checkout').at(-1)).toMatchObject({ oferta: 22, abrir: true });
    expect(mensajes.some(m => m.tipo === 'gesicomm:evento' && m.nombre === 'PaqueteElegido')).toBe(true);

    click('.paquete[data-gesicomm-paquete="unidad"]');
    click('.buy-row [data-gesicomm-pago-promovido]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:checkout').at(-1)).toMatchObject({ oferta: null, cantidad: 1 });
  });

  it('sin paquetes, el selector no aparece y vuelve el campo de cantidad', () => {
    const solo = { ...prod, ofertas: [] };
    const { document } = montar(PLANTILLA_PRODUCTO, { ...datos, productos: [solo], producto: solo });
    expect(document.querySelector('.paquetes').style.display).toBe('none');
    expect(document.querySelector('[data-gesicomm-cantidad-input]').style.display).toBe('');
  });
});

describe('ficha: etiquetas y paquete destacado (Configurar venta)', () => {
  const pack2 = { id: 21, nombre: 'x', estrategia: 'normal', precio_efectivo: 250000, unidades: 2 };
  const pack3 = { id: 22, nombre: 'y', estrategia: 'normal', precio_efectivo: 349000, unidades: 3 };
  const prod = { ...airFryer, precio: 169000, precio_antes: null, descuento_pct: 0, ofertas: [pack2, pack3] };

  it('usa las etiquetas del comercio y arranca en el destacado', () => {
    const venta = { paquetes: { 21: { etiqueta: 'Más elegido', destacado: false }, 22: { etiqueta: 'Ideal para 1 mes', destacado: true } } };
    const { document } = montar(PLANTILLA_PRODUCTO, { vista: 'producto', tienda: {}, venta, productos: [prod], producto: prod, recomendados: [] });
    const opciones = [...document.querySelectorAll('.paquete')];
    expect(opciones[1].querySelector('.paquete-etiqueta').textContent).toBe('Más elegido');
    expect(opciones[2].querySelector('.paquete-etiqueta').textContent).toBe('Ideal para 1 mes');
    expect(opciones[2].classList.contains('is-destacado')).toBe(true);
    expect(opciones[2].getAttribute('aria-checked')).toBe('true');
    expect(document.querySelector('.buy-row [data-gesicomm-cta]').textContent).toBe('Comprar Pack x3');
  });

  it('con 1 unidad elegida, el botón vuelve a "Comprar ahora"', () => {
    const { document, click } = montar(PLANTILLA_PRODUCTO, { vista: 'producto', tienda: {}, productos: [prod], producto: prod, recomendados: [] });
    click('.paquete[data-gesicomm-paquete="unidad"]');
    expect(document.querySelector('.buy-row [data-gesicomm-cta]').textContent).toBe('Comprar ahora');
  });
});


describe('presentacion comercial del lienzo', () => {
  it('activa catálogo paginado con 20 productos desde la metadata pública del backend', () => {
    const publico = datosRuntimePublico({
      content: { venta: { configurado: true } },
      catalogo_items: [airFryer],
      paginacion: { pagina: 1, porPagina: 20, total: 57, totalPaginas: 3 },
    });

    expect(publico.catalogo).toMatchObject({ total: 57, por_pagina: 20, paginado: true });
  });

  it('usa el mismo copy guardado en el panel y en la landing publica', () => {
    const venta = { presentacion_productos: { 'producto:10': { titulo_comercial: 'Cocina facil', mensaje_comercial: 'Para compartir', insignia_principal: 'Oferta', insignia_secundaria: 'Exclusivo online' } } };
    const panel = datosRuntimePreview({ productos: [{ ...airFryer, id: 10, slug: airFryer.id, precio_efectivo: airFryer.precio }], venta });
    const publico = datosRuntimePublico({ items: [airFryer], content: { venta } });
    expect(panel.productos[0].titulo_comercial).toBe('Cocina facil');
    expect(publico.productos[0].titulo_comercial).toBe('Cocina facil');
    const plantilla = { html: '<div data-gesicomm-lista="productos"><template><article><div data-gesicomm-bind="etiqueta"></div><div class="product-content"><h3 data-gesicomm-bind="nombre"></h3><span data-gesicomm-bind="precio"></span></div></article></template></div>', css: '', js: '' };
    const { dom, document, click, mensajes } = montar(plantilla, { vista: 'inicio', productos: [{ ...airFryer, ...venta.presentacion_productos['producto:10'], etiqueta: 'Cocina' }] });
    expect(document.querySelector('h3').textContent).toBe('Cocina facil');
    expect(document.querySelector('.gc-commercial-badges').textContent).toContain('Oferta');
    expect(document.querySelector('.gc-commercial-saving').textContent).toContain('34.265');
    expect(document.querySelector('[data-gesicomm-bind="etiqueta"]').style.display).toBe('none');
    click('.gc-commercial-details');
    expect(mensajes.some(m => m.destino === 'producto')).toBe(true);
    dom.window.close();
  });
});

describe('esCheckoutBase — una landing que nunca tocó su checkout a mano siempre recibe la plantilla al día', () => {
  it('reconoce la plantilla actual', () => {
    expect(esCheckoutBase(PLANTILLA_CHECKOUT.html)).toBe(true);
  });

  it('vacío cuenta como base (nunca se guardó nada)', () => {
    expect(esCheckoutBase('')).toBe(true);
    expect(esCheckoutBase(null)).toBe(true);
  });

  it('reconoce un guardado VIEJO de la base (de antes de Departamento/Ciudad o del color corregido) por su estructura, aunque no tenga la marca data-gesicomm-base', () => {
    const guardadoViejo = PLANTILLA_CHECKOUT.html
      .replace('data-gesicomm-base="checkout"', '') // como quedó guardado antes de agregar la marca
      .replace('<select name="departamento" data-gesicomm-geografia="departamento">\n              <option value="">Departamento</option>\n            </select>', '')
      .replace('background:var(--lv-surface)', 'background:#fff'); // el bug de color viejo
    expect(esCheckoutBase(guardadoViejo)).toBe(true);
  });

  it('un checkout realmente reescrito a mano (sin el formulario de Gesicomm) NO se pisa', () => {
    expect(esCheckoutBase('<div class="mi-checkout-hecho-a-mano"><h1>Pagá acá</h1></div>')).toBe(false);
  });
});

describe('runtime — checkout propio, departamento y ciudad', () => {
  const geografia = [
    { id: 1, nombre: 'Central', ciudades: [{ id: 1, nombre: 'Luque' }, { id: 2, nombre: 'San Lorenzo' }] },
    { id: 2, nombre: 'Alto Paraná', ciudades: [{ id: 3, nombre: 'Ciudad del Este' }] },
  ];
  const datosCheckout = {
    vista: 'checkout',
    tienda: { nombre: 'Mi Tienda' },
    productos: [], producto: null, recomendados: [],
    carrito: { cantidad: 1, subtotal: 145735, total: 145735, items: [{ nombre: airFryer.nombre, precio_unitario: airFryer.precio, cantidad: 1, subtotal: airFryer.precio }] },
    geografia,
  };

  it('llena Departamento con el catálogo real y Ciudad con todas las ciudades sin filtrar', () => {
    const { document, dom } = montar(PLANTILLA_CHECKOUT, datosCheckout);
    const selDepto = document.querySelector('[data-gesicomm-geografia="departamento"]');
    const selCiudad = document.querySelector('[data-gesicomm-geografia="ciudad"]');
    expect([...selDepto.options].map(o => o.textContent)).toEqual(['Departamento', 'Central', 'Alto Paraná']);
    // Sin departamento elegido: las tres ciudades de todos los departamentos, alfabéticas.
    expect([...selCiudad.options].map(o => o.textContent)).toEqual(['Ciudad', 'Ciudad del Este', 'Luque', 'San Lorenzo']);
    dom.window.close();
  });

  it('elegir un departamento filtra Ciudad a solo las suyas', () => {
    const { document, window, dom } = montar(PLANTILLA_CHECKOUT, datosCheckout);
    const selDepto = document.querySelector('[data-gesicomm-geografia="departamento"]');
    const selCiudad = document.querySelector('[data-gesicomm-geografia="ciudad"]');
    selDepto.value = 'Central';
    selDepto.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect([...selCiudad.options].map(o => o.textContent)).toEqual(['Ciudad', 'Luque', 'San Lorenzo']);
    dom.window.close();
  });

  it('el valor elegido viaja con el resto del formulario al confirmar', () => {
    const { document, window, mensajes, dom } = montar(PLANTILLA_CHECKOUT, datosCheckout);
    document.querySelector('[name="payment_method"][value="contra_entrega"]').checked = true;
    document.querySelector('[name="nombre_cliente"]').value = 'Ana Gómez';
    document.querySelector('[name="telefono"]').value = '0981123456';
    document.querySelector('[name="direccion"]').value = 'Calle Falsa 123';
    document.querySelector('[name="referencia"]').value = 'Portón verde';
    const selDepto = document.querySelector('[data-gesicomm-geografia="departamento"]');
    const selCiudad = document.querySelector('[data-gesicomm-geografia="ciudad"]');
    selDepto.value = 'Alto Paraná';
    selDepto.dispatchEvent(new window.Event('change', { bubbles: true }));
    selCiudad.value = 'Ciudad del Este';
    document.querySelector('form[data-gesicomm-checkout-form]')
      .dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    const confirmado = mensajes.find(m => m.tipo === 'gesicomm:confirmar-checkout');
    expect(confirmado.campos).toMatchObject({ departamento: 'Alto Paraná', ciudad: 'Ciudad del Este', referencia: 'Portón verde' });
    dom.window.close();
  });

  function prepararContraEntrega() {
    const contexto = montar(PLANTILLA_CHECKOUT, datosCheckout);
    const { document, window } = contexto;
    document.querySelector('[name="nombre_cliente"]').value = 'Ana Gómez';
    document.querySelector('[name="telefono"]').value = '0981123456';
    document.querySelector('[name="direccion"]').value = 'Calle 123';
    const pago = document.querySelector('[name="payment_method"][value="contra_entrega"]');
    pago.checked = true;
    pago.dispatchEvent(new window.Event('change', { bubbles: true }));
    return contexto;
  }

  it('sin ciudad el clic real bloquea el pedido, explica el dato faltante y enfoca el campo', () => {
    const { document, mensajes, dom } = prepararContraEntrega();
    document.querySelector('.lv-submit').click();
    const ciudad = document.querySelector('[name="ciudad"]');
    expect(mensajes.some(m => m.tipo === 'gesicomm:confirmar-checkout')).toBe(false);
    expect(ciudad.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(ciudad);
    expect(ciudad.nextElementSibling.textContent).toBe('Seleccioná ciudad para confirmar tu pedido.');
    expect(document.querySelector('[name="email"]').required).toBe(false);
    expect(document.querySelector('[name="documento"]').required).toBe(false);
    dom.window.close();
  });

  it('corregir ciudad limpia el error y permite contra entrega sin departamento, correo ni documento', () => {
    const { document, window, mensajes, dom } = prepararContraEntrega();
    document.querySelector('.lv-submit').click();
    const ciudad = document.querySelector('[name="ciudad"]');
    ciudad.value = 'Luque';
    ciudad.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(ciudad.hasAttribute('aria-invalid')).toBe(false);
    expect(ciudad.nextElementSibling.textContent).toBe('');
    document.querySelector('.lv-submit').click();
    expect(mensajes.filter(m => m.tipo === 'gesicomm:confirmar-checkout')).toEqual([
      expect.objectContaining({ campos: expect.objectContaining({ ciudad: 'Luque', departamento: '', payment_method: 'contra_entrega' }) }),
    ]);
    dom.window.close();
  });

  it('cambiar departamento invalida una ciudad ajena y explica por qué no se puede confirmar', () => {
    const { document, window, mensajes, dom } = prepararContraEntrega();
    document.querySelector('[name="ciudad"]').value = 'Luque';
    const departamento = document.querySelector('[name="departamento"]');
    departamento.value = 'Alto Paraná';
    departamento.dispatchEvent(new window.Event('change', { bubbles: true }));
    document.querySelector('.lv-submit').click();
    expect(document.querySelector('[name="ciudad"]').value).toBe('');
    expect(document.querySelector('[name="ciudad"]').nextElementSibling.textContent).toContain('Seleccioná ciudad');
    expect(mensajes.some(m => m.tipo === 'gesicomm:confirmar-checkout')).toBe(false);
    dom.window.close();
  });

  it('un submit programático tampoco envía datos incompletos', () => {
    const { document, window, mensajes, dom } = prepararContraEntrega();
    document.querySelector('[name="ciudad"]').value = '';
    document.querySelector('form[data-gesicomm-checkout-form]').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    expect(mensajes.some(m => m.tipo === 'gesicomm:confirmar-checkout')).toBe(false);
    // Contra entrega: correo y documento son opcionales.
    expect(document.querySelector('[name="email"]').hasAttribute('aria-invalid')).toBe(false);
    expect(document.querySelector('[name="documento"]').hasAttribute('aria-invalid')).toBe(false);
    document.querySelector('[name="ciudad"]').value = 'Luque';
    document.querySelector('.lv-submit').click();
    expect(mensajes.filter(m => m.tipo === 'gesicomm:confirmar-checkout')).toHaveLength(1);
    dom.window.close();
  });

  it.each([
    ['direccion', '', 'Completá direccion'],
    ['email', 'correo-invalido', 'Ingresá un correo electrónico válido.'],
  ])('explica también un dato inválido en %s', (nombre, valor, aviso) => {
    const { document, mensajes, dom } = prepararContraEntrega();
    document.querySelector('[name="ciudad"]').value = 'Luque';
    const campo = document.querySelector(`[name="${nombre}"]`);
    campo.value = valor;
    document.querySelector('.lv-submit').click();
    expect(campo.nextElementSibling.textContent).toContain(aviso);
    expect(document.activeElement).toBe(campo);
    expect(mensajes.some(m => m.tipo === 'gesicomm:confirmar-checkout')).toBe(false);
    dom.window.close();
  });
});

describe('checkout propio — order bumps, recomendados y resumen', () => {
  // Item público (/api/l) con un order bump publicable, como lo arma el backend.
  const mouse = {
    content_id: 'mouse-qa', referencia_id: 1503, tipo: 'producto', nombre: 'Mouse QA',
    descripcion: 'Mouse compacto', descripcion_larga: 'Mouse inalámbrico compacto. Ideal para la oficina.',
    precio: 89000, imagen: 'https://cdn.test/mouse.jpg', categoria: 'Tech', stock: 30,
    ficha_datos: { insignia: 'MÁS VENDIDO' },
    ofertas: [{
      id: 501, estrategia: 'order_bump', nombre: 'Sumá el adaptador', precio_efectivo: 18217, precio_normal: 26024,
      imagen: 'https://cdn.test/wifi.jpg', producto_complementario: { nombre: 'Adaptador Wi-Fi', imagen: 'https://cdn.test/wifi.jpg' },
    }],
  };
  const teclado = { content_id: 'teclado', referencia_id: 1504, tipo: 'producto', nombre: 'Teclado', precio: 120000, imagen: 'https://cdn.test/t.jpg', categoria: 'Tech', stock: 4, ofertas: [] };
  const sarten = { content_id: 'sarten', referencia_id: 1505, tipo: 'producto', nombre: 'Sartén', precio: 90000, imagen: 'https://cdn.test/s.jpg', categoria: 'Cocina', stock: 4, ofertas: [] };
  const data = { catalogo_items: [mouse, sarten, teclado], content: {} };
  const carritoMouse = [{ clave: 'm', tipo: 'producto', contentId: 'mouse-qa', nombre: 'Mouse QA', precio: 89000, cantidad: 1, imagen: 'products/1503/a.webp' }];

  it('el runtime recibe los bumps de lo que está en el pedido y recomendados de la misma categoría primero', () => {
    const datos = datosRuntimePublico(data, 'tienda', null, { vista: 'checkout', carrito: carritoMouse });
    expect(datos.checkout_bumps.map(b => [b.id, b.content_id, b.en_pedido])).toEqual([[501, 'mouse-qa', false]]);
    expect(datos.checkout_recomendados.map(p => p.id)).toEqual(['teclado', 'sarten']);
    // La imagen del pedido se resuelve: una key relativa dejaba el <img> roto y la fila desarmada.
    expect(datos.carrito.items[0].imagen).toMatch(/^https?:\/\/.+products\/1503\/a\.webp$/);
  });

  it('con el bump ya en el pedido no duplica la oferta grande', () => {
    const datos = datosRuntimePublico(data, 'tienda', null, {
      vista: 'checkout',
      carrito: [...carritoMouse, { clave: 'b', tipo: 'producto', contentId: 'mouse-qa', ofertaId: 501, nombre: 'Sumá el adaptador', precio: 18217, cantidad: 1 }],
    });
    expect(datos.checkout_bumps).toEqual([]);
    expect(datos.carrito.items.map(i => i.nombre)).toEqual(['Mouse QA', 'Sumá el adaptador']);
  });

  it('la tarjeta del bump es la misma de la ficha: marcarla suma la oferta y desmarcarla la quita', () => {
    const datos = datosRuntimePublico(data, 'tienda', null, { vista: 'checkout', carrito: carritoMouse });
    const { document, window, mensajes, dom } = montar(PLANTILLA_CHECKOUT, datos);
    const tarjeta = document.querySelector('[data-gesicomm-lista="checkout_bumps"] label.bump');
    expect(tarjeta).toBeTruthy();
    expect(tarjeta.querySelector('.bump-title').textContent).toBe('Sumá el adaptador');
    const casilla = tarjeta.querySelector('input[data-gesicomm-bump]');
    casilla.checked = true;
    casilla.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'mouse-qa', oferta: '501', abrir: false }));
    casilla.checked = false;
    casilla.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:quitar-oferta', oferta: '501' }));
    dom.window.close();
  });

  it('cada línea del pedido trae su tacho y al tocarlo pide quitarla', () => {
    const datos = datosRuntimePublico(data, 'tienda', null, { vista: 'checkout', carrito: carritoMouse });
    const { document, mensajes, click, dom } = montar(PLANTILLA_CHECKOUT, datos);
    const fila = document.querySelector('[data-gesicomm-lista="checkout_items"] .lv-item');
    expect(fila.getAttribute('data-gesicomm-item-clave')).toBe(carritoMouse[0].clave);
    const tacho = fila.querySelector('[data-gesicomm-quitar]');
    expect(tacho).toBeTruthy();
    expect(tacho.getAttribute('aria-label')).toBe('Quitar Mouse QA del pedido');
    click('[data-gesicomm-lista="checkout_items"] .lv-item [data-gesicomm-quitar]');
    expect(mensajes).toContainEqual({ tipo: 'gesicomm:quitar-item', item: carritoMouse[0].clave });
    dom.window.close();
  });

  it('el tacho no abre el carrito aunque la fila esté dentro de algo clickeable', () => {
    const datos = datosRuntimePublico(data, 'tienda', null, { vista: 'checkout', carrito: carritoMouse });
    const { document, mensajes, click, dom } = montar(PLANTILLA_CHECKOUT, datos);
    document.querySelector('[data-gesicomm-lista="checkout_items"]').setAttribute('data-gesicomm-carrito', '');
    click('[data-gesicomm-lista="checkout_items"] .lv-item [data-gesicomm-quitar]');
    expect(mensajes.map(m => m.tipo)).toContain('gesicomm:quitar-item');
    expect(mensajes.map(m => m.tipo)).not.toContain('gesicomm:carrito');
    dom.window.close();
  });

  it('los recomendados usan filas compactas y "Agregar" suma sin salir del checkout', () => {
    const datos = datosRuntimePublico(data, 'tienda', null, { vista: 'checkout', carrito: carritoMouse });
    const { document, mensajes, click, dom } = montar(PLANTILLA_CHECKOUT, datos);
    const tarjetas = document.querySelectorAll('[data-gesicomm-lista="checkout_recomendados"] .lv-reco-card');
    expect([...tarjetas].map(t => t.querySelector('.lv-reco-title').textContent)).toEqual(['Teclado', 'Sartén']);
    expect(document.querySelector('[data-gesicomm-reco-carrusel]')).toBeTruthy();
    expect(document.querySelector('[data-gesicomm-reco-prev]')).toBeTruthy();
    expect(document.querySelector('[data-gesicomm-reco-next]')).toBeTruthy();
    click('[data-gesicomm-lista="checkout_recomendados"] .lv-reco-card [data-gesicomm-agregar]');
    expect(mensajes).toContainEqual(expect.objectContaining({ tipo: 'gesicomm:checkout', producto: 'teclado', abrir: false }));
    dom.window.close();
  });

  it('el carrusel vuelve al inicio al avanzar desde el final y al final al retroceder desde el inicio', async () => {
    const datos = datosRuntimePublico(data, 'tienda', null, { vista: 'checkout', carrito: carritoMouse });
    const { document, window, click, dom } = montar(PLANTILLA_CHECKOUT, datos);
    try {
      const carrusel = document.querySelector('[data-gesicomm-reco-carrusel]');
      Object.defineProperties(carrusel, { clientWidth: { value: 300 }, scrollWidth: { value: 500 } });
      [...carrusel.querySelectorAll('.lv-reco-card')].forEach((tarjeta, i) => {
        Object.defineProperty(tarjeta, 'offsetLeft', { value: i * 300 });
      });
      const destinos = [];
      carrusel.scrollTo = ({ left }) => { destinos.push(left); carrusel.scrollLeft = left; };
      await new Promise(resolve => window.requestAnimationFrame(resolve));
      const anterior = document.querySelector('[data-gesicomm-reco-prev]');
      const siguiente = document.querySelector('[data-gesicomm-reco-next]');
      expect(anterior.disabled).toBe(false);
      expect(siguiente.disabled).toBe(false);
      for (let i = 0; i < 4; i++) click('[data-gesicomm-reco-next]');
      expect(destinos).toEqual([200, 0, 200, 0]);
      click('[data-gesicomm-reco-prev]');
      expect(carrusel.scrollLeft).toBe(200);
      carrusel.dispatchEvent(new window.Event('scroll'));
      await new Promise(resolve => window.requestAnimationFrame(resolve));
      expect(siguiente.disabled).toBe(false);
      expect(anterior.disabled).toBe(false);
    } finally { dom.window.close(); }
  });

  it('los recomendados con imagen faltante muestran un fallback estable', () => {
    const datos = datosRuntimePublico(
      { catalogo_items: [mouse, { ...sarten, imagen: null }], content: {} },
      'tienda',
      null,
      { vista: 'checkout', carrito: carritoMouse },
    );
    const { document, dom } = montar(PLANTILLA_CHECKOUT, datos);
    const media = document.querySelector('[data-gesicomm-lista="checkout_recomendados"] .lv-reco-media');
    expect(media.classList.contains('is-missing-image')).toBe(true);
    expect(media.querySelector('img').style.display).toBe('none');
    dom.window.close();
  });

  it('precio unitario y cantidad del resumen van en una sola línea', () => {
    const datos = datosRuntimePublico(data, 'tienda', null, { vista: 'checkout', carrito: carritoMouse });
    const { document, dom } = montar(PLANTILLA_CHECKOUT, datos);
    expect(document.querySelector('.lv-item .lv-item-qty').textContent.replace(/\s+/g, ' ').trim()).toMatch(/89\.000 x 1$/);
    expect(PLANTILLA_CHECKOUT.css).toContain('.lv-item-qty span{display:inline}');
    dom.window.close();
  });
});

describe('checkout propio — pedido confirmado', () => {
  it('con el pedido creado muestra la confirmación con el número, no "carrito vacío"', () => {
    const { document, dom } = montar(PLANTILLA_CHECKOUT, {
      vista: 'checkout', tienda: { nombre: 'Mi Tienda' }, productos: [], producto: null, recomendados: [],
      carrito: { cantidad: 0, subtotal: 0, total: 0, items: [] },
      checkout_estado: { estado: 'confirmado', mensaje: 'Pedido 1234 confirmado.' },
    });
    expect(document.querySelector('[data-gesicomm-checkout-vacio]').style.display).toBe('none');
    const ok = document.querySelector('[data-gesicomm-checkout-confirmado]');
    expect(ok.style.display).toBe('');
    expect(ok.querySelector('[data-gesicomm-checkout="mensaje"]').textContent).toBe('Pedido 1234 confirmado.');
    dom.window.close();
  });

  it('sin pedido y sin productos sigue mostrando "carrito vacío"', () => {
    const { document, dom } = montar(PLANTILLA_CHECKOUT, {
      vista: 'checkout', tienda: {}, productos: [], producto: null, recomendados: [],
      carrito: { cantidad: 0, subtotal: 0, total: 0, items: [] },
    });
    expect(document.querySelector('[data-gesicomm-checkout-vacio]').style.display).toBe('');
    expect(document.querySelector('[data-gesicomm-checkout-confirmado]').style.display).toBe('none');
    expect(document.querySelector('[data-gesicomm-checkout-whatsapp]')).toBeNull();
    dom.window.close();
  });

  it('al confirmar no pinta ninguna vista intermedia ni botón manual de WhatsApp', () => {
    const { document, dom } = montar(PLANTILLA_CHECKOUT, {
      vista: 'checkout', tienda: { nombre: 'Mi Tienda' }, productos: [], producto: null, recomendados: [],
      carrito: { cantidad: 0, subtotal: 0, total: 0, items: [] },
      checkout_estado: {
        estado: 'confirmado',
        mensaje: 'Pedido 1234 confirmado.',
        whatsapp_mensaje: '¡Hola, quiero confirmar mi pedido!',
        whatsapp_url: 'https://wa.me/595981111222?text=Hola',
      },
    });
    expect(document.querySelector('[data-gesicomm-checkout-confirmado]').style.display).toBe('');
    expect(document.querySelector('[data-gesicomm-checkout-whatsapp]')).toBeNull();
    expect(document.querySelector('[data-gesicomm-checkout-wa-link]')).toBeNull();
    dom.window.close();
  });
});

describe('ficha — propuesta de valor y badge del producto', () => {
  it('la descripción completa va debajo del nombre (y la corta si no hay otra)', () => {
    const item = { content_id: 'x', tipo: 'producto', nombre: 'X', precio: 1, descripcion: 'Corta', descripcion_larga: 'Primera oración. Segunda oración.', ofertas: [] };
    const datos = datosRuntimePublico({ catalogo_items: [item], content: {} }, 'tienda', item, {});
    expect(datos.producto.descripcion_ficha).toBe('Primera oración. Segunda oración.');
    const soloCorta = datosRuntimePublico({ catalogo_items: [{ ...item, descripcion_larga: null }], content: {} }, 'tienda', { ...item, descripcion_larga: null }, {});
    expect(soloCorta.producto.descripcion_ficha).toBe('Corta');
  });

  it('en la ficha base: nombre → reseñas → precio → oferta → descripción', () => {
    const item = {
      content_id: 'x', tipo: 'producto', nombre: 'Mouse', precio: 89000, propuesta_valor: 'Sin cables y sin ruido.',
      descripcion_larga: 'Mouse compacto con receptor USB.', ofertas: [],
      ficha_datos: { product_page_opiniones: [{ nombre: 'Lucía', calificacion: 5, comentario: 'Muy cómodo' }, { nombre: 'Diego', calificacion: 4, comentario: 'Llegó rápido' }] },
    };
    const datos = datosRuntimePublico({ catalogo_items: [item], content: {} }, 'tienda', item, {});
    expect(datos.producto.resenas_texto).toBe('4,5 de 5 · 2 opiniones');
    const { document, dom } = montar(PLANTILLA_PRODUCTO, datos);
    const info = document.querySelector('.pdp-info');
    const orden = ['h1', '.pdp-reviews', '.pdp-prices', '.pdp-price-badge', '.pdp-limited-offer[data-gesicomm-ficha-bloque="oferta"]', '.pdp-promesa', '.pdp-lead'].map(sel => info.querySelector(sel));
    orden.forEach(el => expect(el).toBeTruthy());
    for (let i = 1; i < orden.length; i++) {
      expect(orden[i - 1].compareDocumentPosition(orden[i]) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(info.querySelector('.pdp-lead').textContent).toBe('Mouse compacto con receptor USB.');
    expect(info.querySelector('.pdp-reviews').style.display).not.toBe('none');
    // La ficha base ya no trae sección Detalles: la descripción va una sola vez.
    expect(document.getElementById('descripcion')).toBeNull();
    dom.window.close();
  });

  it('sin opiniones reales no se inventa el texto de reseñas', () => {
    const item = { content_id: 'x', tipo: 'producto', nombre: 'X', precio: 1, ofertas: [] };
    const datos = datosRuntimePublico({ catalogo_items: [item], content: {} }, 'tienda', item, {});
    expect(datos.producto.resenas_texto).toBe('');
  });

  it('el badge del producto (ficha_datos.insignia) es la etiqueta de la tarjeta, no su descripción', () => {
    const item = { content_id: 'x', tipo: 'producto', nombre: 'X', precio: 1, descripcion: 'Corta', ficha_datos: { insignia: 'MÁS VENDIDO' }, ofertas: [] };
    const datos = datosRuntimePublico({ catalogo_items: [item], content: {} }, 'tienda', null, {});
    expect(datos.productos[0].etiqueta).toBe('MÁS VENDIDO');
    expect(datos.productos[0].descripcion).toBe('Corta');
  });
});

describe('navegación de ofertas y carruseles', () => {
  it('data-gesicomm-filtro-etiqueta fuera del catálogo navega al catálogo con el filtro', () => {
    const plantilla = { html: '<div class="banner"><button data-gesicomm-filtro-etiqueta="Oferta">Ver todas las ofertas</button></div>', css: '', js: '' };
    const datos = { vista: 'inicio', productos: [airFryer], tienda: {} };
    const { mensajes, click } = montar(plantilla, datos);
    click('[data-gesicomm-filtro-etiqueta]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:navegar').at(-1)).toEqual({
      tipo: 'gesicomm:navegar',
      destino: 'pagina',
      pagina: 'catalogo',
      filtro: { etiqueta: 'Oferta', categoria: '' },
    });
  });

  it('data-gesicomm-ofertas-ir navega al catálogo con filtro Oferta', () => {
    const plantilla = { html: '<div class="banner"><a href="#" data-gesicomm-ofertas-ir>Ver ofertas</a></div>', css: '', js: '' };
    const datos = { vista: 'inicio', productos: [airFryer], tienda: {} };
    const { mensajes, click } = montar(plantilla, datos);
    click('[data-gesicomm-ofertas-ir]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:navegar').at(-1)).toEqual({
      tipo: 'gesicomm:navegar',
      destino: 'pagina',
      pagina: 'catalogo',
      filtro: { etiqueta: 'Oferta', categoria: '' },
    });
  });

  it('data-gesicomm-link con /catalogo?etiqueta=Oferta extrae el filtro sin fallar por about:srcdoc', () => {
    const plantilla = { html: '<nav><a href="/catalogo?etiqueta=Oferta" data-gesicomm-link="catalogo">Ofertas</a></nav>', css: '', js: '' };
    const datos = { vista: 'inicio', productos: [airFryer], tienda: {} };
    const { mensajes, click } = montar(plantilla, datos);
    click('a[data-gesicomm-link]');
    expect(mensajes.filter(m => m.tipo === 'gesicomm:navegar').at(-1)).toEqual({
      tipo: 'gesicomm:navegar',
      destino: 'pagina',
      pagina: 'catalogo',
      filtro: { etiqueta: 'Oferta', categoria: '' },
    });
  });
});


describe('descuentos pequeños y disponibilidad ilimitada en tarjetas', () => {
  it('muestra decimales en un descuento pequeño y disponible con stock null', () => {
    const producto = { ...airFryer, precio: 997434, precio_antes: 1000000, stock: null, agotado: false };
    const { document, dom } = montar(PLANTILLA_CATALOGO_TEST, {
      vista: 'catalogo', tienda: { nombre: 'QA' }, productos: [producto], catalogo: { paginado: false },
    });
    expect(document.querySelector('.gc-card-media-badges').textContent).toBe('-0,26%');
    expect(document.querySelector('.product-card').textContent).toContain('Disponible');
    expect(document.querySelector('.product-card').textContent).not.toContain('Sin stock');
    dom.window.close();
  });
});
