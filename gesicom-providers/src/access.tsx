import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, BadgeCheck, Boxes, Check, ClipboardList, Eye, EyeOff, LockKeyhole, MailCheck, Package, ShoppingCart, Sparkles, Store, Tag, Truck } from 'lucide-react';
import { ApiError, auth, request } from './api';
import { Feedback } from './ui';
import './access.css';

type Mode = 'login' | 'register' | 'sent' | 'validate' | 'pending' | 'forgot' | 'reset';
const params = new URLSearchParams(window.location.search);
const path = window.location.pathname;
const token = params.get('token');
const acceso = <T,>(ruta: string, data: unknown) => request<T>('/api/portal-proveedores/acceso/' + ruta, { method: 'POST', body: JSON.stringify(data) });

function initialMode(): Mode {
  if (token && path.startsWith('/validar-cuenta')) return 'validate';
  if (token) return 'reset';
  return params.get('registro') === '1' ? 'register' : 'login';
}

const headings: Record<Mode, [string, string]> = {
  login: ['Bienvenido de nuevo', 'Entrá para gestionar tu catálogo, tu stock y los pedidos de Gesicom.'],
  register: ['Sumate como proveedor', 'Creá tu cuenta gratis. Te enviamos un correo para validarla.'],
  sent: ['Revisá tu correo', ''],
  validate: ['Validando tu cuenta', ''],
  pending: ['Falta validar tu cuenta', ''],
  forgot: ['Recuperá tu contraseña', 'Te enviaremos un enlace a tu correo para crear una nueva.'],
  reset: ['Elegí una contraseña nueva', 'Usá ocho caracteres, una mayúscula y un número como mínimo.'],
};

const reglas: [string, (valor: string) => boolean][] = [
  ['8 caracteres', valor => valor.length >= 8],
  ['Una mayúscula', valor => /[A-Z]/.test(valor)],
  ['Un número', valor => /[0-9]/.test(valor)],
];

