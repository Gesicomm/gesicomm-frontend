import { readFileSync } from 'node:fs';
import { beforeEach, afterEach, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/dom';

const html = readFileSync('registro/web/inicio.html', 'utf8');
beforeEach(() => {
  const pagina = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(document.importNode(pagina.getElementById('precios'), true));
  window.eval(pagina.getElementById('gc-prices-script').textContent);
});
afterEach(() => { document.body.replaceChildren(); });

it('muestra un solo plan Gesicom a US$47 por mes, sin cupos públicos', () => {
  expect(document.querySelectorAll('.gc-price-grid article')).toHaveLength(1);
  expect(screen.getByRole('heading', { name: 'Gesicom' })).toBeVisible();
  expect(document.querySelector('.gc-amount')).toHaveTextContent('US$47 / mes');
  expect(document.querySelector('.gc-plan-cta')).toHaveAttribute('href', '/solicitar-prueba');
  expect(document.querySelector('[data-cupos]')).toBeNull();
});

it('conserva la facturación elegida al continuar hacia la prueba', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Descuento anual' }));
  expect(document.querySelector('.gc-amount')).toHaveTextContent('US$470 / año');
  expect(screen.getByText('Pagás 10 meses y usás 12.')).toBeVisible();
  expect(document.querySelector('.gc-plan-cta')).toHaveAttribute('href', '/solicitar-prueba?billing=annual');

  fireEvent.click(screen.getByRole('button', { name: 'Mensual' }));
  expect(document.querySelector('.gc-amount')).toHaveTextContent('US$47 / mes');
  expect(screen.getByText('Pagás 10 meses y usás 12.')).not.toBeVisible();
  expect(document.querySelector('.gc-plan-cta')).toHaveAttribute('href', '/solicitar-prueba');
});
