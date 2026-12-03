import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Link2,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Unlink,
  Users,
} from 'lucide-react';
import useSesion from '../hooks/useSesion';
import shopifyService from '../services/shopifyService';

// Video que explica paso a paso cómo sacar los tokens de Shopify.
const VIDEO_TOKENS_SHOPIFY = 'https://www.youtube-nocookie.com/embed/w-hkNjXt3Ew?rel=0';
const VIDEO_TOKENS_SHOPIFY_URL = 'https://www.youtube.com/watch?v=w-hkNjXt3Ew';

const cardStyle = {
  background: 'var(--color-surface, var(--color-bg))',
  border: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)',
  borderRadius: '14px',
  padding: '1.5rem',
};

const inputStyle = {
  width: '100%',
  borderRadius: '10px',
  border: '1px solid color-mix(in srgb, var(--color-fg) 16%, transparent)',
  background: 'color-mix(in srgb, var(--color-fg) 4%, transparent)',
  color: 'var(--color-fg)',
  padding: '0.65rem 0.95rem',
  fontSize: '15px',
  outline: 'none',
};

const secondaryBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.5rem',
  padding: '0.6rem 1rem',
  borderRadius: '10px',
  border: '1px solid color-mix(in srgb, var(--color-fg) 16%, transparent)',
  background: 'color-mix(in srgb, var(--color-fg) 5%, transparent)',
  color: 'var(--color-fg)',
  fontSize: '14px',
  fontWeight: 500,
  cursor: 'pointer',
};

const formatearNumero = (n) => new Intl.NumberFormat('es-PY').format(Math.round(Number(n) || 0));

/**
 * Avance de la importación del historial de pedidos. La importación corre en
 * segundo plano en el servidor; esto solo lee el estado que devuelve /status.
 */
export function ImportacionPedidosAviso({ importacion, onContinuar, deshabilitado }) {
  if (!importacion) return null;
  const { estado, procesados, total, errores, terminado_at: terminadoAt } = importacion;
  const conTotal = Number.isFinite(Number(total)) && Number(total) > 0;
  const porcentaje = conTotal ? Math.min(100, Math.round((procesados / Number(total)) * 100)) : null;
  const enCurso = estado === 'en_curso';
  const interrumpida = estado === 'interrumpido';
  const conErrores = estado === 'error';

  const tono = interrumpida || conErrores ? '#f59e0b' : enCurso ? 'var(--color-primary)' : '#10b981';
  let titulo;
  if (enCurso) titulo = 'Importando el historial de pedidos';
  else if (interrumpida) titulo = 'La importación de pedidos se interrumpió';
  else if (conErrores) titulo = 'Historial importado con pedidos pendientes de revisar';
  else titulo = 'Historial de pedidos importado';

  const avance = conTotal
    ? `${formatearNumero(procesados)} de ${formatearNumero(total)} pedidos`
    : `${formatearNumero(procesados)} pedidos`;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', padding: '0.85rem 1rem', borderRadius: '10px', border: `1px solid color-mix(in srgb, ${tono} 35%, transparent)`, background: `color-mix(in srgb, ${tono} 8%, transparent)` }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-fg)', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
          {enCurso && <RefreshCw size={16} style={{ animation: 'spin 0.9s linear infinite' }} aria-hidden="true" />}
          {titulo}
        </span>
        {interrumpida && (
          <button type="button" onClick={onContinuar} disabled={deshabilitado} style={{ ...secondaryBtnStyle, padding: '0.45rem 0.85rem' }}>
            Continuar importación
          </button>
        )}
      </div>
      <p style={{ margin: 0, fontSize: '16px', color: 'var(--color-fg)' }}>
        {enCurso ? `${avance}${porcentaje !== null ? ` · ${porcentaje}%` : ''}` : avance}
      </p>
      {enCurso && porcentaje !== null && (
        <div aria-hidden="true" style={{ height: '6px', borderRadius: '999px', background: 'color-mix(in srgb, var(--color-fg) 10%, transparent)', overflow: 'hidden' }}>
          <div style={{ width: `${porcentaje}%`, height: '100%', background: tono, transition: 'width 0.4s ease' }} />
        </div>
      )}
      <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)' }}>
        {enCurso && 'Podés seguir usando Gesicom: los pedidos van apareciendo en Gestión Comercial y Logística a medida que entran.'}
        {interrumpida && 'Sigue desde el último pedido que se importó, sin repetir los anteriores.'}
        {conErrores && `${formatearNumero(errores)} pedido(s) no se pudieron importar. El detalle está en la pestaña Historial.`}
        {estado === 'ok' && terminadoAt && `Terminó el ${new Date(terminadoAt).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' })}`}
      </p>
    </div>
  );
}

/**
 * Cambios de pedidos que Gesicom le manda a Shopify (confirmar, despachar,
 * entregar, cancelar…). Se ve solo si hay algo esperando o algo que falló.
 */
export function AvisosShopifyAviso({ avisos, onReintentar, deshabilitado }) {
  if (!avisos) return null;
  const { pendientes = 0, errores = 0, ultimo_error: ultimoError } = avisos;
  if (!errores && !pendientes) return null;

  if (!errores) {
    return (
      <p role="status" style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
        <RefreshCw size={14} style={{ animation: 'spin 0.9s linear infinite' }} aria-hidden="true" />
        {pendientes === 1 ? 'Mandando 1 cambio de pedido a Shopify…' : `Mandando ${formatearNumero(pendientes)} cambios de pedidos a Shopify…`}
      </p>
    );
  }

  const faltaPermiso = /permiso|access denied|scope/i.test(ultimoError || '');
  return (
    <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid color-mix(in srgb, #f59e0b 35%, transparent)', background: 'color-mix(in srgb, #f59e0b 8%, transparent)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-fg)' }}>
          {errores === 1 ? '1 cambio no llegó a Shopify' : `${formatearNumero(errores)} cambios no llegaron a Shopify`}
        </span>
        <button type="button" onClick={onReintentar} disabled={deshabilitado} style={{ ...secondaryBtnStyle, padding: '0.45rem 0.85rem' }}>
          Reintentar
        </button>
      </div>
      <p style={{ margin: 0, fontSize: '16px', color: 'var(--color-fg)' }}>
        {faltaPermiso
          ? 'A la app de Shopify le falta un permiso. Agregalo en la configuración de la app en Shopify y tocá Reintentar.'
          : 'En Gesicom el pedido ya cambió; falta que se refleje en Shopify.'}
      </p>
      {ultimoError && (
        <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)', overflowWrap: 'anywhere' }}>
          Último error: {ultimoError}
        </p>
      )}
    </div>
  );
}

