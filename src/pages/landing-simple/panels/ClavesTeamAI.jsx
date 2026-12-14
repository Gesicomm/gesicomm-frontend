import React, { useEffect, useId, useState } from 'react';
import { Copy, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { consultarClaves, crearClave, revocarClave } from './TeamAI.mjs';

const boton = 'inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-[length:var(--ui-text-label)] font-semibold disabled:opacity-50';
const secundario = boton + ' border border-border bg-surface hover:border-border-strong';
const titulo = 'text-[length:var(--ui-text-label)] font-semibold';

export default function ClavesTeamAI({ guia } = {}) {
  const id = useId();
  const [cuenta, setCuenta] = useState(null);
  const [intento, setIntento] = useState(0);
  const [nombre, setNombre] = useState('Mi asistente');
  const [nueva, setNueva] = useState(null);
  const [manual, setManual] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    const control = new AbortController();
    consultarClaves(control.signal).then(datos => {
      if (!control.signal.aborted) setCuenta(datos);
    }).catch(() => {
      if (!control.signal.aborted) setError('No pudimos consultar tus claves. Revisá que hayas iniciado sesión como titular.');
    });
    const ocultar = () => setNueva(null);
    window.addEventListener('pagehide', ocultar);
    return () => {
      control.abort();
      window.removeEventListener('pagehide', ocultar);
    };
  }, [intento]);

  async function emitir(event) {
    event.preventDefault();
    if (ocupado || !nombre.trim() || nueva || !cuenta?.puedeEmitir || !cuenta.url) return;
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      const { alta, clave, url } = await crearClave(nombre.trim());
      setCuenta(actual => ({ ...actual, url, claves: [alta, ...actual.claves] }));
      setNueva({ id: alta.id, clave });
      setNombre('');
    } catch {
      setError('No pudimos confirmar la creación. Actualizá la página y revisá tus claves antes de volver a intentarlo.');
    } finally {
      setOcupado(false);
    }
  }

  async function revocar({ id, nombre }) {
    if (ocupado || !window.confirm('¿Revocar la clave de «' + nombre + '»? Ese asistente perderá el acceso a Team AI.')) return;
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await revocarClave(id);
      if (nueva?.id === id) setNueva(null);
      setCuenta(actual => ({ ...actual, claves: actual.claves.filter(c => c.id !== id) }));
      setAviso('Clave revocada.');
    } catch {
      setError('No se pudo confirmar la revocación. Actualizá la página y revisá el estado de la clave.');
    } finally {
      setOcupado(false);
    }
  }

  async function copiar(valor, mensaje) {
    setError('');
    setAviso('');
    try {
      await navigator.clipboard.writeText(valor);
      setAviso(mensaje);
    } catch {
      setError('Seleccioná el texto y copialo manualmente.');
    }
  }

  const activas = cuenta?.claves.filter(c => !c.revocada_at) || [];
  const guiado = guia && cuenta?.url === 'https://teamai.gesicomm.com/mcp' && cuenta.puedeEmitir;
  return <>
    {guiado && guia}
    <section aria-labelledby={id} className="min-w-0 space-y-4 rounded-xl border border-primary/40 bg-surface-2/60 p-4 text-[length:var(--ui-text-body)] leading-normal text-fg">
      <h3 id={id} className="flex items-center gap-2 text-[length:var(--ui-text-card)] font-bold">
        <ShieldCheck size={20} aria-hidden="true" className="shrink-0 text-primary-text" /> {guia ? 'Mis accesos' : 'Gesicom Team AI'}
      </h3>
      {!cuenta && !error && <p role="status">Consultando tus claves…</p>}
      {guiado && !activas.length && <p>Cuando autorices un asistente, aparecerá acá.</p>}
      {guiado && <button type="button" disabled={ocupado} aria-expanded={manual} className={secundario}
        onClick={() => { setManual(!manual); setNueva(null); setAviso(''); }}>
        {manual ? 'Ocultar conexión manual' : 'Conectar con una clave manual'}
      </button>}
      {(!guiado || manual) && <>
      {cuenta?.url ? (
        <>
          {guiado ? <p>Usá una clave manual solo si tu asistente te pide autenticación Bearer. Con la guía de arriba alcanza para conectar por OAuth.</p>
            : <p>En tu asistente agregá un servidor MCP remoto. Elegí <strong>Streamable HTTP</strong> y pegá esta URL.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-auto select-all break-all rounded-lg border border-border bg-surface p-2">{cuenta.url}</code>
            <button type="button" className={secundario} onClick={() => copiar(cuenta.url, 'URL copiada.')}><Copy size={16} /> Copiar URL</button>
          </div>
        </>
      ) : cuenta && <p>La dirección de Team AI todavía no está disponible. Podés revocar las claves que ya tengas.</p>}

      {nueva ? (
        <div className="space-y-3 rounded-lg border border-primary/40 bg-surface p-3">
          <p role="status">Copiá esta clave ahora. <strong>Solo se muestra una vez.</strong> Pegala en el campo de autenticación Bearer de tu asistente. Nunca la compartas en el chat.</p>
          <code className="block select-all break-all rounded-lg bg-surface-2 p-3">{nueva.clave}</code>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secundario} onClick={() => copiar(nueva.clave, 'Clave copiada.')}><Copy size={16} /> Copiar clave</button>
            <button type="button" className={secundario} onClick={() => { setNueva(null); setAviso(''); setError(''); }}>Cerrar y ocultar clave</button>
          </div>
        </div>
      ) : cuenta?.url && (cuenta.puedeEmitir ? (
        <form className="space-y-2" onSubmit={emitir}>
          <label className={titulo} htmlFor={id + '-nombre'}>Nombre del asistente</label>
          <div className="flex flex-wrap gap-2">
            <input id={id + '-nombre'} autoComplete="off" required maxLength={60} value={nombre} onChange={e => setNombre(e.target.value)}
              className="min-w-0 flex-auto rounded-lg border border-border bg-surface px-3 py-2" placeholder="Ej. Codex de ventas" disabled={ocupado} />
            <button className={boton + ' bg-primary text-primary-fg hover:bg-primary-hover'} disabled={ocupado || !nombre.trim()}>
              <KeyRound size={16} /> Crear clave de Team AI
            </button>
          </div>
          <p className="text-fg-muted">Usá una clave por asistente. Solo se muestra al crearla.</p>
        </form>
      ) : <p>Tu cuenta no puede crear nuevas claves en este momento. Revisá tu suscripción y tus permisos.</p>)}

      </>}
      {activas.length > 0 && (
        <div>
          <h4 className={titulo}>{guiado ? 'Conexiones sin revocar' : 'Claves sin revocar'}</h4>
          <ul className="divide-y divide-border">
            {activas.map(c => (
              <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={c.id}>
                <div className="min-w-0 break-words">
                  <strong>{c.nombre}</strong>
                  <div className="text-[length:var(--ui-text-help)] text-fg-muted">
                    {new Date(c.creada_at).toLocaleDateString('es-PY')} · {c.id.slice(0, 8)}
                  </div>
                </div>
                <button type="button" aria-label={'Revocar ' + c.nombre} className={secundario + ' text-danger'} disabled={ocupado} onClick={() => revocar(c)}>
                  <Trash2 size={15} /> Revocar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {aviso && <p role="status" className="font-semibold text-success">{aviso}</p>}
      {!cuenta && error && <button type="button" className={secundario} onClick={() => { setError(''); setIntento(i => i + 1); }}>Reintentar</button>}
    </section>
  </>;
}
