import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { ChatHeader } from './ChatHeader';
import { MessageList } from '../messages/MessageList';
import { Composer } from '../composer/Composer';
import { AttachmentPreview } from '../composer/AttachmentPreview';
import { LIMITES_POR_DEFECTO, prepararImagen } from '../../utils/archivos';

/** Ventana viva: la ventana de 24 h vence sola aunque no lleguen eventos. */
function useVentana(expiraEn) {
  const [abierta, setAbierta] = useState(() => Boolean(expiraEn && Date.parse(expiraEn) > Date.now()));
  useEffect(() => {
    const restante = expiraEn ? Date.parse(expiraEn) - Date.now() : 0;
    setAbierta(restante > 0);
    if (restante <= 0) return undefined;
    const t = setTimeout(() => setAbierta(false), Math.min(restante, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [expiraEn]);
  return abierta;
}

const borradores = new Map();

const MAX_ADJUNTOS = 10;

export function ChatPanel({ conversacion, chat, marcadores, plantillas, limitesArchivos = LIMITES_POR_DEFECTO, panelAbierto, alAlternarPanel, alVolver, alPosicion }) {
  const ventanaAbierta = useVentana(conversacion?.ventana_expira_en);
  const [adjuntos, setAdjuntos] = useState([]);
  const [arrastrando, setArrastrando] = useState(false);
  const contacto = conversacion?.contacto;
  useEffect(() => { setAdjuntos([]); }, [contacto]);

  // Las fotos grandes (o HEIC/WebP) se achican a JPEG antes de la vista previa.
  const agregar = async (files) => {
    if (!ventanaAbierta) return;
    const listos = await Promise.all([...files].slice(0, MAX_ADJUNTOS).map((f) => prepararImagen(f).catch(() => f)));
    setAdjuntos((a) => [...a, ...listos].slice(0, MAX_ADJUNTOS));
  };
  // Uno por uno y en orden, como WhatsApp (cada archivo es un mensaje).
  const enviarAdjuntos = async (lista) => {
    setAdjuntos([]);
    for (const x of lista) {
      // eslint-disable-next-line no-await-in-loop
      await chat.enviarArchivo(x).catch(() => {});
    }
  };
  if (!conversacion) {
    return <section className="wv-chat wv-chat--empty"><MessageCircle size={46} aria-hidden="true" /><h3>Elegí una conversación</h3><p>Los mensajes nuevos aparecen al instante, sin recargar.</p></section>;
  }
  return (
    <section className={`wv-chat${arrastrando ? ' is-dropping' : ''}`} aria-label={`Chat con ${conversacion.nombre || conversacion.contacto}`}
      onDragOver={(e) => { if (ventanaAbierta && [...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); setArrastrando(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastrando(false); }}
      onDrop={(e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); setArrastrando(false); agregar(e.dataTransfer.files); }}>
      {arrastrando && <div className="wv-drop" aria-hidden="true">Soltá los archivos para enviarlos</div>}
      <ChatHeader conversacion={conversacion} alVolver={alVolver} panelAbierto={panelAbierto} alAlternarPanel={alAlternarPanel} ventanaAbierta={ventanaAbierta} />
      {chat.error && <div className="wv-inline-error" role="alert">{chat.error}</div>}
      {chat.cargando && !chat.mensajes.length
        ? <div className="wv-messages-wrap"><p className="wv-empty" role="status">Cargando mensajes…</p></div>
        : <MessageList key={`lista-${conversacion.contacto}`} mensajes={chat.mensajes} marcadores={marcadores} hayAnteriores={chat.hayAnteriores}
            cargandoAnteriores={chat.cargandoAnteriores} cargarAnteriores={chat.cargarAnteriores} alReintentar={chat.reintentar} alPosicion={alPosicion} />}
      <Composer key={conversacion.contacto} ventanaAbierta={ventanaAbierta} plantillas={plantillas} borradorInicial={borradores.get(conversacion.contacto) || ''}
        alCambiarBorrador={(v) => (v ? borradores.set(conversacion.contacto, v) : borradores.delete(conversacion.contacto))}
        alEnviar={(cuerpo) => chat.enviar({ ...cuerpo, nombre: conversacion.nombre || undefined }, { texto: cuerpo.texto }).catch(() => {})}
        alAdjuntar={agregar} limites={limitesArchivos} />
      {adjuntos.length > 0 && (
        <AttachmentPreview archivos={adjuntos} limites={limitesArchivos} alAgregar={agregar}
          alQuitar={(i) => setAdjuntos((a) => a.filter((_, j) => j !== i))} alCerrar={() => setAdjuntos([])} alEnviar={enviarAdjuntos} />
      )}
    </section>
  );
}