const MONEDAS_NACIONALES = [
  { codigo: 'PYG', nombre: 'Guaraní (Paraguay)' },
  { codigo: 'ARS', nombre: 'Peso argentino' },
  { codigo: 'BOB', nombre: 'Boliviano' },
  { codigo: 'BRL', nombre: 'Real (Brasil)' },
  { codigo: 'CLP', nombre: 'Peso chileno' },
  { codigo: 'COP', nombre: 'Peso colombiano' },
  { codigo: 'MXN', nombre: 'Peso mexicano' },
  { codigo: 'PEN', nombre: 'Sol (Perú)' },
  { codigo: 'UYU', nombre: 'Peso uruguayo' },
  { codigo: 'USD', nombre: 'Dólar estadounidense' },
  { codigo: 'EUR', nombre: 'Euro' },
];

const formatearCotizacion = (n) => new Intl.NumberFormat('es-PY', { maximumFractionDigits: 4 }).format(Number(n) || 0);

/**
 * Cotización de la tienda: automática (la toma el servidor cada 6 horas) o
 * manual, y la moneda nacional a la que se convierte. Con la cotización del
 * día se convierten los pedidos y los precios que cambian; los precios que ya
 * están en moneda nacional no se mueven solos.
 */
export function CotizacionTienda({ tienda, onGuardar, onActualizar, deshabilitado }) {
  const c = tienda?.cotizacion;
  const [manual, setManual] = useState(c?.manual ? String(c.manual) : '');
  useEffect(() => { setManual(c?.manual ? String(c.manual) : ''); }, [c?.manual]);
  if (!c) return null;

  const etiquetaGrupo = { fontSize: '14px', color: 'var(--color-fg-muted)', fontWeight: 500 };
  const boton = (activo) => ({
    ...secondaryBtnStyle,
    padding: '0.45rem 0.85rem',
    background: activo ? 'color-mix(in srgb, var(--color-primary) 16%, transparent)' : 'transparent',
    borderColor: activo ? 'var(--color-primary)' : 'color-mix(in srgb, var(--color-fg) 16%, transparent)',
  });
  const tomada = c.automatica_at ? new Date(c.automatica_at).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' }) : null;

  return (
    <section aria-label="Cotización" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.9rem 1rem', borderRadius: '10px', background: 'color-mix(in srgb, var(--color-fg) 4%, transparent)', border: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-fg)' }}>Cotización</span>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', ...etiquetaGrupo }}>
          Moneda nacional
          <select
            value={c.moneda_destino}
            disabled={deshabilitado}
            onChange={(e) => onGuardar({ moneda_destino: e.target.value })}
            style={{ ...inputStyle, width: 'auto', padding: '0.4rem 0.6rem', fontSize: '15px' }}
          >
            {MONEDAS_NACIONALES.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
          </select>
        </label>
      </div>

      {c.misma_moneda ? (
        <p style={{ margin: 0, fontSize: '16px', color: 'var(--color-fg)' }}>
          La tienda de Shopify ya está en {c.moneda_destino}: no hace falta convertir.
        </p>
      ) : (
        <>
          <p style={{ margin: 0, fontSize: '16px', color: 'var(--color-fg)' }}>
            1 {c.moneda_origen} = <strong>{formatearCotizacion(c.vigente)} {c.moneda_destino}</strong>
            {c.modo === 'manual' && ' · cargada a mano'}
            {c.modo === 'auto' && !c.usando_manual_por_falta && tomada && ` · automática, del ${tomada}`}
          </p>
          {c.usando_manual_por_falta && (
            <p style={{ margin: 0, fontSize: '14px', color: '#b45309' }}>
              Todavía no se pudo tomar la cotización automática: mientras tanto se usa la manual.
            </p>
          )}

          <div role="radiogroup" aria-label="Cómo se calcula la cotización" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" role="radio" aria-checked={c.modo === 'auto'} disabled={deshabilitado} onClick={() => c.modo !== 'auto' && onGuardar({ cotizacion_modo: 'auto' })} style={boton(c.modo === 'auto')}>
              Automática
            </button>
            <button type="button" role="radio" aria-checked={c.modo === 'manual'} disabled={deshabilitado} onClick={() => c.modo !== 'manual' && onGuardar({ cotizacion_modo: 'manual' })} style={boton(c.modo === 'manual')}>
              Manual
            </button>
          </div>

          {c.modo === 'auto' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button type="button" onClick={onActualizar} disabled={deshabilitado} style={{ ...secondaryBtnStyle, padding: '0.45rem 0.85rem' }}>
                <RefreshCw size={14} aria-hidden="true" />
                Actualizar ahora
              </button>
              <span style={{ fontSize: '14px', color: 'var(--color-fg-muted)' }}>
                Se actualiza sola cada 6 horas. Fuente:{' '}
                <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>ExchangeRate-API</a>.
              </span>
            </div>
          ) : (
            <form
              onSubmit={(e) => { e.preventDefault(); onGuardar({ cotizacion_pyg: Math.round(Number(manual)) }); }}
              style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}
            >
              <label htmlFor={`cotizacion-manual-${tienda.id}`} style={etiquetaGrupo}>1 {c.moneda_origen} =</label>
              <input
                id={`cotizacion-manual-${tienda.id}`}
                type="number"
                min="1"
                inputMode="numeric"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                style={{ ...inputStyle, width: '140px', padding: '0.45rem 0.7rem' }}
              />
              <span style={etiquetaGrupo}>{c.moneda_destino}</span>
              <button type="submit" disabled={deshabilitado || !(Number(manual) >= 1)} style={{ ...secondaryBtnStyle, padding: '0.45rem 0.85rem' }}>
                Guardar
              </button>
            </form>
          )}
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)' }}>
            Se usa para convertir los pedidos y los precios que cambian. Los precios que ya están en {c.moneda_destino} no se mueven solos cuando cambia la cotización.
          </p>
        </>
      )}
    </section>
  );
}

