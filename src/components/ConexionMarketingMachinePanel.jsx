import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Film,
  Lock,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unplug,
  AlertCircle,
  ChevronDown,
  ArrowUpRight,
  Wand2,
  Rocket,
} from 'lucide-react';
import { marketingMachineMcpService } from '../services/marketingMachineMcpService';
import './conexionMarketingMachine.css';

const pedirIA = (app, archivo, contenido) =>
  `Agregá este servidor MCP remoto a mi configuración de ${app} (${archivo}). Respetá los servidores que ya tenga y usá exactamente este contenido:\n\n${contenido}\n\nCuando termines, decime que reinicie ${app} para que se active.`;

const ESPECIALISTAS_ORBITA = [
  { emoji: '🎬', label: 'Videos' },
  { emoji: '✍️', label: 'Guiones' },
  { emoji: '📣', label: 'Meta Ads' },
  { emoji: '✂️', label: 'Reels' },
  { emoji: '🎯', label: 'Estrategia' },
  { emoji: '📊', label: 'Métricas' },
];

const CLIENTES = [
  {
    id: 'code',
    nombre: 'Claude Code',
    recomendado: true,
    ayuda: 'Ideal para editar videos en tu compu y armar estrategias de Meta Ads. Pegale el mensaje de abajo en el chat y Claude Code se conecta solo.',
    manual: 'Si preferís hacerlo a mano, pegá este comando en la terminal de tu compu:',
    texto: (u, t) => `claude mcp add --transport http marketing-machine ${u} --header "Authorization: Bearer ${t}"`,
    pedir: (c) =>
      `Conectá este servidor MCP a Claude Code. Ejecutá este comando y confirmame que quedó conectado:\n\n${c}\n\nCuando termine, decime que abra una sesión nueva.`,
  },
  {
    id: 'codex',
    nombre: 'Codex',
    recomendado: true,
    ayuda: 'Ideal para editar videos y trabajar tus campañas. Pegale el mensaje de abajo en el chat y Codex se configura solo.',
    manual: 'Si preferís hacerlo a mano, agregá esto al archivo ~/.codex/config.toml:',
    texto: (u, t) => `[mcp_servers.marketing-machine]\nurl = "${u}"\nhttp_headers = { Authorization = "Bearer ${t}" }`,
    pedir: (c) => pedirIA('Codex', '~/.codex/config.toml', c),
  },
  {
    id: 'desktop',
    nombre: 'Claude Desktop',
    ayuda: 'Muy cómodo para pedir guiones, ideas y analizar tus campañas de Meta Ads. (Para editar archivos de video en tu compu, te conviene Claude Code o Codex.)',
    manual: 'Requiere Node.js. Si preferís hacerlo a mano, agregá esto a claude_desktop_config.json y reiniciá Claude:',
    texto: (u, t) =>
      JSON.stringify(
        {
          mcpServers: {
            'marketing-machine': {
              command: 'npx',
              args: ['-y', 'mcp-remote', u, '--header', 'Authorization:${MM_AUTH}'],
              env: { MM_AUTH: `Bearer ${t}` },
            },
          },
        },
        null,
        2
      ),
    pedir: (c) => pedirIA('Claude Desktop', 'claude_desktop_config.json', c),
  },
  {
    id: 'antigravity',
    nombre: 'Antigravity',
    ayuda: 'Pegale el mensaje de abajo al agente de Antigravity y él deja todo conectado.',
    manual: 'Si preferís hacerlo a mano, guardá esto en ~/.gemini/antigravity/mcp_config.json (o en Agent → MCP Servers → Manage):',
    texto: (u, t) =>
      JSON.stringify(
        { mcpServers: { 'marketing-machine': { serverUrl: u, headers: { Authorization: `Bearer ${t}` } } } },
        null,
        2
      ),
    pedir: (c) => pedirIA('Antigravity', 'mcp_config.json', c),
  },
  {
    id: 'cursor',
    nombre: 'Cursor',
    ayuda: 'Pegale el mensaje de abajo en el chat de Cursor y se conecta solo.',
    manual: 'Si preferís hacerlo a mano, guardá esto en ~/.cursor/mcp.json:',
    texto: (u, t) =>
      JSON.stringify(
        { mcpServers: { 'marketing-machine': { url: u, headers: { Authorization: `Bearer ${t}` } } } },
        null,
        2
      ),
    pedir: (c) => pedirIA('Cursor', '~/.cursor/mcp.json', c),
  },
  {
    id: 'gemini',
    nombre: 'Gemini CLI',
    ayuda: 'Pegale el mensaje de abajo a Gemini CLI y te deja la conexión lista.',
    manual: 'Si preferís hacerlo a mano, guardá esto en ~/.gemini/settings.json:',
    texto: (u, t) =>
      JSON.stringify(
        { mcpServers: { 'marketing-machine': { httpUrl: u, headers: { Authorization: `Bearer ${t}` } } } },
        null,
        2
      ),
    pedir: (c) => pedirIA('Gemini CLI', '~/.gemini/settings.json', c),
  },
];

