import { TutorialHeaderAction } from '../../components/TutorialDock';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Eye, MessageCircle, CreditCard, ArrowRight, Loader, Table2, BarChart3, Store,
  FileText, Clock, CheckCircle2, Package, PackageCheck, Wallet, Truck, ChevronDown, HelpCircle, SlidersHorizontal, LayoutDashboard, X,
} from 'lucide-react';
import { landingService } from '../../services/landingService';
import { getMetricasDashboardPedidos } from '../../services/courierApi';
import { usePreferenciaDashboard } from '../../utils/preferenciasDashboard';
import { tomarPrecargaDashboard } from './precargaDashboard';
import { rangoPersonalizadoValido } from './rangoPersonalizado.js';
import { METRIC_HELP, METRIC_TERMS } from '../../utils/metricGlossary';
import { STATUS as ESTADO_PEDIDO } from '../../lib/courier';
import './MiDashboard.css';
import './MiDashboard.mobile.css';

const MESES = [
  { id: 1, label: 'Enero' }, { id: 2, label: 'Febrero' }, { id: 3, label: 'Marzo' },
  { id: 4, label: 'Abril' }, { id: 5, label: 'Mayo' }, { id: 6, label: 'Junio' },
  { id: 7, label: 'Julio' }, { id: 8, label: 'Agosto' }, { id: 9, label: 'Septiembre' },
  { id: 10, label: 'Octubre' }, { id: 11, label: 'Noviembre' }, { id: 12, label: 'Diciembre' },
];

/** Estas ventanas de tiempo son vocabulario genérico de UI, no datos del
 * tenant — no hay nada que "descubrir" del backend acá. Lo que sí es
 * dinámico (años con pedidos reales, productos con actividad) viene de
 * `ventas.anios_disponibles` / `ventas.productos_disponibles`. */

const PRESETS = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'ayer', label: 'Ayer' },
  { id: '7d', label: '7 días' },
  { id: '30d', label: '30 días' },
  { id: 'este_mes', label: 'Este mes' },
  { id: 'mes_anterior', label: 'Mes anterior' },
  { id: 'este_anio', label: 'Este año' },
  { id: 'personalizado_mes', label: 'Por mes' },
  { id: 'personalizado', label: 'Elegir fechas' },
];

/**
 * tiene que poder explicarse solo, sin manual y sin saber contabilidad.
 *
 * Es un <button> y no un <span> para que se pueda llegar con Tab y para que
 * el lector de pantalla lo anuncie; el texto vive en aria-label además de
 * en el tooltip visual, porque un tooltip en CSS no lo lee nadie.
 */
function Ayuda({ texto, ariaLabel }) {
  const etiquetaAccesible = ariaLabel || (typeof texto === 'string' ? texto : 'Ayuda contextual');
  const [posicion, setPosicion] = useState(null);
  const botonRef = useRef(null);

  const mostrar = useCallback(() => {
    const rect = botonRef.current?.getBoundingClientRect();
    if (!rect) return;

    const ancho = Math.min(280, window.innerWidth - 32);
    const margen = 16;
    const topPreferido = rect.bottom + 10;
    const leftCentrado = rect.left + (rect.width / 2) - (ancho / 2);

    setPosicion({
      top: topPreferido,
      left: Math.max(margen, Math.min(leftCentrado, window.innerWidth - ancho - margen)),
      width: ancho,
    });
  }, []);

  const ocultar = useCallback(() => setPosicion(null), []);

  return (
    <>
      <button
        ref={botonRef}
        type="button"
        className="md-ayuda"
        aria-label={etiquetaAccesible}
        onMouseEnter={mostrar}
        onMouseLeave={ocultar}
        onFocus={mostrar}
        onBlur={ocultar}
      >
        <HelpCircle size={13} aria-hidden="true" />
      </button>
      {posicion && createPortal(
        <span
          className="md-ayuda-burbuja-portal"
          role="tooltip"
          style={{
            position: 'fixed',
            top: posicion.top,
            left: posicion.left,
            width: posicion.width,
          }}
        >
          {texto}
        </span>,
        document.body
      )}
    </>
  );
}

/** Gs sin depender de que el valor ya venga como number — corta de raíz el
 * bug de "NaN%" en anchos de barra si algún día una API devuelve un
 * DECIMAL de Postgres como string. */
function gs(valor) {
  const n = Number(valor) || 0;
  return `Gs ${Math.round(n).toLocaleString('es-PY')}`;
}

function pct(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return '—';
  return `${n.toFixed(1).replace(/\.0$/, '')}%`;
}

function claseValor(valor) {
  const n = Number(valor) || 0;
  if (n > 0) return 'md-valor-positivo';
  if (n < 0) return 'md-valor-negativo';
  return 'md-valor-neutro';
}

/**
 * Variación contra el mismo número del período anterior (`ventas.comparativo`,
 * que el backend calcula sobre un rango de la misma duración justo antes del
 * elegido). Un importe solo no dice si el negocio va bien: Gs 335.138 puede
 * ser un récord o la mitad de lo de la semana pasada.
 *
 * Sin base con la que comparar (período anterior en cero) no se inventa un
 * "+100%": se muestra "sin dato antes", que es lo que realmente pasó.
 */
function Variacion({ actual, previo, invertirColor = false }) {
  const a = Number(actual) || 0;
  const p = Number(previo) || 0;
  if (p === 0) {
    if (a === 0) return null;
    return <span className="md-var md-var-neutro">sin dato antes</span>;
  }
  const sube = a >= p;
  // `invertirColor` para los renglones donde subir es malo (un costo).
  const bueno = invertirColor ? !sube : sube;
  const signo = sube ? '+' : '−';
  // Con una base no positiva o un resultado actual nulo/negativo, mostrar la
  // diferencia en dinero evita porcentajes alarmantes como -100% sobre Gs 0.
  // En una pérdida tampoco hay un porcentaje de crecimiento legible: se muestra
  // en guaraníes, que es lo que el comerciante puede comparar.
  if (p < 0 || a <= 0) {
    return (
      <span className={`md-var ${bueno ? 'md-var-bien' : 'md-var-mal'}`}>
        {signo}{gs(Math.abs(a - p))} vs. período anterior
      </span>
    );
  }
  const pct = ((a - p) / Math.abs(p)) * 100;
  return (
    <span className={`md-var ${bueno ? 'md-var-bien' : 'md-var-mal'}`}>
      {signo}{Math.abs(pct).toFixed(1).replace(/\.0$/, '')}% vs. período anterior
    </span>
  );
}

/**
 * Fila de detalle que se abre debajo de un producto y muestra de qué está
 * hecho su Costo.
 *
 * Va como FILA de la tabla y no como burbuja flotante por dos razones duras:
 *  - `.md-table-wrap` tiene `overflow-x: auto` para poder scrollear la tabla
 *    en pantallas chicas, y eso hace que `overflow-y` compute a `auto`: una
 *    burbuja posicionada se recorta contra el borde de la tabla y encima le
 *    inventa scroll vertical (medido: la burbuja terminaba 187px por debajo
 *    del contenedor).
 *  - en celular no hay mouse: un desglose que solo existe al pasar el cursor
 *    no existe para la mitad de la gente.
 *
 * Los conceptos en cero no se listan: un desglose de cuatro renglones donde
 * tres dicen Gs 0 esconde el que importa.
 */
function DesgloseCosto({ producto }) {
  const d = producto.costo_detalle || {};
  // Mismo orden que el estado de resultados de la tarjeta de Rentabilidad:
  // primero lo que costó la mercadería, después lo que costó venderla y
  // entregarla, y al final la parte de los gastos generales. Si las dos
  // vistas ordenaran distinto, el comerciante tendría que traducir.
  const costosVenta = [
    { label: 'Envío a tu cargo', valor: d.envio, ayuda: 'lo pagado al courier menos el delivery que pagó el cliente' },
    { label: 'Comisión de pago', valor: d.comision, ayuda: 'lo que se queda la pasarela' },
    { label: 'IVA', valor: d.iva, ayuda: 'de los pedidos con factura' },
    { label: 'Pedidos devueltos o perdidos', valor: d.pedidos_fallidos, ayuda: 'viaje del courier y mercadería perdida, menos lo cargado al courier' },
  ].filter(r => Number(r.valor) !== 0);

  // Los gastos del negocio llegan al producto por cuatro caminos distintos,
  // y cada uno se explica distinto: dos los eligió el usuario o su campaña
  // de Meta (van enteros, sin repartir) y dos son plata del período
  // repartida por unidades vendidas (fijos y variables, cada uno en su
  // línea — solo el fijo entra al punto de equilibrio). Juntarlos en un
  // solo renglón "Gastos operativos" escondía de dónde salía el número y
  // era lo que hacía desconfiar de la tabla. Lo único que no aparece acá es
  // la publicidad de Meta SIN campaña propia asignada — resta de la
  // Ganancia Neta de arriba, no del costo de este producto en particular
  // (ver la leyenda debajo de la tabla).
  const gastosGenerales = [
    { label: 'Gastos de este producto', valor: d.gastos_directos, ayuda: 'cargados en Finanzas y atados a este producto' },
    { label: 'Publicidad de este producto', valor: d.publicidad_directa, ayuda: 'de una campaña de Meta Ads asignada a este producto en Publicidad' },
    { label: 'Gastos fijos', valor: d.fijos, ayuda: 'la parte que le toca de alquiler, sueldos y servicios' },
    { label: 'Gastos variables', valor: d.variables, ayuda: 'la parte que le toca de comisiones y otros gastos variables sin producto asociado' },
  ].filter(r => Number(r.valor) > 0);

  return (
        <div className="md-detalle-caja">
          <div className="md-detalle-cuenta">
            <span className="md-detalle-titulo">Costos de venta</span>
            <div className="md-detalle-linea">
              <span className="md-detalle-label">Costo de productos<small>lo que pagaste por la mercadería</small></span>
              <span className="md-detalle-valor">{gs(d.mercaderia)}</span>
            </div>
            {costosVenta.map(r => (
              <div key={r.label} className="md-detalle-linea">
                <span className="md-detalle-label">{r.label}<small>{r.ayuda}</small></span>
                <span className="md-detalle-valor">{gs(r.valor)}</span>
              </div>
            ))}
            {gastosGenerales.map(r => (
              <div key={r.label} className="md-detalle-linea">
                <span className="md-detalle-label">{r.label}<small>{r.ayuda}</small></span>
                <span className="md-detalle-valor">{gs(r.valor)}</span>
              </div>
            ))}
            <div className="md-detalle-linea md-detalle-total">
              <span className="md-detalle-label">Costo total</span>
              <span className="md-detalle-valor">{gs(producto.costo)}</span>
            </div>
          </div>

          <div className="md-detalle-cuenta">
            <span className="md-detalle-titulo">Cómo se llega a la ganancia</span>
            <div className="md-detalle-linea">
              <span className="md-detalle-label">Venta<small>lo que se cobró en estos pedidos</small></span>
              <span className="md-detalle-valor">{gs(producto.venta)}</span>
            </div>
            <div className="md-detalle-linea">
              <span className="md-detalle-label">− Costo total</span>
              <span className="md-detalle-valor">{gs(producto.costo)}</span>
            </div>
            <div className="md-detalle-linea md-detalle-total">
              <span className="md-detalle-label">= Ganancia</span>
              <span className={`md-detalle-valor ${claseValor(producto.ganancia)}`}>{gs(producto.ganancia)}</span>
            </div>
          </div>
        </div>
  );
}

function DetalleCosto({ producto, columnas }) {
  return <tr className="md-detalle-fila"><td colSpan={columnas}><DesgloseCosto producto={producto} /></td></tr>;
}

function TarjetasMetricas({ filas }) {
  return <div className="md-mobile-data">{filas.map(fila => (
    <article className="md-data-card" key={fila.id}>
      <header><strong>{fila.nombre}</strong>{fila.tag && <span>{fila.tag}</span>}</header>
      <dl>{fila.metricas.map(([label, valor, clase = '']) => (
        <div key={label}><dt>{label}</dt><dd className={clase}>{valor ?? '—'}</dd></div>
      ))}</dl>
      {fila.detalle}
    </article>
  ))}</div>;
}

function formatFechaCorta(iso) {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

function pathBarraRedondeada(x, yTop, ancho, alto, radio) {
  const r = Math.max(0, Math.min(radio, ancho / 2, alto));
  const yBase = yTop + alto;
  if (alto <= 0) return '';
  if (r <= 0.5) return `M ${x} ${yBase} L ${x} ${yTop} L ${x + ancho} ${yTop} L ${x + ancho} ${yBase} Z`;
  return `M ${x} ${yBase}
          L ${x} ${yTop + r}
          Q ${x} ${yTop} ${x + r} ${yTop}
          L ${x + ancho - r} ${yTop}
          Q ${x + ancho} ${yTop} ${x + ancho} ${yTop + r}
          L ${x + ancho} ${yBase} Z`;
}

function pathLineaSuave(puntos) {
  if (puntos.length === 0) return '';
  if (puntos.length === 1) return `M ${puntos[0].x} ${puntos[0].y}`;
  return puntos.reduce((path, punto, i) => {
    if (i === 0) return `M ${punto.x} ${punto.y}`;
    const previo = puntos[i - 1];
    const medioX = (previo.x + punto.x) / 2;
    return `${path} C ${medioX} ${previo.y}, ${medioX} ${punto.y}, ${punto.x} ${punto.y}`;
  }, '');
}

function pathAreaSuave(puntos, yBase) {
  if (puntos.length === 0) return '';
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];
  return `${pathLineaSuave(puntos)} L ${ultimo.x} ${yBase} L ${primero.x} ${yBase} Z`;
}

