import { aceptados, LIMITES_POR_DEFECTO, revisar, tamano, tipoDe } from '../utils/archivos';
import { buscarFila } from '../hooks/useVirtualMessages';

const archivo = (tipo, bytes = 10, nombre = 'a') => ({ type: tipo, size: bytes, name: nombre });

test('clasifica por tipo con los límites del servidor', () => {
  expect(tipoDe(archivo('image/jpeg'))).toBe('image');
  expect(tipoDe(archivo('video/mp4'))).toBe('video');
  expect(tipoDe(archivo('audio/ogg; codecs=opus'))).toBe('audio');
  expect(tipoDe(archivo('application/pdf'))).toBe('document');
  expect(tipoDe(archivo('application/x-msdownload'))).toBeNull();
  expect(aceptados(LIMITES_POR_DEFECTO, ['document'])).toBe('application/pdf');
});

test('revisar avisa tipo no admitido, tamaño excedido y archivo vacío', () => {
  expect(revisar(archivo('image/png'))).toEqual({ tipo: 'image' });
  expect(revisar(archivo('application/zip')).error).toBeTruthy();
  expect(revisar(archivo('image/png', 6 * 1048576)).error).toMatch(/MB/);
  expect(revisar(archivo('application/pdf', 0)).error).toBeTruthy();
});

test('tamaño legible', () => {
  expect(tamano(500)).toBe('1 KB');
  expect(tamano(2.5 * 1048576)).toBe('2.5 MB');
});

test('buscarFila encuentra la fila de una posición (alturas variables)', () => {
  const offsets = [0, 40, 340, 380, 420];
  expect(buscarFila(offsets, 0)).toBe(0);
  expect(buscarFila(offsets, 39)).toBe(0);
  expect(buscarFila(offsets, 40)).toBe(1);
  expect(buscarFila(offsets, 339)).toBe(1);
  expect(buscarFila(offsets, 5000)).toBe(3);
});
