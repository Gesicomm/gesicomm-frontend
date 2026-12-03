import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Store,
  CheckCircle,
  XCircle,
  Loader,
  ShoppingBag,
  Globe,
} from 'lucide-react';
import { TutorialHeaderAction } from '../components/TutorialDock';
import { api } from '../utils/api';
import { apiOrigin } from '../utils/apiBase';
import { verificarSesion } from '../utils/auth';
import ShopifyIntegration from './ShopifyIntegration';
import CanalesIntegracionHub from '../components/integraciones/CanalesIntegracionHub';

const TABS_VALIDAS = ['canales', 'shopify', 'meta'];
const CLAVE_TAB = 'gc-integraciones-tab';

// La pestaña elegida viaja en el estado de navegación o queda en
// sessionStorage: nunca en la URL.
function tabInicial(location) {
  const desdeEstado = location.state?.proveedor;
  if (TABS_VALIDAS.includes(desdeEstado)) return desdeEstado;
  // Meta vuelve del OAuth con ?meta_error / ?meta_success en la URL.
  const qs = new URLSearchParams(location.search);
  if (qs.get('meta_error') || qs.get('meta_success')) return 'meta';
  try {
    const guardada = sessionStorage.getItem(CLAVE_TAB);
    if (TABS_VALIDAS.includes(guardada)) return guardada;
  } catch { /* sin sessionStorage */ }
  return 'canales';
}

