import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const sesion = vi.hoisted(() => ({ actual: { estado: 'sin-sesion', usuario: null } }));
const acceso = vi.hoisted(() => ({ actual: { estado: 'cargando', rutas: { fisico: false, personal: false } } }));

vi.mock('./Planes', () => ({ default: () => <p>vista previa admin</p> }));
vi.mock('../../hooks/useSesion', () => ({ default: () => sesion.actual }));
vi.mock('../../hooks/useRutasPlan', () => ({ default: () => acceso.actual }));

import ContratarEnHotmart, { destinoHotmart } from './ContratarEnHotmart';

const USUARIO = { id: 344, rol: 'usuario', email: 'Cliente@Ejemplo.com', telefono: '+595994000000' };

describe('las rutas de planes llevan a Hotmart', () => {
  const replace = vi.fn();
  const original = window.location;

  beforeEach(() => {
    sessionStorage.clear();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...original, hostname: 'gesicomm.com', replace },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: original });
    replace.mockReset();
    sesion.actual = { estado: 'sin-sesion', usuario: null };
    acceso.actual = { estado: 'cargando', rutas: { fisico: false, personal: false } };
  });

  const montar = ruta => render(<MemoryRouter initialEntries={[ruta]}><ContratarEnHotmart /></MemoryRouter>);

  test('un visitante sin sesión (enlace de afiliado) va al registro de Hotmart', () => {
    montar('/planes?ref=andre');
    expect(replace).toHaveBeenCalledWith('https://gesicomm.com/solicitar-prueba');
  });

  test('una cuenta sin plan va directo al checkout de Hotmart con su correo', () => {
    sesion.actual = { estado: 'autenticado', usuario: USUARIO };
    acceso.actual = { estado: 'listo', rutas: { fisico: false, personal: false } };
    montar('/planes');
    expect(replace).toHaveBeenCalledWith('/crear-cuenta?origen=portada');
    expect(JSON.parse(sessionStorage.getItem('gesicom:prueba:portada'))).toEqual({
      correo: 'cliente@ejemplo.com',
      telefono: '+595994000000',
    });
  });

  test('una cuenta sin teléfono cae al registro normal', () => {
    sesion.actual = { estado: 'autenticado', usuario: { ...USUARIO, telefono: null } };
    acceso.actual = { estado: 'listo', rutas: { fisico: false, personal: false } };
    montar('/planes');
    expect(replace).toHaveBeenCalledWith('https://gesicomm.com/solicitar-prueba');
  });

  test('una cuenta con plan activo no se manda a pagar de nuevo', () => {
    sesion.actual = { estado: 'autenticado', usuario: USUARIO };
    acceso.actual = { estado: 'listo', rutas: { fisico: true, personal: false } };
    const { getByText } = montar('/planes');
    expect(getByText(/Tu plan ya está activo/)).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  test('no redirige mientras se verifica el plan', () => {
    sesion.actual = { estado: 'autenticado', usuario: USUARIO };
    montar('/planes');
    expect(replace).not.toHaveBeenCalled();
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
