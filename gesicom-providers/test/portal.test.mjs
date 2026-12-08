import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

test('un proveedor puede guardar y buscar un producto desde el portal', { skip: !process.env.PORTAL_TEST_URL }, async () => {
  const url = new URL(process.env.PORTAL_TEST_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'Ejecutar contra una instancia local de pruebas');
  const browser = await chromium.launch({ channel: process.env.PORTAL_TEST_BROWSER_CHANNEL });
  try {
    const context = await browser.newContext({ baseURL: url.origin, viewport: { width: 1440, height: 960 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    const brand = page.getByRole('img', { name: 'Gesicom' });
    await brand.waitFor();
    assert.match(await brand.getAttribute('src'), /gesicom-logo-web-fondo-oscuro\.png$/);
    assert.equal(await page.getByRole('button', { name: 'Entrar al portal' }).evaluate(button => getComputedStyle(button).backgroundColor), 'rgb(254, 185, 95)');
    await page.getByLabel('Correo electrónico').fill(process.env.PORTAL_TEST_EMAIL);
    await page.getByLabel('Contraseña', { exact: true }).fill(process.env.PORTAL_TEST_PASSWORD);
    await page.getByRole('button', { name: 'Entrar al portal' }).click();
    await page.getByRole('navigation').getByRole('link', { name: 'Mis productos' }).click();
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const editor = page.getByRole('dialog');
    const sku = 'PORTAL-' + Date.now();
    await editor.getByLabel('Nombre del producto').fill('Producto de navegador');
    await editor.getByLabel('Código (SKU)').fill(sku);
    await editor.getByLabel('Precio de proveedor').pressSequentially('12000');
    await editor.getByLabel('Unidades disponibles').pressSequentially('4');
    await editor.getByRole('button', { name: 'Crear producto' }).click();
    await page.getByText('Producto guardado.', { exact: true }).waitFor();
    await page.getByRole('textbox', { name: 'Buscar por nombre o SKU' }).fill(sku);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    const product = page.getByRole('row').filter({ hasText: sku });
    await product.getByText('En revisión').waitFor();
    const mobile = await browser.newContext({
      baseURL: url.origin, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      storageState: await context.storageState(),
    });
    const phone = await mobile.newPage();
    await phone.goto('/productos?q=' + sku);
    await phone.getByText(sku, { exact: true }).waitFor();
    assert.equal(await phone.evaluate(() => innerWidth), 390);
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.equal(await phone.getByRole('textbox', { name: 'Buscar por nombre o SKU' }).evaluate(input => getComputedStyle(input).fontSize), '16px');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
