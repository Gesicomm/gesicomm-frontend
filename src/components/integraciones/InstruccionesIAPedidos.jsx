import { useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function InstruccionesIAPedidos({ endpoint, ejemplo }) {
  const [estado, setEstado] = useState('');
  const vistaRef = useRef(null);
  const textoRef = useRef(null);

  const instrucciones = `Ayudame a conectar una web que ya recibe pedidos con Gesicom. Quiero mantener mi web, su checkout y su forma de cobrar. Voy a usar Gesicom para gestionar los pedidos de la tienda que elegí en Integraciones. No necesito publicar una tienda en Gesicom ni importar productos para empezar.

1. Primero averiguá en qué plataforma está hecha mi web, dónde se guardan los pedidos, cuándo se consideran listos para enviar y si tengo acceso al servidor o a una API de pedidos. Si tenés acceso al proyecto, revisá ese flujo antes de proponer cambios. Si no, pedime solo esos datos. No me pidas claves reales ni datos de clientes.
2. Si mi plataforma ya emite un webhook de pedido, explicame cómo conectarlo a un receptor en mi servidor o a una automatización que valide el evento, adapte el JSON y mande el pedido a Gesicom. Usá el mecanismo de autenticación o firma de mi plataforma si está disponible.
3. Si no hay webhook pero puedo modificar el servidor, explicame cómo crear un envío al guardar el pedido correctamente, fuera de la respuesta del checkout. Usá una cola o un registro persistente de pendientes para que una caída de Gesicom no interrumpa la compra. Si no puedo modificar el servidor pero mi plataforma tiene una API de pedidos, proponé una consulta periódica de pedidos nuevos con paginación y un marcador durable. Si tampoco existe esa API, identificá qué exportación o acceso hace falta.

Contrato de Gesicom
- En Configuración → Integraciones, seleccioná mi tienda, creá una conexión externa y generá una API Key con permiso orders:write.
- Método y URL: POST ${endpoint}
- Headers: Authorization: Bearer <GESICOM_API_KEY> y Content-Type: application/json.
- Guardá GESICOM_API_KEY en variables de entorno o en los secretos de la automatización. Dejá un marcador en el código de ejemplo y mantené la clave fuera del navegador y de los logs.
- Enviá el ID real y estable de mi pedido en external_order_id. Usá el mismo valor en el header Idempotency-Key y repetí el mismo cuerpo si hay que reintentar la creación. Si devuelve 409, revisá el conflicto antes de reintentar. Reintentá fallos de red, 429 y errores 5xx con espera progresiva.
- Mapeá el nombre del comprador y los ítems con nombre, cantidad y precio unitario. Incluí SKU cuando exista, además de teléfono, dirección, moneda, costo de envío y datos de pago cuando correspondan. Para vincular los ítems a productos existentes, usá SKUs estables. Si Gesicom administra el stock, revisá la vinculación antes de confirmar pedidos.

Ejemplo ficticio de JSON (PYG):
${ejemplo}

Dame instrucciones paso a paso para mi plataforma, el código o la configuración que tendría que crear y una prueba con un pedido ficticio. Incluí cómo verificarlo en Pedidos sincronizados y Gestión Comercial y cómo confirmar que reenviarlo no crea un duplicado.`;

  async function copiarInstrucciones() {
    try {
      await navigator.clipboard.writeText(instrucciones);
      setEstado('copiado');
    } catch {
      if (vistaRef.current) vistaRef.current.open = true;
      textoRef.current?.focus();
      textoRef.current?.select();
      setEstado('manual');
    }
  }

  return (
    <section className="oms-ai-instrucciones" aria-label="Instrucciones para IA">
      <div className="oms-ai-instrucciones__encabezado">
        <div>
          <h4 className="oms-canal-card-title">Conectá tu web con ayuda de IA</h4>
          <p>Pegá estas instrucciones en tu asistente de IA para que te guíe según cómo está hecha tu web. El objetivo es enviar pedidos a Gesicom desde el checkout que ya usás.</p>
        </div>
        <button type="button" className="oms-btn" onClick={copiarInstrucciones}>
          {estado === 'copiado' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          Copiar instrucciones para IA
        </button>
      </div>
      <div className="oms-ai-instrucciones__estado" role="status">
        {estado === 'copiado' && 'Instrucciones copiadas.'}
        {estado === 'manual' && 'El texto está seleccionado para que puedas copiarlo.'}
      </div>
      <details ref={vistaRef}>
        <summary>Ver instrucciones antes de copiar</summary>
        <textarea ref={textoRef} aria-label="Texto de las instrucciones para IA" readOnly rows={9} value={instrucciones} />
      </details>
    </section>
  );
}
