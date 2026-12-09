import { useCallback, useEffect, useRef, useState } from 'react';
import { Clapperboard, Sparkles } from 'lucide-react';
import { useTema } from '../components/public/ThemeProvider';
import ConexionMarketingMachinePanel from '../components/ConexionMarketingMachinePanel';
import { marketingMachineMcpService } from '../services/marketingMachineMcpService';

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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Herramientas del Tutor de edición con IA">
          <button
            type="button"
            role="tab"
            aria-selected={vista === 'director'}
            onClick={() => setVista('director')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              vista === 'director'
                ? 'bg-fg text-surface'
                : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
            }`}
          >
            <Clapperboard size={15} aria-hidden="true" />
            Director de Edición
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={vista === 'mcp'}
            onClick={() => setVista('mcp')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              vista === 'mcp'
                ? 'bg-fg text-surface'
                : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
            }`}
          >
            <Sparkles size={15} aria-hidden="true" />
            Conectar tu IA · Marketing Machine y Meta Ads
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                mcpConectada
                  ? 'bg-success/15 text-success'
                  : vista === 'mcp'
                  ? 'bg-primary text-primary-fg'
                  : 'bg-primary/25 text-primary-text'
              }`}
            >
              {mcpConectada ? 'Conectada' : 'Conectar'}
            </span>
          </button>
        </div>

        {vista === 'director' && !mcpConectada && (
          <button
            type="button"
            onClick={() => setVista('mcp')}
            className="text-xs font-semibold text-primary-text underline underline-offset-2 hover:opacity-80"
          >
            ¿Primera vez? Conectá tu IA en 3 pasos →
          </button>
        )}
      </div>

      {vista === 'mcp' ? (
        <ConexionMarketingMachinePanel
          conectadaInicial={mcpConectada}
          onEstadoCambio={handleEstadoMcpCambio}
        />
      ) : estado !== 'listo' ? (
        <section className="rounded-xl border border-border bg-surface p-6">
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
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-fg hover:bg-primary-hover"
              >
                <Sparkles size={15} aria-hidden="true" />
                Ir a Conectar tu IA (Marketing Machine y Meta Ads)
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
          style={{ height: 'calc(100dvh - 172px)', minHeight: '420px' }}
        />
      )}
    </div>
  );
}
