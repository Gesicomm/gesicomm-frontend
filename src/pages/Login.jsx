import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, Circle, X,
  Eye, EyeOff, Lock, Mail, Phone, RotateCcw, ShieldCheck, User
} from 'lucide-react';
import { api } from '../utils/api';
import Logo from '../components/public/Logo';
import LoginCompanion from '../components/public/LoginCompanion';
import ThemeToggle from '../components/public/ThemeToggle';
import './login.css';
import { AvisoSesionExpirada } from '../components/EstadoSesion';
import { AVISO_SESION_EXPIRADA, sembrarEnSesion, tomarAvisoSesion } from '../utils/sesion';
import { sembrarSesionDelLogin } from '../utils/auth';
import { retomarTeamAI } from '../lib/solicitudTeamAI';
import { planesService } from '../services/planesService';
import precargarSeccion from '../utils/precargaSeccion';
import { trackearEvento, trackearEventoPersonalizado, generarEventId } from '../lib/metaPixel';

const INPUT_CLASS = 'h-12 w-full rounded-lg border border-border bg-surface-2/80 px-11 pr-12 text-sm text-fg outline-none transition-all placeholder:text-fg-subtle hover:border-border-strong focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-70';
const LABEL_CLASS = 'mb-2 block text-sm font-semibold text-fg';
const LINK_CLASS = 'cursor-pointer font-semibold text-accent-text transition-colors hover:text-accent-text';

const OTP_TTL = 15 * 60; // 15 minutos en segundos


function PasswordToggle({ visible, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="login-password-toggle absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-surface-3 hover:text-fg"
      aria-label={label}
      title={label}
    >
      {visible ? <EyeOff size={17} /> : <Eye size={17} />}
    </button>
  );
}

function AuthField({ id, label, icon: Icon, type = 'text', rightSlot, className = '', ...props }) {
  return (
    <label htmlFor={id} className="block">
      <span className={LABEL_CLASS}>{label}</span>
      <span className="relative block">
        <Icon size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
        <input id={id} type={type} className={`${INPUT_CLASS} ${className}`} {...props} />
        {rightSlot}
      </span>
    </label>
  );
}

function PasswordRule({ ok, invalid = false, children }) {
  return (
    <span className={`login-password-rule inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-semibold ${
      ok ? 'is-valid' : invalid ? 'is-invalid' : 'is-pending'
    }`}>
      {ok ? <Check size={14} aria-hidden="true" /> : invalid ? <X size={14} aria-hidden="true" /> : <Circle size={9} aria-hidden="true" />}
      {children}
    </span>
  );
}

