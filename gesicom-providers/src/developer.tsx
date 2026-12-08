import { useState, type FormEvent } from 'react';
import { BookOpen, Check, Code2, Copy, Download, KeyRound, Plus, RefreshCw, Send, ShieldCheck, Zap } from 'lucide-react';
import { fecha, json, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, Section } from './ui';

export type Credential = { id: number; nombre: string; api_key_prefix: string; activo: boolean; scopes: string[] | null; created_at: string; ultima_actividad_at?: string; api_key?: string };
type Connection = { mcp_url: string | null; api_url?: string };
const scopes = { 'products:read': 'Consultar productos', 'products:write': 'Actualizar catálogo', 'orders:read': 'Consultar pedidos', 'orders:write': 'Preparar y despachar pedidos' };

export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { /* el texto queda seleccionable */ }
  }
  return <div className="copy-block">
    <pre tabIndex={0} aria-label={label}><code>{text}</code></pre>
    <button type="button" className="button secondary copy-button" onClick={copy}>{copied ? <><Check size={15} />Copiado</> : <><Copy size={15} />Copiar</>}</button>
  </div>;
}

type Endpoint = [method: string, path: string, scope: string, description: string];
const groups: [string, string, Endpoint[]][] = [
  ['Conexión', 'Comprobá que la clave funciona.', [
    ['GET', '/ping', 'Cualquier clave activa', 'Valida que la clave funcione. Responde { "ok": true }.'],
  ]],
  ['Productos', 'Creá, consultá y dá de baja productos de tu catálogo.', [
    ['GET', '/productos', 'products:read', 'Lista paginada. Acepta pagina, limite (máx. 100), q, estado, categoria y orden.'],
    ['GET', '/productos/{sku}', 'products:read', 'Consulta un producto por tu SKU.'],
    ['POST', '/productos', 'products:write', 'Crea o actualiza un producto (upsert por SKU). Los nuevos pasan por revisión.'],
    ['POST', '/productos/lote', 'products:write', 'Crea o actualiza hasta 200 productos en una sola solicitud.'],
    ['DELETE', '/productos/{sku}', 'products:write', 'Desactiva el producto.'],
  ]],
  ['Stock y precio', 'Valores absolutos: repetir el mismo cambio no lo duplica.', [
    ['PATCH', '/productos/{sku}/stock', 'products:write', 'Establece el stock en unidades. Body: { "stock": 94 }'],
    ['PATCH', '/productos/{sku}/precio', 'products:write', 'Establece tu precio en guaraníes. Body: { "precio": 45000 }'],
  ]],
  ['Catálogos grandes', 'Hasta 3.000 filas, con vista previa antes de aplicar.', [
    ['POST', '/importaciones', 'products:write', 'Sube un lote. Requiere el encabezado Idempotency-Key (12 a 64 caracteres).'],
    ['GET', '/importaciones/{id}', 'products:read', 'Consulta el estado y los conteos de la vista previa.'],
    ['POST', '/importaciones/{id}/validar', 'products:write', 'Valida las filas. Body opcional: { "modo": "crear" | "actualizar" | "ambos" }'],
    ['POST', '/importaciones/{id}/confirmar', 'products:write', 'Aplica los cambios cuando el estado es vista_previa.'],
  ]],
  ['Pedidos', 'Recibí los pedidos que te asigna Gesicom y avisá cuando los despachás.', [
    ['GET', '/pedidos', 'orders:read', 'Lista tus pedidos. Acepta pagina, limite y q.'],
    ['GET', '/pedidos/{id}', 'orders:read', 'Detalle del pedido, sus artículos e historial.'],
    ['PATCH', '/pedidos/{id}/estado', 'orders:write', 'Registra "Preparado" o "Despachado". Body: { "estado": "Despachado", "observaciones": "Guía 123" }'],
  ]],
];