const Integraciones = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [usuario, setUsuario] = useState(null);
  const [proveedorTab, setProveedorTab] = useState(() => tabInicial(location));

  // Estado para Meta Business
  const [tiendas, setTiendas] = useState([]);
  const [loadingTiendas, setLoadingTiendas] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [portafolios, setPortafolios] = useState(null);
  const [elegidos, setElegidos] = useState([]);
  const [guardandoSeleccion, setGuardandoSeleccion] = useState(false);

  const puedeGestionar =
    usuario && (usuario.rol !== 'colaborador' || usuario.accesos?.configuracion === 'gestionar');

  useEffect(() => {
    verificarSesion().then((u) => {
      if (u) setUsuario(u);
    });
    const onActualizado = (e) => {
      if (e?.detail) setUsuario((prev) => ({ ...(prev || {}), ...e.detail }));
    };
    window.addEventListener('usuario-actualizado', onActualizado);
    return () => window.removeEventListener('usuario-actualizado', onActualizado);
  }, []);

  useEffect(() => {
    const prov = location.state?.proveedor;
    if (TABS_VALIDAS.includes(prov)) setProveedorTab(prov);
  }, [location.state]);

  useEffect(() => {
    try { sessionStorage.setItem(CLAVE_TAB, proveedorTab); } catch { /* sin sessionStorage */ }
  }, [proveedorTab]);

  useEffect(() => {
    // El aviso de Meta llega por la URL (regreso del OAuth) o reenviado
    // desde un enlace viejo de /configuracion en el estado de navegación.
    const qs = new URLSearchParams(location.search);
    const metaError = qs.get('meta_error') || location.state?.metaError;
    const metaSuccess = qs.get('meta_success') || location.state?.metaSuccess;
    if (metaError) {
      setProveedorTab('meta');
      setError(metaError);
    } else if (metaSuccess) {
      setProveedorTab('meta');
      setSuccess('Tienda de Meta conectada exitosamente.');
    }
    if (location.search || location.state) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, []);

  useEffect(() => {
    if (proveedorTab === 'meta') {
      loadTiendasMeta();
      loadPendienteMeta();
    }
  }, [proveedorTab]);

  const cambiarTab = (tab) => {
    setProveedorTab(tab);
    setError(null);
    setSuccess(null);
  };

  const loadPendienteMeta = async () => {
    try {
      const data = await api.get('/api/meta/pendiente');
      if (data.pendiente) {
        setPortafolios(data.portafolios || []);
        setElegidos((data.portafolios || []).filter((p) => !p.conectado).map((p) => p.id));
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const loadTiendasMeta = async () => {
    setLoadingTiendas(true);
    try {
      const data = await api.get('/api/meta/stores');
      setTiendas(data.tiendas || []);
    } catch {
      setError('No se pudieron cargar las tiendas de Meta.');
    } finally {
      setLoadingTiendas(false);
    }
  };

  const toggleElegido = (id) => {
    setElegidos((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const confirmarPortafolios = async () => {
    setGuardandoSeleccion(true);
    setError(null);
    try {
      const data = await api.post('/api/meta/pendiente/confirmar', { business_ids: elegidos });
      setPortafolios(null);
      setSuccess(
        data.conectados === 1
          ? 'Tienda conectada exitosamente.'
          : `${data.conectados} tiendas conectadas exitosamente.`
      );
      loadTiendasMeta();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardandoSeleccion(false);
    }
  };

  const cancelarPortafolios = async () => {
    setPortafolios(null);
    try {
      await api.post('/api/meta/pendiente/cancelar', {});
    } catch {
      // la cookie vence sola
    }
  };

  const handleConnectMeta = (mode = 'connect') => {
    const baseUrl = apiOrigin();
    const currentPath = window.location.pathname;
    window.location.href = `${baseUrl}/api/meta/connect?mode=${mode}&redirect_to=${encodeURIComponent(currentPath)}`;
  };

  const handleDeleteTienda = async (id, nombre) => {
    if (!window.confirm(`¿Desconectar la tienda "${nombre}"? Se eliminarán sus tokens guardados.`)) {
      return;
    }
    setDeletingId(id);
    setError(null);
    try {
      await api.delete(`/api/meta/stores/${id}`);
      setSuccess(`Tienda "${nombre}" desconectada correctamente.`);
      setTiendas((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const hayTiendas = tiendas.length > 0;

  return (
    <div className="settings-container" style={{ minWidth: 0, width: "100%" }}>
      {/* El contenedor va centrado con margin auto: en la columna flexible eso lo hace tan ancho como su contenido. Con width 100% y min-width 0 una tabla ancha se desplaza en su caja en vez de estirar la página en celular. */}
      <div className="settings-header">
        <div className="gc-tutorial-title-row">
          <h1>Integraciones</h1>
          <TutorialHeaderAction />
        </div>
        <p style={{ fontSize: '1rem' }}>
          Conectá tu tienda externa por API o webhook propio, Shopify o Meta Business para centralizar tus pedidos en Gesicom.
        </p>
      </div>

      {error && (
        <div
          style={{
            background: 'color-mix(in srgb, var(--color-danger) 10%, transparent)',
            border: '1px solid var(--color-danger)',
            padding: '1rem',
            color: 'var(--color-danger)',
            borderRadius: '8px',
            marginBottom: '1rem',
            fontSize: '0.95rem',
          }}
        >
          {error}
        </div>
      )}
      {success && (
        <div
          style={{
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid #10b981',
            padding: '1rem',
            color: '#059669',
            borderRadius: '8px',
            marginBottom: '1rem',
            fontSize: '0.95rem',
          }}
        >
          {success}
        </div>
      )}

      {/* Selector de proveedor de integración */}
      <div
        style={{
          display: 'flex',
          gap: '0.5rem',
          flexWrap: 'wrap',
          marginBottom: '1.5rem',
          borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)',
          paddingBottom: '0.75rem',
        }}
      >
        <button
          type="button"
          onClick={() => cambiarTab('canales')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.55rem 1rem',
            borderRadius: '8px',
            fontSize: '0.95rem',
            fontWeight: 600,
            cursor: 'pointer',
            border:
              proveedorTab === 'canales'
                ? '1px solid var(--color-primary)'
                : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
            background:
              proveedorTab === 'canales'
                ? 'color-mix(in srgb, var(--color-primary) 14%, transparent)'
                : 'transparent',
            color: proveedorTab === 'canales' ? 'var(--color-primary-text)' : 'var(--color-fg-muted)',
          }}
        >
          <Globe size={16} />
          Conexiones externas, API y Webhooks
        </button>

        <button
          type="button"
          onClick={() => cambiarTab('shopify')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.55rem 1rem',
            borderRadius: '8px',
            fontSize: '0.95rem',
            fontWeight: 600,
            cursor: 'pointer',
            border:
              proveedorTab === 'shopify'
                ? '1px solid #10b981'
                : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
            background: proveedorTab === 'shopify' ? 'rgba(16, 185, 129, 0.12)' : 'transparent',
            color: proveedorTab === 'shopify' ? '#059669' : 'var(--color-fg-muted)',
          }}
        >
          <ShoppingBag size={16} />
          Shopify
        </button>

        <button
          type="button"
          onClick={() => cambiarTab('meta')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.55rem 1rem',
            borderRadius: '8px',
            fontSize: '0.95rem',
            fontWeight: 600,
            cursor: 'pointer',
            border:
              proveedorTab === 'meta'
                ? '1px solid #1877F2'
                : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
            background: proveedorTab === 'meta' ? 'rgba(24, 119, 242, 0.12)' : 'transparent',
            color: proveedorTab === 'meta' ? '#1877F2' : 'var(--color-fg-muted)',
          }}
        >
          <Store size={16} />
          Meta Business
        </button>
      </div>

      {proveedorTab === 'canales' && (
        <CanalesIntegracionHub puedeGestionar={Boolean(puedeGestionar)} />
      )}

      {proveedorTab === 'shopify' && <ShopifyIntegration embeddedInSettings />}

      {proveedorTab === 'meta' && (
        <div className="card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem',
              marginBottom: '1.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #1877F2, #00b2ff)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Store size={18} color="#fff" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Tiendas Conectadas (Meta Business)</h3>
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-fg-muted)' }}>
                  {hayTiendas
                    ? `${tiendas.length} tienda${tiendas.length > 1 ? 's' : ''} activa${tiendas.length > 1 ? 's' : ''}`
                    : 'Ninguna tienda conectada'}
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {hayTiendas && (
                <button
                  type="button"
                  className="meta-connect-btn"
                  disabled={!puedeGestionar}
                  onClick={() => handleConnectMeta('connect')}
                  style={{ fontSize: '14px', padding: '0.5rem 1.1rem' }}
                >
                  Renovar permisos de Meta
                </button>
              )}
              <button
                type="button"
                className="meta-connect-btn"
                disabled={!puedeGestionar}
                onClick={() => handleConnectMeta(hayTiendas ? 'add_store' : 'connect')}
                style={{
                  fontSize: '14px',
                  padding: '0.5rem 1.1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <Plus size={15} />
                {hayTiendas ? 'Agregar tienda' : 'Conectar tienda'}
              </button>
            </div>
          </div>

          {portafolios && (
            <div className="meta-seleccion" role="region" aria-labelledby="meta-seleccion-titulo">
              <h4 id="meta-seleccion-titulo">Elegí qué portafolios conectar</h4>
              <p>
                Autorizaste {portafolios.length} portafolios en Meta. Marcá los que querés ver en Ads &amp; Campañas;
                cada uno queda como una tienda.
              </p>
              <div className="meta-seleccion-lista">
                {portafolios.map((p) => (
                  <label key={p.id} className="meta-seleccion-item">
                    <input
                      type="checkbox"
                      checked={elegidos.includes(p.id)}
                      onChange={() => toggleElegido(p.id)}
                    />
                    <span>
                      <strong>{p.nombre}</strong>
                      <small>
                        BM ID: {p.id}
                        {p.conectado ? ' · Ya conectada (se renueva el acceso)' : ''}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
              <div className="meta-seleccion-acciones">
                <button
                  type="button"
                  className="meta-seleccion-cancelar"
                  onClick={cancelarPortafolios}
                  disabled={guardandoSeleccion}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="meta-connect-btn"
                  onClick={confirmarPortafolios}
                  disabled={!puedeGestionar || guardandoSeleccion || elegidos.length === 0}
                >
                  {guardandoSeleccion ? <Loader size={16} className="spin" /> : <CheckCircle size={16} />}
                  Conectar {elegidos.length === 1 ? '1 portafolio' : `${elegidos.length} portafolios`}
                </button>
              </div>
            </div>
          )}

          {loadingTiendas ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                color: 'var(--color-fg-muted)',
                padding: '1rem 0',
              }}
            >
              <Loader size={16} className="spin" /> Cargando tiendas...
            </div>
          ) : !hayTiendas ? (
            <div
              style={{
                border: '1px dashed color-mix(in srgb, var(--color-fg) 10%, transparent)',
                borderRadius: '10px',
                padding: '2.5rem',
                textAlign: 'center',
                color: 'var(--color-fg-subtle)',
              }}
            >
              <Store size={32} style={{ marginBottom: '0.75rem', opacity: 0.4 }} />
              <p style={{ margin: '0 0 1rem' }}>No tenés ninguna tienda de Meta conectada todavía.</p>
              <p style={{ margin: 0, fontSize: '0.875rem' }}>
                Conectá tu cuenta de Meta Business para visualizar métricas en{' '}
                <strong style={{ color: 'var(--color-primary-text)' }}>Publicidad</strong>.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {tiendas.map((tienda, idx) => (
                <div
                  key={tienda.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.85rem 1.1rem',
                    background: 'color-mix(in srgb, var(--color-fg) 4%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--color-fg) 8%, transparent)',
                    borderRadius: '10px',
                    transition: 'border-color 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    {idx === 0 && (
                      <span
                        style={{
                          fontSize: '0.75rem',
                          padding: '0.15rem 0.5rem',
                          background: 'rgba(255,0,127,0.15)',
                          color: '#ff007f',
                          border: '1px solid rgba(255,0,127,0.3)',
                          borderRadius: '4px',
                          fontWeight: 600,
                          letterSpacing: '0.05em',
                        }}
                      >
                        PRINCIPAL
                      </span>
                    )}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                        {tienda.nombre || tienda.business_name}
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--color-fg-subtle)', marginTop: '0.1rem' }}>
                        BM ID: {tienda.business_id}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    {tienda.estado === 'conectado' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#10b981', fontSize: '0.875rem' }}>
                        <CheckCircle size={14} /> Conectada
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--color-danger)', fontSize: '0.875rem' }}>
                        <XCircle size={14} /> Desconectada
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteTienda(tienda.id, tienda.nombre || tienda.business_name)}
                      disabled={!puedeGestionar || deletingId === tienda.id}
                      title="Desconectar tienda"
                      style={{
                        background: 'transparent',
                        border: '1px solid color-mix(in srgb, var(--color-danger) 35%, transparent)',
                        color: 'var(--color-danger)',
                        padding: '0.4rem 0.6rem',
                        borderRadius: '6px',
                        cursor: deletingId === tienda.id ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        transition: 'all 0.2s',
                      }}
                    >
                      {deletingId === tienda.id ? <Loader size={14} className="spin" /> : <Trash2 size={14} />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Integraciones;
