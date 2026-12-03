import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  ArrowLeft,
  KeyRound,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  Link2,
  Package,
  ShoppingCart,
  Warehouse,
  Webhook,
  Activity,
  BookOpen,
  AlertTriangle,
  Play,
  Settings,
  ShieldAlert,
  Search,
  ExternalLink,
  Loader,
  Globe,
} from 'lucide-react';
import { canalesIntegracionService } from '../../services/canalesIntegracionService';
import { apiOrigin } from '../../utils/apiBase';
import InstruccionesCatalogo from './InstruccionesCatalogo';
import InstruccionesIAPedidos from './InstruccionesIAPedidos';
import ImportarCatalogoRga from './ImportarCatalogoRga';
import './canalesIntegracion.css';

const SCOPES_DISPONIBLES = [
  { id: 'orders:write', label: 'Crear y actualizar pedidos (orders:write)' },
  { id: 'orders:read', label: 'Consultar pedidos, estados y tracking (orders:read)' },
  { id: 'products:read', label: 'Consultar catálogo y stock (products:read)' },
  { id: 'products:write', label: 'Sincronizar catálogo (products:write)' },
  { id: 'webhooks:manage', label: 'Gestionar webhooks (webhooks:manage)' },
];

const SECCIONES_DETALLE = [
  { id: 'general', label: 'Información general', Icon: Settings },
  { id: 'credenciales', label: 'Credenciales', Icon: KeyRound },
  { id: 'productos', label: 'Productos vinculados', Icon: Link2 },
  { id: 'pedidos', label: 'Pedidos sincronizados', Icon: ShoppingCart },
  { id: 'inventario', label: 'Inventario', Icon: Warehouse },
  { id: 'webhooks', label: 'Webhooks', Icon: Webhook },
  { id: 'eventos', label: 'Historial y errores', Icon: Activity },
  { id: 'docs', label: 'Documentación', Icon: BookOpen },
];

const TIPO_LABEL = {
  api_personalizada: 'API personalizada / Web propia',
  woocommerce: 'WooCommerce',
  shopify: 'Shopify',
  webhook: 'Webhook externo',
};

function formatearFecha(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return String(iso);
  }
}

