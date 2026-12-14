// @vitest-environment-options {"url": "https://gesicomm.com"}
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/dom';

import API from '../../services/api';
import { planesService } from '../../services/planesService';
import { invalidarCacheSesion } from '../../utils/sesion';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

const script = readFileSync('public/gesicom-meta.js', 'utf8');
const paginas = ['index.html', ...readdirSync('registro/web').filter(file => file.endsWith('.html')).map(file => 'registro/web/' + file)];
const checkoutHtml = readFileSync('registro/web/crear-cuenta.html', 'utf8');

function montarCheckout() {
  const doc = new DOMParser().parseFromString(checkoutHtml, 'text/html');
  document.body.replaceChildren(...doc.body.childNodes);
  window.eval(document.getElementById('gc-checkout-script').textContent);
}

beforeEach(() => {
  window.history.replaceState({}, '', '/');
  sessionStorage.clear();
  invalidarCacheSesion();
  localStorage.clear();
  vi.stubGlobal('crypto', webcrypto);
  window.fbq = vi.fn();
  vi.spyOn(document, 'addEventListener');
  HTMLDialogElement.prototype.showModal = vi.fn();
  HTMLDialogElement.prototype.close = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  for (const [type, listener, options] of document.addEventListener.mock?.calls || []) {
    if (type === 'click') document.removeEventListener(type, listener, options);
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete window.fbq;
  delete window.__gcTrackMeta;
  delete window.__gesicomMeta;
  document.body.replaceChildren();
});

describe('Píxel y atribución de Gesicom', () => {
  it.each(paginas)('%s carga el script una sola vez en el head', file => {
    const html = readFileSync(file, 'utf8');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const version = file === 'index.html' ? '20261214-1' : '20261213-3';
    expect(parsed.head.querySelectorAll(`script[src="/gesicom-meta.js?v=${version}"]`)).toHaveLength(1);
    expect(parsed.querySelectorAll('script[src^="/gesicom-meta.js?"]')).toHaveLength(1);
  });

  it('omite el píxel en la autorización de Team AI', () => {
    window.history.replaceState({}, '', '/team-ai#autorizar=' + 'x'.repeat(43));
    window.eval(script);
    expect(window.fbq).not.toHaveBeenCalled();
    expect(window.__gesicomMeta).toBeUndefined();
  });

  it('inicializa una vez, envía PageView y registra ViewContent en la portada', () => {
    window.eval(script);
    window.eval(script);
    expect(window.fbq.mock.calls).toEqual([
      ['init', '1465153415687489'],
      ['track', 'PageView'],
      ['track', 'ViewContent', { content_name: 'Gesicom', content_category: 'negocio', content_ids: ['gesicom-suscripcion'], value: 47, currency: 'USD' }],
    ]);
  });

  it('conserva atribución entre páginas y respeta los parámetros de Hotmart', () => {
    window.history.replaceState({}, '', '/?utm_source=meta&utm_medium=paid&utm_campaign=junio&utm_content=video&utm_term=demo&fbclid=abc&src=camp&sck=seg&otro=no');
    window.eval(script);
    delete window.__gesicomMeta;
    window.history.replaceState({}, '', '/crear-cuenta?utm_source=actual');
    window.eval(script);
    const link = window.__gesicomMeta.checkout('https://pay.hotmart.com/D108595206C?off=oferta&src=existente');
    expect(Object.fromEntries(link.searchParams)).toEqual({
      off: 'oferta', src: 'existente', utm_source: 'actual', utm_medium: 'paid',
      utm_campaign: 'junio', utm_content: 'video', utm_term: 'demo', fbclid: 'abc', sck: 'seg',
    });
    expect(window.__gesicomMeta.checkout('https://otro.com/checkout')).toBe('https://otro.com/checkout');
  });

  it('atribuye un enlace directo a Hotmart y envía el evento de clic', () => {
    window.history.replaceState({}, '', '/precios?sck=venta');
    window.eval(script);
    const link = document.createElement('a');
    link.href = 'https://pay.hotmart.com/D108595206C?off=oferta';
    link.addEventListener('click', event => event.preventDefault());
    document.body.appendChild(link);
    fireEvent.click(link);
    expect(new URL(link.href).searchParams.get('sck')).toBe('venta');
    expect(window.fbq).toHaveBeenCalledWith('trackCustom', 'ClicSuscribirmeGesicom');
  });

  it('recupera la prueba confirmada al entrar al panel con el mismo ID del checkout', async () => {
    window.history.replaceState({}, '', '/mi-dashboard');
    window.eval(script);
    API.get.mockResolvedValueOnce({ data: { tiene_suscripcion_activa: true } });
    await planesService.miEstado();
    expect(window.fbq.mock.calls.some(call => call[1] === 'StartTrial')).toBe(false);

    invalidarCacheSesion();
    API.get.mockResolvedValueOnce({ data: {
      tiene_suscripcion_activa: true,
      meta_prueba_hotmart: { correo: ' ANA@example.com ', pais: 'Paraguay' },
    } });
    await planesService.miEstado();
    const hash = createHash('sha256').update('gesicom:StartTrial:ana@example.com').digest('hex');
    await waitFor(() => expect(window.fbq).toHaveBeenCalledWith('track', 'StartTrial', {
      content_name: 'Gesicom suscripción', content_category: 'negocio',
      content_ids: ['gesicom-suscripcion'], value: 47, currency: 'USD', predicted_ltv: 47,
    }, { eventID: 'gesicom-starttrial-' + hash }));
    await window.__gesicomMeta.registrarPrueba({ correo: 'ana@example.com' });
    expect(window.fbq.mock.calls.filter(call => call[1] === 'StartTrial')).toHaveLength(1);
  });

  it.each([
    { opcion: 'aceptar sin src', src: '', aceptar: true },
    { opcion: 'aceptar con src', src: 'campana-original', aceptar: true },
    { opcion: 'rechazar', src: '', aceptar: false },
  ])('separa la suscripción del workshop al $opcion', async ({ src, aceptar }) => {
    const atribucion = {
      utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'demo', utm_content: 'video',
      utm_term: 'negocio', fbclid: 'fb123', sck: 'segmento', ...(src ? { src } : {}),
    };
    const consulta = new URLSearchParams({ plan: 'founder', billing: 'annual', ...atribucion });
    window.history.replaceState({}, '', '/crear-cuenta?' + consulta);
    const oferta = { oferta: '2vonlzpl', mensualidad: 470, periodicidad: 'anual', desde: 1, firma: 'firma' };
    const timers = vi.spyOn(window, 'setTimeout').mockImplementation(callback => {
      queueMicrotask(callback);
      return 0;
    });
    vi.stubGlobal('fetch', vi.fn(async (url, init) => ({
      ok: true,
      json: async () => url === '/registro/prospecto'
        ? { prospecto: { id: 25 } }
        : JSON.parse(init.body).accion === 'confirmacion' ? { confirmada: true } : oferta,
    })));
    window.eval(script);
    montarCheckout();
    for (const [id, value] of Object.entries({ fn: 'Ana', ln: 'Prueba', em: 'ana@example.com', wa: '+595981123456', pais: 'Paraguay' })) {
      fireEvent.input(document.getElementById(id), { target: { value } });
    }
    fireEvent.submit(document.getElementById('activar'));
    // Dejar avanzar la promesa del checkout sin esperar doce segundos al polling.
    for (let i = 0; i < 30; i++) await Promise.resolve();
    timers.mockRestore();
    await waitFor(() => expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled());
    const pago = document.querySelector('#pago iframe');
    expect(new URL(pago.src).searchParams.get('off')).toBe('2vonlzpl');
    expect(Object.fromEntries(new URL(pago.src).searchParams)).toMatchObject(atribucion);
    if (aceptar) {
      fireEvent.click(document.getElementById('ver-workshop'));
      const taller = new URL(document.querySelector('#pago iframe').src);
      expect(taller.pathname).toBe('/I108621857H');
      expect(Object.fromEntries(taller.searchParams)).toMatchObject({
        ...atribucion, src: src || 'ws-inicio-rapido', checkoutMode: '2', email: 'ana@example.com',
      });
      const carritos = window.fbq.mock.calls.filter(call => call[1] === 'AddToCart');
      expect(carritos).toHaveLength(2);
      expect(carritos[1]).toEqual(['track', 'AddToCart', {
        content_name: 'Workshop de inicio rápido', content_category: 'workshop',
        content_ids: ['ws-inicio-rapido'], value: 27, currency: 'USD',
      }, { eventID: expect.any(String) }]);
      expect(carritos[1][3].eventID).not.toBe(carritos[0][3].eventID);
    } else {
      fireEvent.click(document.getElementById('omitir-workshop'));
      expect(HTMLDialogElement.prototype.close).toHaveBeenCalledWith('omitir');
      expect(window.fbq.mock.calls.filter(call => call[1] === 'AddToCart')).toHaveLength(1);
    }

    await waitFor(() => expect(window.fbq.mock.calls.some(call => call[1] === 'StartTrial')).toBe(true));
    expect(window.fbq.mock.calls.filter(call => call[0] === 'trackCustom')).toEqual([
      ['trackCustom', 'ClicSuscribirmeGesicom'],
      ...(!aceptar ? [['trackCustom', 'RechazaWorkshopInicio', {
        content_ids: ['ws-inicio-rapido'], content_category: 'workshop',
      }]] : []),
    ]);
    expect(window.fbq).toHaveBeenCalledWith('track', 'AddToCart', {
      content_name: 'Gesicom suscripción', content_category: 'negocio', content_ids: ['gesicom-suscripcion'], value: 0, currency: 'USD', billing: 'annual',
    }, { eventID: expect.any(String) });
    expect(window.fbq.mock.calls.some(call => ['Purchase', 'InitiateCheckout'].includes(call[1]))).toBe(false);
    await window.__gesicomMeta.unaVez('StartTrial', {}, { correo: 'ana@example.com' });
    expect(window.fbq.mock.calls.filter(call => call[1] === 'StartTrial')).toHaveLength(1);
  });
});
