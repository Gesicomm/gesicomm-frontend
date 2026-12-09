import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Clapperboard, Sparkles, Zap } from 'lucide-react';
import { useTema } from '../components/public/ThemeProvider';
import ConexionMarketingMachinePanel from '../components/ConexionMarketingMachinePanel';
import { marketingMachineMcpService } from '../services/marketingMachineMcpService';
import '../components/conexionMarketingMachine.css';

const recurso = '/director-recursos/director.html';

export default function TutorEdicion() {
  const { tema } = useTema();
  const marco = useRef(null);
  const [estado, setEstado] = useState('cargando');
  const [vista, setVista] = useState('director');
  const [mcpConectada, setMcpConectada] = useState(null);
  const temaInicial = useRef(tema);

  useEffect(() => {
    const comprobacion = new AbortController();
    fetch(recurso, { method: 'HEAD', credentials: 'same-origin', signal: comprobacion.signal })
      .then((res) => setEstado(res.ok && res.headers.get('X-Gesicom-Director') === '1' ? 'listo' : 'error'))
      .catch((error) => { if (error.name !== 'AbortError') setEstado('error'); });
    return () => comprobacion.abort();
  }, []);

  useEffect(() => {
    let activo = true;
    marketingMachineMcpService.estado()
      .then((res) => { if (activo) setMcpConectada(Boolean(res?.conectada)); })
      .catch(() => { if (activo) setMcpConectada(false); });
    return () => { activo = false; };
  }, []);

  const sincronizarTema = () => {
    marco.current?.contentWindow?.postMessage({ tipo: 'gesicom-tema', tema }, window.location.origin);
  };

  useEffect(sincronizarTema, [tema]);

  const handleEstadoMcpCambio = useCallback((conectada) => {
    setMcpConectada(Boolean(conectada));
  }, []);

  return (
    <div className="space-y-3">
      {/* Selector grande, visible y animado */}
      <div className="cmm-enter rounded-2xl border border-border bg-surface p-2.5 shadow-sm">
        <div
          className="grid gap-2.5 sm:grid-cols-2"
          role="tablist"
          aria-label="Herramientas del Tutor de edición con IA"
        >
          <button
            type="button"
            role="tab"
            aria-selected={vista === 'director'}
            onClick={() => setVista('director')}
            className={`cmm-card-interactive flex items-center gap-3.5 rounded-xl border-2 px-4 py-3 text-left transition ${
              vista === 'director'
                ? 'border-fg bg-fg text-surface shadow-md'
                : 'border-border bg-canvas/80 text-fg hover:border-border-strong hover:bg-surface-2/60'
            }`}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                vista === 'director'
                  ? 'bg-accent/25 text-accent'
                  : 'bg-surface-2 text-fg'
              }`}
            >
              <Clapperboard size={22} className={vista === 'director' ? 'cmm-float' : ''} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-sm font-bold sm:text-base">
                Director de Edición
              </span>
              <span
                className={`block truncate text-xs ${
                  vista === 'director' ? 'text-surface/80' : 'text-fg-muted'
                }`}
              >
                Armá la maqueta y el pedido de tu video
              </span>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={vista === 'mcp'}
            onClick={() => setVista('mcp')}
            className={`cmm-card-interactive flex items-center gap-3.5 rounded-xl border-2 px-4 py-3 text-left transition ${
              vista === 'mcp'
                ? 'border-fg bg-fg text-surface shadow-md'
                : mcpConectada
                ? 'cmm-tab-mcp-connected border-success/50 bg-success/10 text-fg hover:border-success'
                : 'cmm-tab-mcp-pending border-transparent text-[#080436]'
            }`}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                vista === 'mcp'
                  ? 'bg-primary text-primary-fg'
                  : mcpConectada
                  ? 'bg-success text-success-fg'
                  : 'bg-[#080436] text-[#ffb74d]'
              }`}
            >
              <Sparkles size={22} className="cmm-wiggle" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 font-display text-sm font-extrabold sm:text-base">
                <span>Conectar tu IA · Marketing Machine y Meta Ads</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${
                    mcpConectada
                      ? vista === 'mcp'
                        ? 'bg-success text-success-fg'
                        : 'bg-success text-success-fg'
                      : vista === 'mcp'
                      ? 'bg-primary text-primary-fg'
                      : 'bg-[#080436] text-white'
                  }`}
                >
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span
                      className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                        mcpConectada ? 'bg-emerald-300' : 'bg-amber-300'
                      }`}
                    />
                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${
                        mcpConectada ? 'bg-emerald-200' : 'bg-amber-300'
                      }`}
                    />
                  </span>
                  {mcpConectada ? 'Conectada' : 'Conectar acá'}
                </span>
              </span>
              <span
                className={`mt-0.5 block truncate text-xs font-medium ${
                  vista === 'mcp'
                    ? 'text-surface/80'
                    : mcpConectada
                    ? 'text-fg-muted'
                    : 'text-[#080436]/80'
                }`}
              >
                Activá tu equipo de videos + estrategia de Meta Ads en 3 pasos simples
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* Aviso llamativo si todavía no conectó su IA mientras mira el Director */}
      {vista === 'director' && mcpConectada === false && (
        <div className="cmm-enter cmm-delay-1 cmm-aurora-bg flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/40 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-fg shadow-xs">
              <Zap size={18} className="cmm-wiggle" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-fg">
              <strong>¿Todavía no conectaste tu IA?</strong> Con una sola conexión activás{' '}
              <strong>Marketing Machine</strong> (guiones y edición) y tu{' '}
              <strong>estratega de Meta Ads</strong> sin saber programar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setVista('mcp')}
            className="cmm-cta-vibrant inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide sm:text-sm"
          >
            Conectar en 3 pasos
            <ArrowRight size={15} className="cmm-bounce-x" aria-hidden="true" />
          </button>
        </div>
      )}

      {vista === 'mcp' ? (
        <ConexionMarketingMachinePanel
          conectadaInicial={mcpConectada}
          onEstadoCambio={handleEstadoMcpCambio}
        />
      ) : estado !== 'listo' ? (
        <section className="cmm-enter rounded-xl border border-border bg-surface p-6">
          <h1 className="text-lg font-bold text-fg">Tutor de edición con IA</h1>
          {estado === 'cargando' ? (
            <p role="status" className="mt-1 text-sm text-fg-muted">Abriendo el Director de Edición…</p>
          ) : (
            <div className="mt-2 space-y-3">
              <p role="alert" className="text-sm text-fg-muted">
                El Director de Edición no está disponible para esta sesión.
              </p>
              <button
                type="button"
                onClick={() => setVista('mcp')}
                className="cmm-cta-vibrant inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold"
              >
                <Sparkles size={16} className="cmm-wiggle" aria-hidden="true" />
                Ir a Conectar tu IA (Marketing Machine y Meta Ads)
                <ArrowRight size={16} className="cmm-bounce-x" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      ) : (
        <iframe
          ref={marco}
          src={`${recurso}?tema=${temaInicial.current}`}
          onLoad={sincronizarTema}
          title="Tutor de edición con IA · Director de Edición"
          allow="clipboard-write"
          referrerPolicy="no-referrer"
          className="block w-full rounded-xl border border-border bg-canvas"
          style={{ height: 'calc(100dvh - 220px)', minHeight: '420px' }}
        />
      )}
    </div>
  );
}