export default function ShopifyIntegration({ embeddedInSettings = false } = {}) {
  const { usuario, cargando: cargandoSesion } = useSesion();
  const [searchParams] = useSearchParams();
  const shopParam = searchParams.get('shop') || '';
  const connectedParam = searchParams.get('connected');
  const errorParam = searchParams.get('error');

  const [modoConexion, setModoConexion] = useState('credentials');
  const [shopInput, setShopInput] = useState(shopParam);
  const [clientIdInput, setClientIdInput] = useState('');
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [mostrarGuia, setMostrarGuia] = useState(true);

  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [syncingAction, setSyncingAction] = useState('');

  const [activeTab, setActiveTab] = useState('pedidos');
  const [pedidos, setPedidos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [clienteQuery, setClienteQuery] = useState('');
  const [loadingTab, setLoadingTab] = useState(false);

  const [filtroTipo, setFiltroTipo] = useState('');
  const [logs, setLogs] = useState([]);

  const formatGsVal = (val) => `Gs. ${new Intl.NumberFormat('es-PY').format(Math.round(Number(val) || 0))}`;

  const cargarEstado = useCallback(async () => {
    if (!usuario) return;
    setLoading(true);
    try {
      const data = await shopifyService.getStatus();
      setStatusData(data);
      setLogs(data.logs || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No pudimos cargar el estado de Shopify.');
    } finally {
      setLoading(false);
    }
  }, [usuario]);

  useEffect(() => {
    if (usuario) {
      cargarEstado();
    }
  }, [usuario, cargarEstado]);

  // Mientras alguna tienda está importando su historial, se relee el avance
  // cada pocos segundos sin mostrar el estado de carga de la pantalla.
  const hayImportacionEnCurso = (statusData?.tiendas || []).some((t) => t.importacion_pedidos?.estado === 'en_curso' || Number(t.avisos_a_shopify?.pendientes) > 0);
  useEffect(() => {
    if (!usuario || !hayImportacionEnCurso) return undefined;
    const intervalo = setInterval(async () => {
      try {
        const data = await shopifyService.getStatus();
        setStatusData(data);
        setLogs(data.logs || []);
      } catch {
        // El próximo intento vuelve a probar; no se interrumpe al usuario.
      }
    }, 4000);
    return () => clearInterval(intervalo);
  }, [usuario, hayImportacionEnCurso]);

  useEffect(() => {
    if (!usuario || !shopParam || connectedParam !== '1') return;
    shopifyService
      .linkStore(shopParam)
      .then(() => {
        toast.success(`Tienda ${shopParam} conectada a Gesicom.`);
        cargarEstado();
      })
      .catch(() => {
        cargarEstado();
      });
  }, [usuario, shopParam, connectedParam, cargarEstado]);

  useEffect(() => {
    if (errorParam) {
      toast.error('No se pudo completar la autorización con Shopify. Intentá nuevamente.');
    }
  }, [errorParam]);

  const tiendasConectadas = (statusData?.tiendas || []).filter((t) => t.estado === 'conectado');
  const tiendaActiva = tiendasConectadas[0] || null;
  const permisosRequeridos = Array.isArray(statusData?.permisosRequeridos) ? statusData.permisosRequeridos : [];

  const cargarPedidosShopify = useCallback(async (shopifyTiendaId) => {
    if (!shopifyTiendaId) return;
    setLoadingTab(true);
    try {
      const res = await shopifyService.listPedidos({ shopifyTiendaId, limit: 25 });
      setPedidos(res.pedidos || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No pudimos obtener los pedidos desde Shopify.');
    } finally {
      setLoadingTab(false);
    }
  }, []);

  const cargarClientesShopify = useCallback(async (shopifyTiendaId, query = '') => {
    if (!shopifyTiendaId) return;
    setLoadingTab(true);
    try {
      const res = await shopifyService.listClientes({ shopifyTiendaId, query, limit: 25 });
      setClientes(res.clientes || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No pudimos obtener los clientes desde Shopify.');
    } finally {
      setLoadingTab(false);
    }
  }, []);

  useEffect(() => {
    if (!tiendaActiva) return;
    setMostrarGuia(false);
    if (activeTab === 'pedidos') {
      cargarPedidosShopify(tiendaActiva.id);
    } else if (activeTab === 'clientes') {
      cargarClientesShopify(tiendaActiva.id, clienteQuery);
    }
  }, [tiendaActiva?.id, activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardarCotizacion = async (shopifyTiendaId, cambios) => {
    setSyncingAction(`cotiz-${shopifyTiendaId}`);
    try {
      await shopifyService.updateCotizacion({ shopifyTiendaId, ...cambios });
      toast.success('Cotización guardada.');
      await cargarEstado();
      if (activeTab === 'clientes') cargarClientesShopify(shopifyTiendaId, clienteQuery);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No se pudo guardar la cotización.');
    } finally {
      setSyncingAction('');
    }
  };

  const actualizarCotizacionAhora = async (shopifyTiendaId) => {
    setSyncingAction(`cotiz-${shopifyTiendaId}`);
    try {
      const res = await shopifyService.actualizarCotizacion(shopifyTiendaId);
      const c = res?.cotizacion;
      toast.success(c ? `Cotización actualizada: 1 ${c.moneda_origen} = ${formatearCotizacion(c.vigente)} ${c.moneda_destino}.` : 'Cotización actualizada.');
      await cargarEstado();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No se pudo consultar la cotización.');
    } finally {
      setSyncingAction('');
    }
  };

  const handleConectar = async (e) => {
    e.preventDefault();
    const cleanedShop = shopInput.trim();
    if (!cleanedShop) {
      toast.error('Ingresá el dominio de tu tienda Shopify (ej: mi-tienda.myshopify.com).');
      return;
    }

    if (modoConexion === 'credentials') {
      const cleanedId = clientIdInput.trim();
      const cleanedSecret = clientSecretInput.trim();
      if (!cleanedId || !cleanedSecret) {
        toast.error('Pegá el ID de cliente y el Secreto del cliente de tu app en Dev Dashboard.');
        return;
      }
      setSyncingAction('connect-credentials');
      try {
        const res = await shopifyService.connectWithCredentials({
          shop: cleanedShop,
          clientId: cleanedId,
          clientSecret: cleanedSecret,
        });
        toast.success(`Tienda ${res.tienda?.shop_name || res.tienda?.shop_domain} conectada.`);
        setClientSecretInput('');
        await cargarEstado();
      } catch (err) {
        toast.error(err?.response?.data?.message || 'No pudimos validar las credenciales con Shopify.');
      } finally {
        setSyncingAction('');
      }
      return;
    }

    const cleanedToken = tokenInput.trim();
    if (!cleanedToken) {
      toast.error('Pegá tu Admin API Access Token (empieza con shpat_).');
      return;
    }

    setSyncingAction('connect-token');
    try {
      const res = await shopifyService.connectWithToken({
        shop: cleanedShop,
        accessToken: cleanedToken,
      });
      toast.success(`Tienda ${res.tienda?.shop_name || res.tienda?.shop_domain} conectada.`);
      setTokenInput('');
      await cargarEstado();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No pudimos conectar con Shopify. Revisá el dominio y el token.');
    } finally {
      setSyncingAction('');
    }
  };

  const handleCopiarPermisos = async () => {
    if (permisosRequeridos.length === 0) return;
    try {
      await navigator.clipboard.writeText(permisosRequeridos.join(','));
      toast.success('Lista de permisos copiada al portapapeles.');
    } catch {
      toast.error('No se pudo copiar automáticamente.');
    }
  };

  const handleCopiarAppUrl = async () => {
    try {
      await navigator.clipboard.writeText('https://www.gesicomm.com/configuracion?tab=integracion&proveedor=shopify');
      toast.success('URL de la app copiada al portapapeles.');
    } catch {
      toast.error('No se pudo copiar automáticamente.');
    }
  };

  const ejecutarSync = async (tipo, fn, shopifyTiendaId) => {
    setSyncingAction(`${tipo}-${shopifyTiendaId}`);
    try {
      const res = await fn(shopifyTiendaId);
      if (tipo === 'todo') {
        toast.success(
          `Sincronizados ${res.productos?.procesados || 0} productos, ${res.stock?.actualizados || 0} stocks y ${res.clientes?.procesados || 0} clientes. Los pedidos se están importando.`
        );
      } else if (tipo === 'pedidos') {
        toast.success('Importando el historial de pedidos. Podés seguir el avance en la tarjeta de la tienda.');
      } else {
        const count = res.procesados ?? res.actualizados ?? 0;
        toast.success(`Sincronización de ${tipo} completada (${count}).`);
      }
      await cargarEstado();
      if (activeTab === 'pedidos') cargarPedidosShopify(shopifyTiendaId);
      if (activeTab === 'clientes') cargarClientesShopify(shopifyTiendaId, clienteQuery);
    } catch (err) {
      toast.error(err?.response?.data?.message || `Error al sincronizar ${tipo}.`);
    } finally {
      setSyncingAction('');
    }
  };

  const reintentarAvisos = async (shopifyTiendaId) => {
    setSyncingAction(`avisos-${shopifyTiendaId}`);
    try {
      const res = await shopifyService.reintentarAvisos(shopifyTiendaId);
      toast.success(res.reintentados === 1 ? 'Reintentando 1 cambio en Shopify.' : `Reintentando ${res.reintentados || 0} cambios en Shopify.`);
      await cargarEstado();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No se pudo reintentar.');
    } finally {
      setSyncingAction('');
    }
  };

  const handleFiltrarLogs = async (tipo) => {
    setFiltroTipo(tipo);
    try {
      const res = await shopifyService.listLogs(tipo ? { tipo } : {});
      setLogs(res.logs || []);
    } catch {
      toast.error('No pudimos filtrar el historial.');
    }
  };

  const handleDesconectar = async (shopifyTiendaId) => {
    setSyncingAction(`disconnect-${shopifyTiendaId}`);
    try {
      await shopifyService.disconnect(shopifyTiendaId);
      toast.success('Tienda Shopify desconectada.');
      setPedidos([]);
      setClientes([]);
      await cargarEstado();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Error al desconectar la tienda.');
    } finally {
      setSyncingAction('');
    }
  };

  if (cargandoSesion) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-fg-muted)', fontSize: '16px' }}>
        Cargando integración con Shopify...
      </div>
    );
  }

  if (!usuario) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--color-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
        <div style={{ ...cardStyle, maxWidth: '34rem', width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <ShoppingBag size={22} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: 'var(--color-fg)' }}>Conectar Shopify con Gesicom</h1>
              <p style={{ margin: '0.2rem 0 0', fontSize: '14px', color: 'var(--color-fg-muted)' }}>
                Sincronizá productos, stock, clientes, pedidos y ventas gratis con tu token de Shopify.
              </p>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: '16px', color: 'var(--color-fg-muted)', lineHeight: 1.55 }}>
            Iniciá sesión en tu cuenta de Gesicom para pegar el token de tu tienda Shopify, seguir la guía paso a paso y empezar a sincronizar tus pedidos, clientes y productos.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <Link
              to={`/login?redirect=${encodeURIComponent('/configuracion?tab=integracion&proveedor=shopify')}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.7rem 1.25rem', borderRadius: '10px', background: '#10b981', color: '#ffffff', fontWeight: 600, fontSize: '15px', textDecoration: 'none' }}
            >
              <Link2 size={16} />
              Iniciar sesión en Gesicom
            </Link>
            <Link to="/privacy" style={{ ...secondaryBtnStyle, textDecoration: 'none' }}>
              Privacidad y Términos
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1.5rem',
        ...(embeddedInSettings ? {} : { maxWidth: '64rem', margin: '0 auto', padding: '1.5rem' }),
      }}
    >
      {/* Cabecera */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <ShoppingBag size={22} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-fg)' }}>
              Integración con Shopify
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '14px', color: 'var(--color-fg-muted)' }}>
              Conectá tu tienda Shopify usando tu Token de API de administración (sin costo ni aprobaciones externas).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={cargarEstado}
          disabled={loading}
          style={{ ...secondaryBtnStyle, opacity: loading ? 0.6 : 1 }}
        >
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          Actualizar
        </button>
      </div>

      {/* Guía paso a paso */}
      <div className="card" style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => setMostrarGuia((prev) => !prev)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            padding: '1.25rem 1.5rem',
            background: 'transparent',
            border: 'none',
            textAlign: 'left',
            cursor: 'pointer',
            color: 'var(--color-fg)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <HelpCircle size={20} color="#10b981" style={{ flexShrink: 0 }} />
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--color-fg)' }}>
                ¿Cómo obtener tu Token de Shopify en 2 minutos? (Paso a paso)
              </h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '14px', color: 'var(--color-fg-muted)' }}>
                No necesitás pagar ni esperar aprobaciones: creás una app personalizada dentro de tu propio Shopify.
              </p>
            </div>
          </div>
          {mostrarGuia ? <ChevronUp size={18} color="var(--color-fg-muted)" /> : <ChevronDown size={18} color="var(--color-fg-muted)" />}
        </button>

        {mostrarGuia && (
          <div style={{ padding: '0 1.5rem 1.5rem', borderTop: '1px solid color-mix(in srgb, var(--color-fg) 8%, transparent)', paddingTop: '1.25rem', fontSize: '15px', color: 'var(--color-fg-muted)', lineHeight: 1.6 }}>
            <div style={{ marginBottom: '1.5rem' }}>
              <p style={{ margin: '0 0 0.6rem', fontSize: '16px', fontWeight: 600, color: 'var(--color-fg)' }}>
                Mirá el video: cómo sacar los tokens de Shopify
              </p>
              <div style={{ position: 'relative', width: '100%', maxWidth: '720px', aspectRatio: '16 / 9', borderRadius: '12px', overflow: 'hidden', background: '#000', border: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)' }}>
                <iframe
                  src={VIDEO_TOKENS_SHOPIFY}
                  title="Cómo sacar los tokens de Shopify para conectar con Gesicom"
                  loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                />
              </div>
              <p style={{ margin: '0.5rem 0 0', fontSize: '14px', color: 'var(--color-fg-subtle)' }}>
                ¿No se reproduce? <a href={VIDEO_TOKENS_SHOPIFY_URL} target="_blank" rel="noopener noreferrer" style={{ color: '#10b981', fontWeight: 600 }}>Abrilo en YouTube</a>. Abajo tenés los mismos pasos por escrito.
              </p>
            </div>
            <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <li>
                Entrá a tu panel de Shopify (<strong style={{ color: 'var(--color-fg)' }}>admin.shopify.com</strong>) y hacé clic en{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Configuración</strong> (abajo a la izquierda).
                <div style={{ fontSize: '13.5px', color: 'var(--color-fg-subtle)', marginTop: '0.2rem' }}>
                  Arriba a la izquierda, debajo del nombre de tu tienda (o en <strong style={{ color: 'var(--color-fg)' }}>Configuración → Dominios</strong>), vas a ver tu dominio exacto <code style={{ color: 'var(--color-fg)' }}>tu-tienda.myshopify.com</code>.
                </div>
              </li>
              <li>
                En el menú izquierdo de <strong style={{ color: 'var(--color-fg)' }}>Configuración</strong>, hacé clic en{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Apps</strong> → botón{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Desarrollar apps</strong> → en la pantalla{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Desarrollo de apps</strong>, hacé clic en{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Desarrollar apps en Dev Dashboard</strong>.
              </li>
              <li>
                En el Dev Dashboard, andá a <strong style={{ color: 'var(--color-fg)' }}>Apps → Crear app → Crear app de forma manual</strong> y configurá todo en esa misma pantalla:
                <div style={{ fontSize: '13.5px', color: 'var(--color-fg-subtle)', marginTop: '0.3rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <span>• <strong style={{ color: 'var(--color-fg)' }}>Nombre de la app:</strong> <code style={{ color: 'var(--color-fg)' }}>Gesicom</code></span>
                  <span>
                    • <strong style={{ color: 'var(--color-fg)' }}>URL de la app:</strong>{' '}
                    <code style={{ color: 'var(--color-fg)', overflowWrap: 'anywhere' }}>https://www.gesicomm.com/configuracion?tab=integracion&amp;proveedor=shopify</code>{' '}
                    <button
                      type="button"
                      onClick={handleCopiarAppUrl}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', background: 'transparent', border: 'none', padding: 0, color: '#10b981', fontSize: '13px', fontWeight: 600, cursor: 'pointer', marginLeft: '0.35rem' }}
                    >
                      <Copy size={13} /> Copiar URL
                    </button>
                  </span>
                  <span>• <strong style={{ color: 'var(--color-fg)' }}>Desmarcá</strong> la casilla <strong style={{ color: 'var(--color-fg)' }}>Incrustar app en el panel de control de Shopify</strong>.</span>
                </div>
              </li>
              <li>
                En esa misma pantalla, bajá hasta <strong style={{ color: 'var(--color-fg)' }}>Acceso a la API → Alcances</strong>, pegá estos permisos (con el botón de abajo), y hacé clic en{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Crear app → Lanzar</strong>:
                <div style={{ marginTop: '0.65rem', padding: '0.9rem', borderRadius: '10px', background: 'color-mix(in srgb, var(--color-fg) 4%, transparent)', border: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)' }}>
                  {permisosRequeridos.length === 0 ? (
                    <span style={{ fontSize: '14px', color: 'var(--color-fg-subtle)' }}>Cargando permisos configurados...</span>
                  ) : (
                    <>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.75rem' }}>
                        {permisosRequeridos.map((scope) => (
                          <code
                            key={scope}
                            style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: '6px',
                              fontSize: '12.5px',
                              background: 'color-mix(in srgb, var(--color-fg) 8%, transparent)',
                              border: '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
                              color: 'var(--color-fg)',
                            }}
                          >
                            {scope}
                          </code>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleCopiarPermisos}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'transparent', border: 'none', padding: 0, color: '#10b981', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}
                      >
                        <Copy size={15} />
                        Copiar lista de permisos
                      </button>
                    </>
                  )}
                </div>
              </li>
              <li>
                Después de <strong style={{ color: 'var(--color-fg)' }}>Lanzar</strong>, hacé clic en{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Panel general</strong> en el menú izquierdo, buscá la tarjeta{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Instalaciones → App de prueba</strong> (puede tardar unos segundos en cargar), elegí tu tienda y tocá <strong style={{ color: 'var(--color-fg)' }}>Instalar</strong>.
                <div style={{ fontSize: '13.5px', color: 'var(--color-fg-subtle)', marginTop: '0.2rem' }}>
                  Al instalar se abrirá Gesicom automáticamente con tu dominio ya cargado.
                </div>
              </li>
              <li>
                Volvé a la pestaña del <strong style={{ color: 'var(--color-fg)' }}>Dev Dashboard → Configuración → Credenciales</strong>, copiá tu{' '}
                <strong style={{ color: 'var(--color-fg)' }}>ID de cliente</strong> y revelá/copiá tu{' '}
                <strong style={{ color: 'var(--color-fg)' }}>Secreto del cliente</strong> (ícono del ojo) para pegarlos abajo.
              </li>
            </ol>
          </div>
        )}
      </div>

      {/* Formulario de conexión */}
      <form onSubmit={handleConectar} className="card" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <KeyRound size={18} color="#10b981" />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--color-fg)' }}>
              Conectar tu tienda Shopify
            </h3>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setModoConexion('credentials')}
              style={{
                ...secondaryBtnStyle,
                padding: '0.4rem 0.75rem',
                fontSize: '13px',
                background: modoConexion === 'credentials' ? 'rgba(16, 185, 129, 0.14)' : 'transparent',
                borderColor: modoConexion === 'credentials' ? '#10b981' : 'color-mix(in srgb, var(--color-fg) 14%, transparent)',
                color: modoConexion === 'credentials' ? '#10b981' : 'var(--color-fg-muted)',
              }}
            >
              ID y Secreto (Dev Dashboard)
            </button>
            <button
              type="button"
              onClick={() => setModoConexion('token')}
              style={{
                ...secondaryBtnStyle,
                padding: '0.4rem 0.75rem',
                fontSize: '13px',
                background: modoConexion === 'token' ? 'rgba(16, 185, 129, 0.14)' : 'transparent',
                borderColor: modoConexion === 'token' ? '#10b981' : 'color-mix(in srgb, var(--color-fg) 14%, transparent)',
                color: modoConexion === 'token' ? '#10b981' : 'var(--color-fg-muted)',
              }}
            >
              Token heredado (shpat_)
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-fg)' }}>
              Dominio de tu tienda Shopify
            </label>
            <input
              type="text"
              value={shopInput}
              onChange={(e) => setShopInput(e.target.value)}
              placeholder="mi-tienda.myshopify.com"
              style={inputStyle}
            />
            <span style={{ fontSize: '13px', color: 'var(--color-fg-subtle)' }}>
              Usá el dominio interno de Shopify (ej: <code>mi-tienda.myshopify.com</code>).
            </span>
          </div>

          {modoConexion === 'credentials' ? (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-fg)' }}>
                  ID de cliente (Client ID)
                </label>
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder="61a932c262d84dffd7b2..."
                  style={inputStyle}
                />
                <span style={{ fontSize: '13px', color: 'var(--color-fg-subtle)' }}>
                  Copiado desde <strong>Configuración → Credenciales</strong> en Dev Dashboard.
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-fg)' }}>
                  Secreto del cliente (Client Secret)
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={clientSecretInput}
                    onChange={(e) => setClientSecretInput(e.target.value)}
                    placeholder="shpss_xxxxxxxxxxxxxxxxxxxxxxxx"
                    style={{ ...inputStyle, paddingRight: '2.5rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    aria-label={showSecret ? 'Ocultar secreto' : 'Mostrar secreto'}
                    style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--color-fg-muted)', cursor: 'pointer', padding: 0, display: 'flex' }}
                  >
                    {showSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <span style={{ fontSize: '13px', color: 'var(--color-fg-subtle)' }}>
                  Se guarda cifrado y Gesicom renueva el acceso automáticamente.
                </span>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-fg)' }}>
                Admin API Access Token
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="shpat_xxxxxxxxxxxxxxxxxxxxxxxx"
                  style={{ ...inputStyle, paddingRight: '2.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
                  style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--color-fg-muted)', cursor: 'pointer', padding: 0, display: 'flex' }}
                >
                  {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <span style={{ fontSize: '13px', color: 'var(--color-fg-subtle)' }}>
                Solo para apps personalizadas heredadas que muestran <code>shpat_...</code>.
              </span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={syncingAction === 'connect-token' || syncingAction === 'connect-credentials'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 1.25rem',
              borderRadius: '10px',
              border: 'none',
              background: '#10b981',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 600,
              cursor: 'pointer',
              opacity: (syncingAction === 'connect-token' || syncingAction === 'connect-credentials') ? 0.6 : 1,
            }}
          >
            <KeyRound size={16} />
            {(syncingAction === 'connect-token' || syncingAction === 'connect-credentials') ? 'Validando conexión...' : 'Conectar tienda'}
          </button>
        </div>
      </form>

      {/* Tiendas conectadas */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--color-fg)' }}>
          Tiendas conectadas
        </h3>

        {tiendasConectadas.length === 0 ? (
          <div className="card" style={{ ...cardStyle, color: 'var(--color-fg-muted)', fontSize: '15px' }}>
            Todavía no tenés ninguna tienda Shopify conectada. Seguí los 6 pasos de arriba para conectar la tuya.
          </div>
        ) : (
          tiendasConectadas.map((tienda) => (
            <div key={tienda.id} className="card" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--color-fg)' }}>
                      {tienda.shop_name || tienda.shop_domain}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.65rem', borderRadius: '999px', fontSize: '12.5px', fontWeight: 600, background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                      <CheckCircle2 size={13} />
                      Conectada
                    </span>
                  </div>
                  <p style={{ margin: '0.3rem 0 0', fontSize: '14px', color: 'var(--color-fg-muted)' }}>
                    {tienda.shop_domain}
                    {tienda.currency ? ` · Moneda: ${tienda.currency}` : ''}
                    {tienda.ultima_sincronizacion_at
                      ? ` · Última sincronización: ${new Date(tienda.ultima_sincronizacion_at).toLocaleString()}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDesconectar(tienda.id)}
                  disabled={Boolean(syncingAction)}
                  style={{ ...secondaryBtnStyle, borderColor: 'rgba(244, 63, 94, 0.35)', color: '#f43f5e' }}
                >
                  <Unlink size={15} />
                  Desconectar
                </button>
              </div>

              <CotizacionTienda
                tienda={tienda}
                deshabilitado={Boolean(syncingAction)}
                onGuardar={(cambios) => guardarCotizacion(tienda.id, cambios)}
                onActualizar={() => actualizarCotizacionAhora(tienda.id)}
              />

              <AvisosShopifyAviso
                avisos={tienda.avisos_a_shopify}
                deshabilitado={Boolean(syncingAction)}
                onReintentar={() => reintentarAvisos(tienda.id)}
              />

              <ImportacionPedidosAviso
                importacion={tienda.importacion_pedidos}
                deshabilitado={Boolean(syncingAction)}
                onContinuar={() => ejecutarSync('pedidos', shopifyService.syncPedidos, tienda.id)}
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.65rem' }}>
                <button
                  type="button"
                  onClick={() => ejecutarSync('todo', shopifyService.syncTodo, tienda.id)}
                  disabled={Boolean(syncingAction)}
                  style={{ ...secondaryBtnStyle, background: '#10b981', borderColor: '#10b981', color: '#ffffff', fontWeight: 600 }}
                >
                  <RefreshCw size={15} style={syncingAction === `todo-${tienda.id}` ? { animation: 'spin 0.9s linear infinite' } : undefined} />
                  Sincronizar todo
                </button>
                <button
                  type="button"
                  onClick={() => ejecutarSync('productos', shopifyService.syncProductos, tienda.id)}
                  disabled={Boolean(syncingAction)}
                  style={secondaryBtnStyle}
                >
                  <Package size={15} />
                  Productos
                </button>
                <button
                  type="button"
                  onClick={() => ejecutarSync('stock', shopifyService.syncStock, tienda.id)}
                  disabled={Boolean(syncingAction)}
                  style={secondaryBtnStyle}
                >
                  <Boxes size={15} />
                  Stock
                </button>
                <button
                  type="button"
                  onClick={() => ejecutarSync('clientes', shopifyService.syncClientes, tienda.id)}
                  disabled={Boolean(syncingAction)}
                  style={secondaryBtnStyle}
                >
                  <Users size={15} />
                  Clientes
                </button>
                <button
                  type="button"
                  onClick={() => ejecutarSync('pedidos', shopifyService.syncPedidos, tienda.id)}
                  disabled={Boolean(syncingAction) || tienda.importacion_pedidos?.estado === 'en_curso'}
                  style={secondaryBtnStyle}
                >
                  <ShoppingCart size={15} />
                  Pedidos y ventas
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pedidos, Clientes e Historial */}
      {tiendaActiva && (
        <div className="card" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)', paddingBottom: '0.85rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {[
                { id: 'pedidos', label: 'Pedidos de Shopify', Icon: ShoppingCart },
                { id: 'clientes', label: 'Clientes de Shopify', Icon: Users },
                { id: 'logs', label: 'Historial', Icon: RefreshCw },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  style={{
                    ...secondaryBtnStyle,
                    background: activeTab === id ? 'color-mix(in srgb, var(--color-primary) 16%, transparent)' : 'transparent',
                    borderColor: activeTab === id ? 'var(--color-primary)' : 'color-mix(in srgb, var(--color-fg) 12%, transparent)',
                    color: activeTab === id ? 'var(--color-primary-text)' : 'var(--color-fg-muted)',
                  }}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'clientes' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  cargarClientesShopify(tiendaActiva.id, clienteQuery);
                }}
                style={{ display: 'flex', gap: '0.5rem' }}
              >
                <input
                  type="text"
                  value={clienteQuery}
                  onChange={(e) => setClienteQuery(e.target.value)}
                  placeholder="Buscar cliente..."
                  style={{ ...inputStyle, width: 'auto', minWidth: '180px', padding: '0.45rem 0.75rem', fontSize: '14px' }}
                />
                <button type="submit" style={secondaryBtnStyle}>
                  <Search size={14} />
                  Buscar
                </button>
              </form>
            )}
          </div>

          {activeTab === 'pedidos' && (
            loadingTab ? (
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)' }}>Cargando pedidos desde Shopify...</p>
            ) : pedidos.length === 0 ? (
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)' }}>No hay pedidos recientes en esta tienda.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '14px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)', color: 'var(--color-fg-muted)' }}>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Pedido</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Fecha</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Cliente</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Pago</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Envío</th>
                      <th style={{ padding: '0.6rem 0' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pedidos.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 6%, transparent)', color: 'var(--color-fg)' }}>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', fontWeight: 600 }}>{p.name}</td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', color: 'var(--color-fg-muted)', whiteSpace: 'nowrap' }}>
                          {new Date(p.created_at).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0' }}>{p.customer_name}</td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', color: 'var(--color-fg-muted)' }}>{p.financial_status}</td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', color: 'var(--color-fg-muted)' }}>{p.fulfillment_status}</td>
                        <td style={{ padding: '0.65rem 0', fontWeight: 600 }}>{p.total_price} {p.currency}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'clientes' && (
            loadingTab ? (
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)' }}>Cargando clientes desde Shopify...</p>
            ) : clientes.length === 0 ? (
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)' }}>No encontramos clientes en esta tienda.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '14px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)', color: 'var(--color-fg-muted)' }}>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Nombre</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Email</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Teléfono</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Ciudad</th>
                      <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Pedidos</th>
                      <th style={{ padding: '0.6rem 0' }}>Total gastado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientes.map((c) => (
                      <tr key={c.id} style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 6%, transparent)', color: 'var(--color-fg)' }}>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', fontWeight: 600 }}>{c.name}</td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', color: 'var(--color-fg-muted)' }}>{c.email || '—'}</td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', color: 'var(--color-fg-muted)' }}>{c.phone || '—'}</td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', color: 'var(--color-fg-muted)' }}>{c.city || '—'}</td>
                        <td style={{ padding: '0.65rem 0.75rem 0.65rem 0' }}>{c.orders_count}</td>
                        <td style={{ padding: '0.65rem 0', fontWeight: 600 }}>
                          {formatGsVal(c.total_spent_gs ?? 0)}
                          {c.currency && String(c.currency).toUpperCase() !== 'PYG' && Number(c.total_spent) > 0 && (
                            <span style={{ marginLeft: '0.4rem', fontSize: '12.5px', fontWeight: 400, color: 'var(--color-fg-muted)' }}>
                              ({c.total_spent} {c.currency})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'logs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {['', 'credentials', 'token', 'productos', 'stock', 'clientes', 'pedidos', 'webhook', 'oauth'].map((tipo) => (
                  <button
                    key={tipo || 'todos'}
                    type="button"
                    onClick={() => handleFiltrarLogs(tipo)}
                    style={{
                      ...secondaryBtnStyle,
                      padding: '0.4rem 0.75rem',
                      fontSize: '13px',
                      background: filtroTipo === tipo ? 'color-mix(in srgb, var(--color-primary) 16%, transparent)' : 'transparent',
                      borderColor: filtroTipo === tipo ? 'var(--color-primary)' : 'color-mix(in srgb, var(--color-fg) 12%, transparent)',
                      color: filtroTipo === tipo ? 'var(--color-primary-text)' : 'var(--color-fg-muted)',
                    }}
                  >
                    {tipo || 'Todos'}
                  </button>
                ))}
              </div>
              {logs.length === 0 ? (
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--color-fg-muted)' }}>Sin eventos registrados todavía.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)', color: 'var(--color-fg-muted)' }}>
                        <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Fecha</th>
                        <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Tipo</th>
                        <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Estado</th>
                        <th style={{ padding: '0.6rem 0.75rem 0.6rem 0' }}>Cantidad</th>
                        <th style={{ padding: '0.6rem 0' }}>Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => (
                        <tr key={log.id} style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 6%, transparent)', color: 'var(--color-fg)' }}>
                          <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', color: 'var(--color-fg-muted)', whiteSpace: 'nowrap' }}>
                            {new Date(log.created_at || log.createdAt).toLocaleString()}
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem 0.65rem 0', fontWeight: 600 }}>{log.tipo}</td>
                          <td style={{ padding: '0.65rem 0.75rem 0.65rem 0' }}>
                            <span style={{ padding: '0.15rem 0.55rem', borderRadius: '999px', fontSize: '12px', fontWeight: 600, background: log.estado === 'ok' ? 'rgba(16, 185, 129, 0.14)' : log.estado === 'en_curso' ? 'color-mix(in srgb, var(--color-primary) 16%, transparent)' : log.estado === 'interrumpido' ? 'rgba(245, 158, 11, 0.16)' : 'rgba(244, 63, 94, 0.14)', color: log.estado === 'ok' ? '#10b981' : log.estado === 'en_curso' ? 'var(--color-primary-text, var(--color-primary))' : log.estado === 'interrumpido' ? '#b45309' : '#f43f5e' }}>
                              {({ en_curso: 'en curso', interrumpido: 'interrumpido' })[log.estado] || log.estado}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem 0.65rem 0' }}>{log.cantidad}</td>
                          <td style={{ padding: '0.65rem 0', color: 'var(--color-fg-muted)' }}>
                            {log.mensaje_error || (log.detalle ? JSON.stringify(log.detalle) : '—')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
