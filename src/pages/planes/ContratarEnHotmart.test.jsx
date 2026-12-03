import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('./Planes', () => ({ default: () => <p>vista previa admin</p> }));

import ContratarEnHotmart, { destinoHotmart } from './ContratarEnHotmart';

describe('las rutas del checkout propio llevan a Hotmart', () => {
  const replace = vi.fn();
  const original = window.location;

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: original });
    replace.mockReset();
  });

  function montar(ruta) {
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, replace } });
    return render(<MemoryRouter initialEntries={[ruta]}><ContratarEnHotmart /></MemoryRouter>);
  }

  test('un enlace de afiliado a /planes redirige a solicitar-prueba', () => {
    montar('/planes?ref=andre');
    expect(replace).toHaveBeenCalledWith('https://gesicomm.com/solicitar-prueba');
  });

  test('conserva un plan que el flujo de Hotmart conoce y descarta los de KunfuPay', () => {
    expect(destinoHotmart('?plan=scaler')).toBe('https://gesicomm.com/solicitar-prueba?plan=scaler');
    expect(destinoHotmart('?plan=una-ruta-mensual')).toBe('https://gesicomm.com/solicitar-prueba');
  });

  test('la vista previa del admin no redirige', () => {
    const { getByText } = montar('/planes?preview=admin');
    expect(getByText('vista previa admin')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});
