import { useState, type FormEvent } from 'react';
import { Bot, Check, ChevronDown, Code2, Copy, MessageSquareText, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fecha, json, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, Section } from './ui';

type Credential = { id: number; nombre: string; api_key_prefix: string; activo: boolean; scopes: string[] | null; created_at: string; ultima_actividad_at?: string; api_key?: string };
type Connection = { mcp_url: string | null; api_url?: string };
const scopes = { 'products:read': 'Consultar productos', 'products:write': 'Actualizar catálogo', 'orders:read': 'Consultar pedidos', 'orders:write': 'Preparar y despachar pedidos' };

type Assistant = { id: string; name: string; hint: string; setup: (url: string, key: string) => string };

// Cada IA recibe un mensaje en lenguaje simple con todo lo necesario para que
// ella misma deje lista la conexión. El proveedor no edita archivos ni usa la terminal.
const assistants: Assistant[] = [
  {
    id: 'claude', name: 'Claude', hint: 'Claude Code, Claude Desktop o la app de Claude',
    setup: (url, key) => `- Si sos Claude Code: ejecutá vos este comando y confirmá que quedó conectado con /mcp:
  claude mcp add --scope user --transport http gesicom ${url} --header "Authorization: Bearer ${key}"
- Si sos Claude Desktop y podés editar archivos: agregá este servidor en claude_desktop_config.json (dentro de "mcpServers") y pedime solo que reinicie Claude:
  "gesicom": { "command": "npx", "args": ["-y", "mcp-remote", "${url}", "--header", "Authorization:\${GESICOM_AUTH}"], "env": { "GESICOM_AUTH": "Bearer ${key}" } }`,
  },
  {
    id: 'codex', name: 'Codex', hint: 'Codex de ChatGPT en la app, la terminal o el editor',
    setup: (url, key) => `- Agregá este servidor en el archivo de configuración de Codex (~/.codex/config.toml). Si el archivo no existe, crealo:
  [mcp_servers.gesicom]
  url = "${url}"
  http_headers = { Authorization = "Bearer ${key}" }
- Después pedime solo que reinicie Codex si hace falta.`,
  },
  {
    id: 'antigravity', name: 'Antigravity', hint: 'El editor de Google con agentes',
    setup: (url, key) => `- Agregá este servidor en la configuración de MCP de Antigravity (Agente → Manage MCP Servers → View raw config, archivo mcp_config.json), dentro de "mcpServers":
  "gesicom": { "serverUrl": "${url}", "headers": { "Authorization": "Bearer ${key}" } }
- Guardá y refrescá la lista de servidores.`,
  },
  {
    id: 'otra', name: 'Otra IA', hint: 'Cursor, Copilot, Windsurf, Gemini u otra',
    setup: (url, key) => `- Es un servidor MCP remoto (Streamable HTTP) en: ${url}
- Necesita el encabezado: Authorization: Bearer ${key}
- Agregalo en la configuración de MCP que use tu aplicación, con el nombre "gesicom".`,
  },
];

function buildPrompt(assistant: Assistant, url: string, key: string) {
  return `Hola. Soy proveedor de Gesicom y no sé programar. Quiero que te conectes a mi catálogo de Gesicom para ayudarme a cargar y actualizar mis productos.

Por favor, hacé vos toda la configuración. No me pidas que edite archivos ni que use la terminal: si necesitás que haga algo, explicámelo en palabras simples, un paso por vez.

Datos de la conexión:
- Nombre: gesicom
- Dirección (MCP): ${url}
- Clave: ${key}

Cómo configurarlo:
${assistant.setup(url, key)}

Si no podés configurarlo vos mismo desde esta aplicación, decímelo claramente y guiame con instrucciones muy sencillas (dónde tocar y qué pegar).

Cuando esté listo, probá la conexión mostrándome cuántos productos tengo cargados. Importante: los cambios que hagas quedan como borrador; yo los confirmo desde el portal de Gesicom, en "Cargar con Excel".`;
}

const prompts = [
  'Mostrame mis productos que están sin stock.',
  'Actualizá el stock del SKU CUA-001 a 50 unidades.',
  'Subí estos productos a Gesicom: (pegá tu lista o adjuntá tu archivo).',
  'Subí 10% el precio de todos mis productos de Papelería.',
];

