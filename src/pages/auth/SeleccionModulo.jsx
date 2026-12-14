import { useEffect } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { ShoppingCart, Megaphone, MonitorSmartphone, ArrowRight, ShieldCheck, LockKeyhole } from 'lucide-react';
import useSesion from '../../hooks/useSesion';
import useRutasPlan from '../../hooks/useRutasPlan';
import { PantallaErrorConexion, PantallaVerificandoSesion } from '../../components/EstadoSesion';
import { MARCA_PERSONAL_URL, guardarEspacioMarca } from '../../lib/marcaPersonal';
import { planesService } from '../../services/planesService';
import { huboSesion } from '../../utils/sesion';
import './SeleccionModulo.css';

export default function SeleccionModulo() {
  const navigate = useNavigate();
  // El plan no depende de la respuesta de /auth/me (los dos salen de la
  // cookie), pero useRutasPlan lo pide recién cuando ya hay usuario: dos
  // viajes en fila. Arranca acá, a la par — igual que en RequireTienda.
  // Solo si esta pestaña ya tuvo sesión: sin eso, un 401 mandaría al login
  // con el aviso de "sesión vencida" a quien nunca entró.
  useEffect(() => {
    if (huboSesion()) planesService.miEstado().catch(() => {});
  }, []);
  const sesion = useSesion();
  const acceso = useRutasPlan(sesion.usuario);
  const usuario = sesion.usuario;
  if (sesion.estado === 'verificando' || acceso.estado === 'cargando') return <PantallaVerificandoSesion onReintentar={acceso.reintentar} />;
  if (sesion.estado === 'error' || acceso.estado === 'error') return <PantallaErrorConexion onReintentar={acceso.reintentar} />;
  // Sin ningún espacio habilitado no hay nada que elegir: se le pide el pago
  // por Hotmart (/planes abre el checkout con su correo).
  if (usuario?.rol !== 'administrador' && !acceso.rutas.fisico && !acceso.rutas.personal) {
    return <Navigate to="/planes" replace />;
  }
  const seleccionar = (ruta, id) => {
    if (!acceso.rutas[ruta]) {
      navigate('/planes', { state: { rutaRequerida: ruta } });
      return;
    }
    sessionStorage.setItem('moduloActivo', ruta === 'fisico' ? 'ecommerce' : 'marca_personal');
    if (ruta === 'fisico') {
      // Con una tienda ya activa se va derecho al dashboard: sus consultas
      // arrancan acá, no después de bajar su chunk. Sin tienda activa el
      // guard manda primero al selector, y la precarga la dispara ese.
      if (usuario?.tiendaId) {
        import('../dashboard/precargaDashboard').then(m => m.precargarDashboard()).catch(() => {});
      }
      navigate('/mi-dashboard');
    } else {
      guardarEspacioMarca(id);
      window.location.assign(MARCA_PERSONAL_URL);
    }
  };
  return <main className="gc-panel module-picker min-h-screen bg-canvas text-fg">
    <div className="module-picker__content">
    <header className="module-picker__header">
      <span className="module-picker__eyebrow">Tu espacio de trabajo</span>
      <h1>¡Hola, {usuario?.nombre || 'Usuario'}!</h1>
      <p>Tu negocio, en una misma plataforma. Elegí el espacio de Gesicom que se ajuste a lo que vendés y al acceso de tu plan.</p>
    </header>
    <div className="module-picker__grid">
      {usuario?.rol === 'administrador' && <button type="button" onClick={() => navigate('/dashboard')} className="module-card module-card--admin">
        <span className="module-card__icon"><ShieldCheck size={28} aria-hidden="true" /></span>
        <span className="module-card__status">Administración</span>
        <span className="module-card__title">Panel de administración</span>
        <span className="module-card__description">Gestioná Gesicom, las solicitudes y los códigos de acceso.</span>
        <span className="module-card__action">Entrar al panel <ArrowRight size={19} aria-hidden="true" /></span>
      </button>}
      {[{id:'fisico',ruta:'fisico',nombre:'Productos físicos',Icon:ShoppingCart,texto:'Para vender productos físicos. Administrá tus tiendas, organizá pedidos y seguí entregas, costos y ganancias.'},
        {id:'digital',ruta:'personal',nombre:'Productos digitales',beta:true,Icon:MonitorSmartphone,texto:'Para vender productos digitales o desarrollar tu marca personal. Prepará contenido, organizá tu agenda y acompañá a tus clientes.'},
        {id:'servicios',ruta:'personal',nombre:'Servicios',beta:true,Icon:Megaphone,texto:'Para ofrecer servicios o desarrollar tu marca personal. Prepará contenido, organizá tu agenda y acompañá a tus clientes.'}].map(({id,ruta,nombre,beta,Icon,texto}) => {
        const permitido = acceso.rutas[ruta];
        const accion = permitido ? `Entrar a ${nombre}` : `Ver planes para ${nombre}`;
        return <section className={`module-card module-card--${id} ${permitido ? 'module-card--available' : 'module-card--locked'}`} key={id}>
          <span className="module-card__icon"><Icon size={28} aria-hidden="true" /></span>
          <span className="module-card__status">{permitido ? 'Acceso incluido' : 'Otro espacio'}</span>
          <h2 className="module-card__title">{nombre}{beta && <span className="module-card__beta">Beta</span>}</h2>
          {beta && <p className="module-card__beta-note">Módulo en beta: ya podés usarlo y lo seguimos mejorando.</p>}
          {!permitido && <p className="module-card__notice">No incluido en tu plan actual</p>}
          <p className="module-card__description" id={`module-description-${id}`}>{texto}</p>
          <span className="module-card__action" aria-hidden="true">
            {!permitido && <LockKeyhole size={17} />}{accion}<ArrowRight size={19} className="module-card__arrow" />
          </span>
          <button type="button" className="module-card__hit" onClick={() => seleccionar(ruta, id)} aria-label={accion} aria-describedby={`module-description-${id}`} />
        </section>;
      })}
    </div>
    {usuario?.rol === 'usuario' && <p className="module-picker__footer"><Link to="/team-ai">Conectar mi asistente a Gesicom Team AI</Link></p>}
    {(!acceso.rutas.fisico || !acceso.rutas.personal) && <p className="module-picker__footer">Podés consultar las opciones para ampliar tu acceso. <Link to="/planes">Ver planes</Link></p>}
    </div>
  </main>;
}
