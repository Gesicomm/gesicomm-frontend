import { TutorialHeaderAction } from '../components/TutorialDock';
import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { User, Phone, Mail, ShieldCheck } from 'lucide-react';
import { verificarSesion } from '../utils/auth';
import PersonasPermisos from '../components/PersonasPermisos';
import PerfilModal from '../components/PerfilModal';
import PrivacidadDatosCard from '../components/PrivacidadDatosCard';

// Integraciones tiene su propia página (/integraciones). Configuración queda
// solo para la cuenta y el equipo.
const Settings = () => {
    const [usuario, setUsuario] = useState(null);
    const [perfilModalAbierto, setPerfilModalAbierto] = useState(false);
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    // Enlaces viejos que todavía circulan (la app de Shopify, el regreso de
    // Meta configurado antes del cambio): se reenvían a /integraciones con el
    // dato en el estado de navegación, sin dejarlo en la URL.
    useEffect(() => {
        const tab = searchParams.get('tab');
        const metaError = searchParams.get('meta_error');
        const metaSuccess = searchParams.get('meta_success');
        const metaPendiente = searchParams.has('meta_pending');
        if (tab === 'integracion' || metaError || metaSuccess || metaPendiente) {
            const prov = searchParams.get('proveedor');
            navigate('/integraciones', {
                replace: true,
                state: {
                    proveedor: metaError || metaSuccess || metaPendiente ? 'meta' : (prov === 'canales' ? 'canales' : prov),
                    metaError: metaError || null,
                    metaSuccess: Boolean(metaSuccess),
                },
            });
        }
    }, [searchParams, navigate]);

    useEffect(() => {
        verificarSesion().then((u) => { if (u) setUsuario(u); });
        const onActualizado = (e) => {
            if (e?.detail) setUsuario((prev) => ({ ...(prev || {}), ...e.detail }));
        };
        window.addEventListener('usuario-actualizado', onActualizado);
        return () => window.removeEventListener('usuario-actualizado', onActualizado);
    }, []);

    return (
        <div className="settings-container">
            <div className="settings-header">
                <div className="gc-tutorial-title-row"><h1>Configuración</h1><TutorialHeaderAction /></div>
                <p>Administrá tu perfil, tu equipo y la privacidad de tu cuenta.</p>
            </div>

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
