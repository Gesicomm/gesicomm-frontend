import { useState } from 'react';
import { Bot, Check, ChevronDown, Code2, Copy, MessageSquareText, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { json, portal, usePortal } from './api';
import { type Credential } from './developer';
import { Feedback, Loading, RouteCard, Section } from './ui';

type Connection = { mcp_url: string | null };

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
- Si ya existe una sección [mcp_servers.gesicom], reemplazala por esta. No toques las otras secciones del archivo.
- Codex solo carga las conexiones nuevas al abrirse, así que en este chat todavía no vas a ver la herramienta "gesicom". Es normal, no es un error: no la pruebes por tu cuenta ni consultes al servidor de otra forma.
- Cuando termines, decime exactamente esto: "Listo. Ahora cerrá Codex por completo, volvé a abrirlo y escribí en un chat nuevo: Mostrame cuántos productos tengo en Gesicom."`,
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

Cuando la herramienta "gesicom" ya te aparezca, probá la conexión usándola para mostrarme cuántos productos tengo cargados. Si tengo 0, decime que es normal en una cuenta nueva y que podemos empezar a cargarlos. Si todavía no te aparece, no la reemplaces consultando al servidor por tu cuenta: decime qué tengo que hacer para que aparezca. Importante: los cambios que hagas quedan como borrador; yo los confirmo desde el portal de Gesicom, en "Cargar con Excel".`;
}

const prompts = [
  'Mostrame mis productos que están sin stock.',
  'Actualizá el stock del SKU CUA-001 a 50 unidades.',
  'Subí estos productos a Gesicom: (pegá tu lista o adjuntá tu archivo).',
  'Subí 10% el precio de todos mis productos de Papelería.',
];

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
  return <>
    <Section title="Conectar mi IA" description="Cargá y actualizá tus productos conversando con tu asistente de inteligencia artificial." />
    {connection.loading ? <Loading /> : connection.error ? <Feedback error={connection.error} retry={connection.refresh} /> : connection.data?.mcp_url && <McpGuide url={connection.data.mcp_url} onCreated={keys.refresh} />}
    <RouteCard to="/api-gesicom" icon={<Code2 size={20} />} title="¿Tenés un sistema propio?" description="Conectalo con la API de Gesicom: claves, ejemplos de código y documentación para tu programador." />
  </>;
}