const EJEMPLOS_MARKETING = [
  {
    emoji: '✍️',
    etiqueta: 'Guion para vender',
    texto: 'Escribime un guion de 30 segundos para vender mi producto principal con un gancho fuerte en los primeros 3 segundos y un cierre que invite a comprar.',
  },
  {
    emoji: '🎬',
    etiqueta: 'Mejorar un video',
    texto: 'Mirá mi video y decime en qué segundo la gente pierde el interés y qué cambios concretos hacer para que venda más.',
  },
  {
    emoji: '✂️',
    etiqueta: 'Cortar para Reels',
    texto: 'Cortá mi video en 3 clips verticales para Reels con subtítulos claros, sin modificar mi archivo original.',
  },
];

const EJEMPLOS_META_ADS = [
  {
    emoji: '📊',
    etiqueta: 'Revisar campañas',
    texto: 'Revisá mis campañas de Meta Ads de los últimos 14 días y decime en palabras simples cuáles me están rindiendo mejor y dónde estoy perdiendo plata.',
  },
  {
    emoji: '💡',
    etiqueta: 'Ideas de anuncios',
    texto: 'Proponeme 3 ángulos de anuncios distintos para vender mi producto en Meta Ads, con textos listos y cómo probarlos con bajo presupuesto.',
  },
  {
    emoji: '📣',
    etiqueta: 'Armar borrador en pausa',
    texto: 'Armame un borrador de campaña en Meta Ads (dejando todo en pausa) para probar estos anuncios y explicame cada paso antes de activar nada.',
  },
];

async function copiarAlPortapapeles(texto) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(texto);
    return;
  }
  const area = document.createElement('textarea');
  area.value = texto;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}

