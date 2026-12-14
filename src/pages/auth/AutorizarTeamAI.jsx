import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import API from '../../services/api';
import { olvidarSolicitud, solicitudPendiente } from '../../lib/solicitudTeamAI';

const headers = { 'X-Gesicom-Panel': '1' };
const ruta = '/agency/claves/';
const boton = 'min-h-12 rounded-xl border border-border px-5 py-3 font-semibold disabled:opacity-60';

// Mostrar únicamente callbacks admitidos y exigir el mismo destino después de la decisión.
export function destinoPermitido(destino, local) {
  if (typeof destino !== 'string') return false;
  if (local === false) return /^https:\/\/chatgpt\.com\/(?:connector\/oauth\/[\w-]+|connector_platform_oauth_redirect)$/.test(destino);
  if (local !== true || !/^http:\/\/(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}\/(?:oauth\/callback|callback(?:\/[\w-]+)?)$/.test(destino)) return false;
  try { return new URL(destino).href === destino; } catch { return false; }
}

export function retornoPermitido({ destino, local }, redireccion, aceptar) {
  if (!destinoPermitido(destino, local) || typeof redireccion !== 'string' ||
      !redireccion.startsWith(destino + '?') || redireccion.includes('#')) return false;
  const query = new URL(redireccion).searchParams;
  const campo = aceptar ? 'code' : 'error';
  return query.getAll(campo).length === 1 && Boolean(query.get(campo)) &&
    !query.has(aceptar ? 'error' : 'code');
}

export default function AutorizarTeamAI({ solicitud, usuario, volver }) {
  const [info, setInfo] = useState(null);
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const control = new AbortController();
    API.post(ruta + 'solicitud', { solicitud }, { headers, signal: control.signal }).then(({ data }) => {
      if (control.signal.aborted) return;
      if (!destinoPermitido(data.destino, data.local)) throw new Error('Destino no permitido');
      setInfo(data);
    }).catch(() => {
      if (control.signal.aborted) return;
      olvidarSolicitud();
      setAviso('Esta solicitud venció o no se pudo verificar. Volvé a iniciar la conexión desde tu asistente.');
    });
    return () => control.abort();
  }, [solicitud]);

  async function decidir(aceptar) {
    if (enviando || (aceptar && info.puedeEmitir !== true)) return;
    setEnviando(true);
    try {
      if (solicitudPendiente() !== solicitud) throw new Error('Solicitud distinta');
      const { data } = await API.post(ruta + 'autorizar', { solicitud, aceptar }, { headers });
      if (!retornoPermitido(info, data.redireccion, aceptar)) throw new Error('Respuesta no válida');
      olvidarSolicitud();
      window.location.replace(data.redireccion);
    } catch {
      olvidarSolicitud();
      setAviso('No pudimos confirmar la conexión. Revisá tus accesos en Gesicom antes de volver a intentarlo.');
    }
  }

  if (aviso) return <div className="space-y-5">
    <p role="alert">{aviso}</p>
    <button className={boton + ' bg-surface'} onClick={volver}>Ver mis accesos</button>
  </div>;
  if (!info) return <p role="status">Verificando la solicitud de tu asistente…</p>;
  return <section className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-7">
    <div className="flex items-center gap-3">
      <ShieldCheck size={26} aria-hidden="true" className="shrink-0 text-success" />
      <h2 className="font-display">{info.local ? 'Aplicación de esta computadora' : 'ChatGPT'}</h2>
    </div>
    <div className="break-words">
      <p><strong>Cuenta de Gesicom</strong></p>
      <p>{usuario.nombre} {usuario.email}</p>
      <p className="mt-3"><strong>Volverás a</strong></p>
      <p className="break-all">{info.destino}</p>
    </div>
    <p>{info.local ? 'Autorizá solo si iniciaste la conexión desde tu terminal en esta computadora.' : 'Continuá solo si pediste conectar tu cuenta desde ChatGPT.'}</p>
    {info.puedeEmitir === true ? <>
      <p>El asistente podrá consultar Team AI y los datos de tu negocio que permitan tus permisos, incluidos productos, pedidos, páginas y finanzas. Esta conexión es de solo lectura.</p>
      <p>El acceso se bloquea al vencer tu prueba o suscripción. Podés revocarlo en Gesicom Team AI cuando quieras.</p>
    </> : <p role="alert">Tu cuenta necesita una prueba o suscripción vigente de Team AI y permiso de titular para conectarse.</p>}
    <div className="flex flex-col gap-3 sm:flex-row">
      {info.puedeEmitir === true && <button disabled={enviando} className={boton + ' bg-primary text-primary-fg hover:bg-primary-hover'} onClick={() => decidir(true)}>Autorizar acceso</button>}
      <button disabled={enviando} className={boton + ' hover:border-border-strong'} onClick={() => decidir(false)}>Cancelar</button>
    </div>
    {enviando && <p role="status">Procesando tu decisión…</p>}
  </section>;
}
