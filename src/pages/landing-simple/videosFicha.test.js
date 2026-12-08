import { describe, expect, test } from 'vitest';
import { videosDeFicha, tipoMedioFicha, presentacionComercial } from './datosRuntime';

describe('videos y GIFs de la ficha', () => {
  test('detecta el tipo por la extensión o lo declarado', () => {
    expect(tipoMedioFicha('https://x.com/a.mp4?v=1')).toBe('video');
    expect(tipoMedioFicha('https://x.com/a.GIF')).toBe('gif');
    expect(tipoMedioFicha('https://x.com/a.jpg')).toBeNull();
    expect(tipoMedioFicha('https://x.com/sin-ext', 'video')).toBe('video');
  });

  test('arma la lista para el runtime y descarta links inseguros', () => {
    const lista = videosDeFicha({ videos: [
      { url: 'https://cdn.x.com/demo.mp4', tipo: 'video', titulo: ' Así se usa ' },
      { url: 'https://cdn.x.com/anim.gif', tipo: 'gif' },
      { url: 'javascript:alert(1).mp4' },
      { url: '//evil.com/a.mp4' },
      { url: 'https://cdn.x.com/foto.jpg' },
    ] });
    expect(lista).toEqual([
      { tipo_medio: 'video', imagen: '', video: 'https://cdn.x.com/demo.mp4', titulo: 'Así se usa' },
      { tipo_medio: 'gif', imagen: 'https://cdn.x.com/anim.gif', video: '', titulo: '' },
    ]);
  });

  test('presentacionComercial los expone como videos_producto', () => {
    const item = { tipo: 'producto', id: 1, ficha_datos: { videos: [{ url: 'https://cdn.x.com/demo.webm' }] } };
    expect(presentacionComercial(item, null).videos_producto).toHaveLength(1);
    expect(presentacionComercial({ tipo: 'producto', id: 2 }, null).videos_producto).toEqual([]);
  });

  test('la lista propia de la landing manda, también vacía', () => {
    const item = { tipo: 'producto', id: 1, ficha_datos: { videos: [{ url: 'https://cdn.x.com/demo.webm' }] } };
    const conPropia = { v: 2, videos_landing: [{ url: 'https://cdn.x.com/otro.gif', tipo: 'gif' }] };
    const r = presentacionComercial(item, { presentacion_productos: { 'producto:1': conPropia } });
    expect(r.videos_producto.map(v => v.imagen)).toEqual(['https://cdn.x.com/otro.gif']);
    const vacia = presentacionComercial(item, { presentacion_productos: { 'producto:1': { v: 2, videos_landing: [] } } });
    expect(vacia.videos_producto).toEqual([]);
    const sinTocar = presentacionComercial(item, { presentacion_productos: { 'producto:1': { v: 2, titulo_comercial: 'X' } } });
    expect(sinTocar.videos_producto).toHaveLength(1);
  });
});
