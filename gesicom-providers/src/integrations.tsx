import { useState, type FormEvent } from 'react';
import { BookOpen, Copy, KeyRound, Plus } from 'lucide-react';
import { fecha, json, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, Section } from './ui';

type Credential = { id: number; nombre: string; api_key_prefix: string; activo: boolean; scopes: string[] | null; created_at: string; ultima_actividad_at?: string; api_key?: string };
const endpoint = '/api/integraciones/productos/v1';
type Connection = { mcp_url: string | null };
const scopes = { 'products:read': 'Consultar productos', 'products:write': 'Actualizar catálogo', 'orders:read': 'Consultar pedidos', 'orders:write': 'Preparar y despachar pedidos' };

export function Integrations() {
  const connection = usePortal<Connection>('/conexion');
  const keys = usePortal<Credential[]>('/credenciales');
  const [modal, setModal] = useState<'create' | 'rotate' | 'revoke' | 'secret' | null>(null);
  const [credential, setCredential] = useState<Credential | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  function close() { if (!busy) { setModal(null); setCredential(null); setError(null); } }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const action = modal === 'create' ? '/credenciales' : '/credenciales/' + credential?.id + (modal === 'rotate' ? '/rotar' : '');
      const init = modal === 'revoke' ? { method: 'DELETE' } : json('POST', { nombre: form.get('nombre'), scopes: form.getAll('scopes') });
      const result = await portal<Credential>(action, init);
      if (result.api_key) { setCredential(result); setModal('secret'); }
      else { setModal(null); setCredential(null); setNotice('Credencial revocada.'); }
      keys.refresh();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  async function copy(secret: string) {
    try { await navigator.clipboard.writeText(secret); setNotice('Copiaste la API Key.'); }
    catch { setError(new Error('No se pudo copiar automáticamente. Seleccioná la clave para copiarla.')); }
  }

  return <>
    <Section title="Integraciones" description="Conectá tu sistema a Gesicom y administrá sus permisos." actions={<button className="button primary" onClick={() => { setNotice(''); setModal('create'); }}><Plus size={18} />Crear API Key</button>} />
    {notice && <p className="success" role="status">{notice}</p>}
    <section className="panel content-panel integration-doc">
      <div className="import-title"><span className="tile-icon"><BookOpen size={21} /></span><div><h2>API de catálogo</h2><p>Consultá y actualizá productos, precios y stock con una API Key.</p></div></div>
      <pre><code>{'GET ' + endpoint + '/productos/MI-SKU\nAuthorization: Bearer TU_API_KEY'}</code></pre>
      <div className="actions"><a className="button secondary" href="/api/portal-proveedores/documentacion" download="api-catalogo-gesicom.md">Descargar documentación</a><a className="button secondary" href="/api/portal-proveedores/openapi.json" download>Descargar OpenAPI</a></div>
    </section>
    {connection.data?.mcp_url && <section className="panel content-panel integration-doc">
      <div className="import-title"><span className="tile-icon"><KeyRound size={21} /></span><div><h2>MCP para asistentes</h2><p>Usá un cliente Streamable HTTP que permita enviar la API Key en el encabezado Authorization.</p></div></div>
      <pre><code>{connection.data.mcp_url}</code></pre>
      <p>Pedile al asistente que suba un lote y prepare una vista previa. Confirmá los cambios desde Importaciones.</p>
    </section>}
    <section><h2 className="history-title">Credenciales</h2>
      {keys.loading ? <Loading /> : keys.error ? <Feedback error={keys.error} retry={keys.refresh} /> : <div className="panel">
        {keys.data?.length ? <div className="table-scroll" tabIndex={0} aria-label="Credenciales"><table><thead><tr><th>Nombre</th><th>Permisos</th><th>Fecha de creación</th><th>Última actividad</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>{keys.data.map(key => <tr key={key.id}><td><strong>{key.nombre}</strong><br /><small>{key.api_key_prefix}…</small></td><td>{(key.scopes || Object.keys(scopes)).map(scope => scopes[scope as keyof typeof scopes] || scope).join(', ')}</td><td>{fecha.format(new Date(key.created_at))}</td><td>{key.ultima_actividad_at ? fecha.format(new Date(key.ultima_actividad_at)) : 'Sin actividad'}</td><td><span className={'badge ' + (key.activo ? 'green' : '')}>{key.activo ? 'Activa' : 'Revocada'}</span></td>
            <td><div className="actions">{key.activo && <><button className="button subtle" onClick={() => { setCredential(key); setModal('rotate'); }}>Rotar</button><button className="button subtle" onClick={() => { setCredential(key); setModal('revoke'); }}>Revocar</button></>}</div></td></tr>)}</tbody>
        </table></div> : <Empty title="Todavía no hay credenciales" description="Creá una API Key si querés sincronizar tu catálogo desde otro sistema." action={<button className="button secondary" onClick={() => setModal('create')}><KeyRound size={17} />Crear API Key</button>} />}
      </div>}
    </section>
    {modal && <Dialog title={{ create: 'Crear API Key', rotate: 'Rotar API Key', revoke: 'Revocar API Key', secret: 'Tu API Key' }[modal]} close={close}>
      {error && <Feedback error={error} />}
      {modal === 'secret' && credential?.api_key ? <div className="form">
        <p>Guardá esta clave en un lugar seguro. Solo aparece en este momento.</p>
        <label>Clave<input readOnly value={credential.api_key} onFocus={event => event.target.select()} /></label>
        <button className="button primary" onClick={() => copy(credential.api_key!)}><Copy size={17} />Copiar clave</button>
        {notice && <p className="success" role="status">{notice}</p>}
      </div> : <form className="form" onSubmit={submit}>
        {modal === 'create' ? <><label>Nombre de la conexión<input name="nombre" placeholder="Sistema de inventario" maxLength={150} required /></label><fieldset><legend>Permisos</legend>{Object.entries(scopes).map(([scope, label]) => <label className="checkbox-label" key={scope}><input name="scopes" type="checkbox" value={scope} defaultChecked={scope === 'products:read'} />{label}</label>)}</fieldset></> :
        <p>{modal === 'rotate' ? 'La clave anterior dejará de funcionar de inmediato. Actualizala en el sistema conectado.' : 'El sistema conectado perderá acceso con esta clave en cuanto confirmes.'}</p>}
        <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={close}>Cancelar</button><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Confirmar'}</button></div>
      </form>}
    </Dialog>}
  </>;
}