export default function CanalesIntegracionHub({ puedeGestionar = true }) {
  const [cargando, setCargando] = useState(true);
  const [canales, setCanales] = useState([]);
  const [canalesVenta, setCanalesVenta] = useState([]);
  const [tiendaActiva, setTiendaActiva] = useState(null);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);

  const [mostrarCrear, setMostrarCrear] = useState(false);
  const [formNuevo, setFormNuevo] = useState({
    nombre: '',
    tipo: 'api_personalizada',
    canal_venta_id: '',
    origen_inventario: 'externo',
    politica_producto_no_encontrado: 'permitir_sin_vincular',
    estado_inicial_pedido: 'Pendiente',
    moneda_default: 'PYG',
  });
  const [guardandoNuevo, setGuardandoNuevo] = useState(false);

  const [canalActivoId, setCanalActivoId] = useState(null);
  const [seccion, setSeccion] = useState('general');

  // Estado de edición general/inventario
  const [formEdit, setFormEdit] = useState(null);
  const [guardandoEdit, setGuardandoEdit] = useState(false);

  // Credenciales
  const [credenciales, setCredenciales] = useState([]);
  const [nuevaKeyNombre, setNuevaKeyNombre] = useState('');
  const [nuevaKeyScopes, setNuevaKeyScopes] = useState(['orders:write', 'orders:read', 'products:read']);
  const [apiKeyRecienCreada, setApiKeyRecienCreada] = useState(null);
  const [copiadoKey, setCopiadoKey] = useState('');

  // Productos vinculados
  const [productosCanal, setProductosCanal] = useState([]);
  const [filtroProdEstado, setFiltroProdEstado] = useState('');
  const [filtroProdQ, setFiltroProdQ] = useState('');
  const [catalogoOpciones, setCatalogoOpciones] = useState([]);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [mapeoEnEdicion, setMapeoEnEdicion] = useState(null);
  const [productoSeleccionadoId, setProductoSeleccionadoId] = useState('');
  const [varianteSeleccionadaId, setVarianteSeleccionadaId] = useState('');
  const [procesandoProd, setProcesandoProd] = useState(false);

  // Pedidos y eventos
  const [pedidosCanal, setPedidosCanal] = useState([]);
  const [pedidosPagina, setPedidosPagina] = useState(1);
  const [pedidosPorPagina, setPedidosPorPagina] = useState(25);
  const [pedidosPaginacion, setPedidosPaginacion] = useState({ total: 0, total_pages: 1 });
  const [cargandoPedidos, setCargandoPedidos] = useState(false);
  const [eventosCanal, setEventosCanal] = useState([]);
  const [filtroEventoEstado, setFiltroEventoEstado] = useState('');
  const [probandoRecepcion, setProbandoRecepcion] = useState(false);
  const [resultadoPrueba, setResultadoPrueba] = useState(null);

  // Webhooks salientes (Fase 3)
  const [webhooksSubs, setWebhooksSubs] = useState([]);
  const [webhooksEventosDisp, setWebhooksEventosDisp] = useState([]);
  const [webhooksEntregas, setWebhooksEntregas] = useState([]);
  const [filtroEntregaEstado, setFiltroEntregaEstado] = useState('');
  const [nuevoWhNombre, setNuevoWhNombre] = useState('');
  const [nuevoWhUrl, setNuevoWhUrl] = useState('');
  const [nuevoWhEventos, setNuevoWhEventos] = useState(['order.confirmed', 'order.dispatched', 'order.delivered', 'order.cancelled']);
  const [whSecretRecienCreado, setWhSecretRecienCreado] = useState(null);

  // Webhooks entrantes personalizados (Fase 4)
  const [inboxEntrante, setInboxEntrante] = useState([]);
  const [tieneSecretoEntrante, setTieneSecretoEntrante] = useState(false);
  const [secretoEntrantePrefijo, setSecretoEntrantePrefijo] = useState(null);
  const [secretoEntranteRecienCreado, setSecretoEntranteRecienCreado] = useState(null);
  const [mapeoJsonTexto, setMapeoJsonTexto] = useState('');

  const canalActivo = useMemo(
    () => canales.find((c) => c.id === canalActivoId) || null,
    [canales, canalActivoId],
  );

  const endpointBase = useMemo(() => `${apiOrigin()}/api/v1`, []);
  // URLs absolutas: apiOrigin() puede venir vacío cuando la API está en el mismo dominio.
  const endpointPedidos = useMemo(() => new URL(`${endpointBase}/orders`, window.location.origin).href, [endpointBase]);
  const webhookUrlActivo = canalActivo?.webhook_token
    ? new URL(`${apiOrigin()}/api/webhooks/custom/${canalActivo.webhook_token}`, window.location.origin).href
    : null;

  async function cargarCanales({ enSegundoPlano = false } = {}) {
    if (!enSegundoPlano) setCargando(true);
    setError(null);
    try {
      const data = await canalesIntegracionService.listar({});
      setCanales(data.canales || []);
      setCanalesVenta(data.canales_venta_disponibles || []);
      setTiendaActiva(data.tienda_activa || null);
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los canales de integración.');
    } finally {
      if (!enSegundoPlano) setCargando(false);
    }
  }

  useEffect(() => {
    cargarCanales();
  }, []);

  useEffect(() => {
    if (!canalActivo) return;
    setFormEdit({
      nombre: canalActivo.nombre || '',
      canal_venta_id: canalActivo.canal_venta_id || '',
      activo: Boolean(canalActivo.activo),
      origen_inventario: canalActivo.origen_inventario || 'externo',
      politica_producto_no_encontrado: canalActivo.politica_producto_no_encontrado || 'permitir_sin_vincular',
      estado_inicial_pedido: canalActivo.estado_inicial_pedido || 'Pendiente',
      moneda_default: canalActivo.moneda_default || 'PYG',
      cotizacion_modo: canalActivo.cotizacion_modo || 'auto',
      cotizacion_manual: canalActivo.cotizacion_manual || '',
    });
  }, [canalActivo]);

  useEffect(() => {
    if (!canalActivoId) return;
    if (seccion === 'credenciales') cargarCredenciales(canalActivoId);
    if (seccion === 'productos') cargarProductos(canalActivoId, filtroProdEstado, filtroProdQ);
    if (seccion === 'pedidos') cargarPedidos(canalActivoId, pedidosPagina, pedidosPorPagina);
    if (seccion === 'webhooks') cargarWebhooks(canalActivoId, filtroEntregaEstado);
    if (seccion === 'eventos') cargarEventos(canalActivoId, filtroEventoEstado);
  }, [canalActivoId, seccion, filtroProdEstado, filtroEventoEstado, filtroEntregaEstado, pedidosPagina, pedidosPorPagina]);
  async function cargarCredenciales(id) {
    try {
      const data = await canalesIntegracionService.listarCredenciales(id);
      setCredenciales(data.credenciales || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function cargarProductos(id, estado = '', q = '') {
    try {
      const data = await canalesIntegracionService.listarProductos(id, {
        estado_vinculacion: estado || undefined,
        q: q || undefined,
      });
      setProductosCanal(data.items || []);
    } catch (err) {
      setError(err.message);
    }
  }

  // Paginado en el servidor: trae solo la página pedida y el total real.
  async function cargarPedidos(id, page = 1, limit = 25) {
    setCargandoPedidos(true);
    try {
      const data = await canalesIntegracionService.listarPedidos(id, { page, limit });
      setPedidosCanal(data.items || []);
      setPedidosPaginacion({
        total: data.pagination?.total || 0,
        total_pages: Math.max(1, data.pagination?.total_pages || 1),
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setCargandoPedidos(false);
    }
  }

  async function cargarEventos(id, estado = '') {
    try {
      const data = await canalesIntegracionService.listarEventos(id, {
        estado: estado || undefined,
        limit: 40,
      });
      setEventosCanal(data.items || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function cargarWebhooks(id, estadoEntrega = '') {
    try {
      const [subsData, entData, inboxData] = await Promise.all([
        canalesIntegracionService.listarWebhooks(id),
        canalesIntegracionService.listarEntregasWebhook(id, { estado: estadoEntrega || undefined, limit: 30 }),
        canalesIntegracionService.listarInboxEntrante(id, { limit: 25 }),
      ]);
      setWebhooksSubs(subsData.suscripciones || []);
      setWebhooksEventosDisp(subsData.eventos_disponibles || []);
      setWebhooksEntregas(entData.items || []);
      setInboxEntrante(inboxData.items || []);
      setTieneSecretoEntrante(Boolean(inboxData.tiene_secreto_configurado));
      setSecretoEntrantePrefijo(inboxData.secreto_prefijo || null);
      const fm = inboxData.field_mapping || {};
      setMapeoJsonTexto(Object.keys(fm).length > 0 ? JSON.stringify(fm, null, 2) : '');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGenerarSecretoEntrante() {
    if (!canalActivo) return;
    if (tieneSecretoEntrante && !window.confirm('¿Rotar el secreto del webhook entrante? El secreto anterior dejará de funcionar.')) return;
    setError(null);
    try {
      const data = await canalesIntegracionService.generarSecretoEntrante(canalActivo.id);
      setSecretoEntranteRecienCreado(data.secret);
      await cargarWebhooks(canalActivo.id, filtroEntregaEstado);
      setAviso('Secreto de webhook entrante generado. Copialo ahora: se muestra una sola vez.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGuardarMapeoEntrante(e) {
    e.preventDefault();
    if (!canalActivo) return;
    setError(null);
    let parsed = {};
    if (mapeoJsonTexto.trim()) {
      try {
        parsed = JSON.parse(mapeoJsonTexto);
      } catch {
        setError('El JSON de mapeo de campos tiene un error de sintaxis.');
        return;
      }
    }
    try {
      await canalesIntegracionService.guardarMapeoEntrante(canalActivo.id, parsed);
      setAviso('Mapeo de campos del webhook entrante guardado.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReprocesarInbox(inboxId) {
    if (!canalActivo) return;
    setError(null);
    try {
      await canalesIntegracionService.reprocesarInboxEntrante(canalActivo.id, inboxId);
      await cargarWebhooks(canalActivo.id, filtroEntregaEstado);
      await cargarCanales();
      setAviso('Evento entrante reprocesado correctamente.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCrearWebhook(e) {
    e.preventDefault();
    if (!canalActivo) return;
    setError(null);
    setAviso(null);
    try {
      const data = await canalesIntegracionService.crearWebhook(canalActivo.id, {
        nombre: nuevoWhNombre.trim() || `Webhook ${canalActivo.nombre}`,
        url: nuevoWhUrl.trim(),
        eventos: nuevoWhEventos,
      });
      setWhSecretRecienCreado(data.secret);
      setNuevoWhNombre('');
      setNuevoWhUrl('');
      await cargarWebhooks(canalActivo.id, filtroEntregaEstado);
      setAviso('Webhook saliente creado. Copiá el secreto HMAC ahora: se muestra una sola vez.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleProbarWebhook(subId) {
    if (!canalActivo) return;
    setError(null);
    try {
      const data = await canalesIntegracionService.probarWebhook(canalActivo.id, subId);
      await cargarWebhooks(canalActivo.id, filtroEntregaEstado);
      if (data.estado === 'entregado') {
        setAviso(`Evento de prueba entregado correctamente (HTTP ${data.status}).`);
      } else {
        setError(`El destino respondió con error: ${data.error || data.estado}`);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleEliminarWebhook(subId) {
    if (!canalActivo || !window.confirm('¿Eliminar esta suscripción de webhook saliente?')) return;
    setError(null);
    try {
      await canalesIntegracionService.eliminarWebhook(canalActivo.id, subId);
      await cargarWebhooks(canalActivo.id, filtroEntregaEstado);
      setAviso('Suscripción eliminada.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReintentarEntrega(entregaId) {
    if (!canalActivo) return;
    setError(null);
    try {
      await canalesIntegracionService.reintentarEntregaWebhook(canalActivo.id, entregaId);
      await cargarWebhooks(canalActivo.id, filtroEntregaEstado);
      setAviso('Entrega reencolada para reintento.');
    } catch (err) {
      setError(err.message);
    }
  }

  function toggleEventoWebhook(evId) {
    setNuevoWhEventos((prev) => (prev.includes(evId) ? prev.filter((x) => x !== evId) : [...prev, evId]));
  }

  async function handleCrearCanal(e) {
    e.preventDefault();
    if (!formNuevo.nombre.trim()) return setError('Ingresá un nombre para la conexión.');
    setGuardandoNuevo(true);
    setError(null);
    setAviso(null);
    try {
      const data = await canalesIntegracionService.crear({
        ...formNuevo,
        canal_venta_id: formNuevo.canal_venta_id ? Number(formNuevo.canal_venta_id) : undefined,
      });
      setMostrarCrear(false);
      setFormNuevo({
        nombre: '',
        tipo: 'api_personalizada',
        canal_venta_id: '',
        origen_inventario: 'externo',
        politica_producto_no_encontrado: 'permitir_sin_vincular',
        estado_inicial_pedido: 'Pendiente',
        moneda_default: 'PYG',
      });
      await cargarCanales();
      if (data?.canal?.id) {
        setCanalActivoId(data.canal.id);
        setSeccion('credenciales');
      }
      setAviso('Conexión creada. Copiá las instrucciones para IA de arriba: ya incluyen la URL de esta conexión y te guían para configurar tu web por webhook o por API.');
    } catch (err) {
      setError(err.message || 'No se pudo crear el canal.');
    } finally {
      setGuardandoNuevo(false);
    }
  }

  async function handleGuardarEdit(e) {
    e.preventDefault();
    if (!canalActivo || !formEdit) return;
    setGuardandoEdit(true);
    setError(null);
    setAviso(null);
    try {
      await canalesIntegracionService.actualizar(canalActivo.id, {
        ...formEdit,
        canal_venta_id: formEdit.canal_venta_id ? Number(formEdit.canal_venta_id) : undefined,
        cotizacion_manual: formEdit.cotizacion_manual ? Number(formEdit.cotizacion_manual) : null,
      });
      await cargarCanales();
      setAviso('Configuración guardada correctamente.');
    } catch (err) {
      setError(err.message || 'No se pudo guardar la configuración.');
    } finally {
      setGuardandoEdit(false);
    }
  }

  async function handleGenerarKey(e) {
    e.preventDefault();
    if (!canalActivo) return;
    setError(null);
    setAviso(null);
    try {
      const data = await canalesIntegracionService.generarCredencial(canalActivo.id, {
        nombre: nuevaKeyNombre.trim() || `API Key ${canalActivo.nombre}`,
        scopes: nuevaKeyScopes,
      });
      setApiKeyRecienCreada(data.api_key);
      setNuevaKeyNombre('');
      await cargarCredenciales(canalActivo.id);
      setAviso('API Key generada. Copiala ahora: no volverá a mostrarse.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRotarKey(credId) {
    if (!canalActivo) return;
    if (!window.confirm('¿Rotar esta API Key? La clave anterior seguirá vigente 24 horas para evitar cortes.')) return;
    setError(null);
    try {
      const data = await canalesIntegracionService.rotarCredencial(canalActivo.id, credId, { horas_gracia: 24 });
      setApiKeyRecienCreada(data.api_key);
      await cargarCredenciales(canalActivo.id);
      setAviso('Clave rotada. La anterior expirará automáticamente en 24 horas.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRevocarKey(credId) {
    if (!canalActivo) return;
    if (!window.confirm('¿Revocar esta API Key de forma inmediata? Los pedidos históricos no se pierden.')) return;
    setError(null);
    try {
      await canalesIntegracionService.revocarCredencial(canalActivo.id, credId);
      await cargarCredenciales(canalActivo.id);
      setAviso('API Key revocada.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleBuscarCatalogo(q) {
    setBusquedaCatalogo(q);
    if (!canalActivo) return;
    try {
      const data = await canalesIntegracionService.buscarCatalogo(canalActivo.id, q);
      setCatalogoOpciones(data.productos || []);
    } catch {
      // silencioso
    }
  }

  async function handleVincularManual(e) {
    e.preventDefault();
    if (!canalActivo || !mapeoEnEdicion || !productoSeleccionadoId) return;
    setProcesandoProd(true);
    setError(null);
    try {
      const data = await canalesIntegracionService.vincularProducto(canalActivo.id, {
        mapeo_id: mapeoEnEdicion.id,
        producto_id: Number(productoSeleccionadoId),
        variante_id: varianteSeleccionadaId ? Number(varianteSeleccionadaId) : null,
      });
      setMapeoEnEdicion(null);
      setProductoSeleccionadoId('');
      setVarianteSeleccionadaId('');
      await cargarProductos(canalActivo.id, filtroProdEstado, filtroProdQ);
      await cargarCanales();
      setAviso(`Producto vinculado correctamente (${data.items_pedidos_actualizados || 0} ítems pendientes actualizados).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesandoProd(false);
    }
  }

  async function handleCrearBorrador(mapeoId) {
    if (!canalActivo) return;
    setProcesandoProd(true);
    setError(null);
    try {
      await canalesIntegracionService.crearBorrador(canalActivo.id, { mapeo_id: mapeoId });
      await cargarProductos(canalActivo.id, filtroProdEstado, filtroProdQ);
      await cargarCanales();
      setAviso('Producto borrador creado y vinculado. Recordá configurar su costo e inventario en Productos.');
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesandoProd(false);
    }
  }

  async function handleAutovincular() {
    if (!canalActivo) return;
    setProcesandoProd(true);
    setError(null);
    try {
      const data = await canalesIntegracionService.autovincular(canalActivo.id);
      await cargarProductos(canalActivo.id, filtroProdEstado, filtroProdQ);
      await cargarCanales();
      setAviso(`Vinculación automática completada: ${data.vinculados} de ${data.evaluados} productos vinculados por SKU.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesandoProd(false);
    }
  }

  async function handleProbarRecepcion() {
    if (!canalActivo) return;
    setProbandoRecepcion(true);
    setError(null);
    setResultadoPrueba(null);
    try {
      const data = await canalesIntegracionService.probarRecepcion(canalActivo.id, {});
      setResultadoPrueba(data);
      await cargarCanales();
      setAviso(`Pedido de prueba ${data.order?.numero_pedido_visible || ''} recibido correctamente.`);
    } catch (err) {
      setError(err.message || 'La prueba de recepción devolvió un error.');
    } finally {
      setProbandoRecepcion(false);
    }
  }

  function copiarTexto(texto, id) {
    navigator.clipboard?.writeText(texto).then(() => {
      setCopiadoKey(id);
      setTimeout(() => setCopiadoKey(''), 2000);
    }).catch(() => {});
  }

  function toggleScope(scopeId) {
    setNuevaKeyScopes((prev) => (
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    ));
  }

  const ejemploJson = JSON.stringify({
    external_order_id: 'PED-1025',
    external_order_number: '#1025',
    customer: { name: 'Juan Pérez', phone: '+595981000000', email: 'juan@ejemplo.com' },
    shipping_address: { department: 'Central', city: 'Luque', address: 'Av. Principal 123' },
    items: [{ sku: 'PERFUME-001', name: 'Perfume Premium', quantity: 2, unit_price: 150000 }],
    currency: 'PYG',
    shipping_cost: 20000,
    total: 320000,
    payment_method: 'cash_on_delivery',
    payment_status: 'pending',
  }, null, 2);

  const ejemploCurl = `curl -X POST "${endpointBase}/orders" \\
  -H "Authorization: Bearer TU_GESICOM_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: PED-1025" \\
  -d '${ejemploJson.replace(/\n/g, ' ')}'`;

  const productoElegidoObj = catalogoOpciones.find((p) => String(p.id) === String(productoSeleccionadoId));

  if (cargando) {
    return (
      <div className="oms-hub gc-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '1rem 0' }}>
          <Loader size={18} className="spin-icon" />
          <span>Cargando canales de venta e integraciones…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="oms-hub gc-panel">
      {error && (
        <div className="oms-alert oms-alert-err">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      )}
      {aviso && (
        <div className="oms-alert oms-alert-ok">
          <Check size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{aviso}</span>
        </div>
      )}

      {/* VISTA HUB: LISTA DE CANALES */}
      {!canalActivo ? (
        <>
          <div className="oms-hub-header">
            <div>
              <h2 className="oms-hub-title">Canales de venta y conexiones externas</h2>
              <p className="oms-hub-desc">
                Conectá tu web propia o la tienda online que ya usás para que cada pedido nuevo caiga en Gesicom y lo gestiones desde acá.
                {tiendaActiva ? ` Unidad comercial activa: ${tiendaActiva.nombre}.` : ''}
              </p>
            </div>
            {puedeGestionar && (
              <button
                type="button"
                className="oms-btn oms-btn-primary"
                onClick={() => setMostrarCrear((v) => !v)}
              >
                <Plus size={16} />
                {mostrarCrear ? 'Cancelar' : 'Nueva conexión externa'}
              </button>
            )}
          </div>

          <InstruccionesIAPedidos
            destacado
            endpoint={endpointPedidos}
            ejemplo={ejemploJson}
          />

          {puedeGestionar && tiendaActiva && <ImportarCatalogoRga
            key={tiendaActiva.id}
            tienda={tiendaActiva}
            alTerminar={() => cargarCanales({ enSegundoPlano: true })}
          />}

          {mostrarCrear && (
            <form className="card" onSubmit={handleCrearCanal}>
              <h3 className="oms-canal-card-title" style={{ marginBottom: '1rem' }}>
                Crear nueva conexión de canal de venta
              </h3>
              <div className="oms-form-grid">
                <div className="oms-field">
                  <label htmlFor="oms-nuevo-nombre">Nombre de la conexión</label>
                  <input
                    id="oms-nuevo-nombre"
                    type="text"
                    placeholder="Ej: Mi web propia, Tienda online"
                    value={formNuevo.nombre}
                    onChange={(e) => setFormNuevo((p) => ({ ...p, nombre: e.target.value }))}
                    required
                  />
                </div>
                <div className="oms-field">
                  <label htmlFor="oms-nuevo-tipo">Tipo de integración</label>
                  <select
                    id="oms-nuevo-tipo"
                    value={formNuevo.tipo}
                    onChange={(e) => setFormNuevo((p) => ({ ...p, tipo: e.target.value }))}
                  >
                    <option value="api_personalizada">API personalizada / Web propia</option>
                    <option value="webhook">Webhook personalizado (n8n / Make / Zapier / Web)</option>
                  </select>
                </div>
                <div className="oms-field">
                  <label htmlFor="oms-nuevo-cv">Canal de venta en reportes</label>
                  <select
                    id="oms-nuevo-cv"
                    value={formNuevo.canal_venta_id}
                    onChange={(e) => setFormNuevo((p) => ({ ...p, canal_venta_id: e.target.value }))}
                  >
                    <option value="">Automático según tipo</option>
                    {canalesVenta.map((cv) => (
                      <option key={cv.id} value={cv.id}>{cv.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="oms-field">
                  <label htmlFor="oms-nuevo-inv">Administración de inventario</label>
                  <select
                    id="oms-nuevo-inv"
                    value={formNuevo.origen_inventario}
                    onChange={(e) => setFormNuevo((p) => ({ ...p, origen_inventario: e.target.value }))}
                  >
                    <option value="externo">Inventario externo (sugerido — Gesicom no descuenta stock)</option>
                    <option value="interno">Inventario interno en Gesicom (requiere productos vinculados)</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button type="button" className="oms-btn" onClick={() => setMostrarCrear(false)}>
                  Cancelar
                </button>
                <button type="submit" className="oms-btn oms-btn-primary" disabled={guardandoNuevo}>
                  {guardandoNuevo ? 'Creando…' : 'Crear conexión'}
                </button>
              </div>
            </form>
          )}

          {canales.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
              <Globe size={32} style={{ margin: '0 auto 0.75rem', color: 'var(--color-fg-muted)' }} />
              <h3 className="oms-canal-card-title" style={{ marginBottom: '0.5rem' }}>
                Todavía no conectaste canales externos
              </h3>
              <p className="oms-hub-desc" style={{ margin: '0 auto 1.25rem' }}>
                Creá tu primera conexión para recibir automáticamente en Gestión Comercial los pedidos de tu web o tienda online.
              </p>
              {puedeGestionar && (
                <button type="button" className="oms-btn oms-btn-primary" onClick={() => setMostrarCrear(true)}>
                  <Plus size={16} />
                  Conectar mi primer canal
                </button>
              )}
            </div>
          ) : (
            <div className="oms-grid-canales">
              {canales.map((c) => (
                <div key={c.id} className="oms-canal-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'flex-start' }}>
                    <div>
                      <h3 className="oms-canal-card-title">{c.nombre}</h3>
                      <p className="oms-help">{TIPO_LABEL[c.tipo] || c.tipo}</p>
                    </div>
                    <span className={`oms-badge ${c.activo ? 'oms-badge-ok' : 'oms-badge-muted'}`}>
                      {c.activo ? 'Activo' : 'Pausado'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    <span className="oms-badge oms-badge-muted">
                      Inventario: {c.origen_inventario === 'interno' ? 'Interno' : 'Externo'}
                    </span>
                    <span className="oms-badge oms-badge-muted">
                      {c.resumen?.pedidos_sincronizados || 0} pedidos
                    </span>
                    {(c.resumen?.productos_sin_vincular || 0) > 0 && (
                      <span className="oms-badge oms-badge-warn">
                        {c.resumen.productos_sin_vincular} sin vincular
                      </span>
                    )}
                    {(c.resumen?.eventos_error || 0) > 0 && (
                      <span className="oms-badge oms-badge-err">
                        {c.resumen.eventos_error} errores
                      </span>
                    )}
                  </div>

                  <p className="oms-help">
                    Última actividad: {formatearFecha(c.ultima_sincronizacion_at)}
                  </p>

                  <div style={{ marginTop: 'auto', paddingTop: '0.4rem' }}>
                    <button
                      type="button"
                      className="oms-btn"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setCanalActivoId(c.id);
                        setSeccion('general');
                        setPedidosPagina(1);
                        setApiKeyRecienCreada(null);
                        setResultadoPrueba(null);
                      }}
                    >
                      Administrar conexión
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        /* VISTA DETALLE DE CANAL CON LAS 8 SECCIONES */
        <>
          <div className="oms-hub-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button type="button" className="oms-btn" onClick={() => setCanalActivoId(null)}>
                <ArrowLeft size={15} />
                Volver
              </button>
              <div>
                <h2 className="oms-hub-title" style={{ marginBottom: 0 }}>{canalActivo.nombre}</h2>
                <p className="oms-help">
                  {TIPO_LABEL[canalActivo.tipo] || canalActivo.tipo} · Unidad comercial: {canalActivo.tienda_nombre || 'Activa'}
                </p>
              </div>
            </div>
            <span className={`oms-badge ${canalActivo.activo ? 'oms-badge-ok' : 'oms-badge-muted'}`}>
              {canalActivo.activo ? 'Conexión activa' : 'Conexión pausada'}
            </span>
          </div>

          <InstruccionesIAPedidos
            destacado
            endpoint={endpointPedidos}
            webhookUrl={webhookUrlActivo}
            ejemplo={ejemploJson}
            nombreConexion={canalActivo.nombre}
          />

          <div className="oms-tabs" role="tablist">
            {SECCIONES_DETALLE.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={seccion === id}
                className={`oms-tab ${seccion === id ? 'active' : ''}`}
                onClick={() => setSeccion(id)}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>

          {/* 1. INFORMACIÓN GENERAL */}
          {seccion === 'general' && formEdit && (
            <form className="card" onSubmit={handleGuardarEdit}>
              <h3 className="oms-canal-card-title" style={{ marginBottom: '1rem' }}>Información general</h3>
              <div className="oms-form-grid">
                <div className="oms-field">
                  <label htmlFor="edit-nombre">Nombre de la conexión</label>
                  <input
                    id="edit-nombre"
                    type="text"
                    value={formEdit.nombre}
                    onChange={(e) => setFormEdit((p) => ({ ...p, nombre: e.target.value }))}
                  />
                </div>
                <div className="oms-field">
                  <label htmlFor="edit-cv">Canal de venta en reportes</label>
                  <select
                    id="edit-cv"
                    value={formEdit.canal_venta_id}
                    onChange={(e) => setFormEdit((p) => ({ ...p, canal_venta_id: e.target.value }))}
                  >
                    {canalesVenta.map((cv) => (
                      <option key={cv.id} value={cv.id}>{cv.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="oms-field">
                  <label htmlFor="edit-moneda">Moneda por defecto</label>
                  <select
                    id="edit-moneda"
                    value={formEdit.moneda_default}
                    onChange={(e) => setFormEdit((p) => ({ ...p, moneda_default: e.target.value }))}
                  >
                    <option value="PYG">PYG (Guaraníes)</option>
                    <option value="USD">USD (Dólares)</option>
                    <option value="BRL">BRL (Reales)</option>
                    <option value="ARS">ARS (Pesos argentinos)</option>
                  </select>
                </div>
                <div className="oms-field">
                  <label htmlFor="edit-cotizacion">Cotización manual (si la moneda no es PYG)</label>
                  <input
                    id="edit-cotizacion"
                    type="number"
                    placeholder="Ej: 7800"
                    value={formEdit.cotizacion_manual}
                    onChange={(e) => setFormEdit((p) => ({ ...p, cotizacion_manual: e.target.value }))}
                  />
                </div>
              </div>
              <div className="oms-field" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.6rem' }}>
                <input
                  id="edit-activo"
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={formEdit.activo}
                  onChange={(e) => setFormEdit((p) => ({ ...p, activo: e.target.checked }))}
                />
                <label htmlFor="edit-activo" style={{ margin: 0 }}>
                  Conexión activa (desactivarla detiene nuevos pedidos sin perder historial)
                </label>
              </div>
              {puedeGestionar && (
                <button type="submit" className="oms-btn oms-btn-primary" disabled={guardandoEdit}>
                  {guardandoEdit ? 'Guardando…' : 'Guardar cambios'}
                </button>
              )}
            </form>
          )}

          {/* 2. CREDENCIALES */}
          {seccion === 'credenciales' && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="oms-alert oms-alert-warn">
                <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Seguridad obligatoria:</strong> Usá tu API Key únicamente desde el servidor backend de tu sitio web o desde una plataforma de automatización (n8n, Make, Zapier). <strong>Nunca expongas una API Key en HTML ni JavaScript público del navegador.</strong>
                </div>
              </div>

              {apiKeyRecienCreada && (
                <div className="oms-alert oms-alert-ok" style={{ flexDirection: 'column', gap: '0.5rem' }}>
                  <strong>Copiá tu nueva API Key (se muestra una sola vez):</strong>
                  <div style={{ display: 'flex', gap: '0.5rem', width: '100%', flexWrap: 'wrap' }}>
                    <code style={{ flex: 1, padding: '0.5rem', background: 'var(--color-canvas)', borderRadius: 6, wordBreak: 'break-all' }}>
                      {apiKeyRecienCreada}
                    </code>
                    <button type="button" className="oms-btn" onClick={() => copiarTexto(apiKeyRecienCreada, 'newkey')}>
                      {copiadoKey === 'newkey' ? <Check size={15} /> : <Copy size={15} />}
                      {copiadoKey === 'newkey' ? 'Copiada' : 'Copiar'}
                    </button>
                  </div>
                </div>
              )}

              {puedeGestionar && (
                <form onSubmit={handleGenerarKey} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '1rem' }}>
                  <h3 className="oms-canal-card-title" style={{ marginBottom: '0.75rem' }}>Generar nueva API Key</h3>
                  <div className="oms-field">
                    <label htmlFor="key-nombre">Etiqueta de la clave</label>
                    <input
                      id="key-nombre"
                      type="text"
                      placeholder="Ej: Servidor Producción"
                      value={nuevaKeyNombre}
                      onChange={(e) => setNuevaKeyNombre(e.target.value)}
                    />
                  </div>
                  <div className="oms-field">
                    <label>Permisos (scopes)</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {SCOPES_DISPONIBLES.map((sc) => (
                        <label key={sc.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 400 }}>
                          <input
                            type="checkbox"
                            style={{ width: 'auto' }}
                            checked={nuevaKeyScopes.includes(sc.id)}
                            onChange={() => toggleScope(sc.id)}
                          />
                          <span>{sc.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <button type="submit" className="oms-btn oms-btn-primary">
                    <KeyRound size={15} />
                    Generar API Key
                  </button>
                </form>
              )}

              <div className="oms-table-wrap">
                <table className="oms-table">
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Prefijo</th>
                      <th>Permisos</th>
                      <th>Estado</th>
                      <th>Última actividad</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {credenciales.length === 0 ? (
                      <tr><td colSpan={6}>Todavía no generaste API Keys para este canal.</td></tr>
                    ) : credenciales.map((cr) => (
                      <tr key={cr.id}>
                        <td>{cr.nombre}</td>
                        <td><code>{cr.api_key_prefix}…</code></td>
                        <td>{(cr.scopes || []).join(', ') || 'Legacy catálogo'}</td>
                        <td>
                          <span className={`oms-badge ${cr.activo ? 'oms-badge-ok' : 'oms-badge-err'}`}>
                            {cr.activo ? (cr.expira_at ? 'En rotación' : 'Activa') : 'Revocada'}
                          </span>
                        </td>
                        <td>{formatearFecha(cr.ultima_actividad_at)}</td>
                        <td>
                          {puedeGestionar && cr.activo && (
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <button type="button" className="oms-btn" onClick={() => handleRotarKey(cr.id)}>
                                <RefreshCw size={14} /> Rotar
                              </button>
                              <button type="button" className="oms-btn oms-btn-danger" onClick={() => handleRevocarKey(cr.id)}>
                                <Trash2 size={14} /> Revocar
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. PRODUCTOS VINCULADOS */}
          {seccion === 'productos' && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="oms-hub-header">
                <div>
                  <h3 className="oms-canal-card-title">Vinculación de productos y variantes</h3>
                  <p className="oms-help">
                    Vinculá SKUs externos con tu catálogo de Gesicom para controlar stock y calcular rentabilidad real.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" className="oms-btn" onClick={handleAutovincular} disabled={procesandoProd}>
                    <RefreshCw size={15} />
                    Autovincular por SKU
                  </button>
                  <Link to="/mi-catalogo" className="oms-btn" style={{ textDecoration: 'none' }}>
                    <ExternalLink size={15} />
                    Configurar costos e inventario
                  </Link>
                </div>
              </div>

              <div className="oms-form-grid">
                <div className="oms-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="prod-filtro-estado">Estado de vinculación</label>
                  <select
                    id="prod-filtro-estado"
                    value={filtroProdEstado}
                    onChange={(e) => setFiltroProdEstado(e.target.value)}
                  >
                    <option value="">Todos</option>
                    <option value="pendiente">Sin vincular (pendiente)</option>
                    <option value="vinculado">Vinculados</option>
                    <option value="borrador">Borradores</option>
                    <option value="error">Con error</option>
                  </select>
                </div>
                <div className="oms-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="prod-filtro-q">Buscar por SKU o nombre externo</label>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input
                      id="prod-filtro-q"
                      type="text"
                      placeholder="Ej: PERFUME-001"
                      value={filtroProdQ}
                      onChange={(e) => setFiltroProdQ(e.target.value)}
                    />
                    <button
                      type="button"
                      className="oms-btn"
                      onClick={() => cargarProductos(canalActivo.id, filtroProdEstado, filtroProdQ)}
                    >
                      <Search size={15} />
                    </button>
                  </div>
                </div>
              </div>

              {mapeoEnEdicion && (
                <form
                  onSubmit={handleVincularManual}
                  style={{ border: '1px solid var(--color-primary)', borderRadius: 10, padding: '1rem' }}
                >
                  <h4 style={{ margin: '0 0 0.75rem', fontSize: 16 }}>
                    Vincular manualmente: <strong>{mapeoEnEdicion.nombre_externo || mapeoEnEdicion.sku_externo}</strong> (SKU: <code>{mapeoEnEdicion.sku_externo}</code>)
                  </h4>
                  <div className="oms-form-grid">
                    <div className="oms-field">
                      <label htmlFor="buscar-cat">Buscar producto en Gesicom</label>
                      <input
                        id="buscar-cat"
                        type="text"
                        placeholder="Escribí nombre o SKU…"
                        value={busquedaCatalogo}
                        onChange={(e) => handleBuscarCatalogo(e.target.value)}
                      />
                    </div>
                    <div className="oms-field">
                      <label htmlFor="elegir-prod">Producto de Gesicom</label>
                      <select
                        id="elegir-prod"
                        value={productoSeleccionadoId}
                        onChange={(e) => {
                          setProductoSeleccionadoId(e.target.value);
                          setVarianteSeleccionadaId('');
                        }}
                        required
                      >
                        <option value="">Seleccioná un producto…</option>
                        {catalogoOpciones.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre} {p.sku ? `(${p.sku})` : ''} — Stock: {p.cantidad_disponible ?? 0}
                          </option>
                        ))}
                      </select>
                    </div>
                    {productoElegidoObj?.variantes?.length > 0 && (
                      <div className="oms-field">
                        <label htmlFor="elegir-var">Variante (opcional)</label>
                        <select
                          id="elegir-var"
                          value={varianteSeleccionadaId}
                          onChange={(e) => setVarianteSeleccionadaId(e.target.value)}
                        >
                          <option value="">Sin variante específica</option>
                          {productoElegidoObj.variantes.map((v) => (
                            <option key={v.id} value={v.id}>
                              Variante #{v.id} — Stock: {v.stock ?? 0}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="submit" className="oms-btn oms-btn-primary" disabled={procesandoProd}>
                      Confirmar vinculación
                    </button>
                    <button type="button" className="oms-btn" onClick={() => setMapeoEnEdicion(null)}>
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              <div className="oms-table-wrap">
                <table className="oms-table">
                  <thead>
                    <tr>
                      <th>Producto externo</th>
                      <th>SKU / ID externo</th>
                      <th>Estado</th>
                      <th>Producto en Gesicom</th>
                      <th>Costo / Rentabilidad</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productosCanal.length === 0 ? (
                      <tr><td colSpan={6}>No hay productos registrados todavía para este canal.</td></tr>
                    ) : productosCanal.map((item) => (
                      <tr key={item.id}>
                        <td>{item.nombre_externo || '—'}</td>
                        <td>
                          <code>{item.sku_externo}</code>
                          {item.external_product_id && (
                            <div className="oms-help">ID: {item.external_product_id}</div>
                          )}
                        </td>
                        <td>
                          <span className={`oms-badge ${
                            item.estado_vinculacion === 'vinculado' ? 'oms-badge-ok'
                              : item.estado_vinculacion === 'error' ? 'oms-badge-err'
                                : 'oms-badge-warn'
                          }`}>
                            {item.estado_vinculacion}
                          </span>
                          {item.ultimo_error && <div className="oms-help">{item.ultimo_error}</div>}
                        </td>
                        <td>
                          {item.producto ? (
                            <>
                              <strong>{item.producto.nombre}</strong>
                              <div className="oms-help">
                                SKU: {item.producto.sku || '—'} · Stock: {item.producto.cantidad_disponible ?? 0}
                                {item.variante_id ? ` · Var #${item.variante_id}` : ''}
                              </div>
                            </>
                          ) : 'Sin vincular'}
                        </td>
                        <td>
                          {item.producto ? (
                            item.producto.tiene_costo_configurado ? (
                              <span className="oms-badge oms-badge-ok">Costo configurado</span>
                            ) : (
                              <span className="oms-badge oms-badge-warn">Sin costo (sin margen definitivo)</span>
                            )
                          ) : (
                            <span className="oms-badge oms-badge-muted">Pendiente</span>
                          )}
                        </td>
                        <td>
                          {puedeGestionar && (
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="oms-btn"
                                onClick={() => {
                                  setMapeoEnEdicion(item);
                                  handleBuscarCatalogo(item.sku_externo || '');
                                }}
                              >
                                <Link2 size={14} /> Vincular
                              </button>
                              {!item.producto_id && (
                                <button
                                  type="button"
                                  className="oms-btn"
                                  disabled={procesandoProd}
                                  onClick={() => handleCrearBorrador(item.id)}
                                >
                                  <Package size={14} /> Crear borrador
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. PEDIDOS SINCRONIZADOS */}
          {seccion === 'pedidos' && (
            <div className="card">
              <h3 className="oms-canal-card-title" style={{ marginBottom: '1rem' }}>Pedidos sincronizados</h3>
              <div className="oms-table-wrap">
                <table className="oms-table">
                  <thead>
                    <tr>
                      <th>ID externo</th>
                      <th>Pedido Gesicom</th>
                      <th>Cliente</th>
                      <th>Estado</th>
                      <th className="oms-num">Monto (Gs.)</th>
                      <th>Vinculación</th>
                      <th>Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pedidosCanal.length === 0 ? (
                      <tr><td colSpan={7}>{cargandoPedidos ? 'Cargando pedidos…' : 'Todavía no ingresaron pedidos por este canal.'}</td></tr>
                    ) : pedidosCanal.map((p) => (
                      <tr key={p.id}>
                        <td><code>{p.external_order_number || p.external_order_id}</code></td>
                        <td>#{p.envio_id} (v{p.version})</td>
                        <td>{p.cliente}</td>
                        <td><span className="oms-badge oms-badge-muted">{p.estado}</span></td>
                        <td className="oms-num">{Number(p.monto_pyg || 0).toLocaleString('es-PY')}</td>
                        <td>
                          {p.items_sin_vincular > 0 ? (
                            <span className="oms-badge oms-badge-warn">{p.items_sin_vincular} sin vincular</span>
                          ) : (
                            <span className="oms-badge oms-badge-ok">Completo</span>
                          )}
                        </td>
                        <td>{p.fecha || formatearFecha(p.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pedidosPaginacion.total > 0 && (
                <div className="oms-paginacion" aria-label="Paginación de pedidos sincronizados">
                  <p className="oms-help" role="status">
                    Mostrando {((pedidosPagina - 1) * pedidosPorPagina) + 1}–{Math.min(pedidosPagina * pedidosPorPagina, pedidosPaginacion.total)} de {pedidosPaginacion.total.toLocaleString('es-PY')} pedidos
                  </p>
                  <div className="oms-paginacion__controles">
                    <label htmlFor="pedidos-por-pagina" className="oms-help">Por página</label>
                    <select
                      id="pedidos-por-pagina"
                      value={pedidosPorPagina}
                      onChange={(e) => { setPedidosPorPagina(Number(e.target.value)); setPedidosPagina(1); }}
                    >
                      {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <button
                      type="button"
                      className="oms-btn"
                      disabled={cargandoPedidos || pedidosPagina <= 1}
                      onClick={() => setPedidosPagina((p) => Math.max(1, p - 1))}
                    >
                      Anterior
                    </button>
                    <span className="oms-help">Página {pedidosPagina} de {pedidosPaginacion.total_pages}</span>
                    <button
                      type="button"
                      className="oms-btn"
                      disabled={cargandoPedidos || pedidosPagina >= pedidosPaginacion.total_pages}
                      onClick={() => setPedidosPagina((p) => Math.min(pedidosPaginacion.total_pages, p + 1))}
                    >
                      Siguiente
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. INVENTARIO */}
          {seccion === 'inventario' && formEdit && (
            <form className="card" onSubmit={handleGuardarEdit}>
              <h3 className="oms-canal-card-title" style={{ marginBottom: '0.75rem' }}>Reglas de inventario y vinculación</h3>
              <div className="oms-alert oms-alert-warn" style={{ marginBottom: '1rem' }}>
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Si elegís <strong>Inventario interno en Gesicom</strong>, no se podrán confirmar pedidos que contengan productos sin vincular al catálogo para proteger tu stock y rentabilidad.
                </span>
              </div>
              <div className="oms-form-grid">
                <div className="oms-field">
                  <label htmlFor="inv-origen">Quién administra el inventario</label>
                  <select
                    id="inv-origen"
                    value={formEdit.origen_inventario}
                    onChange={(e) => setFormEdit((p) => ({ ...p, origen_inventario: e.target.value }))}
                  >
                    <option value="externo">Externo (sugerido — Gesicom no reserva ni descuenta stock)</option>
                    <option value="interno">Interno en Gesicom (reserva al Confirmar, libera al Cancelar)</option>
                  </select>
                </div>
                <div className="oms-field">
                  <label htmlFor="inv-politica">Política cuando un producto no coincide por SKU</label>
                  <select
                    id="inv-politica"
                    value={formEdit.politica_producto_no_encontrado}
                    onChange={(e) => setFormEdit((p) => ({ ...p, politica_producto_no_encontrado: e.target.value }))}
                  >
                    <option value="permitir_sin_vincular">Permitir recibir pedido pendiente de vinculación</option>
                    <option value="crear_borrador">Crear producto borrador automáticamente</option>
                    <option value="rechazar">Rechazar el pedido (HTTP 409)</option>
                  </select>
                </div>
                <div className="oms-field">
                  <label htmlFor="inv-estado">Estado inicial del pedido recibido</label>
                  <select
                    id="inv-estado"
                    value={formEdit.estado_inicial_pedido}
                    onChange={(e) => setFormEdit((p) => ({ ...p, estado_inicial_pedido: e.target.value }))}
                  >
                    <option value="Pendiente">Pendiente (recomendado para confirmación comercial)</option>
                    <option value="Confirmado">Confirmado automáticamente</option>
                  </select>
                </div>
              </div>
              {puedeGestionar && (
                <button type="submit" className="oms-btn oms-btn-primary" disabled={guardandoEdit}>
                  {guardandoEdit ? 'Guardando…' : 'Guardar reglas de inventario'}
                </button>
              )}
            </form>
          )}

          {/* 6. WEBHOOKS */}
          {seccion === 'webhooks' && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 className="oms-canal-card-title">Webhooks entrantes (recibir pedidos) y salientes (notificar cambios)</h3>

              <div className="oms-field" style={{ marginBottom: 0 }}>
                <label>URL de tu Webhook entrante (POST con JSON)</label>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    readOnly
                    value={`${apiOrigin()}/api/webhooks/custom/${canalActivo.webhook_token || ''}`}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    className="oms-btn"
                    onClick={() => copiarTexto(`${apiOrigin()}/api/webhooks/custom/${canalActivo.webhook_token || ''}`, 'whtok')}
                  >
                    {copiadoKey === 'whtok' ? <Check size={15} /> : <Copy size={15} />}
                    {copiadoKey === 'whtok' ? 'Copiada' : 'Copiar URL'}
                  </button>
                  {puedeGestionar && (
                    <button type="button" className="oms-btn oms-btn-primary" onClick={handleGenerarSecretoEntrante}>
                      <KeyRound size={15} />
                      {tieneSecretoEntrante ? 'Rotar secreto entrante' : 'Generar secreto entrante'}
                    </button>
                  )}
                </div>
                <p className="oms-help">
                  Autenticá enviando el header <code>X-Webhook-Secret</code> (o firma HMAC en <code>X-Webhook-Signature</code> / <code>X-Gesicom-Signature</code>).
                  {secretoEntrantePrefijo ? ` Secreto activo: ${secretoEntrantePrefijo}…` : ' Todavía no generaste el secreto.'}
                </p>
              </div>

              {secretoEntranteRecienCreado && (
                <div className="oms-alert oms-alert-ok" style={{ flexDirection: 'column', gap: '0.5rem' }}>
                  <strong>Secreto del webhook entrante (copialo ahora, se muestra una sola vez):</strong>
                  <div style={{ display: 'flex', gap: '0.5rem', width: '100%', flexWrap: 'wrap' }}>
                    <code style={{ flex: 1, padding: '0.5rem', background: 'var(--color-canvas)', borderRadius: 6, wordBreak: 'break-all' }}>
                      {secretoEntranteRecienCreado}
                    </code>
                    <button type="button" className="oms-btn" onClick={() => copiarTexto(secretoEntranteRecienCreado, 'whinsec')}>
                      {copiadoKey === 'whinsec' ? <Check size={15} /> : <Copy size={15} />}
                      {copiadoKey === 'whinsec' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                </div>
              )}

              {puedeGestionar && (
                <form onSubmit={handleGuardarMapeoEntrante} style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                  <div className="oms-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="wh-mapeo-json">Mapeo de campos personalizado (opcional — dejá vacío si enviás el JSON estándar de Gesicom)</label>
                    <textarea
                      id="wh-mapeo-json"
                      rows={4}
                      placeholder='{"external_order_id": "order.id", "customer.name": "buyer.name", "customer.phone": "buyer.phone", "items": "lines", "total": "amount"}'
                      value={mapeoJsonTexto}
                      onChange={(e) => setMapeoJsonTexto(e.target.value)}
                      style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }}
                    />
                  </div>
                  <button type="submit" className="oms-btn">Guardar mapeo de campos</button>
                </form>
              )}

              {inboxEntrante.length > 0 && (
                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                  <h4 style={{ margin: '0 0 0.65rem', fontSize: 16 }}>Webhooks entrantes recibidos</h4>
                  <div className="oms-table-wrap">
                    <table className="oms-table">
                      <thead>
                        <tr>
                          <th>Fecha</th>
                          <th>Event ID</th>
                          <th>Estado</th>
                          <th>Error</th>
                          <th>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inboxEntrante.map((row) => (
                          <tr key={row.id}>
                            <td>{formatearFecha(row.created_at)}</td>
                            <td><code>{row.event_id}</code></td>
                            <td>
                              <span className={`oms-badge ${
                                row.status === 'processed' ? 'oms-badge-ok'
                                  : row.status === 'failed' ? 'oms-badge-err'
                                    : 'oms-badge-warn'
                              }`}>
                                {row.status}
                              </span>
                            </td>
                            <td>{row.error_message || '—'}</td>
                            <td>
                              {puedeGestionar && row.status === 'failed' && (
                                <button type="button" className="oms-btn" onClick={() => handleReprocesarInbox(row.id)}>
                                  <RefreshCw size={14} /> Reprocesar
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {whSecretRecienCreado && (
                <div className="oms-alert oms-alert-ok" style={{ flexDirection: 'column', gap: '0.5rem' }}>
                  <strong>Secreto HMAC del webhook (copialo ahora, se muestra una sola vez):</strong>
                  <div style={{ display: 'flex', gap: '0.5rem', width: '100%', flexWrap: 'wrap' }}>
                    <code style={{ flex: 1, padding: '0.5rem', background: 'var(--color-canvas)', borderRadius: 6, wordBreak: 'break-all' }}>
                      {whSecretRecienCreado}
                    </code>
                    <button type="button" className="oms-btn" onClick={() => copiarTexto(whSecretRecienCreado, 'whsec')}>
                      {copiadoKey === 'whsec' ? <Check size={15} /> : <Copy size={15} />}
                      {copiadoKey === 'whsec' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                </div>
              )}

              {puedeGestionar && (
                <form onSubmit={handleCrearWebhook} style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                  <h4 style={{ margin: '0 0 0.75rem', fontSize: 16 }}>Agregar webhook saliente (HTTPS + HMAC-SHA256)</h4>
                  <div className="oms-form-grid">
                    <div className="oms-field">
                      <label htmlFor="wh-nombre">Nombre</label>
                      <input
                        id="wh-nombre"
                        type="text"
                        placeholder="Ej: Notificar a mi tienda"
                        value={nuevoWhNombre}
                        onChange={(e) => setNuevoWhNombre(e.target.value)}
                      />
                    </div>
                    <div className="oms-field">
                      <label htmlFor="wh-url">URL destino (HTTPS público)</label>
                      <input
                        id="wh-url"
                        type="url"
                        placeholder="https://mi-tienda.com/api/gesicom-webhook"
                        value={nuevoWhUrl}
                        onChange={(e) => setNuevoWhUrl(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="oms-field">
                    <label>Eventos a notificar</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                      {(webhooksEventosDisp.length > 0 ? webhooksEventosDisp : [
                        'order.created', 'order.confirmed', 'order.updated', 'order.cancelled',
                        'order.dispatched', 'order.delivered', 'payment.status_changed', 'tracking.updated',
                      ]).map((ev) => (
                        <label key={ev} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 400 }}>
                          <input
                            type="checkbox"
                            style={{ width: 'auto' }}
                            checked={nuevoWhEventos.includes(ev)}
                            onChange={() => toggleEventoWebhook(ev)}
                          />
                          <code>{ev}</code>
                        </label>
                      ))}
                    </div>
                  </div>
                  <button type="submit" className="oms-btn oms-btn-primary">
                    <Plus size={15} />
                    Crear webhook saliente
                  </button>
                </form>
              )}

              <div className="oms-table-wrap">
                <table className="oms-table">
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>URL</th>
                      <th>Eventos</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {webhooksSubs.length === 0 ? (
                      <tr><td colSpan={5}>Todavía no configuraste webhooks salientes para este canal.</td></tr>
                    ) : webhooksSubs.map((s) => (
                      <tr key={s.id}>
                        <td>{s.nombre}</td>
                        <td><code>{s.url}</code></td>
                        <td>{(s.eventos || []).join(', ')}</td>
                        <td>
                          <span className={`oms-badge ${s.activo ? 'oms-badge-ok' : 'oms-badge-muted'}`}>
                            {s.activo ? 'Activo' : 'Pausado'}
                          </span>
                        </td>
                        <td>
                          {puedeGestionar && (
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <button type="button" className="oms-btn" onClick={() => handleProbarWebhook(s.id)}>
                                <Play size={14} /> Probar
                              </button>
                              <button type="button" className="oms-btn oms-btn-danger" onClick={() => handleEliminarWebhook(s.id)}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                <div className="oms-hub-header" style={{ marginBottom: '0.75rem' }}>
                  <h4 style={{ margin: 0, fontSize: 16 }}>Cola de entregas y reintentos (Outbox)</h4>
                  <select
                    value={filtroEntregaEstado}
                    onChange={(e) => setFiltroEntregaEstado(e.target.value)}
                    style={{ fontSize: 14, padding: '0.4rem 0.7rem', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-canvas)', color: 'var(--color-fg)' }}
                  >
                    <option value="">Todos los estados</option>
                    <option value="pendiente">Pendientes</option>
                    <option value="entregado">Entregados</option>
                    <option value="dead_letter">Fallidos (dead_letter)</option>
                  </select>
                </div>
                <div className="oms-table-wrap">
                  <table className="oms-table">
                    <thead>
                      <tr>
                        <th>Evento</th>
                        <th>Pedido</th>
                        <th>Estado</th>
                        <th>Intentos</th>
                        <th>HTTP</th>
                        <th>Último error</th>
                        <th>Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {webhooksEntregas.length === 0 ? (
                        <tr><td colSpan={7}>Sin entregas registradas todavía.</td></tr>
                      ) : webhooksEntregas.map((ent) => (
                        <tr key={ent.id}>
                          <td><code>{ent.evento}</code></td>
                          <td>{ent.envio_id ? `#${ent.envio_id}` : 'Prueba'}</td>
                          <td>
                            <span className={`oms-badge ${
                              ent.estado === 'entregado' ? 'oms-badge-ok'
                                : ent.estado === 'dead_letter' ? 'oms-badge-err'
                                  : 'oms-badge-warn'
                            }`}>
                              {ent.estado}
                            </span>
                          </td>
                          <td>{ent.intentos}/{ent.max_intentos}</td>
                          <td>{ent.http_status || '—'}</td>
                          <td>{ent.ultimo_error || '—'}</td>
                          <td>
                            {puedeGestionar && ent.estado === 'dead_letter' && (
                              <button type="button" className="oms-btn" onClick={() => handleReintentarEntrega(ent.id)}>
                                <RefreshCw size={14} /> Reintentar
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. HISTORIAL DE EVENTOS Y ERRORES */}
          {seccion === 'eventos' && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="oms-hub-header">
                <h3 className="oms-canal-card-title">Historial de eventos y errores</h3>
                <select
                  value={filtroEventoEstado}
                  onChange={(e) => setFiltroEventoEstado(e.target.value)}
                  style={{ fontSize: 14, padding: '0.45rem 0.7rem', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-canvas)', color: 'var(--color-fg)' }}
                >
                  <option value="">Todos los estados</option>
                  <option value="procesado">Procesados</option>
                  <option value="ignorado">Ignorados (fuera de orden)</option>
                  <option value="error">Solo errores</option>
                </select>
              </div>
              <div className="oms-table-wrap">
                <table className="oms-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Tipo</th>
                      <th>ID externo</th>
                      <th>Estado</th>
                      <th>HTTP</th>
                      <th>Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventosCanal.length === 0 ? (
                      <tr><td colSpan={6}>Sin eventos registrados todavía.</td></tr>
                    ) : eventosCanal.map((ev) => (
                      <tr key={ev.id}>
                        <td>{formatearFecha(ev.created_at)}</td>
                        <td><code>{ev.tipo}</code></td>
                        <td><code>{ev.external_id || '—'}</code></td>
                        <td>
                          <span className={`oms-badge ${
                            ev.estado === 'procesado' ? 'oms-badge-ok'
                              : ev.estado === 'error' ? 'oms-badge-err'
                                : 'oms-badge-warn'
                          }`}>
                            {ev.estado}
                          </span>
                        </td>
                        <td>{ev.http_status || '—'}</td>
                        <td>{ev.detalle || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. DOCUMENTACIÓN Y PRUEBA DE RECEPCIÓN */}
          {seccion === 'docs' && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h3 className="oms-canal-card-title">Documentación y prueba de conexión</h3>
              <section className="catalogo-conexion" aria-label="Recepción de productos">
                <h4 className="oms-canal-card-title">Recepción de productos</h4>
                <p>Usá una API Key de este canal con permiso para sincronizar el catálogo.</p>
                <InstruccionesCatalogo />
              </section>

              <div className="oms-alert oms-alert-warn">
                <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Importante:</strong> Para integrar una web personalizada, las peticiones deben realizarse desde tu <strong>servidor backend</strong> o una plataforma de automatización (n8n, Make, Zapier). <strong>Nunca coloques tu API Key en HTML ni JavaScript público.</strong>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 0.35rem', fontSize: 16 }}>Paso 1 — Endpoint de recepción de pedidos</h4>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <code style={{ flex: 1, padding: '0.55rem 0.75rem', background: 'var(--color-canvas)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
                    POST {endpointBase}/orders
                  </code>
                  <button type="button" className="oms-btn" onClick={() => copiarTexto(`${endpointBase}/orders`, 'ep')}>
                    {copiadoKey === 'ep' ? <Check size={15} /> : <Copy size={15} />}
                    {copiadoKey === 'ep' ? 'Copiada' : 'Copiar URL'}
                  </button>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ margin: 0, fontSize: 16 }}>Paso 2 — Ejemplo de JSON requerido</h4>
                  <button type="button" className="oms-btn" onClick={() => copiarTexto(ejemploJson, 'json')}>
                    {copiadoKey === 'json' ? <Check size={15} /> : <Copy size={15} />}
                    {copiadoKey === 'json' ? 'Copiado' : 'Copiar JSON'}
                  </button>
                </div>
                <pre className="oms-code-block">{ejemploJson}</pre>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ margin: 0, fontSize: 16 }}>Paso 3 — Ejemplo cURL (desde backend)</h4>
                  <button type="button" className="oms-btn" onClick={() => copiarTexto(ejemploCurl, 'curl')}>
                    {copiadoKey === 'curl' ? <Check size={15} /> : <Copy size={15} />}
                    {copiadoKey === 'curl' ? 'Copiado' : 'Copiar cURL'}
                  </button>
                </div>
                <pre className="oms-code-block">{ejemploCurl}</pre>
              </div>

              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                <h4 style={{ margin: '0 0 0.4rem', fontSize: 16 }}>Probar recepción de pedidos ahora</h4>
                <p className="oms-help" style={{ marginBottom: '0.75rem' }}>
                  Enviá un pedido de prueba real a este canal para verificar que ingrese en Gesicom y aparezca en Pedidos sincronizados y Gestión Comercial.
                </p>
                <button
                  type="button"
                  className="oms-btn oms-btn-primary"
                  disabled={probandoRecepcion || !puedeGestionar}
                  onClick={handleProbarRecepcion}
                >
                  <Play size={15} />
                  {probandoRecepcion ? 'Enviando pedido de prueba…' : 'Ejecutar prueba de recepción'}
                </button>
                {resultadoPrueba?.order && (
                  <pre className="oms-code-block" style={{ marginTop: '0.75rem' }}>
                    {JSON.stringify(resultadoPrueba.order, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
