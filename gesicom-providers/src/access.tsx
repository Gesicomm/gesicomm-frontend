import { useState, type FormEvent } from 'react';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { auth } from './api';
import { Feedback } from './ui';

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';
const token = new URLSearchParams(window.location.search).get('token');
const headings: Record<Mode, [string, string, string]> = {
  login: ['Entrá a tu portal', 'Administrá tu catálogo y los pedidos de Gesicom.', 'Iniciar sesión'],
  register: ['Creá tu cuenta', 'Empezá con los datos de la persona responsable.', 'Crear cuenta'],
  verify: ['Verificá tu correo', 'Ingresá el código de seis dígitos que te enviamos.', 'Verificar correo'],
  forgot: ['Recuperá tu contraseña', 'Te enviaremos un enlace a tu correo.', 'Enviar enlace'],
  reset: ['Elegí una contraseña nueva', 'Usá ocho caracteres, una mayúscula y un número como mínimo.', 'Cambiar contraseña'],
};

export function Access({ onSession }: { onSession: () => void }) {
  const [mode, setMode] = useState<Mode>(() => {
    if (token) return 'reset';
    return new URLSearchParams(window.location.search).get('registro') === '1' ? 'register' : 'login';
  });
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, description, submitText] = headings[mode];

  function change(next: Mode) { setMode(next); setNotice(''); setError(null); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') { await auth('login', data); onSession(); }
      if (mode === 'register') { await auth('register', data); change('verify'); }
      if (mode === 'verify') { await auth('verify-email', { ...data, email }); onSession(); }
      if (mode === 'forgot') {
        const result = await auth<{ message: string }>('forgot-password', data);
        setNotice(result.message);
      }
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
    try { await auth('resend-code', { email }); setNotice('Te enviamos un código nuevo.'); }
    catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <main className="access-layout">
    <section className="access-brand"><Brand inverse /><div><h2>Tu catálogo en Gesicom</h2><p>Cargá tus productos, mantené el stock al día y gestioná los pedidos desde un mismo lugar.</p></div><span className="access-footer"><LockKeyhole size={17} /> Portal de proveedores</span></section>
    <section className="access-content">
      <div className="access-card">
        <div className="mobile-brand"><Brand /></div>
        <h1>{title}</h1><p>{description}</p>
        {notice && <div className="success" role="status">{notice}</div>}
        {error && <Feedback error={error} />}
        <form className="form" onSubmit={submit} key={mode}>
          {mode === 'register' && <><label>Nombre del responsable<input name="nombre" autoComplete="name" minLength={2} required /></label><label>Teléfono o WhatsApp<input name="telefono" type="tel" autoComplete="tel" minLength={6} required /></label></>}
          {mode !== 'reset' && <label>Correo electrónico<input type="email" autoComplete="email" name="email" value={email} onChange={event => setEmail(event.target.value)} readOnly={mode === 'verify'} required /></label>}
          {mode === 'verify' && <label>Código de verificación<input name="codigo" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required /></label>}
          {['login', 'register', 'reset'].includes(mode) && <label>Contraseña<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? undefined : 8} required />{mode === 'register' && <small>Como mínimo, 8 caracteres, una mayúscula y un número.</small>}</label>}
          <button className="button primary" disabled={busy}>{busy ? 'Procesando…' : submitText}<ArrowRight size={17} /></button>
        </form>
        <div className="access-links">
          {mode === 'login' ? <><button onClick={() => change('forgot')}>Olvidé mi contraseña</button><button onClick={() => change('register')}>Crear una cuenta</button></> : <button onClick={() => change('login')}>Volver a iniciar sesión</button>}
          {mode === 'verify' && <button disabled={busy} onClick={resend}>Reenviar código</button>}
        </div>
      </div>
    </section>
  </main>;
}

export function Brand({ inverse = false, subtitle = 'Proveedores' }: { inverse?: boolean; subtitle?: string }) {
  const fondo = inverse ? 'oscuro' : 'claro';
  return <div className="brand">
    <img src={'/brand/gesicom-logo-web-fondo-' + fondo + '.png'} width={910} height={228} alt="Gesicom" />
    <small>{subtitle}</small>
  </div>;
}
