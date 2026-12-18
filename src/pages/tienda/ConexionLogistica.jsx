import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { rahaService } from '../../services/rahaService';
import RahaConexion, { ESTADOS_RAHA } from './RahaConexion';
import SpeedboxConfig from './SpeedboxConfig';
import MovilExpressConfig from './MovilExpressConfig';
import { TarjetaProveedorGesicom } from './ProveedoresGesicom';
import { vitrinaService } from '../../services/vitrinaService';
import './conexion-logistica.css';

// Pantallas de cada proveedor de logística, por la `clave` que manda el
// backend. Qué proveedores se ven (y su texto) lo decide el backend en
// GET /vitrina/proveedores, ya filtrado por la búsqueda: acá no se filtra.
// `Solicitud` es opcional: Rahá revisa documentación antes de habilitar la
// validación, y Móvil Express no.
const PANTALLAS = {
  raha: {
    logo: '/providers/raha.png',
    obtenerSolicitud: rahaService.obtener, estados: ESTADOS_RAHA,
    solicitudAprobada: solicitud => solicitud?.estado === 'aprobada',
    Solicitud: RahaConexion, Validacion: SpeedboxConfig,
  },
  // Logo provisorio y genérico hasta que llegue el archivo oficial.
  'movil-express': { logo: '/providers/movil-express.svg', Validacion: MovilExpressConfig },
};

function ProveedorLogistico({ proveedor, tienda, abrirValidacion = false, onEstadoChange }) {
  const [solicitud, setSolicitud] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [vista, setVista] = useState('resumen');
  const { Solicitud, Validacion } = proveedor;
  // Sin pantalla de solicitud no hay nada que aprobar: la validación se
  // abre de entrada y el paso 1 no se dibuja.
  const pideSolicitud = Boolean(Solicitud);
  const actualizarSolicitud = useCallback(solicitud => {
    setSolicitud(solicitud);
    onEstadoChange?.();
  }, [onEstadoChange]);
  const aprobado = pideSolicitud ? proveedor.solicitudAprobada(solicitud) : true;
  const motivoBloqueo = `${proveedor.nombre} tiene que aprobar tu solicitud para que puedas acceder a este siguiente paso y validar tu cuenta.`;
  const cargar = useCallback(async () => {
    if (!pideSolicitud) { setLoading(false); return; }
    setLoading(true); setError('');
    try { setSolicitud(await proveedor.obtenerSolicitud()); }
    catch { setSolicitud(null); setError('No se pudo consultar el estado de tu solicitud. Volvé a intentar.'); }
    finally { setLoading(false); }
  }, [pideSolicitud, proveedor]);
  useEffect(() => { cargar(); }, [cargar, tienda?.id]);
  useEffect(() => {
    if (abrirValidacion && aprobado) setVista('validacion');
  }, [abrirValidacion, aprobado]);

  return <article className="logistica-provider">
    <div className="logistica-provider-main">
      {/* Si todavía no está el archivo del logo, mejor la inicial que una imagen rota. */}
      <div className="logistica-logo">
        <img src={proveedor.logo} alt={proveedor.nombre}
          onError={evento => { evento.currentTarget.hidden = true; evento.currentTarget.parentElement.dataset.inicial = proveedor.nombre.trim()[0]; }} />
      </div>
      <div className="logistica-provider-copy"><h3>{proveedor.nombre}</h3><p>{proveedor.descripcion}</p>
        <ul className="logistica-tags" aria-label="Servicios que ofrece">{(proveedor.etiquetas || []).map(etiqueta => <li key={etiqueta}>{etiqueta}</li>)}</ul>
        {proveedor.dato_destacado && <p className="logistica-provider-data">{proveedor.dato_destacado}</p>}
      </div>
      <button type="button" className="raha-icon" aria-label={`Actualizar estado de ${proveedor.nombre}`} disabled={loading} onClick={() => { cargar(); onEstadoChange?.(); }}><RefreshCw size={16} /></button>
    </div>
    {error && <p className="raha-alert raha-error" role="alert">{error}</p>}
    {pideSolicitud && <div className="logistica-application">
      <div><span className="logistica-step">1. Solicitud de afiliación</span><p role="status">{loading ? 'Consultando solicitud…' : proveedor.estados[solicitud?.estado] || 'Estado no disponible'}</p></div>
      <button type="button" className="raha-button raha-primary" disabled={loading || !solicitud} aria-expanded={vista === 'solicitud'} onClick={() => setVista(vista === 'solicitud' ? 'resumen' : 'solicitud')}>
        {solicitud?.estado === 'borrador' ? `Iniciar afiliación a ${proveedor.nombre}` : 'Ver solicitud'}<ArrowRight size={16} />
      </button>
    </div>}
    {pideSolicitud && vista === 'solicitud' && <div className="logistica-detail"><Solicitud tienda={tienda} onSolicitudChange={actualizarSolicitud} /></div>}
    <div className="logistica-validation">
      <div><span className="logistica-step">{pideSolicitud ? '2. Validación de cuenta' : 'Validación de cuenta'}</span><strong>{aprobado ? 'Validación pendiente' : 'Pendiente de aprobación'}</strong>
        <p>{aprobado
          ? pideSolicitud
            ? 'Ingresá tus claves, completá las pruebas y solicitá la habilitación en producción.'
            : `Cargá la clave que te dio ${proveedor.nombre}, registrá tu comercio y activá los envíos.`
          : `Primero enviá tu documentación y esperá la aprobación de ${proveedor.nombre}.`}</p>
      </div>
      <span className="logistica-validation-action" tabIndex={!aprobado ? 0 : undefined} aria-describedby={!aprobado ? `logistica-bloqueo-${proveedor.clave}` : undefined}>
        <button type="button" className="raha-button" disabled={!aprobado || loading} aria-expanded={vista === 'validacion' && aprobado} onClick={() => setVista(vista === 'validacion' ? 'resumen' : 'validacion')}><ShieldCheck size={16} />Validar cuenta</button>
        {!aprobado && <span role="tooltip" id={`logistica-bloqueo-${proveedor.clave}`} className="logistica-tooltip">{motivoBloqueo}</span>}
      </span>
    </div>
    {vista === 'validacion' && aprobado && <div className="logistica-detail logistica-validation-detail">
      <button type="button" className="raha-button" onClick={() => setVista('resumen')}><ArrowLeft size={16} />Volver al proveedor</button>
      <Validacion onConfigChange={onEstadoChange} />
    </div>}
  </article>;
}

