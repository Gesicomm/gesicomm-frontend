import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import MiDashboard from './MiDashboard';
import { getMetricasDashboardPedidos } from '../../services/courierApi';
import { landingService } from '../../services/landingService';

vi.mock('../../services/courierApi', () => ({ getMetricasDashboardPedidos: vi.fn() }));
vi.mock('../../services/landingService', () => ({
  landingService: { estadisticasRango: vi.fn().mockResolvedValue(null) },
}));

// Los números de la tienda de prueba "sommix" en octubre de 2026 (auditoría
// UX): sin entregas, 9 pedidos creados, 4 confirmados y Gs 800.000 de fijos.
function ventasSinEntregas(kpisExtra = {}) {
  return {
    rango_fechas: { desde: '2026-10-01', hasta: '2026-10-31' },
    kpis: {
      facturacion_entregada: 0,
      ticket_promedio: 0,
      ganancia_neta_estimada: -800000,
      pct_margen_neto: 0,
      margen_bruto_estimado: 0,
      pct_margen_bruto: 0,
      gastos_fijos_generales: 800000,
      punto_equilibrio: null,
      falta_para_equilibrio: null,
      ...kpisExtra,
    },
    comparativo: { facturacion_entregada: 0, ganancia_neta_estimada: 223000 },
    funnel: { entregados: 0, confirmados: 4, total_creados: 9, tasa_confirmacion: 44.4 },
  };
}

async function montar(ventas) {
  getMetricasDashboardPedidos.mockResolvedValue(ventas);
  render(<MemoryRouter><MiDashboard /></MemoryRouter>);
  return screen.findByText('Resumen Ejecutivo');
}

describe('MiDashboard: métricas que no se contradicen', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rotula los pedidos como entregados y da la base de la tasa de confirmación', async () => {
    await montar(ventasSinEntregas());
    expect(screen.getByText('Pedidos entregados')).toBeInTheDocument();
    expect(screen.getByText('Tasa de confirmación')).toBeInTheDocument();
    expect(screen.getByText('4 de 9 confirmados')).toBeInTheDocument();
  });

  it('sin ventas no diagnostica "vender bajo costo"', async () => {
    await montar(ventasSinEntregas());
    expect(screen.queryByText('No hay punto de equilibrio')).not.toBeInTheDocument();
    expect(screen.getByText('Todavía no hay ventas entregadas en este período')).toBeInTheDocument();
  });

  it('con ventas y margen negativo sigue avisando que se vende bajo costo', async () => {
    await montar(ventasSinEntregas({ facturacion_entregada: 100000 }));
    expect(screen.getByText('No hay punto de equilibrio')).toBeInTheDocument();
  });

  it('compara una pérdida en guaraníes, no con un porcentaje sobre base negativa', async () => {
    await montar(ventasSinEntregas());
    const tarjeta = screen.getByText('Resumen Ejecutivo').closest('section, div[id], .md-summary-card') || document.body;
    expect(within(tarjeta).queryByText(/%\s*vs\. período anterior/)).not.toBeInTheDocument();
    expect(within(tarjeta).getByText(/−Gs\s?1\.023\.000 vs\. período anterior/)).toBeInTheDocument();
  });

  it('expresa en guaraníes la caída a ventas cero y enlaza el detalle operativo', async () => {
    const ventas = ventasSinEntregas();
    ventas.comparativo.facturacion_entregada = 300000;
    await montar(ventas);
    expect(within(document.querySelector('.md-hero')).getByText(/−Gs\s?300\.000 vs\. período anterior/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver el detalle de pedidos en Dashboard Operativo/ })).toHaveAttribute('href', '/dashboard-operativo');
  });

  it('oculta los couriers sin actividad y deja verlos todos', async () => {
    const ventas = ventasSinEntregas();
    ventas.couriers = [
      { courier_id: 1, nombre: 'Delivery propio', total_asignados: 11, entregados: 0, tasa_entrega: 0, monto_recaudado: 0, costo_fletes: 75000, saldo_rendicion: -75000 },
      { courier_id: 2, nombre: 'Courier QA 1', total_asignados: 0, entregados: 0, tasa_entrega: 0, monto_recaudado: 0, costo_fletes: 0, saldo_rendicion: 0 },
      { courier_id: 3, nombre: 'Courier QA 2', total_asignados: 0, entregados: 0, tasa_entrega: 0, monto_recaudado: 0, costo_fletes: 0, saldo_rendicion: 0 },
    ];
    await montar(ventas);
    expect(screen.getAllByText('Delivery propio').length).toBeGreaterThan(0);
    expect(screen.queryByText('Courier QA 1')).not.toBeInTheDocument();
    screen.getByRole('button', { name: 'Ver todos (3)' }).click();
    expect((await screen.findAllByText('Courier QA 1')).length).toBeGreaterThan(0);
  });

  it('un clic a WhatsApp no aparece como lead de producto', async () => {
    landingService.estadisticasRango.mockResolvedValueOnce({
      visitas: 10, contactos_whatsapp: 1, clics_whatsapp_con_producto: 1,
      productos_mas_consultados: [{ nombre: 'Silla', consultas: 1 }],
    });
    await montar(ventasSinEntregas());
    expect(screen.getByText(/Todavía no se cargaron leads con productos/)).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Silla/ })).not.toBeInTheDocument();
  });

  it('con reembolsos muestra la cuenta: brutas − reembolsos = netas', async () => {
    await montar(ventasSinEntregas({ facturacion_entregada: 400000, facturacion_bruta_entregada: 600000, reembolsos_entregados: 200000 }));
    const fila = (texto) => screen.getByText(texto, { selector: '.md-rent-label' }).closest('.md-rent-item');
    expect(within(fila('Ventas brutas')).getByText(/600\.000/)).toBeInTheDocument();
    expect(within(fila('− Reembolsos')).getByText(/200\.000/)).toBeInTheDocument();
    expect(screen.getByText(/^= Ventas netas/, { selector: '.md-rent-label' })).toBeInTheDocument();
  });

  it('muestra la publicidad de Meta dentro de rentabilidad', async () => {
    await montar(ventasSinEntregas({ gasto_meta_ads: 60000, meta_ads_fuente: { estado: 'actualizado' } }));
    const fila = screen.getByText(/^− Meta/, { selector: '.md-rent-label' }).closest('.md-rent-item');
    expect(within(fila).getByText(/60\.000/)).toBeInTheDocument();
  });

  it('avisa cuando el importe de Meta está incompleto', async () => {
    await montar(ventasSinEntregas({ gasto_meta_ads: 0, meta_ads_fuente: { estado: 'no_disponible' } }));
    expect(screen.getByText(/El gasto de Meta Ads está incompleto/)).toBeInTheDocument();
  });

  it('sin reembolsos no agrega renglones', async () => {
    await montar(ventasSinEntregas({ facturacion_entregada: 100000 }));
    expect(screen.queryByText('Ventas brutas', { selector: '.md-rent-label' })).not.toBeInTheDocument();
    expect(screen.queryByText('− Reembolsos', { selector: '.md-rent-label' })).not.toBeInTheDocument();
  });

  it('muestra los leads por producto cargados en Gestión Comercial', async () => {
    const ventas = ventasSinEntregas();
    ventas.ranking_productos = [{ nombre: 'Silla', leads_registrados: 2, leads_confirmados: 1, leads_entregados: 1 }];
    await montar(ventas);
    const celdas = within(screen.getByRole('row', { name: /Silla/ })).getAllByRole('cell');
    expect(celdas.map(celda => celda.textContent)).toEqual(['Silla', '2', '1', '1', '50%']);
  });
});
