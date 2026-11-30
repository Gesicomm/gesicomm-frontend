import { TutorialHeaderAction } from '../components/TutorialDock';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../utils/api';
import { apiOrigin } from '../utils/apiBase';
import { Plus, Trash2, Store, CheckCircle, XCircle, Loader, User, Phone, Mail, ShieldCheck, KeyRound, ShoppingBag, Plug, Globe } from 'lucide-react';
import { verificarSesion } from '../utils/auth';
import PersonasPermisos from '../components/PersonasPermisos';
import PerfilModal from '../components/PerfilModal';
import PrivacidadDatosCard from '../components/PrivacidadDatosCard';
import ShopifyIntegration from './ShopifyIntegration';
import CanalesIntegracionHub from '../components/integraciones/CanalesIntegracionHub';

const Settings = () => {
    const [tiendas, setTiendas] = useState([]);
    const [loadingTiendas, setLoadingTiendas] = useState(true);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [portafolios, setPortafolios] = useState(null);
    const [elegidos, setElegidos] = useState([]);
    const [guardandoSeleccion, setGuardandoSeleccion] = useState(false);

    const [usuario, setUsuario] = useState(null);
    const [perfilModalAbierto, setPerfilModalAbierto] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState(() => (searchParams.get('tab') === 'integracion' ? 'integracion' : 'general'));
    const [integracionTab, setIntegracionTab] = useState(() => {
        const prov = searchParams.get('proveedor');
        if (prov === 'shopify') return 'shopify';
        if (prov === 'canales') return 'canales';
        return 'meta';
    });
    const puedeGestionar = usuario && (usuario.rol !== 'colaborador' || usuario.accesos?.configuracion === 'gestionar');

    useEffect(() => {
        verificarSesion().then((u) => { if (u) setUsuario(u); });
        const onActualizado = (e) => {
            if (e?.detail) setUsuario((prev) => ({ ...(prev || {}), ...e.detail }));
        };
        window.addEventListener('usuario-actualizado', onActualizado);
        return () => window.removeEventListener('usuario-actualizado', onActualizado);
    }, []);

    useEffect(() => {
        const metaError = searchParams.get('meta_error');
        const metaSuccess = searchParams.get('meta_success');

        if (metaError) {
            setActiveTab('integracion');
            setIntegracionTab('meta');
            setError(metaError);
            setSearchParams({});
        }
        if (metaSuccess) {
            setActiveTab('integracion');
            setIntegracionTab('meta');
            setSuccess('Tienda conectada exitosamente.');
            setSearchParams({});
        }

        loadTiendas();
        loadPendiente();
    }, []);

    useEffect(() => {
        const tab = searchParams.get('tab');
        const prov = searchParams.get('proveedor');
        if (tab === 'integracion') {
            setActiveTab('integracion');
            if (prov === 'shopify') setIntegracionTab('shopify');
            else if (prov === 'canales') setIntegracionTab('canales');
            else if (prov === 'meta') setIntegracionTab('meta');
        } else if (tab === null && !searchParams.get('meta_error') && !searchParams.get('meta_success')) {
            setActiveTab('general');
        }
    }, [searchParams]);

    // Con varios portafolios autorizados, el backend deja la conexión en
    // espera hasta que el usuario elija cuáles conectar.
    const loadPendiente = async () => {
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

    const toggleElegido = (id) => {
        setElegidos((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const confirmarPortafolios = async () => {
        setGuardandoSeleccion(true);
        setError(null);
        try {
            const data = await api.post('/api/meta/pendiente/confirmar', { business_ids: elegidos });
            setPortafolios(null);
            setSuccess(data.conectados === 1 ? 'Tienda conectada exitosamente.' : `${data.conectados} tiendas conectadas exitosamente.`);
            loadTiendas();
        } catch (err) {
            setError(err.message);
        } finally {
            setGuardandoSeleccion(false);
        }
    };

    const cancelarPortafolios = async () => {
        setPortafolios(null);
        try { await api.post('/api/meta/pendiente/cancelar', {}); } catch { /* la cookie vence sola */ }
    };

    const loadTiendas = async () => {
        setLoadingTiendas(true);
        try {
            const data = await api.get('/api/meta/stores');
            setTiendas(data.tiendas || []);
        } catch (err) {
            setError('No se pudieron cargar las tiendas.');
        } finally {
            setLoadingTiendas(false);
        }
    };

    const handleConnectMeta = (mode = 'connect') => {
        const baseUrl = apiOrigin();
        const currentPath = window.location.pathname;
        window.location.href = `${baseUrl}/api/meta/connect?mode=${mode}&redirect_to=${encodeURIComponent(currentPath)}`;
    };

    const handleDeleteTienda = async (id, nombre) => {
        if (!window.confirm(`¿Desconectar la tienda "${nombre}"? Se eliminarán sus tokens guardados.`)) return;
        setDeletingId(id);
        setError(null);
        try {
            await api.delete(`/api/meta/stores/${id}`);
            setSuccess(`Tienda "${nombre}" desconectada correctamente.`);
            setTiendas(prev => prev.filter(t => t.id !== id));
        } catch (err) {
            setError(err.message);
        } finally {
            setDeletingId(null);
        }
    };

    const hayTiendas = tiendas.length > 0;

    return (
        <div className="settings-container">
            <div className="settings-header">
                <div className="gc-tutorial-title-row"><h1>Configuración</h1><TutorialHeaderAction /></div>
                <p>Administrá las integraciones y preferencias de tu cuenta.</p>
            </div>

            {error && (
                <div style={{ background: 'color-mix(in srgb, var(--color-danger) 10%, transparent)', border: '1px solid var(--color-danger)', padding: '1rem', color: 'var(--color-danger)', borderRadius: '8px', marginBottom: '1rem' }}>
                    {error}
                </div>
            )}
            {success && (
                <div style={{ background: 'rgba(0,255,0,0.1)', border: '1px solid #00ff00', padding: '1rem', color: '#6bff6b', borderRadius: '8px', marginBottom: '1rem' }}>
                    {success}
                </div>
            )}

            {/* Tabs principales de Configuración */}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.5rem', borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)', paddingBottom: '0.75rem' }}>
                <button
                    type="button"
                    onClick={() => setActiveTab('general')}
                    style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                        padding: '0.55rem 1rem', borderRadius: '8px', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                        border: activeTab === 'general' ? '1px solid var(--color-primary)' : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
                        background: activeTab === 'general' ? 'color-mix(in srgb, var(--color-primary) 14%, transparent)' : 'transparent',
                        color: activeTab === 'general' ? 'var(--color-primary-text)' : 'var(--color-fg-muted)',
                    }}
                >
                    <User size={16} />
                    Cuenta y equipo
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('integracion')}
                    style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                        padding: '0.55rem 1rem', borderRadius: '8px', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                        border: activeTab === 'integracion' ? '1px solid var(--color-primary)' : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
                        background: activeTab === 'integracion' ? 'color-mix(in srgb, var(--color-primary) 14%, transparent)' : 'transparent',
                        color: activeTab === 'integracion' ? 'var(--color-primary-text)' : 'var(--color-fg-muted)',
                    }}
                >
                    <Plug size={16} />
                    Integraciones
                </button>
            </div>

            {activeTab === 'general' && (
            <>
            {/* Tarjeta de Perfil y Seguridad */}
            <div className="card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <div style={{
                            width: '48px', height: '48px', borderRadius: '12px',
                            background: "color-mix(in srgb, var(--color-primary) 15%, transparent)", color: "var(--color-primary-text)",
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: '18px', fontWeight: 'bold', flexShrink: 0
                        }}>
                            {usuario?.nombre ? usuario.nombre.slice(0, 1).toUpperCase() : <User size={24} />}
                        </div>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>{usuario?.nombre || 'Mi Perfil'}</h3>
                                {usuario?.rol && (
                                    <span style={{
                                        fontSize: '0.68rem', padding: '0.15rem 0.5rem',
                                        background: "color-mix(in srgb, var(--color-primary) 12%, transparent)", color: "var(--color-primary-text)",
                                        borderRadius: '4px', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.04em'
                                    }}>
                                        {usuario.rol}
                                    </span>
                                )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginTop: '0.35rem', flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--color-fg-subtle)' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <Mail size={13} /> {usuario?.email || 'Sin correo'}
                                </span>
                                {usuario?.telefono && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                        <Phone size={13} /> {usuario.telefono}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setPerfilModalAbierto(true)}
                        className="meta-connect-btn"
                        style={{ fontSize: '0.85rem', padding: '0.55rem 1.1rem', display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}
                    >
                        <ShieldCheck size={16} />
                        Editar perfil y contraseña
                    </button>
                </div>
            </div>

            {usuario?.tiendaId && usuario.rol !== 'colaborador' && <PersonasPermisos />}
            {usuario?.rol !== 'colaborador' && <PrivacidadDatosCard />}
            </>
            )}

            {activeTab === 'integracion' && (
            <div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                    <button
                        type="button"
                        onClick={() => setIntegracionTab('meta')}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                            padding: '0.5rem 0.95rem', borderRadius: '8px', fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer',
                            border: integracionTab === 'meta' ? '1px solid #1877F2' : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
                            background: integracionTab === 'meta' ? 'rgba(24, 119, 242, 0.12)' : 'transparent',
                            color: integracionTab === 'meta' ? '#1877F2' : 'var(--color-fg-muted)',
                        }}
                    >
                        <Store size={15} />
                        Meta Business
                    </button>
                    <button
                        type="button"
                        onClick={() => setIntegracionTab('shopify')}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                            padding: '0.5rem 0.95rem', borderRadius: '8px', fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer',
                            border: integracionTab === 'shopify' ? '1px solid #10b981' : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
                            background: integracionTab === 'shopify' ? 'rgba(16, 185, 129, 0.12)' : 'transparent',
                            color: integracionTab === 'shopify' ? '#059669' : 'var(--color-fg-muted)',
                        }}
                    >
                        <ShoppingBag size={15} />
                        Shopify
                    </button>
                    <button
                        type="button"
                        onClick={() => setIntegracionTab('canales')}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                            padding: '0.5rem 0.95rem', borderRadius: '8px', fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer',
                            border: integracionTab === 'canales' ? '1px solid var(--color-primary)' : '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
                            background: integracionTab === 'canales' ? 'color-mix(in srgb, var(--color-primary) 14%, transparent)' : 'transparent',
                            color: integracionTab === 'canales' ? 'var(--color-primary-text)' : 'var(--color-fg-muted)',
                        }}
                    >
                        <Globe size={15} />
                        Canales de venta y API
                    </button>
                </div>

                {integracionTab === 'shopify' ? (
                    <ShopifyIntegration embeddedInSettings />
                ) : integracionTab === 'canales' ? (
                    <CanalesIntegracionHub puedeGestionar={Boolean(puedeGestionar)} />
                ) : (
            <div className="card">
                {/* Cabecera de la sección */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ 
                            width: '36px', height: '36px', borderRadius: '8px',
                            background: 'linear-gradient(135deg, #1877F2, #00b2ff)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <Store size={18} color="var(--color-fg)" />
                        </div>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '1rem' }}>Tiendas Conectadas (Meta Business)</h3>
                            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-fg-muted)' }}>
                                {hayTiendas ? `${tiendas.length} tienda${tiendas.length > 1 ? 's' : ''} activa${tiendas.length > 1 ? 's' : ''}` : 'Ninguna tienda conectada'}
                            </p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {hayTiendas && (
                            <button type="button" className="meta-connect-btn" disabled={!puedeGestionar} onClick={() => handleConnectMeta('connect')} style={{ fontSize: '14px', padding: '0.5rem 1.1rem' }}>
                                Renovar permisos de Meta
                            </button>
                        )}
                        <button
                            type="button"
                            className="meta-connect-btn"
                            disabled={!puedeGestionar}
                            onClick={() => handleConnectMeta(hayTiendas ? 'add_store' : 'connect')}
                            style={{ fontSize: '14px', padding: '0.5rem 1.1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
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
                                        <small>BM ID: {p.id}{p.conectado ? ' · Ya conectada (se renueva el acceso)' : ''}</small>
                                    </span>
                                </label>
                            ))}
                        </div>
                        <div className="meta-seleccion-acciones">
                            <button type="button" className="meta-seleccion-cancelar" onClick={cancelarPortafolios} disabled={guardandoSeleccion}>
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

                {/* Lista de tiendas */}
                {loadingTiendas ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--color-fg-muted)', padding: '1rem 0' }}>
                        <Loader size={16} className="spin" /> Cargando tiendas...
                    </div>
                ) : !hayTiendas ? (
                    <div style={{ 
                        border: '1px dashed color-mix(in srgb, var(--color-fg) 10%, transparent)', borderRadius: '10px', 
                        padding: '2.5rem', textAlign: 'center', color: 'var(--color-fg-subtle)'
                    }}>
                        <Store size={32} style={{ marginBottom: '0.75rem', opacity: 0.4 }} />
                        <p style={{ margin: '0 0 1rem' }}>No tenés ninguna tienda conectada todavía.</p>
                        <p style={{ margin: 0, fontSize: '0.82rem' }}>
                            Conectá tu cuenta de Meta Business para visualizar métricas en <strong style={{ color: 'var(--color-primary-text)' }}>Publicidad</strong>.
                        </p>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {tiendas.map((tienda, idx) => (
                            <div
                                key={tienda.id}
                                style={{
                                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                    padding: '0.85rem 1.1rem',
                                    background: 'color-mix(in srgb, var(--color-fg) 4%, transparent)',
                                    border: '1px solid color-mix(in srgb, var(--color-fg) 8%, transparent)',
                                    borderRadius: '10px',
                                    transition: 'border-color 0.2s'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                    {/* Badge Principal */}
                                    {idx === 0 && (
                                        <span style={{
                                            fontSize: '0.68rem', padding: '0.15rem 0.5rem',
                                            background: 'rgba(255,0,127,0.15)', color: '#ff007f',
                                            border: '1px solid rgba(255,0,127,0.3)', borderRadius: '4px',
                                            fontWeight: 600, letterSpacing: '0.05em'
                                        }}>PRINCIPAL</span>
                                    )}
                                    <div>
                                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{tienda.nombre || tienda.business_name}</div>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--color-fg-subtle)', marginTop: '0.1rem' }}>
                                            BM ID: {tienda.business_id}
                                        </div>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    {tienda.estado === 'conectado' ? (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#6bff6b', fontSize: '0.8rem' }}>
                                            <CheckCircle size={14} /> Conectada
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--color-danger)', fontSize: '0.8rem' }}>
                                            <XCircle size={14} /> Desconectada
                                        </div>
                                    )}
                                    <button
                                        onClick={() => handleDeleteTienda(tienda.id, tienda.nombre || tienda.business_name)}
                                        disabled={!puedeGestionar || deletingId === tienda.id}
                                        title="Desconectar tienda"
                                        style={{
                                            background: 'transparent', border: '1px solid color-mix(in srgb, var(--color-danger) 35%, transparent)',
                                            color: 'var(--color-danger)', padding: '0.4rem 0.6rem', borderRadius: '6px',
                                            cursor: deletingId === tienda.id ? 'not-allowed' : 'pointer',
                                            display: 'flex', alignItems: 'center', transition: 'all 0.2s'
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
            )}

            {/* Metodo 1 de /data-deletion: la pantalla que un revisor de Meta
                sigue paso a paso durante la revision de la aplicacion. */}

            <PerfilModal
                isOpen={perfilModalAbierto}
                onClose={() => setPerfilModalAbierto(false)}
                usuarioActual={usuario}
                onUsuarioActualizado={(u) => setUsuario((prev) => ({ ...(prev || {}), ...u }))}
            />
        </div>
    );
};

export default Settings;
