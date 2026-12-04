import { test, expect } from '@playwright/test';
import { prepararUsuario } from './fixtures/user-theme-session.js';

const origin = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5175';
const shop = { id: 7, business_id: '20', business_name: 'Tienda Asunción' };
const campaign = {
  id: '456', name: 'Ventas de verano', status: 'ACTIVE', type: 'web', start_time: '2026-11-22T14:00:00Z',
  metrics: { presupuesto: 60000, importe_gastado: 180000, compras: 12, costo_por_compra: 15000, roas: 4.3, valor_conversion: 774000, porcentaje_conversion: 2.7 },
};

async function prepararMeta(page, theme, { conectado = false, fallaFiltros = false } = {}) {
  await prepararUsuario(page, theme);
  await page.route('**/api/suscripciones/mi-estado', route => route.fulfill({ json: {
    rutas: { fisico: true, personal: false },
    tiene_suscripcion_activa: true,
    suscripcion: { estado: 'activa', plan: { codigo: 'una-ruta', nombre: 'Una ruta' } },
  } }));
  const requests = [];
  let status = campaign.status;
  await page.route('**/api/meta/**', route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/').at(-1);
    const payload = request.method() === 'POST' ? request.postDataJSON() : null;
    requests.push({ path, payload });
    if (path === 'connect') return route.fulfill({ status: 302, headers: { Location: origin + '/mis-anuncios?meta_pending=1' } });
    if (path === 'pendiente') return route.fulfill({ json: {
      pendiente: true, portafolios: [{ id: '10', nombre: 'Otra tienda' }, { id: '20', nombre: shop.business_name }],
    } });
    if (path === 'confirmar') {
      expect(payload.business_ids).toEqual(['20']);
      conectado = true;
      return route.fulfill({ json: { conectados: 1, store_id: shop.id } });
    }
    if (path === 'stores') return route.fulfill({ json: { tiendas: conectado ? [shop] : [] } });
    if (path === 'filters' && fallaFiltros) {
      return route.fulfill({ status: 403, json: { message: 'Renová la conexión de Meta Ads y revisá los permisos del portafolio.' } });
    }
    if (path === 'filters') return route.fulfill({ json: { ad_accounts: [
      { id: 'act_123', name: 'Cuenta principal', business: { id: '20' } },
      { id: 'act_789', name: 'Cuenta de otro negocio', business: { id: '10' } },
    ] } });
    if (path === 'campaign-list') return route.fulfill({ json: { campaigns: [campaign] } });
    if (path === 'campaign-status') {
      status = payload.status;
      return route.fulfill({ json: { id: campaign.id, status } });
    }
    return route.fulfill({ json: { campaigns: [{ ...campaign, status }], currency: 'PYG', paging: null } });
  });
  return requests;
}

async function comprobarAncho(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const [width, theme] of [[1366, 'light'], [375, 'dark']]) {
  test(`Publicidad conecta y consulta un portafolio a ${width}px en tema ${theme}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const requests = await prepararMeta(page, theme);
    const runtimeErrors = [];
    page.on('pageerror', err => runtimeErrors.push(err.message));
    let manualRequests = 0;
    await page.route('**/api/meta-reportes/**', route => { manualRequests++; return route.fulfill({ json: [] }); });
    await page.goto(origin + '/mis-anuncios');
    await expect(page.getByRole('heading', { name: 'Publicidad', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mis campañas', exact: true })).toHaveCount(0);
    const connect = page.getByRole('link', { name: 'Conectar Meta Ads', exact: true });
    await expect(connect).toBeVisible();
    await expect(page.locator('.ads-meta-hero p').first()).toHaveCSS('font-size', '16px');
    await comprobarAncho(page);
    await page.screenshot({ path: testInfo.outputPath('conectar.png'), animations: 'disabled' });
    await connect.click();

    await expect(page.getByRole('heading', { name: 'Elegí el portafolio de tu tienda' })).toBeVisible();
    await expect(page).toHaveURL(/\/mis-anuncios$/);
    await page.reload();
    const confirmation = page.getByRole('button', { name: 'Conectar portafolio' });
    await expect(confirmation).toBeDisabled();
    await page.getByRole('radio', { name: /Otra tienda/ }).check();
    await page.getByRole('radio', { name: /Tienda Asunción/ }).check();
    await expect(page.getByRole('radio', { name: /Otra tienda/ })).not.toBeChecked();
    await comprobarAncho(page);
    await page.screenshot({ path: testInfo.outputPath('portafolio.png'), animations: 'disabled' });
    await confirmation.click();

    await expect(page.getByRole('heading', { name: 'Métricas de Meta' })).toBeVisible();
    await expect(page.getByText(campaign.name)).toBeVisible();
    expect(requests.some(r => r.path === 'campaign-list')).toBe(false);
    await expect(page.getByText('Otra tienda', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Cuenta de otro negocio', { exact: true })).toHaveCount(0);
    expect(manualRequests).toBe(0);
    await comprobarAncho(page);
    await page.screenshot({ path: testInfo.outputPath('metricas.png'), animations: 'disabled' });

    const campaignFilter = page.getByRole('combobox', { name: 'Campaña', exact: true });
    await campaignFilter.focus();
    await campaignFilter.press('ArrowDown');
    await expect(page.getByRole('option', { name: campaign.name })).toBeVisible();
    await campaignFilter.press('Escape');
    await page.getByText('Filtrar por fechas', { exact: true }).click();
    await page.getByLabel('Desde', { exact: true }).fill('2026-11-01');
    await page.getByLabel('Hasta', { exact: true }).fill('2026-11-30');
    await page.getByRole('button', { name: 'Aplicar fechas' }).click();
    await expect.poll(() => requests.filter(r => r.path === 'campaigns').at(-1)?.payload).toMatchObject({
      store_id: 7, ad_account_id: 'act_123', date_start: '2026-11-01', date_end: '2026-11-30',
    });
    await page.getByRole('button', { name: 'Pausar en Meta' }).click();
    await expect(page.getByRole('region', { name: 'Pausar campaña en Meta' })).toBeFocused();
    await page.getByRole('button', { name: 'Sí, pausar' }).click();
    await expect(page.getByRole('button', { name: 'Activar en Meta' })).toBeVisible();
    expect(runtimeErrors).toEqual([]);
  });
}

test('Publicidad permite renovar los permisos desde la misma vista', async ({ page }) => {
  await prepararMeta(page, 'light', { conectado: true, fallaFiltros: true });
  await page.goto(origin + '/mis-anuncios');
  await expect(page.getByRole('heading', { name: 'No pudimos cargar las cuentas de Meta' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Renovar conexión' })).toHaveAttribute('href', /mode=renew/);
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
});
