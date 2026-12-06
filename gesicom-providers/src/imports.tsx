import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { fecha, json, portal, usePortal } from './api';
import { Dialog, Empty, Feedback, Loading, Section } from './ui';

type Row = { numero: number; datos?: { sku?: string; nombre?: string }; estado: string; error: string | null };
type Job = {
  id: number; archivo: string; estado: string; total: number; procesadas: number; nuevas: number;
  actualizadas: number; omitidas: number; errores: number; columnas: string[]; modo?: string; mapeo?: Record<string, number>;
  muestra?: Row[]; error?: string; created_at: string;
};
const base = '/api/portal-proveedores/importaciones';
const states: Record<string, string> = {
  leyendo: 'Leyendo archivo', mapeo: 'Columnas por asociar', validando: 'Validando filas', vista_previa: 'Vista previa',
  procesando: 'Importando', completada: 'Completada', cancelada: 'Cancelada', fallida: 'Con errores',
  crear: 'Nuevo', actualizar: 'Actualizar', error: 'Rechazado', omitido: 'Omitido', creado: 'Creado', actualizado: 'Actualizado',
};
const fields = [['sku', 'SKU'], ['nombre', 'Nombre'], ['precio', 'Precio en PYG'], ['stock', 'Stock'], ['categoria', 'Categoría'], ['descripcion', 'Descripción'], ['imagenes', 'URLs de imágenes']];

function MapColumns({ job, submit }: { job: Job; submit: (data: Record<string, unknown>) => void }) {
  const [mode, setMode] = useState(job.modo || 'ambos');
  function map(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    fields.delete('modo');
    const mapeo = Object.fromEntries(Array.from(fields.entries()).filter(([, value]) => value !== '').map(([key, value]) => [key, Number(value)]));
    submit({ modo: mode, mapeo });
  }
  return <form className="form form-grid" onSubmit={map}>
    <label className="span-all">Modo de importación<select name="modo" value={mode} onChange={event => setMode(event.target.value)}>
      <option value="ambos">Crear y actualizar</option><option value="crear">Solo crear</option><option value="actualizar">Solo actualizar</option>
    </select><small>Las celdas vacías conservan los valores existentes. Escribí [BORRAR] para limpiar categoría, descripción o imágenes.</small></label>
    {fields.map(([key, label], index) => <label key={key}>{label}<select name={key} required={index === 0 || (index < 4 && mode !== 'actualizar')} defaultValue={job.mapeo?.[key] ?? ''}>
      <option value="">Sin asociar</option>{job.columnas.map((column, idx) => <option value={idx} key={idx}>{column || 'Columna ' + (idx + 1)}</option>)}
    </select></label>)}
    <div className="span-all actions"><button className="button primary">Validar planilla</button></div>
  </form>;
}