function Password({ name, autoComplete, rules = false }: { name: string; autoComplete: string; rules?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState('');
  return <label>Contraseña
    <span className="password-field">
      <input name={name} type={visible ? 'text' : 'password'} autoComplete={autoComplete} minLength={rules ? 8 : undefined} value={value} onChange={event => setValue(event.target.value)} required />
      <button type="button" className="password-toggle" aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </span>
    {rules && <span className="password-rules">{reglas.map(([label, ok]) => <span key={label} data-ok={ok(value)}><Check size={13} />{label}</span>)}</span>}
  </label>;
}

export function Access({ onSession }: { onSession: () => void }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const validated = useRef(false);
  const [title, description] = headings[mode];

  function change(next: Mode) { setMode(next); setNotice(''); setError(null); }

  useEffect(() => {
    if (mode !== 'validate' || validated.current) return;
    validated.current = true;
    acceso<{ message: string; email: string; ya_validada: boolean }>('verificar', { token }).then(result => {
      window.history.replaceState(null, '', '/');
      setEmail(result.email);
      setMode('login');
      setNotice(result.ya_validada ? 'Tu cuenta ya estaba validada. Iniciá sesión.' : '¡Listo! Tu cuenta de proveedor quedó validada. Iniciá sesión para empezar.');
    }).catch(failure => {
      window.history.replaceState(null, '', '/');
      setMode('pending');
      setError(failure as Error);
    });
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      if (mode === 'login') {
        try { await auth('login', data); onSession(); }
        catch (failure) {
          if (failure instanceof ApiError && failure.status === 403 && /verific/i.test(failure.message)) { change('pending'); return; }
          throw failure;
        }
      }
      if (mode === 'register') {
        try {
          const result = await acceso<{ message: string }>('registro', data);
          const meta = (window as Window & {
            __gesicomMeta?: { unaVez: (event: string, params: Record<string, string | string[]>, user: Record<string, string>) => Promise<void> };
          }).__gesicomMeta;
          void meta?.unaVez('CompleteRegistration', {
            content_name: 'Proveedor Gesicom', content_category: 'proveedor', content_ids: ['proveedor'],
          }, { correo: String(data.email || ''), telefono: String(data.telefono || ''), nombre: String(data.nombre || ''), pais: 'py' }).catch(() => {});
          setMode('sent');
          setNotice(result.message);
        } catch (failure) {
          // Un comercio de Gesicom ya tiene cuenta: entra con la misma y activa su perfil de proveedor.
          if (failure instanceof ApiError && failure.status === 409) { change('login'); setNotice(failure.message); return; }
          throw failure;
        }
      }
      if (mode === 'forgot') setNotice((await auth<{ message: string }>('forgot-password', data)).message);
      if (mode === 'reset') {
        await auth('reset-password', { ...data, token });
        window.history.replaceState(null, '', '/');
        change('login');
        setNotice('Tu contraseña se actualizó. Ya podés iniciar sesión.');
      }
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  async function resend() {
    setBusy(true);
    setError(null);
    try { setNotice((await acceso<{ message: string }>('reenviar', { email })).message); }
    catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  const tabs = mode === 'login' || mode === 'register';
  return <main className="access-layout">
    <section className="access-brand">
      <Brand inverse />
      <div className="access-pitch">
        <span className="access-kicker"><Sparkles size={15} />Portal de proveedores</span>
        <h2>Tu proveeduría, <em>vendiendo</em> en toda la red.</h2>
        <p>Cargá tus productos una vez y llegá a cientos de tiendas Gesicom. Vos preparás, nosotros vendemos.</p>
      </div>
      <SupplyScene />
      <span className="access-footer"><LockKeyhole size={17} />Conexión segura · Gesicom</span>
    </section>
    <section className="access-content">
      <div className="access-card" key={mode}>
        <div className="mobile-brand"><Brand /><MiniBelt /></div>
        {tabs && <div className="access-tabs" role="tablist" aria-label="Acceso">
          <button role="tab" aria-selected={mode === 'login'} onClick={() => change('login')}>Iniciar sesión</button>
          <button role="tab" aria-selected={mode === 'register'} onClick={() => change('register')}>Crear cuenta</button>
          <span className="access-tab-pill" data-side={mode} />
        </div>}
        {['sent', 'pending'].includes(mode) && <div className="mail-hero"><span><MailCheck size={30} /></span></div>}
        {mode === 'validate' && <div className="mail-hero"><span className="spinning"><Package size={30} /></span></div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {mode === 'sent' && <p>Le enviamos un correo de bienvenida a <strong>{email}</strong>. Abrilo y tocá <strong>“Validar mi cuenta”</strong> para activar tu acceso de proveedor.</p>}
        {mode === 'pending' && <p>Para entrar, primero validá tu cuenta con el enlace que te enviamos por correo. ¿No lo encontrás? Revisá Spam o pedí uno nuevo.</p>}
        {mode === 'validate' && <p>Estamos confirmando tu correo, un momento…</p>}
        {notice && <div className="success" role="status"><BadgeCheck size={19} />{notice}</div>}
        {error && <Feedback error={error} />}

        {['login', 'register', 'forgot', 'reset'].includes(mode) && <form className="form" onSubmit={submit}>
          {mode === 'register' && <div className="form-pair">
            <label>Tu nombre<input name="nombre" autoComplete="name" minLength={2} placeholder="Ana Benítez" required /></label>
            <label>Empresa<input name="empresa" autoComplete="organization" maxLength={150} placeholder="Distribuidora Ana" /></label>
          </div>}
          {mode === 'register' && <label>Teléfono o WhatsApp<input name="telefono" type="tel" autoComplete="tel" minLength={6} placeholder="0981 123 456" required /></label>}
          {mode !== 'reset' && <label>Correo electrónico<input type="email" autoComplete="email" name="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="ventas@tuempresa.com" required /></label>}
          {mode === 'login' && <Password name="password" autoComplete="current-password" />}
          {(mode === 'register' || mode === 'reset') && <Password name="password" autoComplete="new-password" rules />}
          {mode === 'login' && <button type="button" className="link-button forgot" onClick={() => change('forgot')}>¿Olvidaste tu contraseña?</button>}
          <button className="button primary access-submit" disabled={busy}>{busy ? 'Procesando…' : { login: 'Entrar al portal', register: 'Crear mi cuenta de proveedor', forgot: 'Enviar enlace', reset: 'Cambiar contraseña' }[mode as 'login']}<ArrowRight size={17} /></button>
        </form>}

        {mode === 'login' && <p className="same-account"><Store size={16} />¿Ya vendés con Gesicom? Entrá con tu misma cuenta y activá tu perfil de proveedor.</p>}
        {mode === 'register' && <ul className="register-perks">
          <li><Store size={17} />Vendé en la red de tiendas Gesicom</li>
          <li><Boxes size={17} />Cargá productos uno a uno, por Excel o con tu sistema</li>
          <li><ClipboardList size={17} />Recibí y despachá pedidos desde un solo lugar</li>
        </ul>}

        {(mode === 'sent' || mode === 'pending') && <div className="form">
          {mode === 'pending' && <label>Correo electrónico<input type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>}
          <button className="button primary access-submit" disabled={busy || !email} onClick={resend}>{busy ? 'Enviando…' : 'Reenviar correo de validación'}</button>
        </div>}

        {!tabs && mode !== 'validate' && <div className="access-links"><button className="link-button" onClick={() => change('login')}>Volver a iniciar sesión</button></div>}
      </div>
    </section>
  </main>;
}

/** Escena animada: una cinta transportadora lleva cajas hacia un camión. */
function SupplyScene() {
  const items = [Package, Tag, ShoppingCart, Boxes, Package, Tag];
  return <div className="supply-scene" aria-hidden="true">
    <div className="scene-badges">
      <span className="scene-badge b1"><ShoppingCart size={14} />Nuevo pedido</span>
      <span className="scene-badge b2"><BadgeCheck size={14} />Stock al día</span>
      <span className="scene-badge b3"><Truck size={14} />Despachado</span>
    </div>
    <div className="shelf">
      {[0, 1, 2].map(row => <div className="shelf-row" key={row}>{[0, 1, 2, 3].map(col => <span key={col} className="shelf-box" style={{ animationDelay: (row * 4 + col) * 0.18 + 's' }} />)}</div>)}
    </div>
    <div className="belt">
      <div className="belt-items">{items.map((Icon, index) => <span className="belt-item" key={index} style={{ animationDelay: index * -1.5 + 's' }}><Icon size={20} /></span>)}</div>
      <div className="belt-track"><span /><span /><span /><span /><span /><span /><span /><span /></div>
    </div>
    <div className="truck"><Truck size={54} strokeWidth={1.6} /><span className="road" /></div>
  </div>;
}

function MiniBelt() {
  return <div className="mini-belt" aria-hidden="true">{[Package, Tag, Boxes, ShoppingCart, Package].map((Icon, index) => <span key={index} style={{ animationDelay: index * -1.2 + 's' }}><Icon size={16} /></span>)}</div>;
}

export function Brand({ inverse = false, subtitle = 'Proveedores' }: { inverse?: boolean; subtitle?: string }) {
  const fondo = inverse ? 'oscuro' : 'claro';
  return <div className="brand">
    <img src={'/brand/gesicom-logo-web-fondo-' + fondo + '.png'} width={910} height={228} alt="Gesicom" />
    <small>{subtitle}</small>
  </div>;
}
