import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, History, MessageCircle, Plus, X } from 'lucide-react';
import { whatsappVentasService, errorDe } from './services/whatsappVentas.service';
import { conexionWhatsapp } from './realtime/conexion';
import { conversacionesDeEvento } from './store/conversaciones';
import { useConversations } from './hooks/useConversations';
import { useMessages, cacheCompartida } from './hooks/useMessages';
import { useRealtime } from './hooks/useRealtime';
import { useBulkActions } from './hooks/useBulkActions';
import { useCatalogos } from './hooks/useCatalogos';
import { useContactSummary } from './hooks/useContactSummary';
import { ConversationFilters } from './components/conversations/ConversationFilters';
import { ConversationList } from './components/conversations/ConversationList';
import { NewChatDialog } from './components/conversations/NewChatDialog';
import { ChatPanel } from './components/chat/ChatPanel';
import { ContactPanel } from './components/contact-panel/ContactPanel';
import { BulkBar } from './components/bulk-actions/BulkBar';
import { BulkDialog } from './components/bulk-actions/BulkDialog';
import { BulkProgress } from './components/bulk-actions/BulkProgress';

const ESTADO_CONEXION = {
  conectado: ['is-live', 'En vivo'],
  conectando: ['is-pending', 'Conectando…'],
  reconectando: ['is-pending', 'Reconectando…'],
  desconectado: ['is-off', 'Sin conexión en vivo'],
  sin_sesion: ['is-off', 'La sesión venció. Volvé a iniciar sesión.'],
  sin_whatsapp: ['is-off', 'WhatsApp desconectado'],
  sin_permiso: ['is-off', 'Sin permiso para ver los chats'],
};

const mayorVersion = (a, b) => !b || (a && BigInt(a.version ?? -1) > BigInt(b.version ?? -1));
const masNueva = (...cs) => cs.filter(Boolean).reduce((m, c) => (mayorVersion(c, m) ? c : m), null);
const borradorDeChat = (contacto, nombre) => ({ id: null, contacto, nombre: nombre || null, etiquetas: [], no_leidos: 0, ventana_expira_en: null, version: '-1', estado_comercial: null });

/**
 * Bandeja de Venta por WhatsApp: lista | chat | panel del contacto.
 * Todo lo vivo llega por una sola conexión Socket.IO compartida; no hay
 * sondeos ni recargas completas: cada evento actualiza solo lo que toca.
 */
