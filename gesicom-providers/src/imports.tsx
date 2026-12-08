import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, CheckCircle2, ChevronDown, Download, FileSpreadsheet, PartyPopper, PencilLine, UploadCloud } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { fecha, json, numero, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, Section } from './ui';

type Row = { numero: number; datos?: { sku?: string; nombre?: string }; estado: string; error: string | null };
type Job = {
  id: number; archivo: string; estado: string; total: number; procesadas: number; nuevas: number;
  actualizadas: number; omitidas: number; errores: number; columnas: string[]; modo?: string; mapeo?: Record<string, number>;
  muestra?: Row[]; error?: string; created_at: string;
};
const base = '/api/portal-proveedores/importaciones';
const states: Record<string, string> = {
  leyendo: 'Leyendo archivo', mapeo: 'Columnas por revisar', validando: 'Revisando filas', vista_previa: 'Lista para confirmar',
  procesando: 'Importando', completada: 'Completada', cancelada: 'Cancelada', fallida: 'Con errores',
  crear: 'Nuevo', actualizar: 'Actualizar', error: 'Rechazado', omitido: 'Omitido', creado: 'Creado', actualizado: 'Actualizado',
};
const fields: [string, string, boolean][] = [
  ['sku', 'SKU', true], ['nombre', 'Nombre', true], ['precio', 'Precio en Gs.', true], ['stock', 'Stock', true],
  ['categoria', 'Categoría', false], ['descripcion', 'Descripción', false], ['imagenes', 'Enlaces de imágenes', false],
];
const columnas: [string, string, string, boolean][] = [
  ['SKU', 'Tu código interno del producto. No se repite.', 'ART-001', true],
  ['Nombre', 'Cómo se va a ver el producto en las tiendas.', 'Cuaderno A5', true],
  ['Precio en PYG', 'Tu precio de proveedor, solo números.', '42000', true],
  ['Stock', 'Unidades disponibles hoy.', '120', true],
  ['Categoría', 'Opcional. Ayuda a ordenar tu catálogo.', 'Papelería', false],
  ['Descripción', 'Opcional. Medidas, materiales, detalles.', 'Tapa dura, 96 hojas', false],
  ['URLs de imágenes', 'Opcional. Podés dejarla vacía y subir las fotos después.', '', false],
];
const pasos = ['Descargá la plantilla', 'Completala', 'Subí el archivo', 'Revisá y confirmá'];

function Stepper({ current }: { current: number }) {
  return <ol className="stepper" aria-label="Pasos de la importación">
    {pasos.map((label, index) => <li key={label} data-state={index < current ? 'done' : index === current ? 'current' : 'next'} aria-current={index === current ? 'step' : undefined}>
      <span className="stepper-dot">{index < current ? <Check size={15} /> : index + 1}</span>
      <span><small>Paso {index + 1}</small>{label}</span>
    </li>)}
  </ol>;
}

function MapColumns({ job, submit }: { job: Job; submit: (data: Record<string, unknown>) => void }) {
  const [mode, setMode] = useState(job.modo || 'ambos');
  const requiredMapped = fields.filter(([, , required]) => required).every(([key]) => job.mapeo?.[key] !== undefined);
  const [open, setOpen] = useState(!requiredMapped);
  function map(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.delete('modo');
    const mapeo = Object.fromEntries(Array.from(data.entries()).filter(([, value]) => value !== '').map(([key, value]) => [key, Number(value)]));
    submit({ modo: mode, mapeo });
  }
  return <form className="form" onSubmit={map}>
    {requiredMapped
      ? <div className="success"><CheckCircle2 size={19} />Reconocimos las columnas de tu planilla. Ya podés revisar los productos.</div>
      : <div className="hint-box">Tu archivo no tiene los títulos de la plantilla. Indicanos qué columna corresponde a cada dato.</div>}
    <fieldset className="mode-choice">
      <legend>¿Qué querés hacer con esta planilla?</legend>
      {[['ambos', 'Crear y actualizar', 'Los SKU nuevos se crean y los que ya existen se actualizan.'], ['crear', 'Solo crear nuevos', 'Ignora los SKU que ya tenés cargados.'], ['actualizar', 'Solo actualizar', 'Cambia precio, stock u otros datos de SKU existentes.']].map(([value, label, help]) =>
        <label key={value} data-checked={mode === value}><input type="radio" name="modo" value={value} checked={mode === value} onChange={() => setMode(value)} /><span><strong>{label}</strong><small>{help}</small></span></label>)}
    </fieldset>
    <button type="button" className="disclosure" aria-expanded={open} onClick={() => setOpen(!open)}><ChevronDown size={17} />{open ? 'Ocultar columnas' : 'Ver o ajustar columnas'}</button>
    <div className="form-grid map-grid" hidden={!open}>
      {fields.map(([key, label, required]) => <label key={key}>{label}{required && mode !== 'actualizar' ? ' *' : ''}<select name={key} required={key === 'sku' || (required && mode !== 'actualizar')} defaultValue={job.mapeo?.[key] ?? ''}>
        <option value="">No está en mi archivo</option>{job.columnas.map((column, idx) => <option value={idx} key={idx}>{column || 'Columna ' + (idx + 1)}</option>)}
      </select></label>)}
    </div>
    <div className="actions"><button className="button primary">Revisar productos</button></div>
  </form>;
}