export default function ConexionMarketingMachinePanel({ conectadaInicial = null, onEstadoCambio }) {
  const [clienteId, setClienteId] = useState('code');
  const [conexion, setConexion] = useState(null);
  const [conectada, setConectada] = useState(Boolean(conectadaInicial));
  const [consultandoEstado, setConsultandoEstado] = useState(conectadaInicial === null);
  const [generando, setGenerando] = useState(false);
  const [desconectando, setDesconectando] = useState(false);
  const [error, setError] = useState('');
  const [estadoTexto, setEstadoTexto] = useState('');
  const [copiadoId, setCopiadoId] = useState('');
  const timerRef = useRef(null);
  const montadoRef = useRef(true);

  const cliente = CLIENTES.find((c) => c.id === clienteId) || CLIENTES[0];

  useEffect(() => {
    montadoRef.current = true;
    const cargarEstadoInicial = async () => {
      try {
        const res = await marketingMachineMcpService.estado();
        if (!montadoRef.current) return;
        const ok = Boolean(res?.conectada);
        setConectada(ok);
        onEstadoCambio?.(ok);
        setEstadoTexto(
          ok
            ? '¡Tu IA ya está conectada! Ya podés pedirle guiones, ediciones y estrategias de Meta Ads.'
            : 'Todavía no conectaste tu IA. Tocá el botón naranja de arriba para generar tu acceso.'
        );
      } catch (err) {
        if (!montadoRef.current) return;
        const msg = err?.response?.data?.message || '';
        setEstadoTexto(msg || 'Todavía no pudimos verificar la conexión.');
      } finally {
        if (montadoRef.current) setConsultandoEstado(false);
      }
    };
    cargarEstadoInicial();
    return () => {
      montadoRef.current = false;
      clearTimeout(timerRef.current);
    };
  }, [onEstadoCambio]);

  const iniciarVigilancia = () => {
    clearTimeout(timerRef.current);
    setEstadoTexto('Esperando que pegues el mensaje en tu IA… Apenas se conecte, este aviso se pone verde solo.');
    const inicio = Date.now();
    const revisar = async () => {
      if (!montadoRef.current) return;
      let espera = Date.now() - inicio > 120000 ? 10000 : 4000;
      try {
        const res = await marketingMachineMcpService.estado();
        if (!montadoRef.current) return;
        if (res?.conectada) {
          setConectada(true);
          onEstadoCambio?.(true);
          setEstadoTexto('¡Tu IA ya está conectada! Ya podés pedirle guiones, ediciones y estrategias de Meta Ads.');
          return;
        }
        setEstadoTexto('Esperando que pegues el mensaje en tu IA…');
      } catch (err) {
        if (!montadoRef.current) return;
        const status = err?.response?.status;
        if (status === 429) {
          const retry = Number(err?.response?.headers?.['retry-after']) || 30;
          espera = Math.max(retry * 1000, espera);
          setEstadoTexto(`Consultamos muy seguido. Volvemos a comprobar en ${Math.ceil(espera / 1000)} segundos.`);
        } else if (status === 401 || status === 403) {
          setEstadoTexto(err?.response?.data?.message || 'Verificá tu sesión o plan activo para continuar.');
          return;
        } else {
          setEstadoTexto('No pudimos comprobar ahora. Reintentamos solos…');
        }
      }
      timerRef.current = setTimeout(revisar, espera);
    };
    timerRef.current = setTimeout(revisar, 4000);
  };

  const handleConectar = async () => {
    setError('');
    setGenerando(true);
    try {
      const data = await marketingMachineMcpService.conectar();
      if (!montadoRef.current) return;
      setConexion(data);
      setConectada(false);
      onEstadoCambio?.(false);
      iniciarVigilancia();
    } catch (err) {
      if (!montadoRef.current) return;
      setError(err?.response?.data?.message || 'No pudimos preparar tu conexión. Intentá de nuevo en unos segundos.');
    } finally {
      if (montadoRef.current) setGenerando(false);
    }
  };

  const handleDesconectar = async () => {
    if (!window.confirm('¿Desconectar tu IA? Dejará de funcionar en todas tus apps (Claude, Codex, Cursor, Antigravity, Gemini) hasta que la vuelvas a conectar.')) {
      return;
    }
    setError('');
    setDesconectando(true);
    try {
      await marketingMachineMcpService.desconectar();
      if (!montadoRef.current) return;
      clearTimeout(timerRef.current);
      setConexion(null);
      setConectada(false);
      onEstadoCambio?.(false);
      setEstadoTexto('Tu IA quedó desconectada. Cuando quieras, podés volver a conectarla en el paso 2.');
    } catch (err) {
      if (!montadoRef.current) return;
      setError(err?.response?.data?.message || 'No pudimos desconectar tu IA. Intentá nuevamente.');
    } finally {
      if (montadoRef.current) setDesconectando(false);
    }
  };

  const handleCopiar = async (id, texto) => {
    try {
      await copiarAlPortapapeles(texto);
      setCopiadoId(id);
      setTimeout(() => {
        if (montadoRef.current) setCopiadoId((prev) => (prev === id ? '' : prev));
      }, 1800);
    } catch {
      setError('No pudimos copiar automáticamente. Seleccioná el texto y copialo con Ctrl+C o Cmd+C.');
    }
  };

  const codigoManual = conexion ? cliente.texto(conexion.url, conexion.token) : '';
  const mensajeParaIA = conexion ? cliente.pedir(codigoManual) : '';

  return (
    <div className="space-y-6 pb-10">
      {/* Hero animado con órbita de especialistas */}
      <section className="cmm-enter cmm-aurora-bg relative overflow-hidden rounded-2xl border border-border p-5 shadow-sm sm:p-7">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-xs font-bold text-fg shadow-xs">
                <Sparkles size={13} className="cmm-wiggle text-primary-text" aria-hidden="true" />
                Una sola conexión · Sin saber programar
              </span>
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                  conectada
                    ? 'cmm-pop border-success/40 bg-success/15 text-success'
                    : 'border-border bg-surface/90 text-fg-muted'
                }`}
              >
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      conectada ? 'bg-success' : 'bg-primary'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      conectada ? 'bg-success' : 'bg-primary'
                    }`}
                  />
                </span>
                {consultandoEstado ? 'Comprobando conexión…' : conectada ? 'IA conectada' : 'Pendiente de conectar'}
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
              Conectá tu IA a Marketing Machine y Meta Ads
            </h1>
            <p className="text-sm leading-relaxed text-fg-muted sm:text-base">
              Conectás tu asistente de IA una sola vez y listo. Después le hablás con tus palabras —como a un equipo de marketing y publicidad— para crear videos que venden y planificar o revisar tus campañas de Meta Ads.
            </p>
          </div>

          {/* Órbita animada de especialistas */}
          <div className="cmm-orbit-stage mx-auto md:mx-0" aria-hidden="true">
            <div className="cmm-orbit-ring">
              {ESPECIALISTAS_ORBITA.map((esp, i) => {
                const ang = (i / ESPECIALISTAS_ORBITA.length) * 2 * Math.PI;
                const left = `${50 + 50 * Math.cos(ang)}%`;
                const top = `${50 + 50 * Math.sin(ang)}%`;
                return (
                  <span
                    key={esp.label}
                    className="cmm-orbit-node"
                    style={{ left, top }}
                    title={esp.label}
                  >
                    {esp.emoji}
                  </span>
                );
              })}
            </div>
            <div className="cmm-orbit-core">
              <Wand2 size={28} />
            </div>
          </div>
        </div>

        {/* Dos tarjetas de capacidades con animación al pasar el mouse */}
        <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
          <div className="cmm-card-interactive rounded-xl border border-border bg-surface/95 p-4 shadow-xs">
            <div className="flex items-center gap-2.5 font-bold text-fg">
              <span className="cmm-float flex h-9 w-9 items-center justify-center rounded-xl bg-primary/25 text-primary-text">
                <Film size={18} aria-hidden="true" />
              </span>
              Marketing Machine (Videos y guiones)
            </div>
            <p className="mt-2 text-sm leading-relaxed text-fg-muted">
              Escribí guiones con ganchos que venden, auditá tus videos para saber dónde se aburre la gente y editalos en tu compu con subtítulos y cortes para Reels.
            </p>
          </div>

          <div className="cmm-card-interactive rounded-xl border border-border bg-surface/95 p-4 shadow-xs">
            <div className="flex items-center gap-2.5 font-bold text-fg">
              <span className="cmm-float-slow flex h-9 w-9 items-center justify-center rounded-xl bg-accent/35 text-accent-text">
                <Megaphone size={18} aria-hidden="true" />
              </span>
              Estrategia de Meta Ads
            </div>
            <p className="mt-2 text-sm leading-relaxed text-fg-muted">
              Consultá qué campañas te rinden mejor, pedí ángulos de anuncios y armá borradores en <strong>Pausa</strong>. Para leer tus cuentas de Meta, vinculá Meta Ads en{' '}
              <Link
                to="/mis-anuncios"
                className="inline-flex items-center gap-0.5 font-bold text-accent-text underline underline-offset-2"
              >
                Publicidad
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      {/* Paso 1: Elegir app */}
      <section className="cmm-enter cmm-delay-1 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fg text-xs font-extrabold text-surface shadow-xs">
            1
          </span>
          <div>
            <h2 className="text-base font-bold text-fg sm:text-lg">Elegí dónde usás tu IA</h2>
            <p className="text-sm text-fg-muted">
              Tocá la aplicación donde ya chateás con tu IA. Si todavía no tenés una y querés editar videos, te recomendamos <strong>Claude Code</strong> o <strong>Codex</strong>.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5" role="tablist" aria-label="Aplicaciones de IA compatibles">
          {CLIENTES.map((item) => {
            const activo = item.id === cliente.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={activo}
                onClick={() => setClienteId(item.id)}
                className={`cmm-card-interactive inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-bold transition ${
                  activo
                    ? 'cmm-pop border-fg bg-fg text-surface shadow-md'
                    : 'border-border bg-surface-2/60 text-fg hover:border-border-strong'
                }`}
              >
                {activo && <Check size={14} className="text-primary" aria-hidden="true" />}
                {item.nombre}
                {item.recomendado && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      activo ? 'bg-primary text-primary-fg' : 'bg-primary/25 text-primary-text'
                    }`}
                  >
                    Recomendado
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <p className="mt-3.5 rounded-xl bg-canvas/80 px-3.5 py-2.5 text-sm text-fg-muted">{cliente.ayuda}</p>
      </section>

      {/* Paso 2: Generar y pegar */}
      <section className="cmm-enter cmm-delay-2 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold shadow-xs ${
                conexion ? 'cmm-pop bg-success text-success-fg' : 'bg-fg text-surface'
              }`}
            >
              {conexion ? <Check size={15} aria-hidden="true" /> : '2'}
            </span>
            <div>
              <h2 className="text-base font-bold text-fg sm:text-lg">Conectala (se hace una sola vez)</h2>
              <p className="text-sm text-fg-muted">
                Tocá el botón, copiá el mensaje que aparece y pegalo en el chat de <strong>{cliente.nombre}</strong>. Tu IA hace toda la configuración por vos.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConectar}
            disabled={generando}
            className="cmm-cta-vibrant inline-flex items-center gap-2.5 rounded-xl px-6 py-3.5 text-sm font-extrabold tracking-wide disabled:opacity-60 sm:text-base"
          >
            {generando ? (
              <RefreshCw size={18} className="animate-spin" aria-hidden="true" />
            ) : (
              <Rocket size={18} className="cmm-wiggle" aria-hidden="true" />
            )}
            {generando
              ? 'Preparando tu acceso…'
              : conexion
              ? 'Generar nuevo acceso'
              : 'Conectar mi IA'}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="cmm-pop mt-4 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-sm text-danger"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {conexion && (
          <div className="cmm-enter mt-5 space-y-4">
            {/* Opción fácil con borde brillante animado */}
            <div className="cmm-glow-box rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-primary-text">
                    ✨ Paso fácil · Sin tocar archivos
                  </p>
                  <h3 className="text-base font-bold text-fg">
                    Copiá este mensaje y pegalo en el chat de {cliente.nombre}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopiar('mensaje-ia', mensajeParaIA)}
                  className={`cmm-shimmer-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold shadow-md transition ${
                    copiadoId === 'mensaje-ia'
                      ? 'cmm-pop bg-success text-success-fg'
                      : 'bg-fg text-surface hover:scale-[1.03]'
                  }`}
                >
                  {copiadoId === 'mensaje-ia' ? (
                    <>
                      <Check size={16} aria-hidden="true" /> ¡Copiado! Pegalo en {cliente.nombre}
                    </>
                  ) : (
                    <>
                      <Copy size={16} aria-hidden="true" /> Copiar mensaje para mi IA
                    </>
                  )}
                </button>
              </div>
              <pre className="mt-3 max-h-44 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-surface p-3.5 font-mono text-xs text-fg">
                {mensajeParaIA}
              </pre>
            </div>

            {/* Opción manual colapsada para no abrumar a vendedores */}
            <details className="rounded-xl border border-border bg-surface-2/40 p-3.5 text-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-fg-muted">
                <span>¿Preferís configurarlo a mano? (Opcional)</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="mt-3 space-y-2">
                <p className="text-xs text-fg-muted">{cliente.manual}</p>
                <div className="relative">
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-surface p-3 pr-24 font-mono text-xs text-fg">
                    {codigoManual}
                  </pre>
                  <button
                    type="button"
                    onClick={() => handleCopiar('codigo-manual', codigoManual)}
                    className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-xs font-semibold text-fg hover:border-border-strong"
                  >
                    {copiadoId === 'codigo-manual' ? <Check size={12} /> : <Copy size={12} />}
                    {copiadoId === 'codigo-manual' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>
            </details>

            <div className="flex items-start gap-2 rounded-xl border border-border bg-surface-2/50 p-3.5 text-xs text-fg-muted">
              <Lock size={14} className="mt-0.5 shrink-0 text-fg" aria-hidden="true" />
              <span>
                Este acceso es solo tuyo: no lo compartas con nadie. Dura 1 año, si generás uno nuevo el anterior deja de funcionar y podés desconectarlo cuando quieras.
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Paso 3: Confirmación en vivo con radar animado */}
      <section className="cmm-enter cmm-delay-3 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold shadow-xs ${
                conectada ? 'cmm-pop bg-success text-success-fg' : 'bg-fg text-surface'
              }`}
            >
              {conectada ? <Check size={15} aria-hidden="true" /> : '3'}
            </span>
            <div>
              <h2 className="text-base font-bold text-fg sm:text-lg">Confirmá que quedó conectada</h2>
              <p className="text-sm text-fg-muted">
                Apenas tu IA se conecte por primera vez, este estado se actualiza solo.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDesconectar}
            disabled={desconectando}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-fg-muted transition hover:border-danger/40 hover:bg-danger/5 hover:text-danger disabled:opacity-50"
          >
            <Unplug size={13} aria-hidden="true" />
            {desconectando ? 'Desconectando…' : 'Desconectar mi IA'}
          </button>
        </div>

        <div
          role="status"
          className={`mt-4 flex items-center gap-3 rounded-xl border px-4 py-3.5 text-sm font-semibold transition ${
            conectada
              ? 'cmm-pop border-success/40 bg-success/10 text-success'
              : 'border-border bg-canvas text-fg-muted'
          }`}
        >
          {conectada ? (
            <CheckCircle2 size={20} className="cmm-float shrink-0" aria-hidden="true" />
          ) : (
            <span className="cmm-radar-wrap" aria-hidden="true">
              <span className="cmm-radar-ring" />
              <span className="cmm-radar-ring cmm-radar-ring-2" />
              <span className="h-2.5 w-2.5 rounded-full bg-primary" />
            </span>
          )}
          <span>{estadoTexto || 'Generá tu acceso en el paso 2 para conectar tu IA.'}</span>
        </div>
      </section>

      {/* Paso 4: Cómo usarla hoy mismo */}
      <section className="cmm-enter cmm-delay-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fg text-xs font-extrabold text-surface shadow-xs">
            4
          </span>
          <div>
            <h2 className="text-base font-bold text-fg sm:text-lg">Empezá a usarla así (tocá para copiar)</h2>
            <p className="text-sm text-fg-muted">
              No hace falta saber comandos ni nombrar herramientas. Copiá cualquiera de estos pedidos, pegalo en tu IA y reemplazá con tu producto.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-fg-muted">
              <Film size={14} aria-hidden="true" />
              Para videos y contenido (Marketing Machine)
            </h3>
            {EJEMPLOS_MARKETING.map((ej, idx) => {
              const id = `mm-${idx}`;
              const ok = copiadoId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleCopiar(id, ej.texto)}
                  className={`cmm-card-interactive w-full rounded-xl border-2 p-4 text-left transition ${
                    ok
                      ? 'cmm-pop border-success bg-success/10'
                      : 'border-border bg-canvas/75 hover:border-primary/60 hover:bg-surface-2/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary-text">
                      <span aria-hidden="true">{ej.emoji}</span>
                      {ej.etiqueta}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        ok
                          ? 'bg-success text-success-fg'
                          : 'bg-surface-2 text-fg-muted'
                      }`}
                    >
                      {ok ? <Check size={12} /> : <Copy size={12} />}
                      {ok ? '¡Copiado!' : 'Copiar'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-fg">{ej.texto}</p>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-fg-muted">
              <Megaphone size={14} aria-hidden="true" />
              Para tu estrategia de Meta Ads
            </h3>
            {EJEMPLOS_META_ADS.map((ej, idx) => {
              const id = `ads-${idx}`;
              const ok = copiadoId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleCopiar(id, ej.texto)}
                  className={`cmm-card-interactive w-full rounded-xl border-2 p-4 text-left transition ${
                    ok
                      ? 'cmm-pop border-success bg-success/10'
                      : 'border-border bg-canvas/75 hover:border-accent/80 hover:bg-surface-2/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent-text">
                      <span aria-hidden="true">{ej.emoji}</span>
                      {ej.etiqueta}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        ok
                          ? 'bg-success text-success-fg'
                          : 'bg-surface-2 text-fg-muted'
                      }`}
                    >
                      {ok ? <Check size={12} /> : <Copy size={12} />}
                      {ok ? '¡Copiado!' : 'Copiar'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-fg">{ej.texto}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-success/30 bg-success/5 p-4 text-sm text-fg">
          <ShieldCheck size={20} className="cmm-float mt-0.5 shrink-0 text-success" aria-hidden="true" />
          <p className="text-xs leading-relaxed text-fg-muted sm:text-sm">
            <strong className="text-fg">Tranquilidad total:</strong> tus videos nunca salen de tu computadora, y en Meta Ads tu IA <strong>nunca activa campañas ni gasta presupuesto</strong> sin tu aprobación. Todo borrador se crea en <strong>Pausa</strong> para que vos lo revises primero.
          </p>
        </div>
      </section>
    </div>
  );
}
