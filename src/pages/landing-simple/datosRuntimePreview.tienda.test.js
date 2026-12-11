import { describe, expect, it } from 'vitest';
import { datosRuntimePreview } from './datosRuntime';

describe('datosRuntimePreview: aislamiento de tienda/landing', () => {
  it('usa el mismo orden de preferencia para el logo que la página pública', () => {
    const tienda = { logo_imagen: 'https://cdn.test/logo-tienda.png' };
    const landing = { logo_imagen: 'https://cdn.test/logo-landing.png' };

    expect(datosRuntimePreview({ tienda, landing }).tienda.logo).toBe(landing.logo_imagen);
    expect(datosRuntimePreview({ tienda }).tienda.logo).toBe(tienda.logo_imagen);
  });

  it('prioriza los colores de la landing abierta sobre los de la tienda activa', () => {
    const datos = datosRuntimePreview({
      productos: [],
      tienda: {
        nombre: 'Tienda B',
        color_primario: '#0f5132',
        color_secundario: '#ffc107',
        color_fondo: '#ffffff',
      },
      landing: {
        color_primario: '#aa1122',
        color_texto: '#223344',
        color_fondo: '#f8f1e7',
      },
    });

    expect(datos.tienda.colores).toEqual({
      primario: '#aa1122',
      secundario: '#223344',
      fondo: '#f8f1e7',
    });
  });
});
