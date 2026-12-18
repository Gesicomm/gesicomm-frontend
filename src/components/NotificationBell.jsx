import React, { useState, useRef, useEffect } from 'react';
import { Bell, BellRing, CheckCircle, X } from 'lucide-react';
import './notificationBell.css';
import { useNavigate } from 'react-router-dom';
import { notificationsService } from '../services/notifications.service';

// Tipos que no viven en /mis-pedidos: el aviso de abastecimiento le llega al
// administrador, y su bandeja es la sección de Abastecimiento.
const RUTA_POR_TIPO = {
  ABASTECIMIENTO_COMPROBANTE_SUBIDO: '/abastecimiento',
  PROVEEDOR_SOLICITUD_ACEPTADA: '/proveedor',
};

function extraerPrimerUrl(texto) {
  const match = String(texto || '').match(/https?:\/\/\S+/i);
  return match?.[0]?.replace(/[),.;]+$/, '') || null;
}

function formatTimeAgo(dateString) {
  const d = new Date(dateString);
  if (isNaN(d)) return '';
  const now = new Date();
  const diffMs = now - d;
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Hace un momento';
  if (diffMins < 60) return `Hace ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `Hace ${diffDays} d`;
}

export default function NotificationBell({
  notifications,
  unreadCount,
  onMarkAsRead,
  onMarkAllAsRead,
  onRefresh,
  align = 'right'
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [cartel, setCartel] = useState(null);
  const wrapperRef = useRef(null);
  const conocidas = useRef(new Set());
  // Al abrir o recargar la página no se repite el cartel de avisos viejos:
  // solo los que llegaron hace menos de un minuto o mientras está abierta.
  const montadaEn = useRef(Date.now());
  const navigate = useNavigate();

  // Cuando llega un aviso nuevo (no en la primera carga), cartel arriba a la
  // derecha que titila unos segundos; la campana sigue moviéndose mientras
  // haya sin leer.
  useEffect(() => {
    const lista = Array.isArray(notifications) ? notifications : [];
    const reciente = n => new Date(n.created_at).getTime() >= montadaEn.current - 60000;
    const nueva = lista.find(n => !n.leida && !conocidas.current.has(n.id) && reciente(n));
    if (nueva) setCartel(nueva);
    lista.forEach(n => conocidas.current.add(n.id));
  }, [notifications]);

  useEffect(() => {
    if (!cartel) return undefined;
    const id = setTimeout(() => setCartel(null), 12000);
    return () => clearTimeout(id);
  }, [cartel]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [wrapperRef]);

  const handleToggle = () => {
    setIsOpen(!isOpen);
    if (!isOpen) {
      onRefresh();
    }
  };

  const handleNotificationClick = async (notification) => {
    setIsOpen(false);
    if (notification.tipo === 'IMPORTADA_CHINA_SOLICITUD') {
      const url = extraerPrimerUrl(notification.mensaje);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      await onMarkAsRead(notification.id);
      return;
    }

    await onMarkAsRead(notification.id);
    if (notification.entidad_tipo === 'raha_solicitud_admin') {
      navigate(`/admin/raha?solicitud=${notification.entidad_id}`);
      return;
    }
    if (notification.entidad_tipo === 'proveedor_liquidacion') {
      navigate('/gestion-logistica', { state: { tab: 'rendicion', liquidacion: notification.entidad_id } });
      return;
    }
    // Pago anticipado a proveedores: la sección "Pagos a proveedores" está
    // arriba de todo en Gestión logística.
    if (['PAGO_PROVEEDOR_PENDIENTE', 'PAGO_PROVEEDOR_CONFIRMADO', 'PAGO_PROVEEDOR_OBSERVADO', 'PAGO_PROVEEDOR_SIN_CONFIRMAR', 'PEDIDO_CANCELADO_SIN_PAGO'].includes(notification.tipo)) {
      navigate('/gestion-logistica', { state: { tab: 'tablero' } });
      return;
    }
    if (notification.entidad_tipo === 'raha_solicitud') {
      navigate('/mi-tienda?tab=raha');
      return;
    }
    // Este tipo apunta a un ingreso puntual, no a una seccion fija: la ruta
    // depende del entidad_id de cada notificacion.
    if (notification.tipo === 'INGRESO_INVENTARIO_CONFIRMADO' && notification.entidad_id) {
      navigate(`/fulfillment/ingresos/${notification.entidad_id}`);
      return;
    }
    // Comprobante subido lo ve solo el admin (validar/rechazar); el rechazo
    // lo ve solo el comercio dueño de la solicitud (reenviar comprobante).
    if (notification.tipo === 'SOLICITUD_ABASTECIMIENTO_COMPROBANTE_SUBIDO' && notification.entidad_id) {
      navigate(`/abastecimiento/solicitudes/${notification.entidad_id}`);
      return;
    }
    if (notification.tipo === 'SOLICITUD_ABASTECIMIENTO_PAGO_RECHAZADO' && notification.entidad_id) {
      navigate(`/mis-abastecimientos/${notification.entidad_id}`);
      return;
    }
    const destino = RUTA_POR_TIPO[notification.tipo] || (notification.envio_id ? '/mis-pedidos' : null);
    if (destino) navigate(destino);
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <button
        onClick={handleToggle}
        className={'icon-button campana-boton' + (unreadCount > 0 ? ' con-avisos' : '')}
        style={{
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          padding: '8px',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--color-fg)'
        }}
        title="Notificaciones"
        aria-label={unreadCount > 0 ? `Notificaciones: ${unreadCount} sin leer` : 'Notificaciones'}
      >
        {unreadCount > 0 ? <BellRing size={20} /> : <Bell size={20} />}
        {unreadCount > 0 && (
          <span className="campana-contador" style={{
            position: 'absolute',
            top: '2px',
            right: '2px',
            background: 'var(--color-danger)',
            color: "var(--color-danger-fg)",
            fontSize: '0.65rem',
            fontWeight: 'bold',
            padding: '2px 5px',
            borderRadius: '10px',
            lineHeight: 1
          }}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {cartel && (
        <div className="campana-cartel" role="alert" onClick={() => { const aviso = cartel; setCartel(null); handleNotificationClick(aviso); }}>
          <BellRing size={24} aria-hidden="true" />
          <div>
            <strong>{cartel.titulo || 'Nuevo aviso'}</strong>
            {cartel.mensaje && <p>{cartel.mensaje}</p>}
            <small>Tocá para verlo</small>
          </div>
          <button type="button" className="campana-cartel-cerrar" aria-label="Cerrar aviso" onClick={event => { event.stopPropagation(); setCartel(null); }}><X size={18} /></button>
        </div>
      )}

      {isOpen && (
        <div style={{
          position: 'absolute',
          top: '100%',
          ...(align === 'right' ? { right: 0 } : { left: 0 }),
          marginTop: '0.5rem',
          width: '320px',
          background: 'var(--color-canvas)',
          border: '1px solid color-mix(in srgb, var(--color-fg) 12%, transparent)',
          borderRadius: '0.5rem',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '400px'
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '1rem',
            borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 10%, transparent)'
          }}>
            <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--color-fg)' }}>Notificaciones</h3>
            {notifications.length > 0 && (
              <button
                onClick={() => {
                  onMarkAllAsRead();
                  setIsOpen(false);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-primary-text)',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <CheckCircle size={14} /> Marcar todas
              </button>
            )}
          </div>
          
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--color-fg-subtle)' }}>
                No tienes notificaciones
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleNotificationClick(notif)}
                  style={{
                    padding: '1rem',
                    borderBottom: '1px solid color-mix(in srgb, var(--color-fg) 5%, transparent)',
                    cursor: 'pointer',
                    background: notif.leida ? 'transparent' : 'color-mix(in srgb, var(--color-primary) 5%, transparent)',
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'color-mix(in srgb, var(--color-fg) 5%, transparent)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = notif.leida ? 'transparent' : 'color-mix(in srgb, var(--color-primary) 5%, transparent)'}
                >
                  <div style={{ fontSize: '0.9rem', fontWeight: notif.leida ? 'normal' : '600', color: 'var(--color-fg)', marginBottom: '4px' }}>
                    {notif.titulo}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-fg-muted)', marginBottom: '6px', whiteSpace: notif.tipo === 'IMPORTADA_CHINA_SOLICITUD' ? 'pre-line' : undefined, overflowWrap: 'anywhere' }}>
                    {notif.mensaje}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-primary-text)' }}>
                    {formatTimeAgo(notif.created_at)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