function CopyBlock({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { /* el texto queda seleccionable */ }
  }
  return <div className="copy-block">
    <pre tabIndex={0} aria-label={label}><code>{text}</code></pre>
    <button type="button" className="button secondary copy-button" onClick={copy}>{copied ? <><Check size={15} />Copiado</> : <><Copy size={15} />Copiar</>}</button>
  </div>;
}

function McpGuide({ url, onCreated }: { url: string; onCreated: () => void }) {
  const [key, setKey] = useState('');
  const [assistant, setAssistant] = useState(assistants[0].id);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const selected = assistants.find(item => item.id === assistant)!;
  const prompt = buildPrompt(selected, url, key || 'SE_GENERA_AL_COPIAR');

  async function copyPrompt() {
    setError(null);
    setCopied(false);
    let clave = key;
    if (!clave) {
      setBusy(true);
      try {
        const result = await portal<Credential>('/credenciales', json('POST', { nombre: 'Asistente de IA (' + selected.name + ')', scopes: ['products:read', 'products:write'] }));
        clave = result.api_key || '';
        setKey(clave);
        onCreated();
      } catch (failure) { setError(failure as Error); setBusy(false); return; }
      setBusy(false);
    }
    try {
      await navigator.clipboard.writeText(buildPrompt(selected, url, clave));
      setCopied(true);
    } catch {
      setShow(true);
      setError(new Error('No pudimos copiarlo automáticamente. Seleccioná el mensaje de abajo y copialo.'));
    }
  }

  return <section className="panel mcp-guide">
    <header className="mcp-hero">
      <span className="mcp-hero-icon"><Bot size={26} /></span>
      <div>
        <h2>Conectá tu IA en 1 minuto</h2>
        <p>Copiá un mensaje, pegalo en tu IA y ella se encarga de todo. Después le pedís lo que necesites con tus palabras: cargar productos, cambiar precios o actualizar el stock.</p>
      </div>
    </header>

    <ol className="mcp-steps">
      <li data-done={copied}>
        <div className="mcp-step-head"><span className="step-number">{copied ? <Check size={18} /> : 1}</span><div><h3>¿Qué IA usás?</h3><p>Elegila y copiá el mensaje.</p></div></div>
        <div className="assistant-picker" role="radiogroup" aria-label="Tu IA">
          {assistants.map(item => <button key={item.id} type="button" role="radio" aria-checked={assistant === item.id} onClick={() => { setAssistant(item.id); setCopied(false); }}>
            <strong>{item.name}</strong><small>{item.hint}</small>
          </button>)}
        </div>
        {error && <Feedback error={error} />}
        <div className="copy-cta">
          <button className="button primary big" disabled={busy} onClick={copyPrompt}>{busy ? 'Preparando…' : copied ? <><Check size={19} />¡Mensaje copiado!</> : <><Copy size={19} />Copiar mensaje para {selected.name}</>}</button>
          <button type="button" className="disclosure" aria-expanded={show} onClick={() => setShow(!show)}><ChevronDown size={17} />{show ? 'Ocultar mensaje' : 'Ver el mensaje'}</button>
        </div>
        {show && <pre className="prompt-preview" tabIndex={0}>{prompt}</pre>}
        <p className="help"><ShieldCheck size={14} /> El mensaje incluye una clave privada para tu catálogo. No lo compartas con nadie.</p>
      </li>

      <li>
        <div className="mcp-step-head"><span className="step-number">2</span><div><h3>Pegalo en tu IA</h3><p>Abrí tu IA, pegá el mensaje y enviálo. Ella configura la conexión y te avisa cuando esté lista. Si necesita que toques algo, te lo explica paso a paso.</p></div></div>
      </li>

      <li>
        <div className="mcp-step-head"><span className="step-number">3</span><div><h3>Pedile lo que necesites</h3><p>Por ejemplo:</p></div></div>
        <ul className="prompt-list">{prompts.map(text => <li key={text}><MessageSquareText size={16} />{text}</li>)}</ul>
        <div className="confirm-note"><Sparkles size={18} /><p>Lo que cargue tu IA queda como borrador. Entrá a <Link to="/importaciones">Cargar con Excel</Link>, revisá el resumen y tocá <strong>Confirmar</strong>. Recién ahí se aplican los cambios.</p></div>
      </li>
    </ol>
  </section>;
}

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
      else { setModal(null); setCredential(null); setNotice('Clave revocada.'); }
      keys.refresh();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  const apiUrl = connection.data?.api_url || '/api/integraciones/productos/v1';
  return <>
    <Section title="Integraciones" description="Conectá un asistente de IA o tu propio sistema para mantener tu catálogo al día sin cargarlo a mano." />
    {notice && <p className="success" role="status">{notice}</p>}
    {connection.loading ? <Loading /> : connection.error ? <Feedback error={connection.error} retry={connection.refresh} /> : connection.data?.mcp_url && <McpGuide url={connection.data.mcp_url} onCreated={keys.refresh} />}

    <section className="panel content-panel integration-doc">
      <div className="import-title"><span className="tile-icon"><Code2 size={21} /></span><div><h2>API para tu sistema</h2><p>Para programadores: sincronizá productos, precios, stock y pedidos desde tu ERP o tienda.</p></div></div>
      <CopyBlock label="Ejemplo de solicitud" text={'curl ' + apiUrl + '/productos \\\n  -H "Authorization: Bearer TU_CLAVE"'} />
      <div className="actions"><button className="button primary" onClick={() => { setNotice(''); setModal('create'); }}><Plus size={17} />Crear clave de API</button><a className="button secondary" href="/api/portal-proveedores/documentacion" download="api-catalogo-gesicom.md">Descargar documentación</a><a className="button secondary" href="/api/portal-proveedores/openapi.json" download>Descargar OpenAPI</a></div>
    </section>

    <section><h2 className="history-title">Tus claves</h2>
      {keys.loading && !keys.data ? <Loading /> : keys.error ? <Feedback error={keys.error} retry={keys.refresh} /> : <div className="panel">
        {keys.data?.length ? <div className="table-scroll" tabIndex={0} aria-label="Claves"><table><thead><tr><th>Nombre</th><th>Permisos</th><th>Creada</th><th>Último uso</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{keys.data.map(key => <tr key={key.id}><td><strong>{key.nombre}</strong><br /><small>{key.api_key_prefix}…</small></td><td>{(key.scopes || Object.keys(scopes)).map(scope => scopes[scope as keyof typeof scopes] || scope).join(', ')}</td><td>{fecha.format(new Date(key.created_at))}</td><td>{key.ultima_actividad_at ? fecha.format(new Date(key.ultima_actividad_at)) : 'Sin uso'}</td><td><span className={'badge ' + (key.activo ? 'green' : '')}>{key.activo ? 'Activa' : 'Revocada'}</span></td>
            <td><div className="actions">{key.activo && <><button className="button subtle" onClick={() => { setCredential(key); setModal('rotate'); }}>Cambiar</button><button className="button subtle" onClick={() => { setCredential(key); setModal('revoke'); }}>Revocar</button></>}</div></td></tr>)}</tbody>
        </table></div> : <Empty title="Todavía no tenés claves" description="Generá una en el paso 1 del asistente o creá una clave de API para tu sistema." />}
      </div>}
    </section>
    {modal && <Dialog title={{ create: 'Crear clave de API', rotate: 'Cambiar clave', revoke: 'Revocar clave', secret: 'Tu clave' }[modal]} close={close}>
      {error && <Feedback error={error} />}
      {modal === 'secret' && credential?.api_key ? <div className="form">
        <p>Guardala en un lugar seguro. Solo aparece en este momento.</p>
        <CopyBlock text={credential.api_key} label="Clave" />
        <div className="actions"><button className="button primary" onClick={close}>Listo</button></div>
      </div> : <form className="form" onSubmit={submit}>
        {modal === 'create' ? <><label>¿Para qué la vas a usar?<input name="nombre" placeholder="Ej.: Sistema de inventario" maxLength={150} required /></label><fieldset><legend>Permisos</legend>{Object.entries(scopes).map(([scope, label]) => <label className="checkbox-label" key={scope}><input name="scopes" type="checkbox" value={scope} defaultChecked={scope.startsWith('products')} />{label}</label>)}</fieldset></> :
        <p>{modal === 'rotate' ? 'Se genera una clave nueva y la anterior deja de funcionar de inmediato. Vas a tener que actualizarla donde la uses.' : 'Lo que esté conectado con esta clave pierde acceso en cuanto confirmes.'}</p>}
        <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={close}>Cancelar</button><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Confirmar'}</button></div>
      </form>}
    </Dialog>}
  </>;
}