function ImportDetail({ job, action, edit, setEdit, done }: { job: Job; action: (operation: string, data?: Record<string, unknown>) => void; edit: boolean; setEdit: (value: boolean) => void; done: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [cancel, setCancel] = useState(false);
  const mapping = job.estado === 'mapeo' || (job.estado === 'vista_previa' && edit);
  const listos = job.nuevas + job.actualizadas;
  return <section className="panel content-panel import-detail">
    <div className="import-title"><span className="tile-icon"><FileSpreadsheet size={21} /></span><div><h2>{job.archivo}</h2><p>{states[job.estado]}</p></div></div>
    {job.error && <Feedback error={job.error} />}
    {mapping && <MapColumns key={job.id + ':' + job.estado} job={job} submit={data => { setEdit(false); action('validar', data); }} />}
    {['leyendo', 'validando', 'procesando'].includes(job.estado) && <div className="import-progress" aria-live="polite">
      <progress aria-label="Avance de la importación" {...(job.estado === 'procesando' ? { value: job.procesadas, max: job.total || 1 } : {})} />
      <span>{job.estado === 'procesando' ? numero.format(job.procesadas) + ' de ' + numero.format(job.total) + ' filas importadas. Podés salir de esta página, te avisamos al terminar.' : job.estado === 'leyendo' ? 'Leyendo tu planilla…' : 'Revisando cada fila…'}</span>
    </div>}
    {job.estado === 'completada' && <div className="import-done"><PartyPopper size={28} /><div><strong>¡Importación terminada!</strong><p>Los productos nuevos quedan en revisión de Gesicom antes de publicarse.</p></div></div>}
    {['vista_previa', 'procesando', 'completada', 'fallida'].includes(job.estado) && !mapping && <>
      {job.estado === 'vista_previa' && <p className="help-lead">Esto es lo que va a pasar cuando confirmes. Todavía no se cambió nada.</p>}
      <dl className="result-strip">
        {[['Nuevos', job.nuevas, 'green'], ['Se actualizan', job.actualizadas, 'blue'], ['Sin cambios', job.omitidas, ''], ['Con errores', job.errores, 'red']].map(([label, value, tone]) => <div key={label} data-tone={tone}><dt>{label}</dt><dd>{numero.format(Number(value))}</dd></div>)}
      </dl>
      {!!job.muestra?.length && <div className="table-scroll" tabIndex={0} aria-label="Muestra de filas"><table>
        <thead><tr><th>Fila</th><th>SKU</th><th>Nombre</th><th>Resultado</th></tr></thead>
        <tbody>{job.muestra.map(row => <tr key={row.numero}><td>{row.numero}</td><td>{row.datos?.sku || '—'}</td><td>{row.datos?.nombre || '—'}</td><td>{row.error ? <span className="badge red">{row.error}</span> : <span className="badge">{states[row.estado]}</span>}</td></tr>)}</tbody>
      </table></div>}
    </>}
    <div className="actions">
      {job.estado === 'vista_previa' && !mapping && <><button className="button primary" disabled={!listos} onClick={() => setConfirm(true)}><Check size={17} />Confirmar e importar {numero.format(listos)} productos</button><button className="button secondary" onClick={() => setEdit(true)}><PencilLine size={16} />Ajustar columnas</button></>}
      {!!job.errores && <a className="button secondary" href={base + '/' + job.id + '/errores.csv'}><Download size={17} />Descargar filas con errores</a>}
      {['completada', 'fallida', 'cancelada'].includes(job.estado) && <button className="button secondary" onClick={done}><UploadCloud size={17} />Subir otra planilla</button>}
      {['leyendo', 'mapeo', 'validando', 'vista_previa'].includes(job.estado) && <button className="button subtle" onClick={() => setCancel(true)}>Cancelar</button>}
    </div>
    {confirm && <Dialog title="Confirmar importación" close={() => setConfirm(false)}><p>Vamos a importar {numero.format(listos)} productos. Los nuevos pasan a revisión antes de publicarse.</p><div className="actions"><button className="button secondary" onClick={() => setConfirm(false)}>Volver</button><button className="button primary" onClick={() => { setConfirm(false); action('confirmar'); }}>Importar productos</button></div></Dialog>}
    {cancel && <Dialog title="Cancelar importación" close={() => setCancel(false)}><p>Se descarta esta planilla. No se cambia ningún producto.</p><div className="actions"><button className="button secondary" onClick={() => setCancel(false)}>Volver</button><button className="button primary" onClick={() => { setCancel(false); action('cancelar'); }}>Cancelar importación</button></div></Dialog>}
  </section>;
}

export function Imports() {
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const jobs = usePortal<Job[]>('/importaciones');
  const detail = usePortal<Job>(id ? '/importaciones/' + id : null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const [downloaded, setDownloaded] = useState(() => { try { return localStorage.getItem('gp-plantilla') === '1'; } catch { return false; } });
  const [error, setError] = useState<Error | null>(null);
  const key = useRef('');
  const input = useRef<HTMLInputElement>(null);
  const refreshDetail = detail.refresh;
  const refreshJobs = jobs.refresh;
  const estado = detail.data?.estado;

  useEffect(() => {
    if (!id || !['leyendo', 'validando', 'procesando'].includes(estado || '')) return;
    const timer = window.setInterval(refreshDetail, 2200);
    return () => window.clearInterval(timer);
  }, [id, estado, refreshDetail]);

  useEffect(() => { if (estado) refreshJobs(); }, [estado, refreshJobs]);

  function markDownloaded() {
    setDownloaded(true);
    try { localStorage.setItem('gp-plantilla', '1'); } catch { /* sin almacenamiento */ }
  }

  function select(next: File | null) {
    setError(null);
    if (next && !/\.(xlsx|csv)$/i.test(next.name)) { setError(new Error('Subí un archivo Excel (.xlsx) o CSV.')); return; }
    setFile(next);
    key.current = Array.from(crypto.getRandomValues(new Uint8Array(16)), part => part.toString(16).padStart(2, '0')).join('');
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('archivo', file);
      const result = await portal<Job>('/importaciones', { method: 'POST', body, headers: { 'Idempotency-Key': key.current } });
      setParams({ id: String(result.id) });
      setFile(null);
      refreshJobs();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  async function action(operation: string, data: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await portal('/importaciones/' + id + '/' + operation, json('POST', data)); refreshDetail(); }
    catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  const current = id ? (estado === 'completada' ? 4 : 3) : file ? 2 : downloaded ? 1 : 0;
  return <>
    <Section title="Cargar productos con Excel" description="Ideal si tenés muchos productos. Seguí estos pasos: descargá la plantilla, completala y subila." />
    <Stepper current={current} />
    {error && <Feedback error={error} />}
    {id ? <>
      <button className="button subtle back-link" onClick={() => { setParams({}); setEdit(false); }}><ArrowLeft size={17} />Volver al inicio de la importación</button>
      {detail.error ? <Feedback error={detail.error} retry={refreshDetail} /> : detail.data?.id !== Number(id) ? <Loading /> : <ImportDetail key={id} job={detail.data} action={action} edit={edit} setEdit={setEdit} done={() => setParams({})} />}
    </> : <div className="import-steps">
      <section className="panel step-card" data-done={downloaded}>
        <header><span className="step-number">{downloaded ? <Check size={18} /> : 1}</span><div><h2>Descargá la plantilla</h2><p>Es un Excel con las columnas que necesitamos y una fila de ejemplo.</p></div></header>
        <a href={base + '/plantilla.xlsx'} className="button primary big" onClick={markDownloaded}><Download size={19} />Descargar plantilla Excel</a>
      </section>

      <section className="panel step-card" data-done={downloaded && !!file}>
        <header><span className="step-number">{file ? <Check size={18} /> : 2}</span><div><h2>Completala con tus productos</h2><p>Una fila por producto. Las columnas marcadas en naranja son obligatorias.</p></div></header>
        <div className="table-scroll"><table className="columns-guide">
          <thead><tr><th>Columna</th><th>Qué poner</th><th>Ejemplo</th></tr></thead>
          <tbody>{columnas.map(([name, help, sample, required]) => <tr key={name}><td><span className={'col-chip' + (required ? ' required' : '')}>{name}</span></td><td>{help}</td><td><code>{sample || '—'}</code></td></tr>)}</tbody>
        </table></div>
        <p className="help">El precio va sin puntos ni “Gs.”: escribí 42000, no 42.000. Para actualizar precios o stock, usá el mismo SKU.</p>
      </section>

      <section className="panel step-card">
        <header><span className="step-number">3</span><div><h2>Subí tu planilla</h2><p>Antes de cambiar algo, te mostramos un resumen para que lo confirmes.</p></div></header>
        <form className="import-drop" data-dragging={dragging} data-file={!!file} onSubmit={event => { event.preventDefault(); void upload(); }} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); select(event.dataTransfer.files[0] || null); }}>
          <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" aria-label="Planilla para importar" onChange={event => select(event.target.files?.[0] || null)} />
          {file ? <>
            <div className="tile-icon"><FileSpreadsheet size={24} /></div>
            <strong>{file.name}</strong><small>{numero.format(Math.max(1, Math.round(file.size / 1024)))} KB</small>
            <div className="actions"><button type="button" className="button secondary" onClick={() => input.current?.click()}>Cambiar archivo</button><button className="button primary" disabled={busy}>{busy ? 'Subiendo…' : 'Subir y revisar'}</button></div>
          </> : <>
            <div className="tile-icon"><UploadCloud size={24} /></div>
            <strong>Arrastrá tu archivo acá</strong><p>o</p>
            <button type="button" className="button secondary" onClick={() => input.current?.click()}>Elegir archivo</button>
            <small>Excel (.xlsx) o CSV · hasta 8 MB</small>
          </>}
        </form>
      </section>
    </div>}
    <section><h2 className="history-title">Planillas anteriores</h2>
      {jobs.loading && !jobs.data ? <Loading /> : jobs.error ? <Feedback error={jobs.error} retry={refreshJobs} /> : <div className="panel">
        {jobs.data?.length ? <div className="table-scroll" tabIndex={0} aria-label="Historial de importaciones"><table>
          <thead><tr><th>Archivo</th><th>Fecha</th><th>Estado</th><th className="num">Filas</th><th className="num">Nuevos</th><th className="num">Actualizados</th><th className="num">Errores</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{jobs.data.map(job => <tr key={job.id}><td>{job.archivo}</td><td>{fecha.format(new Date(job.created_at))}</td><td><span className="badge">{states[job.estado]}</span></td><td className="num">{numero.format(job.total)}</td><td className="num">{numero.format(job.nuevas)}</td><td className="num">{numero.format(job.actualizadas)}</td><td className="num">{numero.format(job.errores)}</td><td><button className="button subtle" onClick={() => { setEdit(false); setParams({ id: String(job.id) }); }}>Ver</button></td></tr>)}</tbody>
        </table></div> : <Empty title="Todavía no subiste planillas" description="Cuando subas una, vas a poder seguir su avance desde acá." />}
      </div>}
    </section>
  </>;
}