/** Fila de ranking con barra proporcional — nunca divide por un máximo de
 * 0 (esa división es lo que rompía el ancho de las barras antes: NaN% cae
 * al ancho por defecto del navegador, que en un bloque es "ocupar todo"). */
function FilaRanking({ posicion, nombre, valor, valorLabel, max, tono }) {
  const pct = max > 0 ? Math.max(2, (valor / max) * 100) : 0;
  return (
    <div className="md-rank-fila">
      <span className="md-rank-num">{posicion}</span>
      <div className="md-rank-cuerpo">
        <div className="md-rank-linea">
          <span className="md-rank-nombre">{nombre}</span>
          <span className="md-rank-valor">{valorLabel}</span>
        </div>
        <div className="md-rank-track">
          <div className={`md-rank-barra md-rank-barra-${tono}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

function useAnchoGrafico(ref, vistaTabla, serie) {
  const [ancho, setAncho] = useState(800);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const medir = () => setAncho(Math.max(220, Math.min(800, Math.round(element.getBoundingClientRect().width))));
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, vistaTabla, serie]);
  return ancho;
}

function GraficoTendencia({ serie, className = '' }) {
  const [vistaTabla, setVistaTabla] = useState(false);
  const [hover, setHover] = useState(null);
  const wrapRef = useRef(null);

  const ANCHO = useAnchoGrafico(wrapRef, vistaTabla, serie);
  const ALTO = 168;
  const PAD_INF = 22;
  const max = Math.max(1, ...serie.map(d => Math.max(d.visitas, d.contactos)));
  const grupoAncho = ANCHO / (serie.length || 1);
  const barAncho = Math.max(1.5, (grupoAncho - 4) / 2);
  const lineasGrid = [0.25, 0.5, 0.75, 1];

  const indicesEtiquetados = useMemo(() => {
    const n = serie.length;
    if (n <= 1) return new Set([0]);
    return new Set([0, Math.floor((n - 1) / 2), n - 1]);
  }, [serie.length]);

  const sinDatos = serie.every(d => d.visitas === 0 && d.contactos === 0);

  const handleMouseMove = useCallback((e) => {
    if (!wrapRef.current || !serie.length) return;
    const clientX = e.touches && e.touches.length > 0 ? e.touches[0].clientX : e.clientX;
    const rect = wrapRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    if (x < 0 || x > rect.width) {
      setHover(null);
      return;
    }
    const idx = Math.floor((x / rect.width) * serie.length);
    const clamped = Math.max(0, Math.min(serie.length - 1, idx));
    setHover(clamped);
  }, [serie.length]);

  const handleMouseLeave = useCallback(() => {
    setHover(null);
  }, []);

  const tooltipStyle = useMemo(() => {
    if (hover === null || !serie.length) return {};
    const pct = ((hover + 0.5) / serie.length) * 100;
    const transform = pct < 18 ? 'translateX(0%)' : pct > 82 ? 'translateX(-100%)' : 'translateX(-50%)';
    return {
      left: `${pct}%`,
      transform,
    };
  }, [hover, serie.length]);

  return (
    <section className={`md-card md-chart-card ${className}`}>
      <div className="md-chart-head">
        <div>
          <h3 className="md-card-title">Visitas vs. clics a WhatsApp por día</h3>
          <div className="md-legend">
            <span className="md-legend-item"><i className="md-dot-visitas" /> Visitas</span>
            <span className="md-legend-item"><i className="md-dot-contactos" /> Clics a WhatsApp</span>
          </div>
        </div>
        <button type="button" className="md-btn-ghost" onClick={() => setVistaTabla(v => !v)}>
          {vistaTabla ? <BarChart3 size={13} /> : <Table2 size={13} />}
          {vistaTabla ? 'Gráfico' : 'Tabla'}
        </button>
      </div>

      {sinDatos ? (
        <div className="md-empty">
          <BarChart3 size={22} opacity={0.35} />
          <p>Sin visitas ni clics a WhatsApp registrados en este período.</p>
        </div>
      ) : vistaTabla ? (
        <div className="md-table-wrap">
          <table className="md-table">
            <thead><tr><th>Fecha</th><th>Visitas</th><th>Clics a WhatsApp</th><th>Valor en carrito</th></tr></thead>
            <tbody>
              {serie.map(d => (
                <tr key={d.fecha}>
                  <td>{formatFechaCorta(d.fecha)}</td>
                  <td>{d.visitas}</td>
                  <td>{d.contactos}</td>
                  <td>{gs(d.valor_carritos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          ref={wrapRef}
          className="md-chart-svg-wrap"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleMouseMove}
          onTouchMove={handleMouseMove}
          onTouchEnd={handleMouseLeave}
        >
          <svg viewBox={`0 0 ${ANCHO} ${ALTO + PAD_INF}`} preserveAspectRatio="none" className="md-chart-svg">
            {lineasGrid.map(f => (
              <line key={f} x1="0" y1={ALTO * (1 - f)} x2={ANCHO} y2={ALTO * (1 - f)} className="md-chart-grid" />
            ))}
            <line x1="0" y1={ALTO} x2={ANCHO} y2={ALTO} className="md-chart-baseline" />

            {hover !== null && (
              <rect
                x={hover * grupoAncho}
                y={0}
                width={grupoAncho}
                height={ALTO}
                fill="color-mix(in srgb, var(--color-fg) 6%, transparent)"
                rx={3}
                style={{ pointerEvents: 'none' }}
              />
            )}

            {serie.map((d, i) => {
              const xGrupo = i * grupoAncho;
              const altoV = (d.visitas / max) * (ALTO - 6);
              const altoC = (d.contactos / max) * (ALTO - 6);
              const activo = hover === i;
              return (
                <g key={d.fecha} style={{ pointerEvents: 'none' }}>
                  <path
                    d={pathBarraRedondeada(xGrupo + 1, ALTO - altoV, barAncho, altoV, 2.5)}
                    className={`md-bar md-bar-visitas ${activo ? 'activa' : ''}`}
                  />
                  <path
                    d={pathBarraRedondeada(xGrupo + barAncho + 3, ALTO - altoC, barAncho, altoC, 2.5)}
                    className={`md-bar md-bar-contactos ${activo ? 'activa' : ''}`}
                  />
                  {indicesEtiquetados.has(i) && (
                    <text x={xGrupo + grupoAncho / 2} y={ALTO + 16} className="md-chart-label" textAnchor="middle">
                      {formatFechaCorta(d.fecha)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {hover !== null && serie[hover] && (
            <div className="md-chart-tooltip" style={tooltipStyle}>
              <strong>{formatFechaCorta(serie[hover].fecha)}</strong>
              <span className="md-tt-fila"><i className="md-dot-visitas" /><span className="md-tt-nombre">Visitas</span><span className="md-tt-valor">{serie[hover].visitas}</span></span>
              <span className="md-tt-fila"><i className="md-dot-contactos" /><span className="md-tt-nombre">Clics a WhatsApp</span><span className="md-tt-valor">{serie[hover].contactos}</span></span>
              {serie[hover].valor_carritos > 0 && <small>{gs(serie[hover].valor_carritos)} en carritos</small>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Un lead existe cuando se registra el contacto en Gestión Comercial.
 * El pixel de la tienda solo conoce clics, así que esta tabla se alimenta
 * exclusivamente de los registros de WhatsApp por producto del backend. */
function useEmbudoPorProducto(ventas) {
  return useMemo(() => {
    return (ventas?.ranking_productos || [])
      .filter(p => Number(p.leads_registrados) > 0)
      .map(p => ({
        nombre: p.nombre,
        leads: p.leads_registrados,
        confirmados: p.leads_confirmados,
        compras: p.leads_entregados,
        conversion: (p.leads_entregados / p.leads_registrados) * 100,
      }))
      .sort((a, b) => b.leads - a.leads || b.compras - a.compras);
  }, [ventas]);
}

function TablaEmbudoProductos({ filas }) {
  if (filas.length === 0) {
    return (
      <p className="md-empty-hint">
        Todavía no se cargaron leads con productos en Gestión Comercial para este período.
        Los leads sin producto se ven en el embudo de WhatsApp.
      </p>
    );
  }
  return (
    <>
      <TarjetasMetricas filas={filas.map(p => ({ id: p.nombre, nombre: p.nombre, metricas: [
        ['Leads registrados', p.leads], ['Confirmados', p.confirmados], ['Entregados', p.compras], ['Lead a entrega', pct(p.conversion)],
      ] }))} />
    <div className="md-table-wrap md-desktop-data">
      <table className="md-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Leads registrados <Ayuda texto="Contactos cargados en Gestión Comercial con este producto. Un clic a WhatsApp no cuenta como lead." /></th>
            <th>Confirmados <Ayuda texto="De esos leads, cuántos confirmaron la compra." /></th>
            <th>Entregados <Ayuda texto="De esos leads, cuántos pedidos llegaron a manos del cliente." /></th>
            <th>Lead a entrega <Ayuda texto="Pedidos entregados de estos leads, dividido por los leads registrados con este producto." /></th>
          </tr>
        </thead>
        <tbody>
          {filas.map(p => (
            <tr key={p.nombre}>
              <td>{p.nombre}</td>
              <td>{p.leads}</td>
              <td>{p.confirmados}</td>
              <td>{p.compras}</td>
              <td>{pct(p.conversion)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/**
 * Contenido de un embudo — pasos lineales con ícono + valor + flecha de
 * conversión entre consecutivos. Sin tarjeta propia: los 4 embudos (Meta/
 * CAPI, WhatsApp, Formularios Web, Pago Web) viven ahora dentro de UNA sola
 * tarjeta "Embudo de Conversión" con tabs — esto es solo el contenido que
 * cambia al cambiar de tab. Mismo patrón visual que ya tenía cada embudo
 * por separado, ningún cálculo cambia.
 */
function EmbudoPasos({ pasos, nota, pieFinal }) {
  return (
    <>
      <div className="md-funnel">
        {pasos.map((paso, i) => (
          <React.Fragment key={paso.label}>
            {i > 0 && (
              <div className="md-funnel-arrow">
                {/* Un paso con valor null es un dato que no se pudo traer, no
                    un cero. Calcular un porcentaje contra eso daría "0%", que
                    se lee como "no convirtió nadie" cuando en realidad no
                    sabemos cuánta gente entró. */}
                <span className="md-funnel-pct">
                  {paso.valor == null || pasos[i - 1].valor == null
                    ? '—'
                    : `${pasos[i - 1].valor > 0 ? ((paso.valor / pasos[i - 1].valor) * 100).toFixed(1) : '0'}%`}
                </span>
                <div className="md-funnel-line" />
              </div>
            )}
            <div className={`md-funnel-step ${i === pasos.length - 1 ? 'md-funnel-step-final' : ''}`}>
              <div className={`md-funnel-icon md-icon-${paso.tono || 'visitas'}`}>{paso.icono}</div>
              <div className="md-funnel-info">
                <span className="md-funnel-val">{paso.valorLabel ?? paso.valor}</span>
                <span className="md-funnel-label">{paso.label}</span>
              </div>
            </div>
          </React.Fragment>
        ))}
      </div>
      {pieFinal && (
        <div className="md-funnel-footer">
          <span>{pieFinal}</span>
        </div>
      )}
      {nota && <p className="md-empty-hint md-funnel-nota">{nota}</p>}
    </>
  );
}

/**
 * Evolución de Ventas/Costos/Ganancia por día — mismo mecanismo de SVG que
 * GraficoTendencia (grid, baseline, hover, tooltip), pero con líneas en vez
 * de barras porque son 3 series continuas, no 2 conteos discretos. Los
 * valores (monto/costo/ganancia) vienen tal cual de `ventas.tendencias`
 * (pedidosAnalyticsService.getTimelineTendencias) — ganancia puede ser
 * negativa en un día con pérdida, por eso la escala usa un mínimo real en
 * vez de asumir que todo arranca en cero.
 */
function GraficoEvolucionFinanciera({ serie, className = '' }) {
  const [vistaTabla, setVistaTabla] = useState(false);
  const [hover, setHover] = useState(null);
  const wrapRef = useRef(null);

  const ANCHO = useAnchoGrafico(wrapRef, vistaTabla, serie);
  const ALTO = 168;
  const PAD_INF = 22;
  const lineasGrid = [0.25, 0.5, 0.75, 1];
  const CAMPOS = [
    { campo: 'monto', clase: 'ventas', label: 'Ventas' },
    { campo: 'costo', clase: 'costos', label: 'Costos' },
    { campo: 'ganancia', clase: 'ganancia', label: 'Ganancia' },
  ];

  // Number(x) || 0 en vez de leer el campo crudo: alcanza UN valor undefined
  // (ej. un backend que todavía no devuelve costo/ganancia por día) para que
  // max/min queden en NaN, y con la escala en NaN las tres polilíneas se
  // dibujan sin coordenadas válidas y el gráfico aparece vacío sin ningún
  // error visible. Mismo criterio que gs() más arriba.
  const valorDe = (d, campo) => Number(d?.[campo]) || 0;
  const valores = serie.flatMap(d => [valorDe(d, 'monto'), valorDe(d, 'costo'), valorDe(d, 'ganancia')]);
  const max = Math.max(1, 0, ...valores);
  const min = Math.min(0, ...valores);
  const rango = Math.max(1, max - min);
  const grupoAncho = ANCHO / (serie.length || 1);

  const indicesEtiquetados = useMemo(() => {
    const n = serie.length;
    if (n <= 1) return new Set([0]);
    return new Set([0, Math.floor((n - 1) / 2), n - 1]);
  }, [serie.length]);

  const sinDatos = serie.every(d => valorDe(d, 'monto') === 0 && valorDe(d, 'costo') === 0 && valorDe(d, 'ganancia') === 0);
  const hayPerdida = serie.some(d => valorDe(d, 'ganancia') < 0);

  const yFor = useCallback((v) => ALTO - ((v - min) / rango) * ALTO, [min, rango]);
  const xFor = useCallback((i) => i * grupoAncho + grupoAncho / 2, [grupoAncho]);

  const handleMouseMove = useCallback((e) => {
    if (!wrapRef.current || !serie.length) return;
    const clientX = e.touches && e.touches.length > 0 ? e.touches[0].clientX : e.clientX;
    const rect = wrapRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    if (x < 0 || x > rect.width) {
      setHover(null);
      return;
    }
    const idx = Math.floor((x / rect.width) * serie.length);
    setHover(Math.max(0, Math.min(serie.length - 1, idx)));
  }, [serie.length]);

  const handleMouseLeave = useCallback(() => setHover(null), []);

  const tooltipStyle = useMemo(() => {
    if (hover === null || !serie.length) return {};
    const pct = ((hover + 0.5) / serie.length) * 100;
    const transform = pct < 18 ? 'translateX(0%)' : pct > 82 ? 'translateX(-100%)' : 'translateX(-50%)';
    return { left: `${pct}%`, transform };
  }, [hover, serie.length]);

  return (
    <section className={`md-card md-chart-card ${className}`} data-mobile-section="resumen ventas">
      <div className="md-chart-head">
        <div>
          <h3 className="md-card-title">Evolución de Ventas</h3>
          <div className="md-legend">
            {CAMPOS.map(c => (
              <span key={c.campo} className="md-legend-item"><i className={`md-dot-${c.clase}`} /> {c.label}</span>
            ))}
          </div>
        </div>
        <button type="button" className="md-btn-ghost" onClick={() => setVistaTabla(v => !v)}>
          {vistaTabla ? <BarChart3 size={13} /> : <Table2 size={13} />}
          {vistaTabla ? 'Gráfico' : 'Tabla'}
        </button>
      </div>

      {sinDatos ? (
        <div className="md-empty">
          <BarChart3 size={22} opacity={0.35} />
          <p>Sin ventas registradas en este período.</p>
        </div>
      ) : vistaTabla ? (
        <div className="md-table-wrap">
          <table className="md-table">
            <thead><tr><th>Fecha</th><th>Ventas</th><th>Costos</th><th>Ganancia</th></tr></thead>
            <tbody>
              {serie.map(d => (
                <tr key={d.fecha}>
                  <td>{formatFechaCorta(d.fecha)}</td>
                  <td>{gs(d.monto)}</td>
                  <td>{gs(d.costo)}</td>
                  <td className={claseValor(d.ganancia)}>{gs(d.ganancia)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          ref={wrapRef}
          className="md-chart-svg-wrap"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleMouseMove}
          onTouchMove={handleMouseMove}
          onTouchEnd={handleMouseLeave}
        >
          <svg viewBox={`0 0 ${ANCHO} ${ALTO + PAD_INF}`} preserveAspectRatio="none" className="md-chart-svg">
            <defs>
              <linearGradient id="md-area-ventas" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--md-visitas)" stopOpacity="0.2" />
                <stop offset="72%" stopColor="var(--md-visitas)" stopOpacity="0.03" />
                <stop offset="100%" stopColor="var(--md-visitas)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="md-area-ganancia" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--md-positivo)" stopOpacity="0.18" />
                <stop offset="72%" stopColor="var(--md-positivo)" stopOpacity="0.03" />
                <stop offset="100%" stopColor="var(--md-positivo)" stopOpacity="0" />
              </linearGradient>
              {/* La pérdida se pinta al revés que la ganancia: más fuerte
                  abajo, porque crece hacia abajo. Con el mismo degradado
                  dorado para los dos lados, un día de pérdida se veía igual
                  que uno de poca ganancia. */}
              <linearGradient id="md-area-perdida" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--md-negativo)" stopOpacity="0" />
                <stop offset="28%" stopColor="var(--md-negativo)" stopOpacity="0.06" />
                <stop offset="100%" stopColor="var(--md-negativo)" stopOpacity="0.22" />
              </linearGradient>
              {/* Cortan el dibujo en dos: lo que está por encima del cero y
                  lo que está por debajo. Así la MISMA curva se pinta dorada
                  arriba y roja abajo, sin tener que calcular dónde cruza. */}
              <clipPath id="md-clip-ganancia">
                <rect x="0" y="0" width={ANCHO} height={Math.max(0, yFor(0))} />
              </clipPath>
              <clipPath id="md-clip-perdida">
                <rect x="0" y={yFor(0)} width={ANCHO} height={Math.max(0, ALTO - yFor(0))} />
              </clipPath>
              <filter id="md-line-glow" x="-8%" y="-18%" width="116%" height="136%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect x="0" y="0" width={ANCHO} height={ALTO} rx="10" className="md-chart-plot-bg" />

            {lineasGrid.map(f => (
              <line key={f} x1="0" y1={ALTO * (1 - f)} x2={ANCHO} y2={ALTO * (1 - f)} className="md-chart-grid" />
            ))}
            {/* Con valores negativos, la línea del cero deja de ser
                decorativa: es la referencia que separa ganar de perder. Se
                marca y se rotula solo en ese caso, para no ensuciar el
                gráfico cuando todo está en positivo. */}
            <line
              x1="0"
              y1={yFor(0)}
              x2={ANCHO}
              y2={yFor(0)}
              className={hayPerdida ? 'md-chart-cero' : 'md-chart-baseline'}
            />
            {hayPerdida && (
              <text x="4" y={yFor(0) - 4} className="md-chart-label md-chart-cero-label">0</text>
            )}

            {hover !== null && (
              <line x1={xFor(hover)} y1={0} x2={xFor(hover)} y2={ALTO} className="md-chart-grid" style={{ pointerEvents: 'none' }} />
            )}

            {CAMPOS.filter(c => c.campo !== 'costo').map(c => {
              const puntos = serie.map((d, i) => ({ x: xFor(i), y: yFor(valorDe(d, c.campo)) }));
              const d = pathAreaSuave(puntos, yFor(0));
              // La ganancia se dibuja dos veces con el mismo trazo: la parte
              // de arriba del cero en dorado y la de abajo en rojo. Cada una
              // recortada a su mitad, así el cruce se resuelve solo.
              if (c.campo === 'ganancia') {
                return (
                  <g key="area-ganancia">
                    <path d={d} className="md-area md-area-ganancia" clipPath="url(#md-clip-ganancia)" />
                    <path d={d} className="md-area md-area-perdida" clipPath="url(#md-clip-perdida)" />
                  </g>
                );
              }
              return (
                <path
                  key={`area-${c.campo}`}
                  d={d}
                  className={`md-area md-area-${c.clase}`}
                />
              );
            })}

            {CAMPOS.map(c => {
              const puntos = serie.map((d, i) => ({ x: xFor(i), y: yFor(valorDe(d, c.campo)) }));
              const d = pathLineaSuave(puntos);
              // Mismo criterio para el trazo: el tramo bajo cero va en rojo,
              // para que la caída se lea como pérdida y no como "ganó menos".
              if (c.campo === 'ganancia') {
                return (
                  <g key="linea-ganancia">
                    <path fill="none" d={d} className="md-line md-line-ganancia" clipPath="url(#md-clip-ganancia)" />
                    <path fill="none" d={d} className="md-line md-line-perdida" clipPath="url(#md-clip-perdida)" />
                  </g>
                );
              }
              return (
                <path
                  key={c.campo}
                  fill="none"
                  d={d}
                  className={`md-line md-line-${c.clase}`}
                />
              );
            })}

            {hover !== null && serie[hover] && CAMPOS.map(c => (
              <circle key={c.campo} cx={xFor(hover)} cy={yFor(valorDe(serie[hover], c.campo))} r={3.5} className={`md-line-punto md-line-punto-${c.clase}`} />
            ))}

            {serie.map((d, i) => indicesEtiquetados.has(i) && (
              <text key={d.fecha} x={xFor(i)} y={ALTO + 16} className="md-chart-label" textAnchor="middle">
                {formatFechaCorta(d.fecha)}
              </text>
            ))}
          </svg>
          {/* Se recorre CAMPOS en vez de escribir las tres filas a mano: así el
              color, el nombre y el orden del tooltip son SIEMPRE los mismos que
              los de la leyenda y los de las líneas. Escritas a mano, alcanzaba
              con cambiar un color en la leyenda para que el tooltip mintiera. */}
          {hover !== null && serie[hover] && (
            <div className="md-chart-tooltip" style={tooltipStyle}>
              <strong>{formatFechaCorta(serie[hover].fecha)}</strong>
              {CAMPOS.map(c => {
                const valor = valorDe(serie[hover], c.campo);
                return (
                  <span key={c.campo} className="md-tt-fila">
                    <i className={`md-dot-${c.clase}`} />
                    <span className="md-tt-nombre">{c.label}</span>
                    <span className={`md-tt-valor ${c.campo === 'ganancia' ? claseValor(valor) : (valor < 0 ? 'md-valor-negativo' : '')}`}>{gs(valor)}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Comparación compacta entre canales de origen de pedido — reusa las mismas
 * cifras ya calculadas para cada embudo, solo las tabula lado a lado. Los
 * `?? '—'` no son decorativos: si el backend todavía no expone un campo
 * (ej. una versión anterior sin `entregados`/`efectividad` por canal), la
 * celda dice "—" en vez de quedar en blanco y parecer un cero real. */
function TablaRendimientoCanal({ filas }) {
  if (filas.length === 0) {
    return <p className="md-empty-hint">Todavía no hay pedidos en este período por ningún canal.</p>;
  }
  return (
    <>
      <TarjetasMetricas filas={filas.map(f => ({ id: f.canal, nombre: f.canal, metricas: [
        [METRIC_TERMS.ventasNetas, gs(f.ventas)], ['Costos totales', gs(f.costos_totales)],
        [METRIC_TERMS.utilidadNeta, gs(f.utilidad_neta), claseValor(f.utilidad_neta)],
        [METRIC_TERMS.margen, pct(f.margen_neto)], [METRIC_TERMS.roiCanal, pct(f.roi_canal)],
      ] }))} />
    <div className="md-table-wrap md-desktop-data">
      <table className="md-table">
        <thead>
          <tr>
            <th>Canal</th>
            <th>{METRIC_TERMS.ventasNetas} <Ayuda texto="Venta neta de productos entregados por este canal, sin contar delivery/flete." /></th>
            <th>Costos totales <Ayuda texto="Mercadería, publicidad, comisiones, logística, IVA, pedidos devueltos o perdidos y gastos operativos atribuibles a este canal." /></th>
            <th>{METRIC_TERMS.utilidadNeta} <Ayuda texto="Ventas menos todos los costos atribuibles del canal." /></th>
            <th>{METRIC_TERMS.margen} <Ayuda texto="De cada Gs 100 vendidos por este canal, cuántos quedan como utilidad." /></th>
            <th>{METRIC_TERMS.roiCanal} <Ayuda texto="Fórmula: utilidad neta / costos totales x 100. Puede superar 100%; si querés porcentaje sobre ventas, mirá Margen." /></th>
          </tr>
        </thead>
        <tbody>
          {filas.map(f => (
            <tr key={f.canal}>
              <td>{f.canal}</td>
              <td>{gs(f.ventas)}</td>
              <td>{gs(f.costos_totales)}</td>
              <td className={claseValor(f.utilidad_neta)}>{gs(f.utilidad_neta)}</td>
              <td className={claseValor(f.margen_neto)}>{pct(f.margen_neto)}</td>
              <td className={f.roi_canal == null ? 'md-valor-neutro' : claseValor(f.roi_canal)}>{pct(f.roi_canal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/**
 * Ranking de landings: qué página vende más, con su tráfico al lado para que
 * se pueda ver POR QUÉ (una landing puede facturar poco porque no le llega
 * gente, o porque le llega y no convierte — son dos problemas distintos).
 *
 * Esta tabla compara páginas entre sí dentro del período y el filtro de
 * producto elegidos por el dashboard.
 */
function TablaRankingLandings({ ranking }) {
  const filas = ranking?.top || [];
  if (filas.length === 0) {
    return (
      <p className="md-empty-hint">
        Todavía no hay actividad en tus landings en este período. Los pedidos cargados a mano
        o que entraron por WhatsApp no aparecen acá, porque no vienen de ninguna página.
      </p>
    );
  }
  const t = ranking.totales;
  return (
    <div className="md-table-wrap">
      <table className="md-table">
        <thead>
          <tr>
            <th>Landing</th>
            <th>Visitas <Ayuda texto="Cuánta gente entró a esa página en el período." /></th>
            <th>Pedidos <Ayuda texto="Cuántos pedidos salieron de esa página, sin importar cómo terminaron." /></th>
            <th>Entregados <Ayuda texto="De esos pedidos, cuántos llegaron a manos del cliente. Es lo único que factura." /></th>
            <th>Facturación <Ayuda texto="La plata que entró por esa página: la suma de sus pedidos entregados, sin contar el delivery." /></th>
            <th>Ganancia <Ayuda texto="Lo que dejó esa página: su facturación menos la mercadería, la comisión y el IVA. No le descuenta los costos fijos del negocio (alquiler, sueldos, publicidad) porque esos no son de una landing en particular, ni el delivery porque lo paga el cliente." /></th>
            <th>{METRIC_TERMS.conversion} <Ayuda texto="De cada 100 personas que entraron a esa página, cuántas terminaron comprando y recibiendo el pedido." /></th>
          </tr>
        </thead>
        <tbody>
          {filas.map(l => (
            <tr key={l.landing_id}>
              <td>{l.nombre}</td>
              <td>{l.visitas}</td>
              <td>{l.pedidos}</td>
              <td>{l.entregados}</td>
              <td>{gs(l.facturacion)}</td>
              <td className={claseValor(l.ganancia)}>{gs(l.ganancia)}</td>
              {/* Sin visitas registradas no hay 0% de conversión: no hay con
                  qué calcularla. Un guion dice eso; un 0% mentiría. */}
              <td>{l.visitas > 0 ? `${l.conversion}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="md-table-total">
            <td>
              Total
              {ranking.total_landings > filas.length && (
                <span className="md-table-total-nota"> · {ranking.total_landings} landings con actividad</span>
              )}
            </td>
            <td>{t.visitas}</td>
            <td>{t.pedidos}</td>
            <td>{t.entregados}</td>
            <td>{gs(t.facturacion)}</td>
            <td className={claseValor(t.ganancia)}>{gs(t.ganancia)}</td>
            <td>{t.visitas > 0 ? `${t.conversion}%` : '—'}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/**
 * Más Vendidos: Producto / Unidades / Venta / Costo / Ganancia / Pérdida /
 * Rentabilidad — la pregunta que se hace el comerciante, en ese orden.
 *
 * El prorrateo de los costos comunes ya viene absorbido dentro de `costo`
 * desde el backend: acá no aparece ni como columna ni como concepto, porque
 * es mecanismo de cálculo, no información de negocio.
 *
 * `perdida` es informativa: la mercadería perdida ya está adentro del Costo
 * (renglón "Pedidos devueltos o perdidos" del desglose), así que no se
 * vuelve a restar acá.
 */
/** Margen bruto con red: si el backend todavía no lo manda, se reconstruye
 * con el desglose de costo en vez de mostrar "Gs NaN". Mismo criterio que
 * los `??` del ranking de productos. */
const margenBruto = (p) => Number(
  p.margen_bruto ?? ((Number(p.venta) || 0) - (Number(p.costo_detalle?.mercaderia) || 0)),
) || 0;
const pctMargenBruto = (p) => {
  if (p.pct_margen_bruto != null) return p.pct_margen_bruto;
  const venta = Number(p.venta) || 0;
  return venta > 0 ? Number(((margenBruto(p) / venta) * 100).toFixed(1)) : 0;
};

function TablaMasVendidos({ filas }) {
  // Qué producto tiene el desglose abierto. Uno solo a la vez: la tabla es
  // para comparar productos, no para leer cuatro detalles apilados.
  const [abierto, setAbierto] = useState(null);
  const COLUMNAS = 8;

  if (filas.length === 0) {
    return <p className="md-empty-hint">Todavía no hay pedidos entregados en este período — en cuanto confirmes uno, aparece acá.</p>;
  }
  return (
    <>
      <TarjetasMetricas filas={filas.map(p => ({ id: p.producto_id || p.nombre, nombre: p.nombre,
        tag: `${p.alerta === 'sin_margen' ? 'Sin margen · ' : ''}${p.unidades ?? '—'} unidades`,
        metricas: [['Venta', gs(p.venta)], [METRIC_TERMS.margenBruto, <>{gs(margenBruto(p))} <small className="md-valor-pct">{pctMargenBruto(p)}%</small></>],
          ['Costo', gs(p.costo)], [METRIC_TERMS.ganancia, gs(p.ganancia), claseValor(p.ganancia)],
          ['Pérdida', gs(p.perdida), Number(p.perdida) > 0 ? 'md-valor-negativo' : ''], [METRIC_TERMS.rentabilidad, pct(p.rentabilidad)]],
        detalle: <details className="md-mobile-cost-detail"><summary>Ver desglose de costos <ChevronDown size={16} /></summary><DesgloseCosto producto={p} /></details>,
      }))} />
    <div className="md-table-wrap md-desktop-data">
      <table className="md-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Unidades Vendidas<Ayuda texto="Cuántas unidades de este producto entregaste al cliente." /></th>
            <th>Venta <Ayuda texto="El precio del producto en los pedidos entregados. El delivery no está acá: lo paga el cliente aparte." /></th>
            <th>{METRIC_TERMS.margenBruto} <Ayuda texto="La Venta menos lo que te costó la mercadería, sin contar nada más. Te dice si el producto está bien pescado: si acá ya estás en cero, ningún gasto que recortes lo va a salvar." /></th>
            <th>Costo <Ayuda texto="Todo lo que te costó este producto. Tocá el número para abrir el desglose renglón por renglón." /></th>
            <th>{METRIC_TERMS.ganancia} <Ayuda texto="La Venta menos el Costo. Es la plata que te dejó este producto." /></th>
            <th>Pérdida <Ayuda texto="Mercadería que se perdió o volvió rota, contada a lo que te costó. Lo que se devolvió en buen estado no cuenta porque vuelve al stock. Ya está incluida en el Costo de la fila, junto con el viaje del courier de esos pedidos." /></th>
            <th>{METRIC_TERMS.rentabilidad} <Ayuda texto={METRIC_HELP.rentabilidad} /></th>
          </tr>
        </thead>
        <tbody>
          {filas.map(p => {
            const clave = p.producto_id || p.nombre;
            const estaAbierto = abierto === clave;
            return (
            <React.Fragment key={clave}>
            <tr className={estaAbierto ? 'md-fila-abierta' : ''}>
              <td>
                {p.nombre}
                {/* La alerta va pegada al nombre, no en una columna aparte:
                    un producto que se vende sin margen bruto hay que verlo
                    de una, no encontrarlo comparando dos celdas. */}
                {p.alerta === 'sin_margen' && (
                  <span className="md-badge-alerta">
                    sin margen
                    <Ayuda texto="Lo estás vendiendo a lo que te cuesta, o menos. No es un problema de gastos: es el precio de venta o el costo cargado del producto." />
                  </span>
                )}
              </td>
              <td>{p.unidades ?? '—'}</td>
              <td>{gs(p.venta)}</td>
              <td className={claseValor(margenBruto(p))}>
                {gs(margenBruto(p))} <small className="md-valor-pct">{pctMargenBruto(p)}%</small>
              </td>
              <td>
                <button
                  type="button"
                  className="md-btn-desglose"
                  aria-expanded={estaAbierto}
                  onClick={() => setAbierto(estaAbierto ? null : clave)}
                >
                  {gs(p.costo)}
                  <ChevronDown size={12} className={estaAbierto ? 'md-chevron-abierto' : ''} aria-hidden="true" />
                </button>
              </td>
              <td className={claseValor(p.ganancia)}>{gs(p.ganancia)}</td>
              {/* La pérdida solo grita cuando hay algo que mirar: en la
                  mayoría de las filas es cero y no debe robar atención. */}
              <td className={p.perdida > 0 ? 'md-valor-negativo' : 'md-valor-neutro'}>{gs(p.perdida)}</td>
              <td className={claseValor(p.rentabilidad)}>{p.rentabilidad}%</td>
            </tr>
            {estaAbierto && <DetalleCosto producto={p} columnas={COLUMNAS} />}
            </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** Courier/Pedidos Asignados/Pedidos Entregados/Efectividad — directo de
 * `ventas.couriers` (ya lo calculaba el backend, esta tabla es puro wire-up). */
function TablaCouriers({ filas }) {
  if (filas.length === 0) {
    return <p className="md-empty-hint">Todavía no hay pedidos asignados a un courier en este período.</p>;
  }
  return (
    <>
      <TarjetasMetricas filas={filas.map(c => ({ id: c.courier_id ?? 'sin-asignar', nombre: c.nombre, tag: `${c.tasa_entrega}% efectividad`, metricas: [
        ['Pedidos', c.total_asignados], ['Entregados', c.entregados], ['Cobró', gs(c.monto_recaudado)], ['Fletes', gs(c.costo_fletes)],
        ['Rendición', gs(Math.abs(c.saldo_rendicion ?? 0)), c.saldo_rendicion < 0 ? 'md-valor-negativo' : ''],
        ['Saldo', c.saldo_rendicion > 0 ? 'Te transfiere' : c.saldo_rendicion < 0 ? 'Le pagás' : 'Sin saldo'],
      ] }))} />
    <div className="md-table-wrap md-desktop-data">
      <table className="md-table">
        <thead>
          <tr>
            <th>Courier</th>
            <th>Pedidos <Ayuda texto="Pedidos del período de este courier. La fila Sin asignar reúne los que todavía no tienen repartidor." /></th>
            <th>Pedidos Entregados <Ayuda texto="De esos, cuántos entregó efectivamente." /></th>
            <th>Efectividad <Ayuda texto="De cada 100 pedidos que le diste, cuántos entregó. Cuanto más bajo, más problemas de reparto." /></th>
            <th>Cobró <Ayuda texto="La plata total de los pedidos que entregó, incluido el delivery que le cobró al cliente." /></th>
            <th>Fletes <Ayuda texto="Lo que le corresponde cobrar a él por los viajes de este período." /></th>
            <th>Rendición <Ayuda texto="Lo que queda entre ustedes dos: si es positivo, él te tiene que transferir esa plata; si es negativo, vos le tenés que pagar. Solo cuenta como suya la plata que quedó en su mano (efectivo contra entrega); si el cliente pagó por POS o transferencia, ese dinero ya entró a tu cuenta." /></th>
          </tr>
        </thead>
        <tbody>
          {filas.map(c => (
            <tr key={c.courier_id ?? 'sin-asignar'}>
              <td>{c.nombre}</td>
              <td>{c.total_asignados}</td>
              <td>{c.entregados}</td>
              <td>{c.tasa_entrega}%</td>
              <td>{gs(c.monto_recaudado)}</td>
              <td>{gs(c.costo_fletes)}</td>
              {/* El saldo se lee solo: el signo no alcanza, hay que decir
                  quién le paga a quién o cada rendición arranca con una
                  discusión sobre qué significa el número. */}
              <td className={c.saldo_rendicion < 0 ? 'md-valor-negativo' : ''}>
                {gs(Math.abs(c.saldo_rendicion ?? 0))}
                <small className="md-rendicion-quien">
                  {(c.saldo_rendicion ?? 0) > 0 ? 'te transfiere' : (c.saldo_rendicion ?? 0) < 0 ? 'le pagás' : 'sin saldo'}
                </small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** No hay un embudo "Meta / CAPI" separado a propósito: el Pixel y la CAPI
 * se configuran PARA la landing, así que sus eventos (visitas, carrito,
 * checkout) son las primeras etapas del embudo de Formularios Web, no un
 * canal aparte. Tenerlo como tab propio duplicaba las mismas visitas en dos
 * lugares y hacía parecer que eran dos fuentes de tráfico distintas. */
/**
 * Selector de producto con búsqueda. Reemplaza al <select> nativo: con
 * cuatro productos era usable, pero con el catálogo real (puede pasar de
 * 100) el desplegable nativo se vuelve una lista infinita sin forma de
 * filtrar. Acá el panel tiene alto fijo con scroll propio y un buscador
 * arriba — nunca tapa la pantalla entera.
 */
function SelectorProducto({ productos, value, onChange, disabled }) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!abierto) return;
    const cerrarSiAfuera = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setAbierto(false);
    };
    const cerrarConEscape = (e) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', cerrarSiAfuera);
    document.addEventListener('keydown', cerrarConEscape);
    return () => {
      document.removeEventListener('mousedown', cerrarSiAfuera);
      document.removeEventListener('keydown', cerrarConEscape);
    };
  }, [abierto]);

  useEffect(() => {
    if (abierto) {
      setBusqueda('');
      // Esperar el render del panel antes de enfocar, si no el foco no agarra.
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [abierto]);

  const normalizar = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const filtrados = useMemo(() => {
    const q = normalizar(busqueda);
    if (!q) return productos;
    return productos.filter(p => normalizar(p.nombre).includes(q));
  }, [productos, busqueda]);

  const seleccionado = value === 'TODOS' ? null : productos.find(p => String(p.producto_id) === String(value));
  const etiqueta = seleccionado ? seleccionado.nombre : 'Todos los productos';

  const elegir = (id) => {
    onChange(id);
    setAbierto(false);
  };

  return (
    <div className="md-combo" ref={wrapRef}>
      <button
        type="button"
        className="md-select md-combo-btn"
        onClick={() => setAbierto(o => !o)}
        disabled={disabled}
        aria-expanded={abierto}
      >
        <span className="md-combo-btn-texto">{etiqueta}</span>
        <ChevronDown size={14} className={abierto ? 'md-chevron-abierto' : ''} aria-hidden="true" />
      </button>
      {abierto && (
        <div className="md-combo-panel">
          <input
            ref={inputRef}
            type="text"
            className="md-combo-buscar"
            placeholder="Buscar producto…"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
          />
          <div className="md-combo-lista">
            <button
              type="button"
              className={`md-combo-opcion ${value === 'TODOS' ? 'activa' : ''}`}
              onClick={() => elegir('TODOS')}
            >
              <span className="md-combo-opcion-main">Todos los productos</span>
            </button>
            {filtrados.map(p => (
              <button
                key={p.producto_id}
                type="button"
                className={`md-combo-opcion ${String(value) === String(p.producto_id) ? 'activa' : ''}`}
                onClick={() => elegir(p.producto_id)}
              >
                <span className="md-combo-opcion-main">{p.nombre}</span>
              </button>
            ))}
            {filtrados.length === 0 && (
              <p className="md-combo-vacio">Sin coincidencias.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const EMBUDOS_TABS = [
  { id: 'formularios', label: 'Formularios Web' },
  { id: 'lead_organico', label: 'Lead Orgánico' },
  { id: 'lead_campana', label: 'Lead Campaña WhatsApp' },
  // Ocultas por ahora (pedido de Martín, 2026-11-23). Los cálculos de
  // embudosPorTab siguen intactos: para volver a mostrarlas, descomentar.
  // { id: 'lead_sin_atribuir', label: 'Lead sin atribuir' },
  // { id: 'pago', label: 'Pago Web' },
];

/** Recuerda si un bloque del dashboard está minimizado — en sessionStorage,
 * nunca en la URL (ver [[gesicomm_no_url_state]]): es una preferencia de
 * cómo estás mirando la pantalla ahora, no un dato de negocio que otra
 * pestaña o el backend necesiten conocer. */
function useColapsable(id, defaultOpen = true) {
  const key = `md-bloque-colapso:${id}`;
  const [abierto, setAbierto] = useState(() => {
    try {
      const guardado = sessionStorage.getItem(key);
      return guardado === null ? defaultOpen : guardado === '1';
    } catch {
      return defaultOpen;
    }
  });
  useEffect(() => {
    try { sessionStorage.setItem(key, abierto ? '1' : '0'); } catch { /* sin storage disponible */ }
  }, [abierto, key]);
  return [abierto, setAbierto];
}

/** Tarjeta de bloque minimizable/maximizable — mismo `.md-card` de siempre,
 * con un botón de colapso en la cabecera. `id` identifica al bloque para
 * recordar su estado (ver useColapsable); tiene que ser estable y único
 * por bloque dentro del dashboard. */
function Bloque({ id, titulo, className = '', children, defaultOpen = true, mobileSection }) {
  const [abierto, setAbierto] = useColapsable(id, defaultOpen);
  return (
    <section className={`md-card ${className}`.trim()} data-mobile-section={mobileSection}>
      <div className="md-bloque-head">
        <h3 className="md-card-title">{titulo}</h3>
        <button
          type="button"
          className="md-bloque-toggle"
          aria-expanded={abierto}
          aria-label={`${abierto ? 'Minimizar' : 'Maximizar'} ${typeof titulo === 'string' ? titulo : id}`}
          onClick={() => setAbierto(o => !o)}
        >
          <ChevronDown size={16} className={abierto ? 'md-chevron-abierto' : ''} aria-hidden="true" />
        </button>
      </div>
      {abierto && <div className="md-bloque-body">{children}</div>}
    </section>
  );
}

/** Snapshot del flujo operativo de pedidos: cuántos están HOY en cada paso
 * (Pendiente -> Confirmado -> Preparado -> Despachado -> Entregado), no
 * cuántos pasaron por cada paso alguna vez — por eso usa `funnel.por_estado_actual`
 * (estado crudo de Envio) y no los contadores acumulados del embudo. Mismos
 * nombres y colores que el Kanban de Delivery (STATUS de lib/courier), para
 * que el mismo estado se vea igual en los dos lugares. */
const FLUJO_PEDIDOS_PASOS = [
  { estado: 'Pendiente', icono: <Clock size={18} /> },
  { estado: 'Confirmado', icono: <CheckCircle2 size={18} /> },
  { estado: 'Preparado', icono: <Package size={18} /> },
  { estado: 'Despachado', icono: <Truck size={18} /> },
  { estado: 'Entregado', icono: <PackageCheck size={18} /> },
];
// Cancelado y Devuelto son plata que se cayó del flujo — se muestran
// siempre, aunque estén en cero, porque es justo lo que el comerciante
// quiere monitorear de un vistazo. Reprogramado y Perdido son más raros:
// solo ocupan espacio cuando efectivamente hay alguno.
const FLUJO_PEDIDOS_SIEMPRE = ['Cancelado', 'Devuelto'];
const FLUJO_PEDIDOS_SI_HAY = ['Reprogramado', 'Perdido'];

function FlujoPedidos({ porEstado }) {
  const conteo = (clave) => Number(porEstado?.[clave] || 0);
  // "EnSeguimiento" (alguien ya le escribió pero todavía no confirmó) es el
  // mismo pedido sin confirmar, solo en otra etapa de contacto — separarlo
  // rompería el flujo de 5 pasos que el comerciante espera ver acá.
  const pasos = FLUJO_PEDIDOS_PASOS.map(p => ({
    ...p,
    valor: p.estado === 'Pendiente' ? conteo('Pendiente') + conteo('EnSeguimiento') : conteo(p.estado),
  }));
  const totalFlujo = pasos.reduce((acc, p) => acc + p.valor, 0);
  const excepciones = [
    ...FLUJO_PEDIDOS_SIEMPRE.map(estado => ({ estado, valor: conteo(estado) })),
    ...FLUJO_PEDIDOS_SI_HAY.map(estado => ({ estado, valor: conteo(estado) })).filter(e => e.valor > 0),
  ];

  if (totalFlujo === 0 && excepciones.every(e => e.valor === 0)) {
    return <p className="md-empty-hint">Todavía no hay pedidos en este período.</p>;
  }

  return (
    <>
      <div className="md-flujo-pedidos">
        {pasos.map((p, i) => (
          <React.Fragment key={p.estado}>
            {i > 0 && <div className="md-flujo-conector" />}
            <div className="md-flujo-paso">
              <div
                className="md-flujo-icono"
                style={{ color: ESTADO_PEDIDO[p.estado]?.chipText, background: ESTADO_PEDIDO[p.estado]?.chipBg }}
              >
                {p.icono}
              </div>
              <div className="md-flujo-info">
                <span className="md-flujo-val">{p.valor}</span>
                <span className="md-flujo-label">{ESTADO_PEDIDO[p.estado]?.label || p.estado}</span>
              </div>
            </div>
          </React.Fragment>
        ))}
      </div>
      {excepciones.length > 0 && (
        <div className="md-flujo-excepciones">
          {excepciones.map(e => (
            <span
              key={e.estado}
              className="md-flujo-chip"
              style={{ color: ESTADO_PEDIDO[e.estado]?.chipText, background: ESTADO_PEDIDO[e.estado]?.chipBg }}
            >
              {ESTADO_PEDIDO[e.estado]?.label || e.estado}: <strong>{e.valor}</strong>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

export default function MiDashboard() {
  const [preferencia, setPreferencia, preferenciaLista] = usePreferenciaDashboard('general', () => ({
    periodo: 'este_mes', mes: new Date().getMonth() + 1, anio: new Date().getFullYear(), producto_id: 'TODOS',
  }));
  const { periodo, mes, anio, fecha_desde: fechaDesde = '', fecha_hasta: fechaHasta = '' } = preferencia;
  const fechasValidas = rangoPersonalizadoValido(fechaDesde, fechaHasta);
  const productoId = preferencia.producto_id ?? 'TODOS';
  const setPeriodo = periodo => setPreferencia(p => ({
    ...p, periodo,
    ...(periodo === 'personalizado' ? {
      fecha_desde: p.fecha_desde || `${p.anio}-01-01`,
      fecha_hasta: p.fecha_hasta || `${p.anio}-12-31`,
    } : {}),
  }));
  const setMes = mes => setPreferencia(p => ({ ...p, mes }));
  const setAnio = anio => setPreferencia(p => ({ ...p, anio }));
  const setProductoId = producto_id => setPreferencia(p => ({ ...p, producto_id }));
  const [vistaMovil, setVistaMovil] = useState('resumen');
  const [filtrosMoviles, setFiltrosMoviles] = useState(false);
  const contenidoMovilRef = useRef(null);
  function seleccionarVistaMovil(vista) {
    setVistaMovil(vista);
    requestAnimationFrame(() => contenidoMovilRef.current?.scrollIntoView({ block: 'start' }));
  }
  const [embudoTab, setEmbudoTab] = useState('formularios');
  const [verTodosProductos, setVerTodosProductos] = useState(false);
  const [verTodosCouriers, setVerTodosCouriers] = useState(false);
  const [ventas, setVentas] = useState(null);
  const [pixel, setPixel] = useState(null);
  // "No se pudo traer el tráfico" ≠ "hubo 0 visitas". Sin esta distinción, un
  // error de la consulta del pixel se dibujaba como un embudo de 0 visitas →
  // 4 formularios: una lectura imposible que parece un bug de negocio.
  const [pixelFallo, setPixelFallo] = useState(false);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    if (periodo === 'personalizado' && !fechasValidas) { setLoading(false); return; }
    setLoading(true);
    const filtros = {
      periodo,
      mes: periodo === 'personalizado_mes' ? mes : undefined,
      anio,
      fecha_desde: periodo === 'personalizado' ? fechaDesde : undefined,
      fecha_hasta: periodo === 'personalizado' ? fechaHasta : undefined,
      producto_id: productoId !== 'TODOS' ? productoId : undefined,
    };
    try {
      // Al venir del selector de tiendas estas dos consultas ya salieron,
      // mientras bajaba el chunk de esta pantalla (ver precargaDashboard).
      const precargado = tomarPrecargaDashboard(filtros);
      const [ventasRes, pixelRes] = precargado ? await Promise.all([precargado.ventas, precargado.pixel]) : await Promise.all([
        getMetricasDashboardPedidos(filtros),
        // 'todas' suma el tráfico de todas las páginas de la tienda. Va con
        // catch propio para que un problema del pixel no deje sin ventas al
        // dashboard entero: el lado de la plata tiene que verse igual.
        landingService.estadisticasRango('todas', filtros)
          .catch(err => { console.error('Error cargando el tráfico de la tienda:', err); return null; }),
      ]);
      setVentas(ventasRes);
      // Se pisa siempre, incluso con null: dejar el pixel anterior al cambiar
      // de tab mostraría visitas anteriores junto a estos pedidos.
      setPixel(pixelRes);
      setPixelFallo(pixelRes === null);
    } catch (err) {
      console.error('Error cargando el dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [periodo, mes, anio, productoId, fechaDesde, fechaHasta, fechasValidas]);

  useEffect(() => {
    if (preferenciaLista) cargar();
  }, [cargar, preferenciaLista]);

  // Años y productos disponibles son 100% dinámicos: el backend los calcula
  // sobre la actividad real del inquilino (ver anios_disponibles /
  // productos_disponibles en pedidosAnalyticsService.getAnalyticsCompleto) —
  // el front nunca hardcodea esas listas.
  const aniosDisponibles = ventas?.anios_disponibles?.length ? ventas.anios_disponibles : [new Date().getFullYear()];
  const productosDisponibles = ventas?.productos_disponibles || [];
  const ranking = ventas?.ranking_landings || null;

  const kpis = ventas?.kpis || { facturacion_entregada: 0, ticket_promedio: 0 };
  const funnel = ventas?.funnel || { entregados: 0 };
  // Mismos KPIs del período inmediatamente anterior y de la misma duración.
  // Puede no venir (backend viejo): todo lo que lo usa tolera undefined.
  const comparativo = ventas?.comparativo || null;

  const rangoLabel = ventas?.rango_fechas
    ? `${formatFechaCorta(ventas.rango_fechas.desde)} — ${formatFechaCorta(ventas.rango_fechas.hasta)}`
    : '';

  // Lo que realmente se resta para llegar a ganancia_neta_estimada son las
  // DOS mitades del módulo Finanzas: los de tipo 'gasto' y los de tipo
  // 'costo' (ver getGastosOperativos en pedidosAnalyticsService). Mostrar
  // solo `gastos_operativos` hacía que la tarjeta no cerrara: se veía la
  // mitad del importe que la Ganancia Neta descontaba.
  // El gasto de Meta se suma acá porque el backend también lo resta para
  // llegar a ganancia_neta_estimada: si el total de pantalla no lo incluye,
  // la tarjeta deja de cerrar contra la Ganancia Neta.
  const gastosOperativosTotal = Number(kpis.gastos_operativos || 0)
    + Number(kpis.costos_operativos_adicionales || 0)
    + Number(kpis.gasto_meta_ads || 0);

  // Los gastos del negocio son del PERÍODO y no se acotan al producto que
  // estés mirando: el alquiler se paga igual. Con un producto filtrado, la
  // tarjeta compara la facturación de ese producto contra el gasto de todo
  // el mes, así que hay que decirlo en pantalla — si no, el usuario lee
  // "este producto me cuesta 3.000.000 de fijos" y no es eso.
  const filtrandoProducto = productoId !== 'TODOS';

  // El gasto publicitario aparece separado en el desglose de rentabilidad.
  const gastoMetaAds = Number(kpis.gasto_meta_ads || 0);
  const fuenteMetaAds = kpis.meta_ads_fuente;

  // Fijos y Variables van en dos renglones, no uno: antes "Costos Fijos"
  // sumaba TODO el CostoGasto que no fuera Meta (fijo, variable y hasta lo
  // atado a un producto puntual), así que un gasto de Marketing cargado
  // como variable se leía como si fuera alquiler. Los dos vienen puros del
  // backend, ya listos para mostrar: sin filtro son el total del período;
  // con un producto filtrado, la parte que le toca a ESE producto (misma
  // cuenta que costo_detalle.fijos/.variables en la tabla de abajo — ver
  // `productoFiltrado` en getAnalyticsCompleto).
  const costosFijos = Number(kpis.gastos_fijos_generales || 0);
  const costosVariables = Number(kpis.gastos_variables_generales || 0);
  const utilidadBruta = Number(kpis.margen_bruto_estimado || 0);

  const subFunnelVacio = { total: 0, cancelados: 0, confirmados: 0, preparados: 0, despachados: 0, entregados: 0, devueltos: 0, efectividad: 0 };
  const canalVacio = {
    ...subFunnelVacio,
    lead_organico: 0, lead_campana: 0, lead_sin_atribuir: 0,
    organico: subFunnelVacio,
    campana: subFunnelVacio,
    sin_atribuir: subFunnelVacio,
  };
  // Los embudos de WhatsApp y de la Web se leen por slug del catálogo.
  const canalWhatsapp = ventas?.funnel?.canales?.whatsapp || canalVacio;
  const leadSinAtribuir = canalWhatsapp.sin_atribuir || subFunnelVacio;
  const canalLanding = ventas?.funnel?.canales?.web || canalVacio;
  const pagosOnline = ventas?.pagos_online || { pagos_realizados: 0, monto_pagado: 0 };
  const couriers = ventas?.couriers || [];
  // Sin pedidos en el período ni saldo pendiente, un courier es una fila de
  // ceros que tapa a los que sí trabajaron (había 8 "Courier QA" seguidos).
  const conActividad = c => Number(c.total_asignados) > 0 || Number(c.saldo_rendicion || 0) !== 0;
  const couriersActivos = couriers.filter(conActividad);
  const couriersVisibles = verTodosCouriers ? couriers : couriersActivos;
  const tendenciasFinancieras = ventas?.tendencias || [];

  // "Más vendidos" se ordena por unidades entregadas — que es lo que el
  // título promete. La facturación desempata, para que dos productos con
  // las mismas unidades queden ordenados por lo que dejaron.
  // Los `??` a los nombres viejos no son decoración: si el backend queda un
  // paso atrás del frontend, filtrar por un campo que todavía no existe
  // descarta TODAS las filas y el reporte desaparece como si el comercio no
  // hubiera vendido nada — un vacío que miente en vez de avisar.
  const productosVendidos = useMemo(() => {
    const venta = (p) => Number(p.venta ?? p.facturacion_total) || 0;
    const unidades = (p) => Number(p.unidades ?? p.unidades_entregadas) || 0;
    return (ventas?.ranking_productos || [])
      .filter(p => venta(p) > 0)
      .sort((a, b) => unidades(b) - unidades(a) || venta(b) - venta(a))
      .slice(0, 5);
  }, [ventas]);

  const embudoProductos = useEmbudoPorProducto(ventas);
  const productosConsultados = pixel?.productos_mas_consultados || [];
  const maxConsultados = productosConsultados[0]?.consultas || 0;

  const visitasPixel = Number(pixel?.visitas || 0);
  const formulariosWeb = Number(canalLanding.total || 0);
  const checkoutsIniciados = Number(pixel?.checkouts_iniciados || 0);
  const pagosRealizados = Number(pagosOnline.pagos_realizados || 0);
  const visitasFormularios = pixelFallo ? null : Math.max(visitasPixel, formulariosWeb);
  const visitasPago = pixelFallo ? null : Math.max(visitasPixel, checkoutsIniciados, pagosRealizados);
  const visitasFormulariosCompletadas = !pixelFallo && formulariosWeb > 0 && visitasPixel < formulariosWeb;
  const visitasPagoCompletadas = !pixelFallo && Math.max(checkoutsIniciados, pagosRealizados) > 0 && visitasPixel < Math.max(checkoutsIniciados, pagosRealizados);
  const clicsWhatsapp = Number(pixel?.contactos_whatsapp || 0);
  const clicsSinProducto = Number(pixel?.clics_whatsapp_sin_producto ?? pixel?.leads_web ?? 0);
  const clicsConProducto = Number(pixel?.clics_whatsapp_con_producto ?? pixel?.leads_venta ?? 0);
  const ctrPct = !pixelFallo && visitasFormularios > 0
    ? ((clicsWhatsapp / visitasFormularios) * 100).toFixed(1).replace(/\.0$/, '')
    : '0';

  // Datos de cada embudo — MISMOS cálculos que antes. Lo que cambió es que
  // las etapas del Pixel/CAPI (visitas → carrito → checkout) ahora abren el
  // embudo de Formularios Web en vez de vivir en un tab "Meta / CAPI"
  // aparte: es el mismo tráfico de la tienda, no dos canales.
  const embudosPorTab = {
    // Al llegar a la tienda y tocar "pagar", la persona se bifurca: o paga
    // online (embudo Pago en Web) o llena el formulario que la manda a
    // WhatsApp (este embudo). Por eso acá no van "Al carrito" ni "Checkout":
    // son etapas previas a la bifurcación y viven en el embudo de pago.
    formularios: {
      pasos: [
        { label: 'Visitas', valor: visitasFormularios, valorLabel: pixelFallo ? '—' : undefined, icono: <Eye size={18} />, tono: 'visitas' },
        { label: 'Formulario', valor: canalLanding.total, icono: <FileText size={18} />, tono: 'carrito' },
        { label: 'Pedidos por Confirmar', valor: canalLanding.total - canalLanding.cancelados, icono: <Clock size={18} />, tono: 'checkout' },
        { label: 'Pedidos Confirmados', valor: canalLanding.confirmados, icono: <CheckCircle2 size={18} />, tono: 'checkout' },
        { label: 'Entregados', valor: canalLanding.entregados, icono: <PackageCheck size={18} />, tono: 'contactos' },
      ],
      pieFinal: (
        <>
          % conversión del embudo (Visitas a Entregados): <strong>{pixelFallo ? '—' : `${visitasFormularios > 0 ? ((canalLanding.entregados / visitasFormularios) * 100).toFixed(1) : 0}%`}</strong>
          <span className="md-funnel-div" />
          Clics a WhatsApp: <strong>{clicsWhatsapp}</strong> ({ctrPct}% de las visitas)
          <span className="md-funnel-div" />
          Clics sin producto: <strong>{clicsSinProducto}</strong>
          <Ayuda texto="Clic en WhatsApp desde inicio, categorías o contacto. No confirma que la persona haya enviado un mensaje." />
          <span className="md-funnel-div" />
          Clics con producto: <strong>{clicsConProducto}</strong>
          <Ayuda texto="Clic en Consultar o Comprar por WhatsApp desde un producto. Solo cuenta como lead si después lo cargás en Gestión Comercial." />
          <span className="md-funnel-div" />
          Valor total en carritos: <strong>{gs(pixel?.valor_carritos || 0)}</strong>
        </>
      ),
      // El embudo pega dos fuentes distintas (visitas del pixel arriba,
      // pedidos abajo). La nota dice a qué alcance corresponde cada mitad,
      // que es justo lo que faltaba cuando esto mostraba "0 visitas → 3
      // formularios" sin explicar que eran de páginas distintas.
      nota: [
        pixelFallo
          ? 'No pudimos traer las visitas de la tienda, por eso ese paso muestra un guion en vez de un número. Los pedidos de abajo sí son reales.'
          : null,
        visitasFormulariosCompletadas
          ? 'Las visitas se muestran como mínimo igual a los formularios porque hay pedidos web en el período pero el tracking histórico de visitas no dejó filas de PageView/visita.'
          : null,
        'Sumando toda tu tienda. Los pedidos por WhatsApp y los cargados a mano también cuentan acá, aunque no vengan de ninguna página.',
        pixel?.visitas_sin_filtrar ? 'Visitas totales de la tienda: un pageview no queda asociado a un producto, así que este número no se filtra por producto.' : null,
      ].filter(Boolean).join(' '),
    },
    // La procedencia de WhatsApp solo se afirma con marca explícita. Los
    // contactos sin esa marca tienen un embudo propio.
    lead_organico: {
      pasos: [
        { label: 'Leads', valor: canalWhatsapp.organico.total, icono: <MessageCircle size={18} />, tono: 'contactos' },
        { label: 'Pedidos Confirmados', valor: canalWhatsapp.organico.confirmados, icono: <CheckCircle2 size={18} />, tono: 'carrito' },
        { label: 'Preparados', valor: canalWhatsapp.organico.preparados, icono: <Package size={18} />, tono: 'carrito' },
        { label: 'Despachados', valor: canalWhatsapp.organico.despachados, icono: <Truck size={18} />, tono: 'checkout' },
        { label: 'Pedidos Entregados', valor: canalWhatsapp.organico.entregados, icono: <PackageCheck size={18} />, tono: 'checkout' },
      ],
      pieFinal: (
        <>
          Efectividad (Leads a Entregados): <strong>{canalWhatsapp.organico.efectividad}%</strong>
          <span className="md-funnel-div" />
          Devueltos: <strong>{canalWhatsapp.organico.devueltos}</strong>
          <span className="md-funnel-div" />
          Cancelados: <strong>{canalWhatsapp.organico.cancelados}</strong>
        </>
      ),
      nota: 'Contactos cargados como leads orgánicos en Gestión Comercial. Un clic en la tienda no los agrega; solo pasan a pedidos confirmados cuando se confirma la compra.',
    },
    lead_campana: {
      pasos: [
        { label: 'Leads', valor: canalWhatsapp.campana.total, icono: <MessageCircle size={18} />, tono: 'contactos' },
        { label: 'Pedidos Confirmados', valor: canalWhatsapp.campana.confirmados, icono: <CheckCircle2 size={18} />, tono: 'carrito' },
        { label: 'Preparados', valor: canalWhatsapp.campana.preparados, icono: <Package size={18} />, tono: 'carrito' },
        { label: 'Despachados', valor: canalWhatsapp.campana.despachados, icono: <Truck size={18} />, tono: 'checkout' },
        { label: 'Pedidos Entregados', valor: canalWhatsapp.campana.entregados, icono: <PackageCheck size={18} />, tono: 'checkout' },
      ],
      pieFinal: (
        <>
          Efectividad (Leads a Entregados): <strong>{canalWhatsapp.campana.efectividad}%</strong>
          <span className="md-funnel-div" />
          Devueltos: <strong>{canalWhatsapp.campana.devueltos}</strong>
          <span className="md-funnel-div" />
          Cancelados: <strong>{canalWhatsapp.campana.cancelados}</strong>
        </>
      ),
      nota: 'Contactos cargados como leads de campaña en Gestión Comercial. Un clic en la tienda no los agrega; el lead sigue sin pedido hasta que se confirme la compra.',
    },
    lead_sin_atribuir: {
      pasos: [
        { label: 'Leads', valor: leadSinAtribuir.total, icono: <MessageCircle size={18} />, tono: 'contactos' },
        { label: 'Pedidos Confirmados', valor: leadSinAtribuir.confirmados, icono: <CheckCircle2 size={18} />, tono: 'carrito' },
        { label: 'Preparados', valor: leadSinAtribuir.preparados, icono: <Package size={18} />, tono: 'carrito' },
        { label: 'Despachados', valor: leadSinAtribuir.despachados, icono: <Truck size={18} />, tono: 'checkout' },
        { label: 'Pedidos Entregados', valor: leadSinAtribuir.entregados, icono: <PackageCheck size={18} />, tono: 'checkout' },
      ],
      pieFinal: <>Efectividad (Leads a Entregados): <strong>{leadSinAtribuir.efectividad}%</strong></>,
      nota: 'Estos contactos no tienen una atribución confirmada. Compartir producto con una campaña no indica que hayan llegado desde el anuncio.',
    },
    // Sin "Al carrito": desde la ficha de producto se puede ir derecho a
    // pagar sin pasar por el carrito, y ese camino no dispara AddToCart. El
    // paso mostraba 0 al carrito y 1 checkout — imposible de leer y falso:
    // el carrito no es una etapa obligatoria de este embudo.
    pago: {
      pasos: [
        { label: 'Visitas', valor: visitasPago, valorLabel: pixelFallo ? '—' : undefined, icono: <Eye size={18} />, tono: 'visitas' },
        { label: 'Checkout', valor: pixelFallo ? null : (pixel?.checkouts_iniciados ?? 0), valorLabel: pixelFallo ? '—' : undefined, icono: <CreditCard size={18} />, tono: 'checkout' },
        { label: 'Pagos Realizados', valor: pagosOnline.pagos_realizados, icono: <Wallet size={18} />, tono: 'contactos' },
      ],
      pieFinal: (
        <>
          % conversión (Visitas a Pagos): <strong>{pixelFallo ? '—' : `${visitasPago > 0 ? ((pagosOnline.pagos_realizados / visitasPago) * 100).toFixed(1) : 0}%`}</strong>
          <span className="md-funnel-div" />
          {/* El carrito no se pierde: deja de ser una etapa obligatoria del
              embudo y pasa acá, donde es un dato más y no rompe la lectura. */}
          Agregados al carrito: <strong>{pixel?.añadidos_carrito ?? 0}</strong>
          <span className="md-funnel-div" />
          Monto cobrado: <strong>{gs(pagosOnline.monto_pagado)}</strong>
        </>
      ),
      nota: visitasPagoCompletadas
        ? 'Las visitas se muestran como mínimo igual a las acciones de pago detectadas para evitar embudos imposibles cuando falta el PageView histórico.'
        : undefined,
    },
  };

  // Rendimiento por canal: compara SOLO canales de origen de pedido, todos
  // con la misma forma (total -> confirmados -> entregados). Meta/CAPI no va
  // como fila propia porque no es un canal de pedidos: es el tracking de la
  // landing, o sea el tráfico que alimenta la fila "Formularios Web".
  const canalesFunnel = ventas?.funnel?.canales || {};
  const rentabilidadCanales = ventas?.rentabilidad_canales || {};
  const rendimientoCanales = [
    ...(ventas?.canales_disponibles || []).map(c => ({
      canal: c.nombre,
      ...(canalesFunnel[c.slug] || canalVacio),
      ...(rentabilidadCanales[c.slug] || {}),
    })),
    { canal: 'Sin canal', ...(canalesFunnel.sin_canal || canalVacio), ...(rentabilidadCanales.sin_canal || {}) },
  ].filter(c => c.total > 0 || Number(c.ventas) > 0 || Number(c.costos_totales) > 0);

  const embudoProductosVisibles = verTodosProductos ? embudoProductos : embudoProductos.slice(0, 5);

  if (loading && !ventas) {
    return (
      <div className="md-page">
        <div className="md-loading">
          <Loader size={22} className="md-spin" />
          <span>Calculando tus métricas…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="md-page" data-mobile-view={vistaMovil}>
      <header className="md-header">
        <div>
          <div className="gc-tutorial-title-row"><span className="md-eyebrow">Mi Dashboard</span><TutorialHeaderAction /></div>
          <h1 className="md-h1"><span className="md-title-desktop">Cómo le está yendo a tu tienda</span><span className="md-title-mobile">Tu negocio, de un vistazo</span></h1>
          <p className="md-mobile-intro">Ventas, resultados y pedidos en un solo lugar.</p>
        </div>

        <button type="button" className="md-mobile-filter-toggle" aria-expanded={filtrosMoviles} aria-controls="md-dashboard-filters" onClick={() => setFiltrosMoviles(v => !v)}>
          <Clock size={16} /><span>{periodo === 'personalizado_mes' ? MESES.find(m => m.id === mes)?.label : PRESETS.find(p => p.id === periodo)?.label} · {anio}</span><SlidersHorizontal size={17} /><strong>Filtrar</strong>
        </button>
        <div id="md-dashboard-filters" className={`md-filtros ${filtrosMoviles ? 'md-filtros-open' : ''}`}>
          <div className="md-tabs">
            {PRESETS.map(p => (
              <button
                key={p.id}
                type="button"
                className={`md-tab ${periodo === p.id ? 'activo' : ''}`}
                aria-pressed={periodo === p.id}
                onClick={() => setPeriodo(p.id)}
                disabled={loading}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="md-selects">
            {periodo === 'personalizado_mes' && (
              <select className="md-select" aria-label="Mes" value={mes} onChange={e => setMes(Number(e.target.value))} disabled={loading}>
                {MESES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            )}
            {periodo === 'personalizado' && (<>
              <label>Desde <input type="date" className="md-select" aria-label="Desde" value={fechaDesde}
                onChange={e => setPreferencia(p => ({ ...p, fecha_desde: e.target.value }))} disabled={loading} /></label>
              <label>Hasta <input type="date" className="md-select" aria-label="Hasta" value={fechaHasta}
                onChange={e => setPreferencia(p => ({ ...p, fecha_hasta: e.target.value }))} disabled={loading} /></label>
              {!fechasValidas && <span role="alert">Elegí fechas válidas; Desde debe ser anterior o igual a Hasta. El resumen conserva el último período válido.</span>}
            </>)}
            {periodo !== 'personalizado' && <select className="md-select" aria-label="Año" value={anio} onChange={e => setAnio(Number(e.target.value))} disabled={loading}>
              {aniosDisponibles.map(a => <option key={a} value={a}>{a}</option>)}
            </select>}
            <SelectorProducto
              productos={productosDisponibles}
              value={productoId}
              onChange={setProductoId}
              disabled={loading}
            />
          </div>
        </div>
      </header>

      {filtrandoProducto && <div className="md-mobile-active-product"><Package size={15} /><span>{productosDisponibles.find(p => String(p.producto_id) === String(productoId))?.nombre || 'Producto seleccionado'}</span><button type="button" aria-label="Quitar filtro de producto" onClick={() => setProductoId('TODOS')}><X size={16} /></button></div>}

      <nav className="md-mobile-nav" aria-label="Vistas del dashboard">
        {[
          ['resumen', 'Resumen', LayoutDashboard], ['ventas', 'Ventas', Wallet],
          ['pedidos', 'Pedidos', Package], ['marketing', 'Marketing', BarChart3],
        ].map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={vistaMovil === id} onClick={() => seleccionarVistaMovil(id)}><Icon size={19} /><span>{label}</span></button>)}
      </nav>

      <div ref={contenidoMovilRef} className={`md-bento ${loading ? 'md-updating' : ''}`}>
        {loading && ventas && (
          <div className="md-updating-overlay">
            <Loader size={20} className="md-spin" />
            <span>Actualizando datos...</span>
          </div>
        )}
        
        {/* ── Resumen Ejecutivo: plata confirmada + los 5 indicadores que
            antes vivían dispersos (pedidos/ticket ya no se repiten abajo) ── */}
        <section className="md-hero md-span-8" data-mobile-section="resumen">
          <div className="md-hero-top">
            <span className="md-eyebrow">{METRIC_TERMS.ventasNetas} · {rangoLabel}</span>
            <span className="md-confirmado-tag">Confirmado a mano</span>
          </div>
          <div className="md-hero-numero">{gs(kpis.facturacion_entregada)}</div>
          <Variacion actual={kpis.facturacion_entregada} previo={comparativo?.facturacion_entregada} />
        </section>

        <Bloque
          id="resumen-ejecutivo"
          mobileSection="resumen"
          className="md-summary-card md-span-4"
          titulo={(
            <>
              Resumen Ejecutivo
              <Ayuda texto="Los números principales del período que elegiste arriba. Todo lo demás del dashboard explica de dónde salen estos." />
            </>
          )}
        >
          <div className="md-rentabilidad-grid">
            <div className="md-rent-item">
              <span className="md-rent-label">{METRIC_TERMS.pedidosEntregados} <Ayuda texto={METRIC_HELP.pedidosEntregados} /></span>
              <span className="md-rent-valor">{funnel.entregados}</span>
            </div>
            <div className="md-rent-item">
              <span className="md-rent-label">
                {METRIC_TERMS.ticketPromedio}
                <Ayuda
                  ariaLabel={METRIC_HELP.ticketPromedio}
                  texto={(
                    <>
                      <strong>Promedio por pedido entregado.</strong>
                      <span>Es cuánto vendiste, en promedio, por cada pedido que llegó al cliente.</span>
                      <small>{METRIC_TERMS.ventasNetas} ÷ pedidos entregados</small>
                    </>
                  )}
                />
              </span>
              <span className="md-rent-valor">{gs(kpis.ticket_promedio)}</span>
            </div>
            <div className="md-rent-item md-rent-destacado">
              <span className="md-rent-label">{METRIC_TERMS.utilidadNeta} <Ayuda texto={METRIC_HELP.utilidadNeta} /></span>
              <span className={`md-rent-valor ${claseValor(kpis.ganancia_neta_estimada)}`}>
                {gs(kpis.ganancia_neta_estimada)}
                <Variacion actual={kpis.ganancia_neta_estimada} previo={comparativo?.ganancia_neta_estimada} />
              </span>
            </div>
            <div className="md-rent-item">
              <span className="md-rent-label">{METRIC_TERMS.margen} <Ayuda texto={METRIC_HELP.margen} /></span>
              <span className="md-rent-valor">{kpis.pct_margen_neto}%</span>
            </div>
            <div className="md-rent-item">
              <span className="md-rent-label">Tasa de confirmación <Ayuda texto={METRIC_HELP.conversion} /></span>
              <span className="md-rent-valor">{funnel.tasa_confirmacion ?? 0}%</span>
              {/* Sin el "x de y" la tasa queda al lado de "Pedidos entregados 0"
                  y parece contradecirla: son dos etapas distintas del embudo. */}
              {Number(funnel.total_creados) > 0 && (
                <span className="md-rent-contexto">{funnel.confirmados ?? 0} de {funnel.total_creados} confirmados</span>
              )}
            </div>
          </div>
        </Bloque>

      {/* ── Evolución de Ventas: la sección con más protagonismo ───────── */}
      <GraficoEvolucionFinanciera serie={tendenciasFinancieras} className="md-chart-primary md-span-8" />

      {/* ── Rentabilidad: agregado del período + detalle por producto ──── */}
      <Bloque
        id="rentabilidad"
        mobileSection="ventas"
        className="md-rentabilidad-card md-span-4"
        titulo={(
          <>
            {METRIC_TERMS.rentabilidad}
            <Ayuda texto="Parte de las ventas de productos entregados, sin delivery. Resta los costos de venta y los gastos registrados del período para estimar tu ganancia. No equivale al dinero disponible en caja." />
          </>
        )}
      >
        {/* Estado de resultados del período, de arriba hacia abajo. Cada
            renglón se RESTA del anterior y los dos totales salen tal cual del
            backend (margen_bruto_estimado y ganancia_neta_estimada), así que
            la cuenta cierra a la vista:

              Ventas netas
              − Producto − Envíos a tu cargo − Comisión de pago − IVA
              − Pedidos devueltos o perdidos
              = Utilidad Bruta
              − Meta (ads) − Costos fijos − Costos variables − Gastos de productos
              = Utilidad Neta

            Antes IVA aparecía después de la Utilidad Bruta (ya estaba restado),
            Meta y fijos antes (no lo estaban) y la comisión no aparecía: la
            tarjeta no cerraba. Las reglas de cada renglón viven en el backend,
            utils/contabilidadPedido.js. Los renglones en cero no se muestran,
            salvo Producto y Envíos. */}
        <div className="md-rentabilidad-grid">
          {/* Reembolsos: plata devuelta sin que el pedido cambie de estado
              (hoy llega de Shopify). El backend ya la resta de las ventas
              netas; acá solo se muestra la cuenta para que se entienda. */}
          {Number(kpis.reembolsos_entregados) > 0 && (
            <>
              <div className="md-rent-item">
                <span className="md-rent-label">Ventas brutas <Ayuda texto="Lo que vendiste de productos en los pedidos entregados, antes de restar lo que devolviste." /></span>
                <span className="md-rent-valor">{gs(kpis.facturacion_bruta_entregada)}</span>
              </div>
              <div className="md-rent-item">
                <span className="md-rent-label">− Reembolsos <Ayuda texto="Plata que le devolviste al cliente en pedidos entregados, sin que el pedido se devuelva. No es venta, así que se resta acá y en todo el dashboard." /></span>
                <span className="md-rent-valor">{gs(kpis.reembolsos_entregados)}</span>
              </div>
            </>
          )}
          <div className="md-rent-item md-rent-destacado">
            <span className="md-rent-label">{Number(kpis.reembolsos_entregados) > 0 ? '= ' : ''}{METRIC_TERMS.ventasNetas} <Ayuda texto={METRIC_HELP.ventasNetas} /></span>
            <span className="md-rent-valor">{gs(kpis.facturacion_entregada)}</span>
          </div>
          <div className="md-rent-item">
            <span className="md-rent-label">− Producto <Ayuda texto="Lo que pagaste por la mercadería que entregaste. Se usa el costo que tenía el producto el día de la venta, no el de hoy." /></span>
            <span className="md-rent-valor">{gs(kpis.costo_mercaderia_entregada)}</span>
          </div>
          <div className="md-rent-item">
            <span className="md-rent-label">
              − Envíos a tu cargo
              <Ayuda texto={`Lo que le pagaste al courier por los pedidos entregados (${gs(kpis.costo_logistico_bruto_entregados ?? kpis.costo_logistico_entregados)}) menos lo que el cliente te pagó de delivery (${gs(kpis.delivery_cobrado_entregados || 0)}). Las ventas netas no incluyen el delivery, así que el costo tampoco puede incluir la parte que pagó el cliente.`} />
            </span>
            <span className="md-rent-valor">{gs(kpis.costo_logistico_entregados)}</span>
          </div>
          {Number(kpis.costo_comision_total) > 0 && (
            <div className="md-rent-item">
              <span className="md-rent-label">− Comisión de pago <Ayuda texto="Lo que se quedan la pasarela o el POS, sobre todo lo que pagó el cliente (delivery incluido)." /></span>
              <span className="md-rent-valor">{gs(kpis.costo_comision_total)}</span>
            </div>
          )}
          {Number(kpis.iva_facturado_total) > 0 && (
            <div className="md-rent-item">
              <span className="md-rent-label">− IVA <Ayuda texto="El impuesto de los pedidos que pidieron factura. Esa plata no es tuya: la cobrás al cliente y se la pagás a Hacienda. Si el producto tiene marcado 'Precio incluye IVA' se saca de adentro del precio (precio ÷ 11); si no, es el 10% del precio." /></span>
              <span className="md-rent-valor">{gs(kpis.iva_facturado_total)}</span>
            </div>
          )}
          {Number(kpis.costo_pedidos_fallidos || 0) !== 0 && (
            <div className="md-rent-item">
              <span className="md-rent-label">
                − Pedidos devueltos o perdidos
                <Ayuda texto={`${kpis.pedidos_fallidos_detalle?.pedidos ?? 0} pedidos que no se entregaron: viaje del courier ${gs(kpis.pedidos_fallidos_detalle?.envio || 0)} + mercadería perdida o devuelta dañada ${gs(kpis.pedidos_fallidos_detalle?.mercaderia || 0)} − lo que se le cargó al courier por pérdidas ${gs(kpis.pedidos_fallidos_detalle?.recupero || 0)}.`} />
              </span>
              <span className="md-rent-valor">{gs(kpis.costo_pedidos_fallidos)}</span>
            </div>
          )}
          <div className="md-rent-item md-rent-destacado">
            <span className="md-rent-label">
              = {METRIC_TERMS.utilidadBruta} <small>({kpis.pct_margen_bruto}%)</small>
              <Ayuda texto={METRIC_HELP.utilidadBruta} />
            </span>
            <span className={`md-rent-valor ${claseValor(utilidadBruta)}`}>{gs(utilidadBruta)}</span>
          </div>
          {(gastoMetaAds > 0 || (fuenteMetaAds && fuenteMetaAds.estado !== 'sin_conexion')) && (
            <div className="md-rent-item">
              <span className="md-rent-label">− Meta <small>(ads)</small> <Ayuda texto="Gasto de Meta Ads del período y de la tienda seleccionada. Se conserva el importe ya registrado para la misma campaña y día. Las campañas vinculadas también se reflejan al filtrar por producto." /></span>
              <span className="md-rent-valor">{gs(gastoMetaAds)}</span>
            </div>
          )}
          {fuenteMetaAds?.estado === 'no_disponible' && <p className="text-sm text-fg-muted">El gasto de Meta Ads está incompleto. Actualizá para reintentar la consulta.</p>}
          {fuenteMetaAds?.conversion_estimada && <p className="text-sm text-fg-muted">La conversión del gasto de Meta Ads a guaraníes es estimada con la cotización vigente de ExchangeRate-API.</p>}
          <div className="md-rent-item">
            <span className="md-rent-label">− {METRIC_TERMS.costosFijos} <Ayuda texto="Los gastos que pagás vendas o no: alquiler, sueldos, servicios. Se cargan en Finanzas → Control financiero con clasificación 'Fijo'. Un Gasto sin clasificar cuenta como fijo, igual que en Control financiero." /></span>
            <span className="md-rent-valor">{gs(costosFijos)}</span>
          </div>
          {costosVariables > 0 && (
            <div className="md-rent-item">
              <span className="md-rent-label">− {METRIC_TERMS.costosVariables} <Ayuda texto="Gastos que se mueven con la venta: comisiones bancarias, marketing sin producto puntual, etc. Se cargan en Finanzas → Control financiero con clasificación 'Variable'. Un Costo sin clasificar cuenta como variable, igual que en Control financiero." /></span>
              <span className="md-rent-valor">{gs(costosVariables)}</span>
            </div>
          )}
          {Number(kpis.gastos_directos_mostrados) > 0 && (
            <div className="md-rent-item">
              <span className="md-rent-label">− Gastos de productos <Ayuda texto="Gastos cargados en Control financiero y atados a un producto puntual." /></span>
              <span className="md-rent-valor">{gs(kpis.gastos_directos_mostrados)}</span>
            </div>
          )}
          {Number(kpis.otros_ingresos) > 0 && (
            <div className="md-rent-item">
              <span className="md-rent-label">+ Otros ingresos <Ayuda texto="Ingresos que cargaste a mano en Control financiero y que no vienen de un pedido. No son ventas de producto, pero sí suman a tu ganancia." /></span>
              <span className="md-rent-valor">{gs(kpis.otros_ingresos)}</span>
            </div>
          )}
          <div className="md-rent-item md-rent-destacado">
            <span className="md-rent-label">= {METRIC_TERMS.utilidadNeta} {kpis.pct_margen_neto != null && <small>({kpis.pct_margen_neto}%)</small>}</span>
            <span className={`md-rent-valor ${claseValor(kpis.ganancia_neta_estimada)}`}>{gs(kpis.ganancia_neta_estimada)}</span>
          </div>
        </div>

        {/* Ya no hace falta aclarar "esto es del período completo, no de
            este producto": Fijos, Variables, Meta y Utilidad ahora SÍ
            prorratean cuando hay un producto filtrado (ver
            getAnalyticsCompleto en pedidosAnalyticsService — usa
            costo_detalle del producto filtrado, misma cuenta que la tabla
            de abajo). Sin filtro, siguen siendo el total del negocio. */}

        {/* Punto de equilibrio: solo aparece si hay gastos FIJOS cargados.
            Sin gastos que cubrir no hay equilibrio del que hablar, y un
            renglón que siempre dice Gs 0 es ruido. Se mira
            `gastos_fijos_generales` y no el total: los variables se mueven
            con las ventas y ya están adentro del margen de contribución, así
            que un período con solo gastos variables no tiene punto de
            equilibrio del que hablar. */}
        {kpis.punto_equilibrio !== undefined && kpis.gastos_fijos_generales > 0 && (
          <div className={`md-equilibrio ${kpis.punto_equilibrio === null ? 'md-equilibrio-alerta' : (kpis.falta_para_equilibrio > 0 ? 'md-equilibrio-falta' : 'md-equilibrio-ok')}`}>
            {/* Sin ventas entregadas el backend también devuelve `null` (no hay
                margen del que partir), pero eso no es "vender bajo costo":
                diagnosticarlo así llevaba a tocar precios sin motivo. */}
            {kpis.punto_equilibrio === null && !(Number(kpis.facturacion_entregada) > 0) ? (
              <>
                <strong>Todavía no hay ventas entregadas en este período</strong>
                <span>
                  Tus costos fijos de {gs(costosFijos)} siguen corriendo. El punto de equilibrio
                  se calcula cuando entreguen los primeros pedidos.
                </span>
              </>
            ) : kpis.punto_equilibrio === null ? (
              <>
                <strong>No hay punto de equilibrio</strong>
                <span>
                  Estás vendiendo por debajo de lo que te cuesta la mercadería, así que vender
                  más no cubre los gastos fijos: los agranda. Hay que corregir precios o costos.
                </span>
              </>
            ) : kpis.falta_para_equilibrio > 0 ? (
              <>
                <strong>Te faltan {gs(kpis.falta_para_equilibrio)} para cubrir los gastos fijos</strong>
                <span>
                  Con este margen ({kpis.pct_contribucion}% de cada venta queda para gastos),
                  el equilibrio está en {gs(kpis.punto_equilibrio)} de facturación.
                </span>
              </>
            ) : (
              <>
                <strong>Gastos fijos cubiertos</strong>
                <span>
                  Pasaste el punto de equilibrio ({gs(kpis.punto_equilibrio)}). De acá en
                  adelante, {kpis.pct_contribucion}% de cada venta es ganancia.
                </span>
              </>
            )}
          </div>
        )}
        {kpis.gastos_por_categoria?.length > 0 && (
          <details className="md-rent-desglose">
            <summary>Ver gastos operativos por categoría <ChevronDown size={13} /></summary>
            <ul>
              {kpis.gastos_por_categoria.map(c => (
                <li key={c.categoria}><span>{c.categoria}</span><span>{gs(c.total)}</span></li>
              ))}
            </ul>
          </details>
        )}

      </Bloque>

      <Bloque id="mas-vendidos" mobileSection="ventas" className="md-products-card md-span-12" titulo="Más Vendidos">
        <p className="md-empty-hint md-subsection-ayuda">
          Cuánto vendiste, cuánto te costó, cuánto ganaste y cuánto perdiste con
          cada producto. Abrí el desglose para conocer sus costos.
        </p>
        <TablaMasVendidos filas={productosVendidos} />
        {/* Transparencia del reparto: si la suma de "Ganancia" de esta tabla
            no cierra exacto contra la Utilidad Neta de arriba, es por esto
            — plata real del período que resta de la Utilidad Neta pero no
            se le carga a ningún producto en particular, porque no hay forma
            honesta de saber a cuál corresponde: SOLO el gasto de Meta de
            campañas sin vincular (los gastos variables generales SÍ se
            reparten por unidades y ya están en la columna Costo de cada
            producto). Mostrarlo acá evita que la diferencia se lea como un
            error de la tabla. */}
        {Number(kpis.gastos_sin_atribuir_a_producto) > 0 && (
          <p className="md-empty-hint md-subsection-ayuda" style={{ marginTop: '0.5rem' }}>
            No incluye {gs(kpis.gastos_sin_atribuir_a_producto)} en publicidad de Meta sin campaña propia asignada
            — esa plata sí está descontada de la Utilidad Neta de arriba.
          </p>
        )}
      </Bloque>

      {/* ── Embudo de Conversión: un canal por pestaña ──── */}
      <Bloque
        id="embudo-conversion"
        mobileSection="marketing"
        className="md-funnel-card md-span-12"
        titulo={(
          <>
            Embudo de {METRIC_TERMS.conversion}
            <Ayuda texto="El camino que recorre una persona hasta comprarte. En cada paso se pierde gente: el porcentaje entre paso y paso te muestra dónde se te caen más." />
          </>
        )}
      >
        <div className="md-tabs md-tabs-embudo">
          {EMBUDOS_TABS.map(t => (
            <button
              key={t.id}
              type="button"
              className={`md-tab ${embudoTab === t.id ? 'activo' : ''}`}
              onClick={() => setEmbudoTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <EmbudoPasos {...embudosPorTab[embudoTab]} />
      </Bloque>

      {/* ── Resumen de Pedidos: foto del flujo operativo completo, debajo
          del Embudo de Conversión y arriba de Rendimiento por canal/Couriers,
          tal como lo pidió Martín ── */}
      <Bloque
        id="resumen-pedidos"
        mobileSection="pedidos"
        className="md-span-12"
        titulo={(
          <>
            Resumen de Pedidos
            <Ayuda texto="Cuántos pedidos tenés HOY en cada paso del flujo: Pendiente, Confirmado, Preparado, Despachado y Entregado. A diferencia del Embudo de Conversión, esto es una foto del momento, no un acumulado del período." />
          </>
        )}
      >
        <FlujoPedidos porEstado={funnel.por_estado_actual} />
      </Bloque>

      {/* ── Rendimiento por canal + Couriers: comparación, no detalle ──── */}
      <div className="md-cols-2 md-span-12">
        <Bloque
          id="rendimiento-canal"
          mobileSection="marketing"
          className="md-compact-table"
          titulo={(
            <>
              Rendimiento por canal
              <Ayuda texto="Por dónde te entran los pedidos y cuál de esos caminos te funciona mejor." />
            </>
          )}
        >
          <TablaRendimientoCanal filas={rendimientoCanales} />
        </Bloque>

        <Bloque
          id="desempeno-couriers"
          mobileSection="pedidos"
          className="md-compact-table"
          titulo={(
            <>
              <Truck size={15} /> Desempeño Couriers
              <Ayuda texto="Qué tan bien está entregando cada repartidor los pedidos que le asignaste." />
            </>
          )}
        >
          <TablaCouriers filas={couriersVisibles} />
          {couriersActivos.length < couriers.length && (
            <button type="button" className="md-btn-ghost md-ver-todos" onClick={() => setVerTodosCouriers(v => !v)}>
              {verTodosCouriers ? 'Ver solo los que tuvieron actividad' : `Ver todos (${couriers.length})`}
            </button>
          )}
        </Bloque>
      </div>

      {/* ── Productos: leads vs confirmados ─────────────────────────────── */}
      <Bloque
        id="leads-vs-confirmados"
        mobileSection="marketing"
        className="md-span-12"
        titulo={(
          <>
            Leads vs. Confirmados por producto
            <span className="md-card-title-sub">Gestión Comercial</span>
            <Ayuda texto="Sigue los leads que cargaste en Gestión Comercial con un producto: cuántos confirmaron y cuántos recibieron el pedido. Los clics en la tienda no crean leads." />
          </>
        )}
      >
        <TablaEmbudoProductos filas={embudoProductosVisibles} />
        {embudoProductos.length > 5 && (
          <button type="button" className="md-btn-ghost md-ver-todos" onClick={() => setVerTodosProductos(v => !v)}>
            {verTodosProductos ? 'Ver menos' : `Ver todos (${embudoProductos.length})`}
          </button>
        )}
      </Bloque>

      <div className="md-footer-link md-span-12">
        <Link to="/dashboard-operativo" className="md-btn-ghost">
          Ver el detalle de pedidos en Dashboard Operativo <ArrowRight size={14} />
        </Link>
      </div>

      </div>
    </div>
  );
}
