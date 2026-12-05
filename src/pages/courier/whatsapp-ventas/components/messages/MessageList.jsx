import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, PackageCheck, Zap } from 'lucide-react';
import { mismoDia, separadorDia, guaranies } from '../../utils/formato';
import { useVirtualMessages } from '../../hooks/useVirtualMessages';
import { MessageBubble } from './MessageBubble';

const CERCA_DEL_FINAL = 120;
const PEDIR_ANTERIORES = 400;

const claveDe = (f) => f.clave;
function estimar(f) {
  if (f.tipo !== 'mensaje') return 40;
  const m = f.m;
  const mime = m.media?.mime || '';
  const media = !m.media ? 0 : (/^(image|video)/.test(mime) || ['image', 'video', 'sticker'].includes(m.tipo) ? 290 : 70);
  return (f.dia ? 44 : 0) + media + 34 + 20 * Math.ceil(String(m.texto || '').length / 48);
}

/**
 * Historial del chat, virtualizado: solo se montan los mensajes que se ven
 * (alturas variables medidas con ResizeObserver), así un chat de miles de
 * mensajes se desplaza igual que uno corto.
 * - Al final de la conversación lo nuevo baja solo; si la persona está
 *   leyendo arriba, no se la mueve y aparece "N mensajes nuevos".
 * - Fuera del final se ancla la primera fila visible: al anteponer mensajes
 *   anteriores o cuando una foto de arriba termina de cargar, nada salta.
 * - Intercala los indicadores internos: pedidos registrados y flujos enviados.
 */
export function MessageList({ mensajes, marcadores = [], hayAnteriores, cargandoAnteriores, cargarAnteriores, alReintentar, alPosicion }) {
  const ref = useRef(null);
  const alFinal = useRef(true);
  const ancla = useRef(null);
  const ultimoId = useRef(null);
  const [nuevos, setNuevos] = useState(0);

  const filas = useMemo(() => {
    const desde = mensajes.length ? Date.parse(mensajes[0].fecha) : 0;
    const extras = marcadores.filter((x) => !hayAnteriores || Date.parse(x.fecha) >= desde).map((x) => ({ ...x, marcador: true }));
    const items = [...mensajes, ...extras].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
    const r = [];
    if (cargandoAnteriores) r.push({ clave: 'cargando', tipo: 'cargando' });
    else if (!hayAnteriores && mensajes.length) r.push({ clave: 'inicio', tipo: 'inicio' });
    items.forEach((m, i) => r.push({
      clave: m.marcador ? `mk-${m.clave}` : `m-${m.solicitud || m.id}`,
      tipo: m.marcador ? 'marcador' : 'mensaje',
      m,
      dia: i === 0 || !mismoDia(items[i - 1].fecha, m.fecha),
    }));
    return r;
  }, [mensajes, marcadores, hayAnteriores, cargandoAnteriores]);

  const v = useVirtualMessages({ filas, clave: claveDe, estimar, scrollRef: ref, desdeElFinal: alFinal.current });

  const bajar = useCallback(() => {
    alFinal.current = true; ancla.current = null;
    setNuevos(0);
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
    alPosicion?.(true);
  }, [alPosicion]);

  // Después de cada render: mensajes nuevos y anclaje del scroll.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ultimo = mensajes[mensajes.length - 1];
    if (ultimo && ultimo.id !== ultimoId.current) {
      const propio = ultimo.direccion === 'saliente' && String(ultimo.id).startsWith('tmp-');
      if (propio || ultimoId.current === null) { alFinal.current = true; ancla.current = null; }
      else if (!alFinal.current && ultimoId.current !== undefined) setNuevos((n) => n + 1);
    }
    ultimoId.current = ultimo?.id ?? null;
    if (alFinal.current) {
      if (el.scrollHeight - el.clientHeight - el.scrollTop > 1) el.scrollTop = el.scrollHeight;
    } else if (ancla.current) {
      const i = v.indice.get(ancla.current.clave);
      if (i != null) {
        const y = v.offsets[i] + ancla.current.delta;
        if (Math.abs(el.scrollTop - y) > 1) el.scrollTop = y;
      }
    }
  });

  const alDesplazar = () => {
    const el = ref.current;
    const final = el.scrollHeight - el.scrollTop - el.clientHeight < CERCA_DEL_FINAL;
    if (final !== alFinal.current) alPosicion?.(final);
    alFinal.current = final;
    if (final) { setNuevos(0); ancla.current = null; } else {
      const i = Math.min(filas.length - 1, v.offsets.findIndex((o, j) => v.offsets[j + 1] > el.scrollTop));
      if (i >= 0) ancla.current = { clave: filas[i].clave, delta: el.scrollTop - v.offsets[i] };
    }
    v.alDesplazar();
    if (el.scrollTop < PEDIR_ANTERIORES && hayAnteriores && !cargandoAnteriores) cargarAnteriores();
  };

  return (
    <div className="wv-messages-wrap">
      <div ref={ref} className="wv-messages" onScroll={alDesplazar} role="log" aria-live="polite" aria-relevant="additions">
        <div style={{ height: v.arriba }} aria-hidden="true" />
        {filas.slice(v.inicio, v.fin).map((f) => (
          <div key={f.clave} data-fila={f.clave} ref={v.medir} className="wv-row">
            {f.tipo === 'cargando' && <p className="wv-empty" role="status">Cargando mensajes anteriores…</p>}
            {f.tipo === 'inicio' && <p className="wv-history-start">Inicio de la conversación</p>}
            {f.dia && <div className="wv-day"><span>{separadorDia(f.m.fecha)}</span></div>}
            {f.tipo === 'marcador' && (
              <div className="wv-marker">
                {f.m.tipo === 'pedido' ? <PackageCheck size={15} aria-hidden="true" /> : <Zap size={15} aria-hidden="true" />}
                {f.m.tipo === 'pedido'
                  ? <button type="button" onClick={f.m.alAbrir}>Pedido {f.m.pedido.numero} registrado{f.m.pedido.monto ? ` · ${guaranies(f.m.pedido.monto)}` : ''}</button>
                  : <span>Flujo enviado: {f.m.texto}</span>}
              </div>
            )}
            {f.tipo === 'mensaje' && <MessageBubble mensaje={f.m} alReintentar={alReintentar} />}
          </div>
        ))}
        <div style={{ height: v.abajo }} aria-hidden="true" />
      </div>
      {nuevos > 0 && <button type="button" className="wv-new-chip" onClick={bajar}><ArrowDown size={15} aria-hidden="true" />{nuevos === 1 ? '1 mensaje nuevo' : `${nuevos} mensajes nuevos`}</button>}
    </div>
  );
}
