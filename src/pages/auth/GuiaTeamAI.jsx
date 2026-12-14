import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';

const url = 'https://teamai.gesicomm.com/mcp';
const comandos = {
  Codex: 'codex mcp add gesicom-team-ai --url ' + url,
  'Claude Code': 'claude mcp add --transport http --scope user gesicom-team-ai ' + url,
  ChatGPT: url,
};
const pedido = 'Usá Gesicom Team AI. Confirmá si estás conectado consultando el equipo. Si lo estás, preguntame qué vendo y ayudame a elegir mi primer paso.';
const boton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 font-semibold';

function Copiar({ valor, label }) {
  const [estado, setEstado] = useState('');
  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setEstado('Copiado');
    } catch { setEstado('Seleccioná el texto y copialo manualmente.'); }
  }
  return <div className="mt-3 flex min-w-0 flex-wrap items-center gap-3 rounded-xl bg-surface-2 p-3">
    <span className="min-w-0 flex-auto select-all [overflow-wrap:anywhere]">{valor}</span>
    <button className={boton + ' bg-primary text-primary-fg hover:bg-primary-hover'} onClick={copiar}>
      {estado === 'Copiado' ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
      {label}
    </button>
    {estado && <span className="text-fg-muted" role="status">{estado}</span>}
  </div>;
}

export default function GuiaTeamAI() {
  const [cliente, elegir] = useState('Codex');
  const [terminal, usarTerminal] = useState(false);
  const web = cliente === 'ChatGPT';
  const codex = cliente === 'Codex';
  const escritorio = codex && !terminal;
  return <section aria-label="Guía de conexión" className="space-y-5 rounded-2xl border border-border bg-surface p-4 sm:p-6">
    <div role="group" aria-label="Elegí tu asistente" className="flex flex-wrap gap-2">
      {Object.keys(comandos).map(nombre => <button key={nombre} type="button" aria-pressed={cliente === nombre}
        className={boton + (cliente === nombre ? ' bg-fg text-canvas' : ' border border-border hover:border-border-strong')}
        onClick={() => elegir(nombre)}>{nombre}</button>)}
    </div>
    {codex && <button type="button" className="text-primary-text underline font-semibold min-h-11" onClick={() => usarTerminal(!terminal)}>
      {terminal ? 'Usar la aplicación de escritorio' : 'Prefiero usar la terminal'}
    </button>}
    <ol key={cliente + terminal} className="list-decimal space-y-5 pl-5 marker:font-bold marker:text-primary-text">
      <li className="pl-1">
        <h3>{web ? 'Agregá Gesicom Team AI' : 'Conectá ' + cliente}</h3>
        {web ? <>
          <p className="mt-1">En <a className="inline-flex items-center gap-1 font-semibold underline" href="https://chatgpt.com/plugins" target="_blank" rel="noopener noreferrer">Complementos de ChatGPT <ExternalLink size={15} aria-hidden="true" /></a> elegí <strong>Agregar</strong> y luego <strong>Agregar servidor MCP personalizado</strong>.</p>
          <p className="mt-2">Poné el nombre <strong>Gesicom Team AI</strong>, pegá esta dirección y elegí <strong>OAuth</strong>. Revisá los permisos antes de crear el complemento.</p>
        </> : escritorio ? <p className="mt-1">En la aplicación de escritorio, entrá en <strong>Configuración → Servidores MCP → Agregar servidor</strong>. Escribí <strong>gesicom-team-ai</strong>, elegí <strong>Streamable HTTP</strong> y pegá esta dirección.</p>
          : <p className="mt-1">Con {cliente} instalado, abrí la terminal de tu computadora. Pegá este comando y presioná Enter.</p>}
        <Copiar valor={escritorio ? url : comandos[cliente]} label={web || escritorio ? 'Copiar dirección' : 'Copiar comando'} />
        {web && <p className="mt-2 text-fg-muted">Si no aparece esa opción, revisá tu plan y los permisos de tu cuenta o elegí otro asistente.</p>}
      </li>
      <li className="pl-1">
        <h3>Autorizá en Gesicom</h3>
        <p className="mt-1">
          {web ? 'Elegí conectar el complemento. ' : escritorio ? 'Guardá el servidor, elegí Reiniciar y después Autenticar. ' : codex ? 'Si el navegador no se abre, ejecutá el comando de abajo. ' :
            <>Abrí Claude Code y escribí <strong>/mcp</strong>. Elegí <strong>gesicom-team-ai</strong> y la opción de autenticar. </>}
          Iniciá sesión con tu cuenta de Gesicom, verificá el destino y elegí <strong>Autorizar acceso</strong>.
        </p>
        {codex && terminal && <Copiar valor="codex mcp login gesicom-team-ai" label="Copiar inicio de sesión" />}
      </li>
      <li className="pl-1">
        <h3>Probá la conexión</h3>
        <p className="mt-1">Abrí un chat nuevo en {cliente}{web && ' con el complemento seleccionado'} y enviá este mensaje.</p>
        <Copiar valor={pedido} label="Copiar mensaje" />
      </li>
    </ol>
    <p className="text-fg-muted">Nunca pegues una clave en el chat. Podés quitarle el acceso a cada asistente desde esta página.</p>
  </section>;
}