const ejemploProducto = '{\n  "sku": "CUA-001",\n  "nombre": "Cuaderno A5",\n  "precio": 42000,\n  "stock": 120,\n  "categoria": "Papelería",\n  "descripcion": "Tapa dura, 96 hojas",\n  "imagenes": ["https://tu-sitio.com/fotos/cua-001.jpg"]\n}';
const languages: [string, (base: string) => string][] = [
  ['cURL', base => `curl -X POST ${base}/productos \\\n  -H "Authorization: Bearer TU_CLAVE" \\\n  -H "Content-Type: application/json" \\\n  -d '${ejemploProducto.replace(/\n\s*/g, ' ')}'`],
  ['JavaScript', base => `const respuesta = await fetch('${base}/productos', {\n  method: 'POST',\n  headers: {\n    Authorization: 'Bearer ' + process.env.GESICOM_API_KEY,\n    'Content-Type': 'application/json',\n  },\n  body: JSON.stringify(${ejemploProducto.replace(/\n/g, '\n  ')}),\n});\nconsole.log(await respuesta.json());`],
  ['Python', base => `import os, requests\n\nrespuesta = requests.post(\n    "${base}/productos",\n    headers={"Authorization": f"Bearer {os.environ['GESICOM_API_KEY']}"},\n    json=${ejemploProducto.replace(/\n/g, '\n    ')},\n)\nprint(respuesta.json())`],
  ['PHP', base => `$ch = curl_init('${base}/productos');\ncurl_setopt_array($ch, [\n  CURLOPT_POST => true,\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => [\n    'Authorization: Bearer ' . getenv('GESICOM_API_KEY'),\n    'Content-Type: application/json',\n  ],\n  CURLOPT_POSTFIELDS => json_encode([\n    'sku' => 'CUA-001', 'nombre' => 'Cuaderno A5',\n    'precio' => 42000, 'stock' => 120,\n  ]),\n]);\necho curl_exec($ch);`],
];

function mensajeProgramador(base: string) {
  return `Hola. Somos proveedores de Gesicom y queremos conectar nuestro sistema con su API para que los productos, precios, stock y pedidos se sincronicen solos.

API de Gesicom para proveedores
- URL base: ${base}
- Autenticación: encabezado "Authorization: Bearer <CLAVE>" en cada solicitud y "Content-Type: application/json" al enviar datos.
- La clave te la paso por un canal privado (la genero en el portal, en "API de Gesicom").
- Prueba rápida: GET ${base}/ping

Lo principal:
- POST /productos → crea o actualiza un producto por SKU. Obligatorios: sku, nombre, precio (guaraníes, entero) y stock (unidades). Opcionales: categoria, descripcion, imagenes (hasta 20 URLs HTTPS), activo.
- POST /productos/lote → hasta 200 productos por solicitud.
- PATCH /productos/{sku}/stock y /productos/{sku}/precio → valores absolutos.
- GET /pedidos y PATCH /pedidos/{id}/estado ("Preparado" o "Despachado") → pedidos asignados.
- Límite: 600 solicitudes cada 15 minutos por clave. Errores: 400 datos inválidos, 401 clave inválida, 403 sin permiso, 404 no existe, 409 conflicto, 429 demasiadas solicitudes.

Te adjunto la documentación completa y el archivo OpenAPI que descargué del portal.`;
}