// Componente de inputs de código OTP (6 celdas individuales)
function OTPInput({ value, onChange, disabled }) {
  const inputsRef = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const handleKey = (e, idx) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...digits];
      if (next[idx]) {
        next[idx] = '';
      } else if (idx > 0) {
        next[idx - 1] = '';
        inputsRef.current[idx - 1]?.focus();
      }
      onChange(next.join(''));
      return;
    }
    if (e.key === 'ArrowLeft' && idx > 0) { inputsRef.current[idx - 1]?.focus(); return; }
    if (e.key === 'ArrowRight' && idx < 5) { inputsRef.current[idx + 1]?.focus(); return; }
  };

  const handleChange = (e, idx) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) return;
    // Permitir pegar código completo
    if (raw.length > 1) {
      const chars = raw.slice(0, 6).split('');
      const next = [...digits];
      chars.forEach((c, i) => { if (idx + i < 6) next[idx + i] = c; });
      onChange(next.join(''));
      const focusIdx = Math.min(idx + chars.length, 5);
      inputsRef.current[focusIdx]?.focus();
      return;
    }
    const next = [...digits];
    next[idx] = raw;
    onChange(next.join(''));
    if (idx < 5) inputsRef.current[idx + 1]?.focus();
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    onChange(pasted.padEnd(6, '').slice(0, 6));
    const focusIdx = Math.min(pasted.length, 5);
    inputsRef.current[focusIdx]?.focus();
  };

  return (
    <div className="flex gap-2 justify-center" onPaste={handlePaste}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={el => inputsRef.current[i] = el}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={d}
          disabled={disabled}
          onChange={e => handleChange(e, i)}
          onKeyDown={e => handleKey(e, i)}
          onFocus={e => e.target.select()}
          className="w-11 h-14 rounded-lg border border-border bg-surface-2 text-center text-xl font-bold text-fg outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
          aria-label={`Dígito ${i + 1}`}
        />
      ))}
    </div>
  );
}

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const paramsIniciales = new URLSearchParams(location.search);
  // Preferimos el token vía router state (ResultadoPago.jsx) para que no
  // quede en la URL — historial del navegador, logs de proxy, Referer. El
  // query param sigue andando como resguardo (ej: recarga de página, que
  // pierde el state) y para no romper enlaces ya generados.
  const estadoNav = location.state || {};
  const codigoUrlInicial = (estadoNav.codigo || paramsIniciales.get('codigo') || '').trim().toUpperCase();
  const tokenSuscripcionInicial = estadoNav.token || paramsIniciales.get('token') || '';
  const tokenActivacionInicial = estadoNav.activacion || paramsIniciales.get('activacion') || '';
  const esRutaRegistro = location.pathname === '/registro' || paramsIniciales.get('registro') === '1' || Boolean(codigoUrlInicial);
  const [activeForm, setActiveForm] = useState(esRutaRegistro ? 'register' : 'login');

  const [formData, setFormData] = useState({
    nombre: estadoNav.nombre || '',
    telefono: estadoNav.telefono || '',
    email: estadoNav.email || '',
    password: '',
    confirmPassword: '',
  });
  const [codigoPrueba, setCodigoPrueba] = useState(codigoUrlInicial);
  const [pruebaRegistro, setPruebaRegistro] = useState(null);
  const [tokenSuscripcion, setTokenSuscripcion] = useState(tokenSuscripcionInicial);
  const [tokenActivacion, setTokenActivacion] = useState(tokenActivacionInicial);
  const [suscripcionRegistro, setSuscripcionRegistro] = useState(null);
  const [validandoSuscripcion, setValidandoSuscripcion] = useState(Boolean(tokenSuscripcionInicial || tokenActivacionInicial));
  const [editarDatosCompra, setEditarDatosCompra] = useState(false);
  const tieneEnlaceCompra = Boolean(tokenSuscripcion || tokenActivacion);
  const activandoCompra = Boolean(tieneEnlaceCompra && suscripcionRegistro);
  const faltanDatosCompra = formData.nombre.trim().length < 3 || formData.telefono.replace(/\D/g, '').length < 6;
  const [pendingEmail, setPendingEmail] = useState('');
  // El backend detectó un token_suscripcion válido pero de OTRO correo: la
  // cuenta se crea igual (free), pero no debe sentirse como un alta
  // exitosa cualquiera — se le avisa mientras completa el OTP.
  const [avisoCorreoNoCoincide, setAvisoCorreoNoCoincide] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(OTP_TTL);
  const [otpResendCooldown, setOtpResendCooldown] = useState(0);
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [mostrarConfirmPassword, setMostrarConfirmPassword] = useState(false);

  // De dónde vino la pantalla de verificación OTP: determina si, al
  // confirmar el código, hay que trackear un "Login" o un "CompleteRegistration".
  const [origenVerificacion, setOrigenVerificacion] = useState('login');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeForm]);

  // Aviso de sesión vencida: lo deja anotado el guard que expulsó al usuario
  // (ver components/EstadoSesion.jsx). Se consume una sola vez, así no vuelve
  // a aparecer si la persona recarga el login más tarde.
  const [sesionExpirada, setSesionExpirada] = useState(false);
  useEffect(() => {
    setSesionExpirada(tomarAvisoSesion() === AVISO_SESION_EXPIRADA);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = location.state?.token || params.get('token') || '';
    const activacion = location.state?.activacion || params.get('activacion') || '';
    const debeRegistrar = location.pathname === '/registro' || params.get('registro') === '1';

    if (debeRegistrar) setActiveForm('register');
    setTokenSuscripcion(activacion ? '' : token);
    setTokenActivacion(activacion);
    setSuscripcionRegistro(null);

    if (!token && !activacion) {
      setValidandoSuscripcion(false);
      return;
    }

    let activo = true;
    setValidandoSuscripcion(true);
    setError(null);
    api.get(`/api/suscripciones/${activacion ? 'activacion' : 'token'}/${encodeURIComponent(activacion || token)}`)
      .then((data) => {
        if (!activo) return;
        setSuscripcionRegistro(data);
        setEditarDatosCompra(String(data.nombre || '').trim().length < 3 || String(data.telefono || '').replace(/\D/g, '').length < 6);
        setFormData(prev => ({
          ...prev,
          nombre: data.nombre || prev.nombre || '',
          telefono: data.telefono || prev.telefono || '',
          email: data.email || prev.email,
        }));
        setPendingEmail(data.email || '');
      })
      .catch((err) => {
        if (activo) {
          setTokenSuscripcion('');
          setTokenActivacion('');
          setError('No pudimos validar este enlace. Si ya tenés cuenta, iniciá sesión. Si todavía no la creaste, usá el mismo correo del pago: vincularemos tu plan al verificarlo.');
        }
      })
      .finally(() => {
        if (activo) setValidandoSuscripcion(false);
      });

    return () => { activo = false; };
  }, [location.pathname, location.search, location.state?.token, location.state?.activacion]);

  // Countdown del OTP
  useEffect(() => {
    if (activeForm !== 'verify') return;
    setOtpSecondsLeft(OTP_TTL);
    const interval = setInterval(() => {
      setOtpSecondsLeft(prev => {
        if (prev <= 1) { clearInterval(interval); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeForm, pendingEmail]);

  // Cooldown de reenvío (60s)
  useEffect(() => {
    if (otpResendCooldown <= 0) return;
    const t = setTimeout(() => setOtpResendCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [otpResendCooldown]);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.id]: e.target.value });
    if (error) setError(null);
  };

  const validateEmail = (email) =>
    String(email).toLowerCase().match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);

  const passwordChecks = {
    length: formData.password.length >= 8,
    uppercase: /[A-Z]/.test(formData.password),
    number: /[0-9]/.test(formData.password),
    match: !!formData.confirmPassword && formData.password === formData.confirmPassword,
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // ─── Login ───────────────────────────────────────────────────
  const handleLogin = async (e) => {
    e.preventDefault();
    if (!formData.email) return setError('El correo electrónico es requerido.');
    if (!validateEmail(formData.email)) return setError('Ingresá un correo electrónico válido.');
    if (!formData.password) return setError('La contraseña es requerida.');

    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/api/auth/login', {
        email: formData.email,
        password: formData.password,
      });
      // La respuesta del login ya trae quién sos y cuáles son tus tiendas:
      // se guardan acá para que la pantalla siguiente no vuelva a pedir
      // /auth/me ni /tiendas/mias. Eran dos viajes al servidor, en fila,
      // por datos que ya estaban en esta misma respuesta.
      if (sembrarSesionDelLogin(res.usuario) && Array.isArray(res.tiendas)) {
        sembrarEnSesion('tiendas/mias', res.tiendas);
      }
      // El plan lo necesita la pantalla siguiente para saber a qué módulos
      // entra. Arranca acá y no cuando esa pantalla monta, que es recién
      // después de bajar su chunk: así viaja mientras baja. Solo el rol
      // 'usuario' lo consulta (ver useRutasPlan).
      if (res.usuario?.rol === 'usuario') {
        planesService.miEstado().catch(() => {});
        // El camino de un comercio al entrar es siempre el mismo: elegir
        // espacio y caer en el panel. Su JavaScript se baja mientras la
        // persona mira el selector, en vez de recién cuando llega.
        //
        // En tiempo ocioso a propósito: lanzado de una, se pelea por el
        // ancho de banda con el chunk de la pantalla que el router está
        // pidiendo JUSTO AHORA, y el selector tardaba el triple en aparecer.
        const precargarPanel = () => {
          import('../components/LayoutDelPanel').catch(() => {});
          precargarSeccion('/mi-dashboard');
        };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(precargarPanel, { timeout: 3000 });
        } else {
          setTimeout(precargarPanel, 800);
        }
      }
      const rutaDestino = res.usuario?.rol === 'administrador'
        ? '/dashboard'
        : ['solo_pedidos', 'colaborador'].includes(res.usuario?.rol)
          ? '/mis-pedidos'
          : res.usuario?.tipo_ingreso_inicial == null
            ? '/primer-ingreso'
          : res.usuario?.tipo_ingreso_inicial === 'proveedor' ? '/proveedor' : '/seleccionar-modulo';
      trackearEventoPersonalizado('Login', generarEventId());
      if (retomarTeamAI(navigate, res.usuario, location.state?.from)) return;
      navigate(location.state?.from === '/proveedor' && res.usuario?.rol !== 'administrador' ? '/proveedor' : rutaDestino);
    } catch (err) {
      // Si el backend indica que necesita verificar el correo, llevar a la pantalla OTP
      if (err.response?.data?.requiere_verificacion) {
        setPendingEmail(err.response.data.email || formData.email);
        setOtpCode('');
        setOrigenVerificacion('login');
        setActiveForm('verify');
        setError(null);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  // ─── Register ─────────────────────────────────────────────────
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!formData.nombre) return setError('El nombre completo es requerido.');
    if (formData.nombre.length < 3) return setError('El nombre debe tener al menos 3 caracteres.');
    if (!formData.telefono) return setError('El número de teléfono es requerido.');
    if (formData.telefono.replace(/\D/g, '').length < 6) return setError('Ingresá un número de teléfono válido.');
    if (!formData.email) return setError('El correo electrónico es requerido.');
    if (!validateEmail(formData.email)) return setError('Ingresá un correo electrónico válido.');
    if (!formData.password) return setError('La contraseña es requerida.');
    if (formData.password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (!passwordChecks.uppercase) return setError('La contraseña debe tener al menos una mayúscula.');
    if (!passwordChecks.number) return setError('La contraseña debe tener al menos un número.');
    if (!formData.confirmPassword) return setError('Repetí la contraseña para confirmar.');
    if (!passwordChecks.match) return setError('Las contraseñas no coinciden.');

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post('/api/auth/register', {
        nombre: formData.nombre.trim(),
        telefono: formData.telefono.trim(),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        token_suscripcion: tokenSuscripcion || undefined,
        token_activacion: tokenActivacion || undefined,
        codigo_prueba: !tieneEnlaceCompra && codigoPrueba.trim() ? codigoPrueba.trim().toUpperCase() : undefined,
      });
      if (res.cuenta_activada) {
        // El backend validó el enlace enviado al correo y consumió la compra.
        // Iniciamos sesión con la contraseña recién elegida, sin otro formulario.
        try {
          const acceso = await api.post('/api/auth/login', { email: formData.email.trim().toLowerCase(), password: formData.password });
          sembrarSesionDelLogin(acceso.usuario);
          if (Array.isArray(acceso.tiendas)) sembrarEnSesion('tiendas/mias', acceso.tiendas);
          trackearEvento('CompleteRegistration', generarEventId(), { content_name: 'activacion_con_plan' });
          if (retomarTeamAI(navigate, acceso.usuario, location.state?.from)) return;
          navigate('/seleccionar-modulo', { replace: true });
        } catch {
          switchForm('login');
          setSuccess('Tu cuenta ya está activada. Iniciá sesión con la contraseña que acabás de crear.');
        }
        return;
      }
      if (res.requiere_verificacion) {
        setPruebaRegistro(res.prueba || null);
        setPendingEmail(res.email || formData.email);
        setAvisoCorreoNoCoincide(Boolean(res.token_correo_no_coincide));
        setOtpCode('');
        setOtpResendCooldown(60);
        setOrigenVerificacion('registro');
        setActiveForm('verify');
      } else {
        trackearEvento('CompleteRegistration', generarEventId(), {
          content_name: tokenSuscripcion ? 'registro_con_plan' : 'registro_gratis',
        });
        setSuccess(res.message);
        setTimeout(() => { setActiveForm('login'); setSuccess(null); setFormData({ ...formData, password: '', confirmPassword: '' }); }, 3000);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Verify OTP ───────────────────────────────────────────────
  const handleVerify = async (e) => {
    e?.preventDefault();
    if (otpCode.length !== 6) return setError('Ingresá los 6 dígitos del código.');

    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/api/auth/verify-email', {
        email: pendingEmail,
        codigo: otpCode,
      });
      if (origenVerificacion === 'registro') {
        trackearEvento('CompleteRegistration', generarEventId(), {
          content_name: tokenSuscripcion || res.suscripcion_vinculada ? 'registro_con_plan' : 'registro_gratis',
        });
      } else {
        trackearEventoPersonalizado('Login', generarEventId());
      }
      setSuccess(res.message);
      setTimeout(() => {
        if (retomarTeamAI(navigate, res.usuario, location.state?.from)) return;
        const destinoCuenta = tokenSuscripcion || res.suscripcion_vinculada
          ? '/seleccionar-modulo'
          : ['solo_pedidos', 'colaborador'].includes(res.usuario?.rol)
            ? '/mis-pedidos'
            : '/seleccionar-modulo';
        const rutaDestino = res.usuario?.rol === 'administrador'
          ? '/dashboard'
          : res.usuario?.tipo_ingreso_inicial == null
            ? '/primer-ingreso'
            : res.usuario?.tipo_ingreso_inicial === 'proveedor' ? '/proveedor' : destinoCuenta;
        navigate(rutaDestino === '/primer-ingreso' ? rutaDestino : location.state?.from === '/proveedor' && res.usuario?.rol !== 'administrador' ? '/proveedor' : rutaDestino,
          rutaDestino === '/primer-ingreso' ? { state: { destino: destinoCuenta } } : undefined);
      }, 1000);
    } catch (err) {
      if (err.response?.data?.codigo_expirado) {
        setError('El código expiró. Solicitá uno nuevo con el botón de abajo.');
        setOtpSecondsLeft(0);
      } else {
        setError(err.message || 'Código incorrecto. Verificá e intentá de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Auto-submit cuando se completan los 6 dígitos
  useEffect(() => {
    if (activeForm === 'verify' && otpCode.length === 6 && !loading) {
      handleVerify();
    }
  }, [otpCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Resend code ──────────────────────────────────────────────
  const handleResend = async () => {
    if (otpResendCooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      await api.post('/api/auth/resend-code', { email: pendingEmail });
      setOtpCode('');
      setOtpSecondsLeft(OTP_TTL);
      setOtpResendCooldown(60);
      setSuccess('Nuevo código enviado. Revisá tu bandeja de entrada.');
      setTimeout(() => setSuccess(null), 4000);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Forgot password ──────────────────────────────────────────
  const handleForgot = async (e) => {
    e.preventDefault();
    if (!formData.email) return setError('El correo electrónico es requerido.');
    if (!validateEmail(formData.email)) return setError('Ingresá un correo electrónico válido.');

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post('/api/auth/forgot-password', { email: formData.email });
      setSuccess(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const switchForm = (formName) => {
    setActiveForm(formName);
    setError(null);
    setSuccess(null);
    setAvisoCorreoNoCoincide(false);
    setMostrarPassword(false);
    setMostrarConfirmPassword(false);
    setFormData(prev => ({
      nombre: formName === 'register' ? prev.nombre : '',
      telefono: formName === 'register' ? prev.telefono : '',
      email: prev.email,
      password: '',
      confirmPassword: '',
    }));
  };

  return (
    <div className="gc-panel login-page text-fg">
      <header className="login-header">
      <Link to="/" className="login-header-brand" aria-label="Gesicom, ir al inicio"><Logo fondoPanel="tema" size={38} /></Link>
      <div className="login-header-actions"><ThemeToggle />
      <Link
        to="/"
        className="login-back"
      >
        <ArrowLeft size={18} />
        Volver
      </Link>
      </div>
      </header>

      <main className="login-shell">
        <section className="login-story" aria-labelledby="login-story-title">
          <div className="login-story-copy">
            <span className="login-eyebrow"><span /> Plataforma de gestión</span>
            <h1 id="login-story-title">Tu negocio,<em>bajo control.</em></h1>
            <p>Gestioná ventas, pedidos, productos y clientes desde un solo lugar.</p>
            <p className="login-story-products">Ventas <i /> Pedidos <i /> Productos <i /> Clientes</p>
          </div>
          <LoginCompanion form={activeForm} busy={loading || validandoSuscripcion} error={error} success={success} />
          <div className="login-story-footer"><ShieldCheck size={18} /> Seguro, claro y siempre en marcha.</div>
        </section>

        <section className="login-form-panel" aria-label="Acceso a tu cuenta">
          <div className={`login-form-card${activeForm === 'register' ? ' login-form-card--register' : ''}`}>
            <div className="login-form-eyebrow"><Lock size={14} aria-hidden="true" /> Tu espacio de trabajo</div>

            {sesionExpirada && !error && activeForm === 'login' && <AvisoSesionExpirada />}

            {error && (
              <div role="alert" className="mb-6 flex items-start gap-3 rounded-lg border border-danger/20 bg-danger/10 p-3.5 text-sm leading-snug text-danger">
                <AlertCircle size={18} className="mt-0.5 flex-shrink-0" />
                <div>
                  <strong className="font-semibold">Revisá estos datos</strong>
                  <div className="mt-0.5 text-danger/90">{error}</div>
                </div>
              </div>
            )}

            {success && (
              <div data-login-success className="mb-6 flex items-start gap-3 rounded-lg border border-success/20 bg-success/10 p-3.5 text-sm leading-snug text-success">
                <CheckCircle2 size={18} className="mt-0.5 flex-shrink-0" />
                <div>
                  <strong className="font-semibold">Listo</strong>
                  <div className="mt-0.5 text-success/90">{success}</div>
                </div>
              </div>
            )}

            {/* ──────────── Login ──────────── */}
            {activeForm === 'login' && (
              <form onSubmit={handleLogin} noValidate className="flex flex-col gap-4">
                <div>
                  <h2 className="m-0 text-2xl font-bold">Bienvenido de nuevo</h2>
                  <p className="mt-2 text-base leading-6 text-fg-muted">Ingresá para continuar con tu negocio.</p>
                </div>
                <AuthField
                  id="email"
                  label="Correo electrónico"
                  icon={Mail}
                  type="email"
                  placeholder="tu@gmail.com"
                  value={formData.email}
                  onChange={handleInputChange}
                  autoComplete="email"
                  autoFocus
                />
                <AuthField
                  id="password"
                  label="Contraseña"
                  icon={Lock}
                  type={mostrarPassword ? 'text' : 'password'}
                  placeholder="Tu contraseña"
                  value={formData.password}
                  onChange={handleInputChange}
                  autoComplete="current-password"
                  rightSlot={
                    <PasswordToggle
                      visible={mostrarPassword}
                      onClick={() => setMostrarPassword(v => !v)}
                      label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    />
                  }
                />
                <button type="button" onClick={() => switchForm('forgot')} className={`${LINK_CLASS} login-forgot-link bg-transparent border-none`}>
                  ¿Olvidaste tu contraseña?
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="group inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-fg shadow-[0_14px_34px_rgba(61,95,163,0.28)] transition-all hover:-translate-y-0.5 hover:bg-primary-hover disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-60"
                >
                  {loading ? 'Ingresando...' : 'Iniciar sesión'}
                  {!loading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
                </button>
                <p className="login-form-switch m-0 text-center text-sm text-fg-muted">¿Primera vez en Gesicom? <button type="button" onClick={() => switchForm('register')} className={`${LINK_CLASS} bg-transparent border-none`}>Crear cuenta</button></p>
              </form>
            )}

            {/* ──────────── Register ──────────── */}
            {activeForm === 'register' && (
              <form onSubmit={handleRegister} noValidate className="login-register-form">
                <div>
                  <h2 className="m-0 text-2xl font-bold">{activandoCompra ? 'Creá tu contraseña' : 'Crear cuenta'}</h2>
                  <p className="mt-2 text-base leading-6 text-fg-muted">
                    {activandoCompra
                      ? tokenActivacion ? 'Tu correo quedó verificado con este enlace. Creá tu contraseña para entrar a Gesicom.' : 'Tu plan ya está confirmado. Creá tu contraseña y verificá tu correo para entrar a Gesicom.'
                      : 'Creá tu cuenta y verificá tu correo. Después elegí el espacio y el plan para tu negocio.'}
                  </p>
                </div>
                {validandoSuscripcion && (
                  <div className="login-register-notice flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-fg-muted">
                    <RotateCcw size={14} className="animate-spin" />
                    Validando tu pago...
                  </div>
                )}
                {activandoCompra && (
                  <div className="login-activation-summary rounded-lg border border-success/20 bg-success/10 px-3.5 py-3" role="status">
                    <strong><CheckCircle2 size={19} aria-hidden="true" /> {suscripcionRegistro.plan?.nombre || 'Plan confirmado'}</strong>
                    <p>{formData.email}</p>
                    <p>Acceso a productos físicos, productos digitales y servicios.</p>
                    {!faltanDatosCompra && <button type="button" className={`${LINK_CLASS} bg-transparent border-none`} onClick={() => setEditarDatosCompra(value => !value)} aria-expanded={editarDatosCompra}>{editarDatosCompra ? 'Ocultar datos de la compra' : 'Revisar datos de la compra'}</button>}
                  </div>
                )}
                {!tieneEnlaceCompra && (
                  <div className="login-register-notice rounded-lg border border-primary/20 bg-primary/10 px-3.5 py-3 text-sm leading-6 text-fg-muted">
                    ¿Ya tenés un plan? Registrate con el mismo correo del pago y lo vinculamos al verificar tu cuenta.
                  </div>
                )}
                <div className={`login-register-fields${activandoCompra ? ' login-register-fields--activation' : ''}`}>
                {(!activandoCompra || faltanDatosCompra || editarDatosCompra) && <>
                <AuthField
                  id="nombre"
                  label="Nombre completo"
                  icon={User}
                  placeholder="Tu nombre"
                  value={formData.nombre}
                  onChange={handleInputChange}
                  autoComplete="name"
                />
                <AuthField
                  id="telefono"
                  label="Teléfono de contacto"
                  icon={Phone}
                  type="tel"
                  placeholder="0981 123 456"
                  value={formData.telefono}
                  onChange={handleInputChange}
                  autoComplete="tel"
                />
                </>}
                {!activandoCompra &&
                <AuthField
                  id="email"
                  label="Correo electrónico"
                  icon={Mail}
                  type="email"
                  placeholder="tu@gmail.com"
                  value={formData.email}
                  onChange={handleInputChange}
                  autoComplete="email"
                  disabled={tieneEnlaceCompra}
                />
                }
                <AuthField
                  id="password"
                  label="Contraseña"
                  icon={Lock}
                  type={mostrarPassword ? 'text' : 'password'}
                  placeholder="Ingresala"
                  value={formData.password}
                  onChange={handleInputChange}
                  autoComplete="new-password"
                  rightSlot={
                    <PasswordToggle
                      visible={mostrarPassword}
                      onClick={() => setMostrarPassword(v => !v)}
                      label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    />
                  }
                />
                <AuthField
                  id="confirmPassword"
                  label="Repetir contraseña"
                  icon={ShieldCheck}
                  type={mostrarConfirmPassword ? 'text' : 'password'}
                  placeholder="Repetila"
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                  autoComplete="new-password"
                  rightSlot={
                    <PasswordToggle
                      visible={mostrarConfirmPassword}
                      onClick={() => setMostrarConfirmPassword(v => !v)}
                      label={mostrarConfirmPassword ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                    />
                  }
                />
                </div>

                {!tieneEnlaceCompra && codigoPrueba ? (
                  <div className="p-3 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-between text-xs text-primary font-medium my-1">
                    <span className="flex items-center gap-1.5 font-bold">
                      <ShieldCheck size={16} /> Código de prueba aplicado: {codigoPrueba}
                    </span>
                    <span className="text-[11px] bg-primary text-primary-fg px-2.5 py-0.5 rounded-full font-semibold">Prueba gratuita</span>
                  </div>
                ) : !tieneEnlaceCompra && (
                  <details className="login-register-trial">
                    <summary>
                      <span className="login-register-trial-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
                      <span className="login-register-trial-copy">
                        <strong>¿Tenés un código de prueba?</strong>
                        <small>Ingresalo para activar tu acceso</small>
                      </span>
                      <span className="login-register-trial-toggle" aria-hidden="true" />
                    </summary>
                    <div className="login-register-trial-content">
                      <AuthField id="codigo_prueba" label="Código de prueba" icon={ShieldCheck} placeholder="Ingresá tu código" value={codigoPrueba} onChange={e => setCodigoPrueba(e.target.value.toUpperCase())} autoComplete="off" maxLength={40} />
                      <p>Se activa al crear la cuenta y verificar tu correo.</p>
                    </div>
                  </details>
                )}
                <div className="login-register-rules flex flex-wrap gap-2">
                  <PasswordRule ok={passwordChecks.length} invalid={Boolean(formData.password) && !passwordChecks.length}>8 caracteres+</PasswordRule>
                  <PasswordRule ok={passwordChecks.uppercase} invalid={Boolean(formData.password) && !passwordChecks.uppercase}>Una mayúscula</PasswordRule>
                  <PasswordRule ok={passwordChecks.number} invalid={Boolean(formData.password) && !passwordChecks.number}>Un número</PasswordRule>
                  <PasswordRule ok={passwordChecks.match} invalid={Boolean(formData.confirmPassword) && !passwordChecks.match}>Coinciden</PasswordRule>
                </div>

                <button
                  type="submit"
                  disabled={loading || validandoSuscripcion}
                  className="group mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-fg shadow-[0_14px_34px_rgba(61,95,163,0.28)] transition-all hover:-translate-y-0.5 hover:bg-primary-hover disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-60"
                >
                  {loading ? 'Preparando tu acceso...' : activandoCompra ? tokenActivacion ? 'Crear contraseña y entrar' : 'Crear contraseña y continuar' : 'Crear cuenta'}
                  {!loading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
                </button>
                <p className="m-0 text-center text-sm text-fg-muted">¿Ya tenés cuenta? <button type="button" onClick={() => switchForm('login')} className={`${LINK_CLASS} bg-transparent border-none`}>Iniciá sesión</button></p>
              </form>
            )}

            {/* ──────────── Verify OTP ──────────── */}
            {activeForm === 'verify' && pruebaRegistro && <p role="status" className="rounded-lg border border-success/20 bg-success/10 p-4 text-base text-fg">Tu código activó una prueba de {pruebaRegistro.dias} días. Acceso hasta el {new Date(pruebaRegistro.periodo_fin).toLocaleDateString('es-PY')}. Verificá tu correo para entrar.</p>}
            {activeForm === 'verify' && (
              <div className="flex flex-col gap-5">
                <div className="text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-primary/12 text-accent-text">
                    <ShieldCheck size={24} />
                  </div>
                  <h2 className="m-0 mb-1 text-2xl font-bold">Verificá tu correo</h2>
                  <p className="m-0 text-sm leading-relaxed text-fg-muted">
                    Enviamos un código de 6 dígitos a<br />
                    <strong className="text-fg">{pendingEmail}</strong>
                  </p>
                </div>

                {avisoCorreoNoCoincide && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-danger/25 bg-danger/8 px-3.5 py-3 text-xs text-fg-muted leading-relaxed">
                    <AlertCircle size={14} className="mt-0.5 flex-shrink-0 text-danger" />
                    <span>
                      El enlace de pago que usaste corresponde a <strong className="text-fg-muted">otro correo</strong>: esta cuenta se crea sin plan activo.
                      Si la compra es tuya, después iniciá sesión con el mismo correo con el que pagaste.
                    </span>
                  </div>
                )}

                {/* Aviso spam — siempre visible antes de ingresar el código */}
                <div className="flex items-start gap-2.5 rounded-lg border border-warning/25 bg-warning/8 px-3.5 py-3 text-xs text-fg-muted leading-relaxed">
                  <Mail size={14} className="mt-0.5 flex-shrink-0 text-warning" />
                  <span>¿No ves el correo? <strong className="text-fg-muted">Revisá la carpeta de Spam</strong> o Correo no deseado antes de pedir uno nuevo.</span>
                </div>

                <form onSubmit={handleVerify} className="flex flex-col gap-5">
                  <OTPInput value={otpCode} onChange={setOtpCode} disabled={loading || !!success} />

                  <div className="text-center">
                    {otpSecondsLeft > 0 ? (
                      <p className="text-xs text-fg-subtle">
                        El código vence en <strong className="text-fg-muted">{formatTime(otpSecondsLeft)}</strong>
                      </p>
                    ) : (
                      <p className="text-xs text-danger">El código expiró. Solicitá uno nuevo.</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6 || !!success}
                    className="rounded-lg bg-primary py-3 text-sm font-bold text-primary-fg transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? 'Verificando...' : 'Confirmar código'}
                  </button>
                </form>

                {/* Reenviar código */}
                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={otpResendCooldown > 0 || loading}
                    className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RotateCcw size={13} />
                    {otpResendCooldown > 0
                      ? `Reenviar en ${otpResendCooldown}s`
                      : 'No me llegó el código, reenviar'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => switchForm('login')}
                  className="text-center text-xs text-fg-subtle hover:text-fg-muted transition-colors"
                >
                  Volver al inicio de sesión
                </button>
              </div>
            )}

            {/* ──────────── Forgot ──────────── */}
            {activeForm === 'forgot' && (
              <form onSubmit={handleForgot} noValidate className="flex flex-col gap-4">
                <div>
                  <h2 className="m-0 text-2xl font-bold">Recuperar contraseña</h2>
                  <p className="mt-2 text-sm leading-relaxed text-fg-muted">Ingresá tu correo y te enviaremos las instrucciones para restablecer tu contraseña.</p>
                </div>
                <AuthField
                  id="email"
                  label="Correo electrónico"
                  icon={Mail}
                  type="email"
                  placeholder="tu@gmail.com"
                  value={formData.email}
                  onChange={handleInputChange}
                  autoComplete="email"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="mt-1 rounded-lg bg-primary py-3 text-sm font-bold text-primary-fg transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? 'Enviando...' : 'Enviar instrucciones'}
                </button>
                <p className="m-0 text-center text-sm text-fg-muted">Volver a <button type="button" onClick={() => switchForm('login')} className={`${LINK_CLASS} bg-transparent border-none`}>iniciar sesión</button></p>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
