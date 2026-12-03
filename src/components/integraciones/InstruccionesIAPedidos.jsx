import { useRef, useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';

const SIN_WEBHOOK = '<la URL de webhook que te muestra Gesicom al crear la conexión>';

export function armarInstruccionesIA({ endpoint, webhookUrl, ejemplo, nombreConexion }) {
  const urlWebhook = webhookUrl || SIN_WEBHOOK;
  return `Necesito tu ayuda para conectar mi web de ventas con Gesicom.

QUÉ ES GESICOM Y QUÉ QUIERO LOGRAR
Gesicom es el sistema donde gestiono mis pedidos: confirmación con el cliente, armado, envío por courier, cobro contra entrega y reportes. Yo ya vendo en mi propia web o tienda online y quiero seguir usándola tal cual, con su checkout y su forma de cobrar. Lo único que quiero es que cada pedido nuevo que entra en mi web aparezca automáticamente en Gesicom, sin cargarlo a mano.${nombreConexion ? `\nEn Gesicom ya creé la conexión "${nombreConexion}".` : ''}

CÓMO TENÉS QUE GUIARME
1. Antes de proponer nada, preguntame en qué está hecha mi web (por ejemplo Tiendanube, WordPress, Wix, una web programada a medida, un formulario, etc.), si puedo modificar su código o su servidor, y si la plataforma puede enviar webhooks o conectarse con Make, Zapier o n8n. No me pidas claves reales ni datos de clientes.
2. Elegí el camino más simple para mi caso entre los dos de abajo y explicámelo paso a paso, con capturas o nombres de menú de mi plataforma cuando los conozcas. Hablame en lenguaje simple: no soy programador.
3. Dame el código o la configuración exacta que tengo que pegar, con marcadores en lugar de las claves.
4. Terminá con una prueba usando un pedido ficticio y decime cómo verificar que llegó.

CAMINO A — WEBHOOK (recomendado si mi plataforma o una herramienta como Make, Zapier o n8n puede avisar cuando entra un pedido)
- URL a la que hay que enviar cada pedido: ${urlWebhook}
- Método POST, con el header Content-Type: application/json y el pedido en el cuerpo como JSON.
- Autenticación (elegí una):
  · Header X-Webhook-Secret con el secreto entrante. Lo genero en Gesicom → Integraciones → mi conexión → Webhooks → "Generar secreto entrante" y se muestra una sola vez.
  · O una firma HMAC-SHA256 del cuerpo tal cual se envía, en hex o base64, en el header X-Webhook-Signature.
- Si la plataforma manda un identificador único por evento, enviarlo en X-Webhook-Event-Id: así un reintento no duplica el pedido.
- Si mi plataforma no puede enviar el JSON con el formato de Gesicom, no hace falta transformarlo: en Gesicom → Webhooks → "Mapeo de campos" puedo pegar un JSON que indica dónde está cada dato en el JSON de mi plataforma, con rutas separadas por punto. Si me conviene, armame ese JSON. Claves disponibles: external_order_id, external_order_number, created_at, customer.name, customer.first_name, customer.last_name, customer.phone, customer.email, customer.document, customer.ruc, shipping_address.department, shipping_address.city, shipping_address.address, shipping_address.reference, shipping_address.maps_url, items (ruta a la lista de productos), items_map (dentro de cada producto: sku, name, quantity, unit_price, discount, external_product_id), currency, shipping_cost, discount_total, total, payment_method, payment_status, external_status y notes.
  Ejemplo de mapeo: {"external_order_id": "id", "customer.first_name": "billing.first_name", "customer.last_name": "billing.last_name", "customer.phone": "billing.phone", "shipping_address.city": "shipping.city", "shipping_address.address": "shipping.address_1", "items": "line_items", "items_map": {"sku": "sku", "name": "name", "quantity": "quantity", "unit_price": "price"}, "total": "total"}

CAMINO B — API (si tengo un servidor propio y alguien puede programar)
- POST ${endpoint}
- Headers: Authorization: Bearer <GESICOM_API_KEY>, Content-Type: application/json e Idempotency-Key con el mismo valor que external_order_id.
- La API Key la genero en Gesicom → Integraciones → mi conexión → Credenciales, con el permiso orders:write. Guardala en variables de entorno o en los secretos de la automatización. Nunca la pongas en el HTML ni en JavaScript del navegador, porque cualquiera podría verla.
- Enviar el pedido después de que se guardó bien en mi web, sin frenar la compra del cliente si Gesicom no responde: dejarlo en una cola o en una lista de pendientes y reintentar con espera progresiva ante fallos de red, 429 o 5xx.

FORMATO DEL PEDIDO (vale para los dos caminos)
- Obligatorios: external_order_id (el ID real y estable del pedido en mi web), customer.name (o first_name y last_name) e items con name, quantity y unit_price.
- Muy recomendados: customer.phone, shipping_address (department, city, address, reference), shipping_cost, total, payment_method y payment_status ("paid" si ya está cobrado, "pending" si se cobra contra entrega).
- sku en cada producto: si coincide con el SKU del producto en Gesicom, se vincula solo y se calcula la ganancia real.
- Moneda: currency "PYG" (guaraníes, sin decimales) salvo que mi web venda en otra moneda.

Ejemplo de pedido ficticio:
${ejemplo}

QUÉ RESPONDE GESICOM
- 201: pedido creado. 200 con duplicate o idempotent_replay: ya existía y no se duplicó.
- 400: falta un dato o tiene un formato inválido; la respuesta trae "detalles" con el campo.
- 401: secreto, firma o API Key incorrectos.
- 409: ya existe un pedido con ese external_order_id pero con datos distintos.

DESPUÉS DE CREADO
Un pedido que ya entró no cambia de productos ni de total desde la web: si hay que modificarlo, se hace en Gesicom. Desde la web sí se pueden mandar, con el mismo external_order_id, la cancelación (external_status "cancelled"), el cambio de estado de pago y una corrección de dirección mientras el pedido no salió con el courier.

CÓMO VERIFICAR
El pedido de prueba tiene que aparecer en Gesicom → Integraciones → mi conexión → Pedidos sincronizados y también en Gestión Comercial. Si no aparece, revisá Historial y errores en la misma conexión: ahí figura el motivo. Reenviá el mismo pedido y confirmá que no se crea un duplicado. Recordame cancelar el pedido de prueba en Gestión Comercial al terminar.`;
}

export default function InstruccionesIAPedidos({ endpoint, webhookUrl, ejemplo, nombreConexion, destacado = false }) {
  const [estado, setEstado] = useState('');
  const vistaRef = useRef(null);
  const textoRef = useRef(null);

  const instrucciones = armarInstruccionesIA({ endpoint, webhookUrl, ejemplo, nombreConexion });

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
    <section
      className={`oms-ai-instrucciones${destacado ? ' oms-ai-instrucciones--destacado' : ''}`}
      aria-label="Instrucciones para conectar tu web con ayuda de IA"
    >
      <div className="oms-ai-instrucciones__encabezado">
        <div>
          <h3 className="oms-canal-card-title oms-ai-instrucciones__titulo">
            <Sparkles size={18} aria-hidden="true" />
            Conectá tu web con ayuda de IA
          </h3>
          <p>
            Copiá estas instrucciones y pegalas en ChatGPT, Claude o el asistente que uses. Le explican qué es Gesicom
            y cómo configurar tu web o tienda online para que cada pedido nuevo caiga acá solo, por webhook o por API.
            {webhookUrl ? ' Ya incluyen la URL de esta conexión.' : ' Creá la conexión primero y copialas desde ahí: así incluyen tu URL.'}
          </p>
        </div>
        <button type="button" className="oms-btn oms-btn-primary" onClick={copiarInstrucciones}>
          {estado === 'copiado' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {estado === 'copiado' ? 'Instrucciones copiadas' : 'Copiar instrucciones para IA'}
        </button>
      </div>
      <div className="oms-ai-instrucciones__estado" role="status">
        {estado === 'copiado' && 'Listo. Pegalas en tu asistente de IA.'}
        {estado === 'manual' && 'El texto está seleccionado para que puedas copiarlo.'}
      </div>
      <details ref={vistaRef}>
        <summary>Ver instrucciones antes de copiar</summary>
        <textarea ref={textoRef} aria-label="Texto de las instrucciones para IA" readOnly rows={12} value={instrucciones} />
      </details>
    </section>
  );
}
