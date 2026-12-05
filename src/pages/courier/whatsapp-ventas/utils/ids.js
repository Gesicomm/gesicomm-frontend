/** Ids aleatorios hex: `solicitud` de envío (idempotencia en el backend) y claves de difusión/pedido. */
export const idAleatorio = (bytes = 24) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (n) => n.toString(16).padStart(2, '0')).join('');