function ImportDetail({ job, action, edit, setEdit }: { job: Job; action: (operation: string, data?: Record<string, unknown>) => void; edit: boolean; setEdit: (value: boolean) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [cancel, setCancel] = useState(false);
  const mapping = job.estado === 'mapeo' || (job.estado === 'vista_previa' && edit);
  return <section className="panel content-panel import-detail">
    <div className="import-title"><span className="tile-icon"><FileSpreadsheet size={21} /></span><div><h2>{job.archivo}</h2><p>{states[job.estado]}</p></div></div>
    {job.error && <Feedback error={job.error} />}
    {mapping && <MapColumns key={job.id + ':' + job.estado} job={job} submit={data => { setEdit(false); action('validar', data); }} />}
    {['leyendo', 'validando', 'procesando'].includes(job.estado) && <div className="import-progress" aria-live="polite">
      <progress aria-label="Avance de la importación" {...(job.estado === 'procesando' ? { value: job.procesadas, max: job.total || 1 } : {})} />
      <span>{job.estado === 'procesando' ? job.procesadas + ' de ' + job.total + ' filas procesadas. Podés salir de esta página.' : 'Recibirás una actualización cuando termine esta etapa.'}</span>
    </div>}
    {['vista_previa', 'procesando', 'completada', 'fallida'].includes(job.estado) && !mapping && <>
      <dl className="result-strip">
        {[['Nuevos', job.nuevas], ['Actualizados', job.actualizadas], ['Omitidos', job.omitidas], ['Errores', job.errores]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {!!job.muestra?.length && <div className="table-scroll" tabIndex={0} aria-label="Muestra de filas"><table>
        <thead><tr><th>Fila</th><th>SKU</th><th>Nombre</th><th>Resultado</th></tr></thead>
        <tbody>{job.muestra.map(row => <tr key={row.numero}><td>{row.numero}</td><td>{row.datos?.sku || '—'}</td><td>{row.datos?.nombre || '—'}</td><td>{row.error || states[row.estado]}</td></tr>)}</tbody>
      </table></div>}
    </>}
    <div className="actions">
      {job.estado === 'vista_previa' && !mapping && <><button className="button primary" disabled={!job.nuevas && !job.actualizadas} onClick={() => setConfirm(true)}>Confirmar importación</button><button className="button secondary" onClick={() => setEdit(true)}>Editar asociación</button></>}
      {!!job.errores && <a className="button secondary" href={base + '/' + job.id + '/errores.csv'}><Download size={17} />Descargar rechazos</a>}
      {['leyendo', 'mapeo', 'validando', 'vista_previa'].includes(job.estado) && <button className="button subtle" onClick={() => setCancel(true)}>Cancelar importación</button>}
    </div>
    {confirm && <Dialog title="Confirmar importación" close={() => setConfirm(false)}><p>Se enviarán a la cola {job.nuevas + job.actualizadas} filas válidas. Los productos nuevos pasarán a revisión.</p><div className="actions"><button className="button secondary" onClick={() => setConfirm(false)}>Volver</button><button className="button primary" onClick={() => { setConfirm(false); action('confirmar'); }}>Importar productos</button></div></Dialog>}
    {cancel && <Dialog title="Cancelar importación" close={() => setCancel(false)}><p>Se cerrará esta importación. Podés volver a cargar el archivo cuando quieras.</p><div className="actions"><button className="button secondary" onClick={() => setCancel(false)}>Volver</button><button className="button primary" onClick={() => { setCancel(false); action('cancelar'); }}>Cancelar importación</button></div></Dialog>}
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
  const [error, setError] = useState<Error | null>(null);
  const key = useRef('');
  const refreshDetail = detail.refresh;
  const refreshJobs = jobs.refresh;
  const estado = detail.data?.estado;

  useEffect(() => {
    if (!id || !['leyendo', 'validando', 'procesando'].includes(estado || '')) return;
    const timer = window.setInterval(refreshDetail, 2200);
    return () => window.clearInterval(timer);
  }, [id, estado, refreshDetail]);

  useEffect(() => { if (estado) refreshJobs(); }, [estado, refreshJobs]);

  function select(next: File | null) {
    setError(null);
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

  return <>
    <Section title="Importaciones" description="Cargá tu catálogo desde Excel o CSV y revisá los cambios antes de aplicarlos." actions={<a href={base + '/plantilla.xlsx'} className="button secondary"><Download size={17} />Plantilla Excel</a>} />
    {error && <Feedback error={error} />}
    {id ? <>
      <button className="button secondary" onClick={() => { setParams({}); setEdit(false); }}>Volver a importaciones</button>
      {detail.error ? <Feedback error={detail.error} retry={refreshDetail} /> : detail.data?.id !== Number(id) ? <Loading /> : <ImportDetail key={id} job={detail.data} action={action} edit={edit} setEdit={setEdit} />}
    </> : <section className="panel content-panel">
      <form className="import-drop" data-dragging={dragging} onSubmit={event => { event.preventDefault(); void upload(); }} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); select(event.dataTransfer.files[0] || null); }}>
        <div className="tile-icon"><UploadCloud size={22} /></div><h2>Subí una planilla</h2><p>Arrastrá un archivo XLSX o CSV, o seleccionalo en tu dispositivo.</p>
        <input type="file" accept=".xlsx,.csv" aria-label="Planilla para importar" onChange={event => select(event.target.files?.[0] || null)} />
        {file && <small>Seleccionaste {file.name}</small>}
        <button className="button primary" disabled={!file || busy}>{busy ? 'Subiendo…' : 'Subir y leer columnas'}</button>
      </form>
    </section>}
    <section><h2 className="history-title">Historial</h2>
      {jobs.loading && !jobs.data ? <Loading /> : jobs.error ? <Feedback error={jobs.error} retry={refreshJobs} /> : <div className="panel">
        {jobs.data?.length ? <div className="table-scroll" tabIndex={0} aria-label="Historial de importaciones"><table>
          <thead><tr><th>Archivo</th><th>Fecha</th><th>Estado</th><th className="num">Filas</th><th className="num">Nuevos</th><th className="num">Actualizados</th><th className="num">Omitidos</th><th className="num">Errores</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{jobs.data.map(job => <tr key={job.id}><td>{job.archivo}</td><td>{fecha.format(new Date(job.created_at))}</td><td><span className="badge">{states[job.estado]}</span></td><td className="num">{job.total}</td><td className="num">{job.nuevas}</td><td className="num">{job.actualizadas}</td><td className="num">{job.omitidas}</td><td className="num">{job.errores}</td><td><button className="button subtle" onClick={() => { setEdit(false); setParams({ id: String(job.id) }); }}>Ver importación</button></td></tr>)}</tbody>
        </table></div> : <Empty title="Todavía no hay importaciones" description="Cuando subas una planilla, vas a poder seguir su avance desde acá." />}
      </div>}
    </section>
  </>;
}
