import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CircleAlert, MapPin, Pencil, Plus, Trash2, Truck } from 'lucide-react';
import { guaranies, json, portal, usePortal } from './api';
import { Empty, Feedback, Loading, NumberField, Section } from './ui';

type Tipo = 'CIUDAD' | 'RESTO_DEPARTAMENTO' | 'RESTO_PAIS';
type TipoPago = 'Ambos' | 'Al Recibir' | 'Anticipado';

export type Zona = {
  id?: number; tipo_cobertura: Tipo; ciudad: string; departamento: string | null;
  ciudad_id: number | null; departamento_id: number | null; costo: number; tipo_pago: TipoPago;
  rango_min: number; rango_max: number | null; tiempo_entrega_min_hs: number | null; tiempo_entrega_max_hs: number | null;
};
type Departamento = { id: number; nombre: string; ciudades: { id: number; nombre: string }[] };

const TIPOS: [Tipo, string][] = [['CIUDAD', 'Una ciudad'], ['RESTO_DEPARTAMENTO', 'Resto de un departamento'], ['RESTO_PAIS', 'Resto del país']];
const PAGOS: [TipoPago, string][] = [['Ambos', 'Todos los pedidos'], ['Al Recibir', 'Solo contra entrega'], ['Anticipado', 'Solo pagados por adelantado']];
const ORDEN: Record<Tipo, number> = { CIUDAD: 0, RESTO_DEPARTAMENTO: 1, RESTO_PAIS: 2 };

const nombreZona = (z: Zona) => z.tipo_cobertura === 'RESTO_PAIS' ? 'Resto del país'
  : z.tipo_cobertura === 'RESTO_DEPARTAMENTO' ? 'Resto de ' + (z.departamento || '')
  : z.ciudad + (z.departamento ? ', ' + z.departamento : '');
const unidades = (z: Zona) => z.rango_min <= 1 && z.rango_max === null ? 'Cualquier cantidad'
  : z.rango_max === null ? `Desde ${z.rango_min}` : `${z.rango_min} a ${z.rango_max}`;
const tiempo = (z: Zona) => {
  const [min, max] = [z.tiempo_entrega_min_hs, z.tiempo_entrega_max_hs];
  if (min === null && max === null) return '—';
  if (min !== null && max !== null && min !== max) return `${min} a ${max} h`;
  return `${max ?? min} h`;
};
const numeroONulo = (valor: FormDataEntryValue | null) => (valor === null || String(valor) === '' ? null : Number(valor));

/**
 * Mi delivery: a dónde llega el proveedor y cuánto cobra. Mismas reglas que
 * el courier de una tienda: una ciudad, el resto de un departamento o el
 * resto del país. Si todo un pedido es tuyo, la tienda solo ofrece estas
 * ciudades y cobra este envío; el costo también va a tu liquidación.
 */
const CAMBIO = 'gesicom:cobertura';

/**
 * Sin ninguna zona cargada, sus productos no aparecen para que las tiendas
 * los vendan (el checkout no tendría a qué ciudad mandarlos). Aviso fijo en
 * todo el portal hasta que cargue la primera.
 */
export function MissingCoverage() {
  const cobertura = usePortal<{ reglas: Zona[] }>('/cobertura');
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { refresh } = cobertura;
  useEffect(() => {
    window.addEventListener(CAMBIO, refresh);
    return () => window.removeEventListener(CAMBIO, refresh);
  }, [refresh]);
  if (cobertura.loading || cobertura.error || (cobertura.data?.reglas.length ?? 0) > 0) return null;
  return <section className="pending-pay overdue" role="alert" aria-labelledby="missing-coverage-title">
    <CircleAlert size={30} aria-hidden="true" />
    <div>
      <h2 id="missing-coverage-title">Tus productos todavía no están a la venta</h2>
      <p>Mientras no cargues a qué ciudades llega tu delivery, las tiendas no ven tus productos en Gesicom y no los pueden vender. Cargá al menos una zona y aparecen al instante.</p>
    </div>
    {pathname !== '/mi-delivery' && <div className="pending-actions">
      <button className="button primary" onClick={() => navigate('/mi-delivery')}><Truck size={18} />Cargar mi delivery</button>
    </div>}
  </section>;
}

export function DeliveryCoverage() {
  const cobertura = usePortal<{ reglas: Zona[] }>('/cobertura');
  const geografia = usePortal<{ departamentos: Departamento[] }>('/cobertura/geografia');
  if (cobertura.loading || geografia.loading) return <><Header /><Loading /></>;
  const error = cobertura.error || geografia.error;
  if (error) return <><Header /><Feedback error={error} retry={() => { cobertura.refresh(); geografia.refresh(); }} /></>;
  return <><Header /><CoverageEditor inicial={cobertura.data?.reglas || []} departamentos={geografia.data?.departamentos || []} /></>;
}