export function WorkspaceWhatsApp({ onVolver, onCrearPedido, onAbrirPedido, servicio = whatsappVentasService, conexion = conexionWhatsapp, limitesArchivos }) {
  const catalogos = useCatalogos(servicio);
  const alBase = useCallback((seq) => conexion.fijarBase(seq), [conexion]);
  const conv = useConversations({ servicio, alBase });
  const bulk = useBulkActions({ filtros: conv.filtrosEfectivos, servicio });
  const [abierta, setAbierta] = useState(null);
  const [recarga, setRecarga] = useState(0);
  const [resumenClave, setResumenClave] = useState(0);
  const [panelAbierto, setPanelAbierto] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1280);
  const [dialogo, setDialogo] = useState(null); // 'nuevo' | 'enviar' | 'etiquetar' | 'historial'
  const [aviso, setAviso] = useState('');
  const chat = useMessages(abierta?.contacto, { servicio, recarga });
  const { resumen, error: errorResumen } = useContactSummary(abierta?.contacto, resumenClave, servicio);

  // La versión más nueva entre la lista, lo último recibido y la respuesta del historial.
  const vista = useMemo(() => masNueva(abierta, abierta?.id ? conv.estado.items[abierta.id] : null, chat.conversacion), [abierta, conv.estado.items, chat.conversacion]);
  const vistaRef = useRef(vista);
  vistaRef.current = vista;

  const etiquetasPorId = useMemo(() => Object.fromEntries(catalogos.etiquetas.map((e) => [e.id, e])), [catalogos.etiquetas]);

  // --- Leído: chat abierto, al final del historial y pestaña visible.
  const enFinal = useRef(true);
  const marcando = useRef(null);
  const marcarLeida = useCallback(() => {
    const c = vistaRef.current;
    if (!c?.id || !c.no_leidos || !enFinal.current || document.visibilityState !== 'visible') return;
    if (marcando.current === `${c.id}:${c.version}`) return;
    marcando.current = `${c.id}:${c.version}`;
    servicio.marcarLeida(c.id).catch(() => { marcando.current = null; });
  }, [servicio]);
  useEffect(() => { marcarLeida(); }, [vista?.id, vista?.no_leidos, marcarLeida]);
  useEffect(() => {
    const alVer = () => marcarLeida();
    document.addEventListener('visibilitychange', alVer);
    return () => document.removeEventListener('visibilitychange', alVer);
  }, [marcarLeida]);
  const alPosicion = useCallback((alFinal) => { enFinal.current = alFinal; if (alFinal) marcarLeida(); }, [marcarLeida]);

  // --- Tiempo real
  const alEvento = useCallback((e) => {
    if (e.tipo === 'resincronizar') {
      // Hubo un hueco que no se pudo recuperar: se recarga lo visible una sola vez.
      cacheCompartida.vaciar();
      conv.recargar();
      setRecarga((k) => k + 1);
      setResumenClave((k) => k + 1);
      return;
    }
    const d = e.datos || {};
    const actual = vistaRef.current;
    for (const c of conversacionesDeEvento(e)) {
      conv.aplicarConversacion(c);
      // Un chat nuevo (sin id) queda vinculado cuando el servidor crea la conversación.
      if (actual && c.contacto === actual.contacto) setAbierta((a) => (a && a.contacto === c.contacto && mayorVersion(c, a) ? c : a));
    }
    if (d.mensaje) chat.aplicarMensaje(d.mensaje);
    if ((e.tipo === 'order.created' || e.tipo === 'flow.execution_updated') && d.contacto === actual?.contacto) setResumenClave((k) => k + 1);
    if (e.tipo === 'bulk.progress' && d.difusion) bulk.aplicarProgreso(d.difusion);
  }, [conv, chat, bulk]);
  const estadoConexion = useRealtime(alEvento, conexion);

  const abrir = useCallback((c) => { enFinal.current = true; setAbierta(c); }, []);

  // Celular: el botón "atrás" del teléfono cierra el chat (vuelve a la lista) en vez de salir del módulo.
  const hayChat = !!abierta;
  useEffect(() => {
    if (!hayChat || typeof window === 'undefined' || !window.matchMedia?.('(max-width: 860px)').matches) return undefined;
    if (!window.history.state?.wvChat) window.history.pushState({ ...(window.history.state || {}), wvChat: true }, '');
    const alAtras = () => { if (!window.history.state?.wvChat) { setAbierta(null); setPanelAbierto(false); } };
    window.addEventListener('popstate', alAtras);
    return () => window.removeEventListener('popstate', alAtras);
  }, [hayChat]);
  const volver = useCallback(() => {
    if (window.history.state?.wvChat) window.history.back(); else setAbierta(null);
  }, []);
  const elegirNuevo = (r) => {
    setDialogo(null);
    const existente = r.conversacion_id && conv.estado.items[r.conversacion_id];
    abrir(existente || (r.conversacion_id ? { ...borradorDeChat(r.contacto, r.nombre), id: r.conversacion_id } : borradorDeChat(r.contacto, r.nombre)));
  };

  // Indicadores internos del chat: pedidos registrados y flujos enviados.
  const marcadores = useMemo(() => [
    ...(resumen?.pedidos || []).map((p) => ({ clave: `p${p.id}`, tipo: 'pedido', fecha: p.creado, pedido: { numero: p.numero && p.numero !== '—' ? p.numero : `#${p.id}`, monto: p.monto }, alAbrir: onAbrirPedido ? () => onAbrirPedido(p).catch((err) => setAviso(errorDe(err))) : undefined })),
    ...(resumen?.seguimientos || []).filter((s) => s.estado !== 'FALLIDO').map((s) => ({ clave: `s${s.id}`, tipo: 'flujo', fecha: s.creado, texto: [s.flujo, s.fase].filter(Boolean).join(' · ') })),
  ], [resumen, onAbrirPedido]);

  const [claseConexion, textoConexion] = ESTADO_CONEXION[estadoConexion] || ESTADO_CONEXION.desconectado;
  const difusionesActivas = Object.values(bulk.difusiones).filter((d) => d.estado === 'en_cola' || d.estado === 'procesando').length;

  return (
    <section className={`wv-workspace${abierta ? ' wv-show-chat' : ''}${panelAbierto && abierta ? ' wv-with-panel' : ''}${bulk.activa ? ' wv-selecting' : ''}`} aria-labelledby="wv-title">
      <header className="wv-topbar">
        <button type="button" className="wv-return" onClick={onVolver}><ArrowLeft size={17} aria-hidden="true" /> Gestión Comercial</button>
        <h2 id="wv-title"><MessageCircle size={20} aria-hidden="true" /> Venta por WhatsApp</h2>
        <span className="wv-spacer" />
        <button type="button" className="wv-outline" onClick={() => setDialogo('historial')}><History size={15} aria-hidden="true" /> Envíos masivos{difusionesActivas > 0 && <b className="wv-badge">{difusionesActivas}</b>}</button>
        <span className={`wv-live ${claseConexion}`} role="status"><i aria-hidden="true" />{textoConexion}</span>
      </header>
      {conv.estado.aviso && <div className="wv-notice" role="status">{conv.estado.aviso}</div>}
      <div className="wv-layout">
        <aside className="wv-inbox" aria-label="Conversaciones">
          <div className="wv-inbox-head">
            <ConversationFilters filtros={conv.filtros} setFiltros={conv.setFiltros} etiquetas={catalogos.etiquetas} conFiltros={conv.conFiltros} limpiar={conv.limpiarFiltros} />
            <button type="button" className="wv-icon-btn wv-new" aria-label="Nuevo chat" title="Nuevo chat" onClick={() => setDialogo('nuevo')}><Plus size={18} /></button>
          </div>
          {conv.estado.actividadFueraDeFiltro > 0 && <button type="button" className="wv-notice wv-notice--action" onClick={conv.recargar}>Hay actividad nueva fuera de la vista actual · Actualizar</button>}
          {bulk.activa && <BulkBar bulk={bulk} visibles={conv.estado.ids} hayMas={conv.estado.hayMas} alEnviar={() => setDialogo('enviar')} alEtiquetar={() => setDialogo('etiquetar')} />}
          <ConversationList lista={conv.lista} estado={conv.estado} activaId={vista?.id} seleccion={bulk.seleccion} todosLosResultados={bulk.todosLosResultados} modoSeleccion={bulk.activa}
            etiquetasPorId={etiquetasPorId} alAbrir={abrir} alSeleccionar={bulk.alternar} cargarMas={conv.cargarMas} recargar={conv.recargar} />
        </aside>
        <ChatPanel conversacion={vista} chat={chat} marcadores={marcadores} plantillas={catalogos.plantillas} limitesArchivos={limitesArchivos || undefined} panelAbierto={panelAbierto}
          alAlternarPanel={() => setPanelAbierto((v) => !v)} alVolver={volver} alPosicion={alPosicion} />
        {vista && panelAbierto && (
          <ContactPanel conversacion={vista} catalogos={catalogos} resumen={resumen} error={errorResumen} servicio={servicio}
            alCerrar={() => setPanelAbierto(false)} alAviso={setAviso}
            alCrearPedido={(cliente) => onCrearPedido?.(cliente)} alAbrirPedido={onAbrirPedido} />
        )}
      </div>
      {(aviso || bulk.error || catalogos.error) && (
        <div className="wv-toast" role="status">
          <span>{aviso || bulk.error || catalogos.error}</span>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setAviso('')}><X size={16} /></button>
        </div>
      )}
      {dialogo === 'nuevo' && <NewChatDialog servicio={servicio} alCerrar={() => setDialogo(null)} alElegir={elegirNuevo} />}
      {(dialogo === 'enviar' || dialogo === 'etiquetar') && (
        <BulkDialog modo={dialogo} bulk={bulk} catalogos={catalogos} alCerrar={() => setDialogo(null)}
          alCreada={(texto, difusion) => { setAviso(texto); setDialogo(difusion ? 'historial' : null); }} />
      )}
      {dialogo === 'historial' && <BulkProgress servicio={servicio} difusiones={bulk.difusiones} alCargar={bulk.cargarLista} alCancelar={bulk.cancelar} alCerrar={() => setDialogo(null)} />}
    </section>
  );
}
