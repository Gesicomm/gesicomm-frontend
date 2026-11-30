import { useState } from 'react';
import { apiBaseURL } from '../../utils/apiBase';
import './instruccionesCatalogo.css';

const ejemplo = JSON.stringify({
  evento: 'producto.upsert',
  datos: { sku: 'REM-001', nombre: 'Remera de algodón', precio: 85000, stock: 12 },
}, null, 2);

export default function InstruccionesCatalogo() {
  const [aviso, setAviso] = useState('');
  const base = new URL(apiBaseURL(), window.location.origin).href;
  const webhook = `${base}/integraciones/productos/v1/webhook`;

  async function copiarUrl() {
    try {
      await navigator.clipboard.writeText(webhook);
      setAviso('URL copiada.');
    } catch {
      setAviso('Seleccioná la URL para copiarla.');
    }
  }

  return <div className="catalogo-conexion">
    <p>Enviá productos desde tu sistema o automatización mediante un POST a esta URL.</p>
    <div className="catalogo-conexion__url">
      <code>{webhook}</code>
      <button type="button" onClick={copiarUrl}>Copiar URL</button>
    </div>
    {aviso && <p role="status">{aviso}</p>}
    <details>
      <summary>Ver ejemplo y carga por lotes</summary>
      <p>Usá <code>Authorization: Bearer TU_API_KEY</code> y <code>Content-Type: application/json</code>. Guardá la clave en los secretos de tu sistema.</p>
      <pre>{ejemplo}</pre>
      <p>Para la primera carga, usá <code>producto.lote</code> con <code>datos.productos</code>. Podés enviar hasta 200 productos y 2 MB por solicitud. Mantené el mismo SKU para actualizar el mismo producto.</p>
      <p>Para cambios puntuales también podés enviar <code>producto.stock</code>, <code>producto.precio</code> o <code>producto.baja</code> con el SKU.</p>
    </details>
  </div>;
}