function Header() {
  return <Section title="Mi delivery" description="Cargá a qué ciudades llega tu delivery y cuánto cobrás: sin al menos una zona, las tiendas no ven tus productos. Cuando un pedido es solo de tus productos, la tienda ofrece únicamente estas ciudades, cobra este envío al cliente y el costo entra en tu liquidación." />;
}

function CoverageEditor({ inicial, departamentos }: { inicial: Zona[]; departamentos: Departamento[] }) {
  const [zonas, setZonas] = useState(inicial);
  const [editando, setEditando] = useState<number | null>(null);
  const [formulario, setFormulario] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const ordenadas = useMemo(() => zonas.map((zona, indice) => ({ zona, indice })).sort((a, b) =>
    ORDEN[a.zona.tipo_cobertura] - ORDEN[b.zona.tipo_cobertura]
    || nombreZona(a.zona).localeCompare(nombreZona(b.zona), 'es')
    || a.zona.rango_min - b.zona.rango_min), [zonas]);

  async function guardar(lista: Zona[], mensaje: string) {
    setBusy(true); setError(null); setAviso(null);
    try {
      const { reglas } = await portal<{ reglas: Zona[] }>('/cobertura', json('PUT', { reglas: lista.map(({ id: _id, ...regla }) => regla) }));
      setZonas(reglas); setFormulario(false); setEditando(null); setAviso(mensaje);
      window.dispatchEvent(new Event(CAMBIO));
      return true;
    } catch (failure) { setError(failure as Error); return false; }
    finally { setBusy(false); }
  }

  const quitar = (indice: number) => guardar(zonas.filter((_, i) => i !== indice), 'Quitamos la zona.');
  const abrir = (indice: number | null) => { setEditando(indice); setFormulario(true); setError(null); setAviso(null); };

  return <section className="panel form dispatch coverage" aria-labelledby="coverage-title">
    <header className="dispatch-head">
      <span className="tile-icon"><Truck size={21} /></span>
      <div><h2 id="coverage-title">Zonas y costos</h2>
        <p>Una ciudad con precio propio gana sobre el resto de su departamento, y el departamento gana sobre el resto del país.</p>
        <p className="help">También podés cargarlas desde tu IA con el MCP de Gesicom: “Mi delivery llega a Lambaré por 20.000”.</p></div>
    </header>

    {zonas.length === 0 && !formulario
      ? <Empty title="Todavía no cargaste zonas" description="Sin zonas, los pedidos que son solo tuyos usan las ciudades de la tienda y no se sabe cuánto cobra tu delivery." action={<button type="button" className="button primary" onClick={() => abrir(null)}><Plus size={18} />Agregar zona</button>} />
      : <div className="table-scroll" tabIndex={0} aria-label="Zonas de tu delivery">
        <table>
          <thead><tr><th>Zona</th><th>Pedidos</th><th>Unidades</th><th>Tiempo</th><th className="num">Costo</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{ordenadas.map(({ zona, indice }) => <tr key={(zona.id ?? 'n') + '-' + indice}>
            <td><MapPin size={15} aria-hidden="true" /> {nombreZona(zona)}</td>
            <td>{PAGOS.find(([valor]) => valor === zona.tipo_pago)?.[1]}</td>
            <td>{unidades(zona)}</td>
            <td>{tiempo(zona)}</td>
            <td className="num">{guaranies.format(zona.costo)}</td>
            <td className="row-actions">
              <button type="button" className="icon-button" aria-label={'Editar ' + nombreZona(zona)} disabled={busy} onClick={() => abrir(indice)}><Pencil size={17} /></button>
              <button type="button" className="icon-button" aria-label={'Quitar ' + nombreZona(zona)} disabled={busy} onClick={() => quitar(indice)}><Trash2 size={17} /></button>
            </td>
          </tr>)}</tbody>
        </table>
      </div>}

    {formulario
      ? <ZoneForm key={editando ?? 'nueva'} zona={editando === null ? null : zonas[editando]} departamentos={departamentos} busy={busy}
        cancelar={() => { setFormulario(false); setEditando(null); }}
        guardar={nueva => guardar(editando === null ? [...zonas, nueva] : zonas.map((z, i) => i === editando ? nueva : z),
          editando === null ? 'Agregamos la zona.' : 'Guardamos los cambios.')} />
      : zonas.length > 0 && <div className="actions"><button type="button" className="button secondary" onClick={() => abrir(null)}><Plus size={18} />Agregar zona</button></div>}

    {error && <Feedback error={error} />}
    {aviso && <p className="success" role="status">{aviso}</p>}
  </section>;
}

