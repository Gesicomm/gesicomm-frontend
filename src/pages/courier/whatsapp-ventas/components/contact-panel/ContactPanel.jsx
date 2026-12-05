import { useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import { whatsappVentasService, errorDe } from '../../services/whatsappVentas.service';
import { idAleatorio } from '../../utils/ids';
import { nombreDe } from '../../utils/formato';
import { TagEditor } from './TagEditor';
import { FlowPicker } from '../flows/FlowPicker';
import { TemplatesManager } from '../templates/TemplatesManager';
import { OrderList } from '../orders/OrderList';

const PESTANAS = [['cliente', 'Cliente'], ['pedidos', 'Pedidos'], ['flujos', 'Flujos'], ['plantillas', 'Plantillas']];

/**
 * Panel derecho del chat: datos comerciales del contacto (sus pedidos y
 * los flujos ya enviados se piden al backend por contacto, nunca se
 * cargan todos los pedidos del comercio en el navegador).
 */
export function ContactPanel({ conversacion, catalogos, resumen, error, alCerrar, alCrearPedido, alAbrirPedido, alAviso, servicio = whatsappVentasService }) {
  const [pestana, setPestana] = useState('cliente');
  const [ocupado, setOcupado] = useState(false);
  const [abriendo, setAbriendo] = useState(null);
  const contacto = conversacion.contacto;

  const pedidos = resumen?.pedidos || [];
  const ultimoPedido = pedidos[0] || null;
  const campana = conversacion.referencia_anuncio;

  const enviarFlujos = async (faseIds) => {
    setOcupado(true);
    try {
      if (faseIds.length === 1 || !conversacion.id) {
        // Un mensaje: envío directo e idempotente (misma ruta que el chat).
        await servicio.enviar({ para: contacto, nombre: conversacion.nombre || undefined, envio_id: ultimoPedido?.id, fase_id: faseIds[0], solicitud: idAleatorio() });
        alAviso('Mensaje del flujo enviado.');
      } else {
        // Varios: una difusión de un destinatario (orden, reintentos e idempotencia en el backend).
        await servicio.crearDifusion({ clave: idAleatorio(16), tipo: 'flujos', fase_ids: faseIds, seleccion: { tipo: 'conversaciones', ids: [conversacion.id] } });
        alAviso(`Se programaron ${faseIds.length} mensajes en el orden elegido.`);
      }
    } catch (e) { alAviso(errorDe(e)); throw e; } finally { setOcupado(false); }
  };

  const abrirPedido = async (p) => {
    setAbriendo(p.id);
    try { await alAbrirPedido(p); } catch (e) { alAviso(errorDe(e)); } finally { setAbriendo(null); }
  };

  return (
    <aside className="wv-panel" aria-label="Datos del contacto">
      <header className="wv-panel-head">
        <strong>{nombreDe(conversacion)}</strong>
        <button type="button" className="wv-icon-btn" aria-label="Cerrar panel" onClick={alCerrar}><X size={18} /></button>
      </header>
      <nav className="wv-tabs" role="tablist" aria-label="Secciones del contacto">
        {PESTANAS.map(([id, texto]) => <button key={id} type="button" role="tab" aria-selected={pestana === id} className={pestana === id ? 'is-active' : ''} onClick={() => setPestana(id)}>{texto}</button>)}
      </nav>
      <div className="wv-panel-body" role="tabpanel">
        {error && <p className="wv-inline-error" role="alert">{error}</p>}
        {pestana === 'cliente' && (
          <>
            <dl className="wv-facts">
              <div><dt>WhatsApp</dt><dd>+{contacto}</dd></div>
              <div><dt>Origen</dt><dd>{campana ? 'Lead de campaña' : 'Lead orgánico'}{campana?.anuncio_id ? ` · anuncio ${campana.anuncio_id}` : ''}</dd></div>
              <div><dt>Estado comercial</dt><dd>{conversacion.estado_comercial || 'Sin pedido'}</dd></div>
              <div><dt>Pedidos</dt><dd>{resumen ? pedidos.length : '…'}</dd></div>
            </dl>
            <button type="button" className="wv-primary" onClick={() => alCrearPedido({ nombre_cliente: conversacion.nombre || ultimoPedido?.nombre_cliente || '', telefono: contacto })}>
              <PackagePlus size={17} aria-hidden="true" /> Crear pedido
            </button>
            <h4 className="wv-panel-sub">Etiquetas</h4>
            <TagEditor etiquetas={catalogos.etiquetas} seleccionadas={conversacion.etiquetas}
              alGuardar={(ids) => (conversacion.id ? servicio.reemplazarEtiquetas(conversacion.id, ids) : Promise.reject(new Error('La conversación todavía no tiene mensajes.')))} />
          </>
        )}
        {pestana === 'pedidos' && (resumen ? <OrderList pedidos={pedidos} alAbrir={alAbrirPedido ? abrirPedido : null} abriendo={abriendo} /> : <p className="wv-empty" role="status">Cargando…</p>)}
        {pestana === 'flujos' && (
          <>
            {resumen?.seguimientos?.length > 0 && (
              <ul className="wv-sent-list" aria-label="Flujos enviados">
                {resumen.seguimientos.slice(0, 5).map((s) => <li key={s.id}>{s.flujo}{s.fase ? ` · ${s.fase}` : ''}</li>)}
              </ul>
            )}
            <FlowPicker flujos={catalogos.flujos} ocupado={ocupado} unico={!conversacion.id} alEnviar={enviarFlujos} textoBoton="Enviar al contacto" />
          </>
        )}
        {pestana === 'plantillas' && <TemplatesManager plantillas={catalogos.plantillas} alGuardar={catalogos.guardarPlantilla} alEliminar={catalogos.eliminarPlantilla} />}
      </div>
    </aside>
  );
}