export default function ConexionLogistica({ tienda, abrirValidacion = false, onEstadoChange }) {
  const [busqueda, setBusqueda] = useState('');
  const [proveedores, setProveedores] = useState(null);
  const [error, setError] = useState('');
  const pedido = useRef(0);

  useEffect(() => {
    const espera = setTimeout(() => {
      const numero = ++pedido.current;
      setError('');
      vitrinaService.proveedores(busqueda.trim())
        .then(lista => { if (numero === pedido.current) setProveedores(lista); })
        .catch(() => { if (numero === pedido.current) { setProveedores([]); setError('No pudimos traer los proveedores. Volvé a intentar.'); } });
    }, busqueda ? 300 : 0);
    return () => clearTimeout(espera);
  }, [busqueda, tienda?.id]);

  const actualizar = cambio => setProveedores(actual => (actual || []).map(p => (p.tipo === 'gesicom' && p.id === cambio.id ? { ...p, conectado: cambio.conectado, conectado_en: cambio.conectado_en } : p)));

  return <div className="logistica">
    <p className="logistica-intro">Buscá un proveedor y conectá tu tienda: logística, mercadería o productos para publicar en tu e-commerce.</p>
    <label className="tarifario-buscador">
      <Search size={18} aria-hidden="true" />
      <span className="tarifario-oculto">Buscar proveedor</span>
      <input type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar proveedor por nombre o servicio" maxLength={100} />
    </label>
    {error && <p className="tarifario-error" role="alert">{error}</p>}
    {proveedores === null ? (
      <p className="tarifario-cargando" role="status"><Loader size={16} className="spin-icon" /> Buscando proveedores…</p>
    ) : !proveedores.length && !error ? (
      <p className="tarifario-cargando" role="status">{busqueda.trim() ? `No encontramos proveedores con "${busqueda.trim()}".` : 'Todavía no hay proveedores disponibles.'}</p>
    ) : (
      <ul className="logistica-providers tarifario-lista" aria-label="Proveedores">
        {proveedores.map(p => (p.tipo === 'logistica' ? (
          PANTALLAS[p.clave] && <li key={`${tienda?.id || ''}-${p.clave}`}>
            {/* `abrirValidacion` viene del enlace viejo ?tab=speedbox, que es de
                Rahá: no tiene que abrir la validación de los demás proveedores. */}
            <ProveedorLogistico onEstadoChange={onEstadoChange} proveedor={{ ...PANTALLAS[p.clave], ...p }} tienda={tienda} abrirValidacion={abrirValidacion && p.clave === 'raha'} />
          </li>
        ) : (
          <TarjetaProveedorGesicom key={`gesicom-${p.id}`} proveedor={p} onCambio={actualizar} />
        )))}
      </ul>
    )}
  </div>;
}