function ZoneForm({ zona, departamentos, busy, cancelar, guardar }: {
  zona: Zona | null; departamentos: Departamento[]; busy: boolean; cancelar: () => void; guardar: (zona: Zona) => Promise<boolean>;
}) {
  const [tipo, setTipo] = useState<Tipo>(zona?.tipo_cobertura || 'CIUDAD');
  const [departamentoId, setDepartamentoId] = useState<number | ''>(zona?.departamento_id ?? '');
  const [ciudadId, setCiudadId] = useState<number | ''>(zona?.ciudad_id ?? '');
  const [masOpciones, setMasOpciones] = useState(Boolean(zona && (zona.rango_min > 1 || zona.rango_max !== null)));
  const departamento = departamentos.find(d => d.id === departamentoId);

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ciudad = departamento?.ciudades.find(c => c.id === ciudadId);
    void guardar({
      tipo_cobertura: tipo,
      departamento_id: tipo === 'RESTO_PAIS' ? null : (departamento?.id ?? null),
      departamento: tipo === 'RESTO_PAIS' ? null : (departamento?.nombre ?? null),
      ciudad_id: tipo === 'CIUDAD' ? (ciudad?.id ?? null) : null,
      ciudad: tipo === 'CIUDAD' ? (ciudad?.nombre || '') : '',
      costo: Number(form.get('costo') || 0),
      tipo_pago: String(form.get('tipo_pago') || 'Ambos') as TipoPago,
      rango_min: Number(form.get('rango_min') || 1) || 1,
      rango_max: numeroONulo(form.get('rango_max')),
      tiempo_entrega_min_hs: numeroONulo(form.get('tiempo_entrega_min_hs')),
      tiempo_entrega_max_hs: numeroONulo(form.get('tiempo_entrega_max_hs')),
    });
  }

  // Un formulario dentro de otro no es válido: este es un <form> propio, fuera del de la tabla.
  return <form className="coverage-form" onSubmit={enviar} aria-label={zona ? 'Editar zona' : 'Nueva zona'}>
    <fieldset>
      <legend>{zona ? 'Editar zona' : 'Nueva zona'}</legend>
      <div className="coverage-grid">
        <label>Hasta dónde
          <select value={tipo} onChange={event => setTipo(event.target.value as Tipo)}>
            {TIPOS.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        </label>
        {tipo !== 'RESTO_PAIS' && <label>Departamento
          <select required value={departamentoId} onChange={event => { setDepartamentoId(event.target.value ? Number(event.target.value) : ''); setCiudadId(''); }}>
            <option value="">Elegí un departamento</option>
            {departamentos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </label>}
        {tipo === 'CIUDAD' && <label>Ciudad
          <select required value={ciudadId} disabled={!departamento} onChange={event => setCiudadId(event.target.value ? Number(event.target.value) : '')}>
            <option value="">{departamento ? 'Elegí una ciudad' : 'Primero el departamento'}</option>
            {departamento?.ciudades.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>}
        <NumberField name="costo" label="Costo del envío" prefix="Gs" required defaultValue={zona?.costo} max={10000000} help="Lo que cobra tu delivery por llevar el pedido." />
        <label>Pedidos a los que aplica
          <select name="tipo_pago" defaultValue={zona?.tipo_pago || 'Ambos'}>
            {PAGOS.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        </label>
        <NumberField name="tiempo_entrega_max_hs" label="Entrega en (horas)" defaultValue={zona?.tiempo_entrega_max_hs ?? undefined} max={720} help="Opcional. Lo ve el cliente al elegir su ciudad." />
      </div>
      {masOpciones
        ? <div className="coverage-grid">
          <NumberField name="tiempo_entrega_min_hs" label="Entrega desde (horas)" defaultValue={zona?.tiempo_entrega_min_hs ?? undefined} max={720} />
          <NumberField name="rango_min" label="Desde (unidades)" defaultValue={zona?.rango_min ?? 1} max={100000} />
          <NumberField name="rango_max" label="Hasta (unidades)" defaultValue={zona?.rango_max ?? undefined} max={100000} help="Vacío: sin tope. Sirve para cobrar distinto a los pedidos grandes." />
        </div>
        : <button type="button" className="button secondary coverage-more" onClick={() => setMasOpciones(true)}>Más opciones: precio por cantidad de unidades</button>}
      <div className="actions">
        <button type="button" className="button secondary" onClick={cancelar} disabled={busy}>Cancelar</button>
        <button className="button primary" disabled={busy}>{busy ? 'Guardando…' : zona ? 'Guardar zona' : 'Agregar zona'}</button>
      </div>
    </fieldset>
  </form>;
}