export function Developer() {
  const connection = usePortal<Connection>('/conexion');
  const keys = usePortal<Credential[]>('/credenciales');
  const [modal, setModal] = useState<'create' | 'rotate' | 'revoke' | 'secret' | null>(null);
  const [credential, setCredential] = useState<Credential | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [language, setLanguage] = useState(languages[0][0]);
  const [shared, setShared] = useState(false);
  const base = connection.data?.api_url || window.location.origin + '/api/integraciones/productos/v1';

  function close() { if (!busy) { setModal(null); setCredential(null); setError(null); } }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const action = modal === 'create' ? '/credenciales' : '/credenciales/' + credential?.id + (modal === 'rotate' ? '/rotar' : '');
      const init = modal === 'revoke' ? { method: 'DELETE' } : json('POST', { nombre: form.get('nombre'), scopes: form.getAll('scopes') });
      const result = await portal<Credential>(action, init);
      if (result.api_key) { setCredential(result); setModal('secret'); }
      else { setModal(null); setCredential(null); setNotice('Clave revocada.'); }
      keys.refresh();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  async function share() {
    try { await navigator.clipboard.writeText(mensajeProgramador(base)); setShared(true); window.setTimeout(() => setShared(false), 2500); }
    catch { setNotice('No pudimos copiar el mensaje. Descargá la documentación y enviásela a tu programador.'); }
  }

  const active = keys.data?.filter(key => key.activo) || [];
  const code = languages.find(([name]) => name === language)![1](base);
  return <>
    <Section title="API de Gesicom" description="Conectá tu sistema (ERP, inventario o tienda online) para que tus productos, precios, stock y pedidos se actualicen solos, sin cargarlos a mano." />
    {notice && <p className="success" role="status">{notice}</p>}

    <section className="panel api-hero">
      <div>
        <span className="api-kicker"><Code2 size={15} />Para tu equipo técnico</span>
        <h2>¿No programás? Pasale esto a tu programador.</h2>
        <p>Copiá un mensaje con todo lo que necesita y adjuntale la documentación. La clave se la mandás aparte.</p>
      </div>
      <div className="api-hero-actions">
        <button className="button primary big" onClick={share}>{shared ? <><Check size={18} />¡Mensaje copiado!</> : <><Send size={18} />Copiar mensaje para mi programador</>}</button>
        <div className="actions">
          <a className="button secondary" href="/api/portal-proveedores/documentacion" download="api-gesicom-proveedores.md"><BookOpen size={16} />Documentación</a>
          <a className="button secondary" href="/api/portal-proveedores/openapi.json" download><Download size={16} />OpenAPI</a>
        </div>
      </div>
    </section>

    <section className="panel content-panel api-keys">
      <div className="api-section-head">
        <div className="import-title"><span className="tile-icon"><KeyRound size={21} /></span><div><h2>Tus claves de API</h2><p>Cada sistema conectado usa su propia clave. Podés cambiarla o revocarla cuando quieras.</p></div></div>
        <button className="button primary" onClick={() => { setNotice(''); setModal('create'); }}><Plus size={17} />Crear clave</button>
      </div>
      <div className="key-note"><ShieldCheck size={18} /><p>Por seguridad, la clave completa se muestra <strong>una sola vez</strong>, al crearla. Si la perdiste, tocá <strong>Generar nueva</strong>: te mostramos una clave nueva y la anterior deja de funcionar.</p></div>
      {keys.loading && !keys.data ? <Loading /> : keys.error ? <Feedback error={keys.error} retry={keys.refresh} /> : keys.data?.length ? <div className="table-scroll" tabIndex={0} aria-label="Claves"><table>
        <thead><tr><th>Nombre</th><th>Clave</th><th>Permisos</th><th>Último uso</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
        <tbody>{keys.data.map(key => <tr key={key.id}>
          <td><strong>{key.nombre}</strong><br /><small>Creada el {fecha.format(new Date(key.created_at))}</small></td>
          <td><code className="key-prefix">{key.api_key_prefix}••••••••</code></td>
          <td><div className="scope-chips">{(key.scopes || Object.keys(scopes)).map(scope => <span key={scope}>{scopes[scope as keyof typeof scopes] || scope}</span>)}</div></td>
          <td>{key.ultima_actividad_at ? fecha.format(new Date(key.ultima_actividad_at)) : 'Sin uso todavía'}</td>
          <td><span className={'badge ' + (key.activo ? 'green' : '')}>{key.activo ? 'Activa' : 'Revocada'}</span></td>
          <td><div className="actions">{key.activo && <><button className="button subtle" onClick={() => { setCredential(key); setModal('rotate'); }}><RefreshCw size={15} />Generar nueva</button><button className="button subtle" onClick={() => { setCredential(key); setModal('revoke'); }}>Revocar</button></>}</div></td>
        </tr>)}</tbody>
      </table></div> : <Empty title="Todavía no tenés claves" description="Creá una para conectar tu sistema con Gesicom." action={<button className="button primary" onClick={() => setModal('create')}><Plus size={17} />Crear mi primera clave</button>} />}
    </section>

    <section className="panel content-panel api-start">
      <div className="import-title"><span className="tile-icon"><Zap size={21} /></span><div><h2>Empezá en 3 pasos</h2><p>URL base de la API:</p></div></div>
      <CopyBlock label="URL base" text={base} />
      <ol className="api-steps">
        <li data-done={active.length > 0}><span className="step-number">{active.length ? <Check size={17} /> : 1}</span><div><h3>Creá una clave</h3><p>Con los permisos que necesite tu sistema. Enviala en cada solicitud con el encabezado <code>Authorization: Bearer TU_CLAVE</code>.</p></div></li>
        <li><span className="step-number">2</span><div><h3>Probá la conexión</h3><p>Si responde <code>"ok": true</code>, la clave funciona.</p><CopyBlock label="Probar conexión" text={`curl ${base}/ping \\\n  -H "Authorization: Bearer TU_CLAVE"`} /></div></li>
        <li><span className="step-number">3</span><div><h3>Enviá tus productos</h3><p>Usá tu propio código (SKU): si ya existe se actualiza, si no se crea. Precio en guaraníes y stock en unidades.</p>
          <div className="client-tabs" role="tablist" aria-label="Lenguaje">{languages.map(([name]) => <button key={name} role="tab" aria-selected={language === name} onClick={() => setLanguage(name)}>{name}</button>)}</div>
          <CopyBlock label={'Ejemplo en ' + language} text={code} />
        </div></li>
      </ol>
    </section>

    <section className="panel content-panel api-reference">
      <div className="import-title"><span className="tile-icon"><BookOpen size={21} /></span><div><h2>Referencia</h2><p>Todas las rutas son relativas a la URL base. Las respuestas son JSON.</p></div></div>
      {groups.map(([title, description, endpoints]) => <div className="endpoint-group" key={title}>
        <h3>{title}</h3><p>{description}</p>
        <ul>{endpoints.map(([method, path, scope, detail]) => <li key={method + path}>
          <span className={'method ' + method.toLowerCase()}>{method}</span>
          <div><code>{path}</code><p>{detail}</p></div>
          <span className="scope-tag">{scope}</span>
        </li>)}</ul>
      </div>)}
      <div className="endpoint-group">
        <h3>Errores y límites</h3>
        <ul className="error-list">
          {[['400', 'Datos inválidos'], ['401', 'Clave ausente o inválida'], ['403', 'Sin permiso, clave revocada o proveedor suspendido'], ['404', 'No existe'], ['409', 'Conflicto de SKU o de estado'], ['429', 'Demasiadas solicitudes: esperá y reintentá'], ['5xx', 'Error del servidor: reintentá con espera creciente']].map(([status, text]) => <li key={status}><code>{status}</code>{text}</li>)}
        </ul>
        <p className="help">Límite: 600 solicitudes cada 15 minutos por clave.</p>
      </div>
    </section>

    {modal && <Dialog title={{ create: 'Crear clave de API', rotate: 'Generar nueva clave', revoke: 'Revocar clave', secret: 'Tu clave nueva' }[modal]} close={close}>
      {error && <Feedback error={error} />}
      {modal === 'secret' && credential?.api_key ? <div className="form">
        <p>Copiala y guardala en un lugar seguro. <strong>No la vas a poder ver de nuevo.</strong></p>
        <CopyBlock text={credential.api_key} label="Clave" />
        <div className="actions"><button className="button primary" onClick={close}>Ya la guardé</button></div>
      </div> : <form className="form" onSubmit={submit}>
        {modal === 'create' ? <><label>¿Qué sistema la va a usar?<input name="nombre" placeholder="Ej.: Mi ERP, tienda online, inventario" maxLength={150} required /></label><fieldset><legend>Permisos</legend>{Object.entries(scopes).map(([scope, label]) => <label className="checkbox-label" key={scope}><input name="scopes" type="checkbox" value={scope} defaultChecked />{label}</label>)}</fieldset></> :
        <p>{modal === 'rotate' ? `Te vamos a mostrar una clave nueva para "${credential?.nombre}". La anterior deja de funcionar en ese momento, así que actualizala en tu sistema.` : `"${credential?.nombre}" pierde el acceso en cuanto confirmes.`}</p>}
        <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={close}>Cancelar</button><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : modal === 'rotate' ? 'Generar nueva clave' : 'Confirmar'}</button></div>
      </form>}
    </Dialog>}
  </>;
}
