import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock, Plus, Trash2, Truck } from 'lucide-react';
import { json, portal, usePortal } from './api';
import { Feedback, Loading } from './ui';

export type DispatchRules = {
  despacho_propio: boolean; horarios: string[]; corte_minutos: number; dias: number[];
  zonas: string; costo_envio: number | null; notas: string; liquidacion_dias: number[];
  proxima_salida: string | null; proxima_salida_texto: string | null;
};


const days = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [0, 'Dom']] as const;
const cutoffs = [0, 15, 30, 45, 60, 90, 120, 180];
const cutoffLabel = (minutes: number) => minutes === 0 ? 'A la misma hora de salida' : minutes < 60 ? minutes + ' minutos antes' : (minutes / 60) + (minutes === 60 ? ' hora antes' : ' horas antes');
const toMinutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const toTime = (minutes: number) => String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');

/** Ejemplo con los horarios cargados: hasta qué hora entra un pedido en la primera salida. */
export function cutoffExample(times: string[], cutoff: number) {
  const sorted = [...new Set(times.filter(t => /^\d{2}:\d{2}$/.test(t)))].sort();
  if (!sorted.length) return null;
  const first = sorted[0];
  const limit = toMinutes(first) - cutoff;
  if (limit < 0) return null;
  const after = sorted[1] ? 'sale a las ' + sorted[1] : 'sale en la primera salida del día siguiente';
  return cutoff === 0
    ? `Un pedido confirmado hasta las ${first} sale a las ${first}. Si se confirma después, ${after}.`
    : `Para la salida de las ${first}, entran los pedidos confirmados hasta las ${toTime(limit)}. Si se confirma después, ${after}.`;
}

/** Hora de salida en Paraguay, sin importar la zona del navegador. */
export const salida = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * Despacho: el proveedor entrega siempre con su delivery (propio o uno que
 * contrate), en horarios fijos. Los pedidos mixtos los entrega la tienda.
 * Va en Configuración, debajo de los datos de la empresa.
 */
export function DispatchSettings() {
  const result = usePortal<DispatchRules>('/despacho');
  return result.loading ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : result.data && <DispatchForm rules={result.data} />;
}

function DispatchForm({ rules }: { rules: DispatchRules }) {
  const [times, setTimes] = useState(rules.horarios.length ? rules.horarios : ['08:00', '14:00']);
  const [selectedDays, setSelectedDays] = useState(rules.dias);
  const [cutoff, setCutoff] = useState(rules.corte_minutos);
  const [next, setNext] = useState(rules.proxima_salida_texto);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(null); setSaved(false);
    try {
      const updated = await portal<DispatchRules>('/despacho', json('PUT', {
        horarios: times.filter(Boolean),
        corte_minutos: cutoff,
        dias: selectedDays,
        // Las zonas y costos se cargan en Mi delivery: acá se conservan los de antes.
        zonas: rules.zonas,
        costo_envio: rules.costo_envio,
        notas: String(form.get('notas') || ''),
      }));
      setTimes(updated.horarios.length ? updated.horarios : times);
      setNext(updated.proxima_salida_texto);
      setSaved(true);
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  const toggleDay = (day: number) => setSelectedDays(previous => previous.includes(day) ? previous.filter(d => d !== day) : [...previous, day]);

  return <><SettlementDays inicial={rules.liquidacion_dias} /><form className="panel form dispatch" onSubmit={save} aria-labelledby="dispatch-title">
    <header className="dispatch-head">
      <span className="tile-icon"><Truck size={21} /></span>
      <div><h2 id="dispatch-title">Despacho y entregas</h2><p>Tus pedidos los entregás vos, con tu delivery o con el que contrates. Cargá tus horarios de salida: cada pedido te va a decir cuándo sale y registrás la entrega desde Pedidos. Las tiendas ven estos datos antes de conectarse con vos.</p><p className="help">Si un pedido trae productos de otros vendedores, cada uno entrega y cobra lo suyo: vos llevás y cobrás solo tus productos.</p></div>
    </header>

    <>
      <fieldset className="dispatch-times">
        <legend>Horarios de salida</legend>
        <p className="help">Por ejemplo 08:00 y 14:00. Cada pedido sale en el próximo horario.</p>
        <div className="dispatch-time-list">
          {times.map((time, index) => <div className="dispatch-time" key={index}>
            <input type="time" aria-label={'Horario de salida ' + (index + 1)} value={time} required step={900}
              onChange={event => setTimes(previous => previous.map((t, i) => i === index ? event.target.value : t))} />
            <button type="button" className="icon-button" aria-label={'Quitar horario ' + (index + 1)} disabled={times.length <= 1}
              onClick={() => setTimes(previous => previous.filter((_, i) => i !== index))}><Trash2 size={18} /></button>
          </div>)}
          {times.length < 8 && <button type="button" className="button secondary" onClick={() => setTimes(previous => [...previous, ''])}><Plus size={18} />Agregar horario</button>}
        </div>
      </fieldset>

      <fieldset className="dispatch-cutoff">
        <legend>Cierre de pedidos</legend>
        <p className="help">Tiempo que necesitás para preparar un pedido antes de que salga el delivery. Lo que se confirma después del cierre pasa a la salida siguiente.</p>
        <label>Cerrar pedidos
          <select name="corte_minutos" value={String(cutoff)} onChange={event => setCutoff(Number(event.target.value))}>
            {cutoffs.map(minutes => <option key={minutes} value={minutes}>{cutoffLabel(minutes)}</option>)}
          </select>
        </label>
        {cutoffExample(times, cutoff) && <p className="dispatch-example"><Clock size={18} aria-hidden="true" /><span><strong>Ejemplo:</strong> {cutoffExample(times, cutoff)}</span></p>}
      </fieldset>

      <fieldset>
        <legend>Días que despachás</legend>
        <div className="dispatch-days">
          {days.map(([day, label]) => <label key={day} className="checkbox-label"><input type="checkbox" checked={selectedDays.includes(day)} onChange={() => toggleDay(day)} />{label}</label>)}
        </div>
      </fieldset>

      <p className="help">A qué ciudades llegás y cuánto cobrás por cada una lo cargás en <Link to="/mi-delivery">Mi delivery</Link>. Ese costo se sugiere al registrar cada entrega.</p>

      <label>Otras reglas para las tiendas<textarea name="notas" rows={2} maxLength={1000} defaultValue={rules.notas} placeholder="Ej.: Los sábados solo sale el delivery de la mañana." /></label>
    </>

    {error && <Feedback error={error} />}
    {saved && <p className="success" role="status">Guardamos tus reglas de despacho.</p>}
    {next && <p className="dispatch-next"><Clock size={18} aria-hidden="true" /><span>Un pedido confirmado ahora sale <strong>{next}</strong>.</span></p>}
    <div className="actions"><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar despacho'}</button></div>
  </form></>;
}

const DIAS_LIQUIDACION = [[1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'], [5, 'Viernes'], [6, 'Sábado'], [7, 'Domingo']] as const;

/**
 * Días en que se cierra la liquidación con cada tienda. Al menos uno: así
 * todas las semanas hay liquidación. Se guarda al tocar cada día.
 */
function SettlementDays({ inicial }: { inicial?: number[] }) {
  const [dias, setDias] = useState<number[]>(inicial?.length ? inicial : [1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [saved, setSaved] = useState(false);

  async function alternar(dia: number) {
    const siguiente = dias.includes(dia) ? dias.filter(d => d !== dia) : [...dias, dia].sort((a, b) => a - b);
    if (!siguiente.length) { setSaved(false); setError(new Error('Elegí al menos un día: todas las semanas tiene que haber liquidación.')); return; }
    setBusy(true); setError(null); setSaved(false);
    try {
      const updated = await portal<DispatchRules>('/despacho/dias-liquidacion', json('PUT', { liquidacion_dias: siguiente }));
      setDias(updated.liquidacion_dias); setSaved(true);
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <section className="panel form dispatch" aria-labelledby="settlement-days-title">
    <header className="dispatch-head">
      <span className="tile-icon"><CalendarDays size={21} /></span>
      <div><h2 id="settlement-days-title">Días de liquidación</h2><p>Ese día a las 00:00 se cierra la liquidación con cada tienda y queda el saldo para pagar. Elegí al menos uno: todas las semanas hay liquidación.</p></div>
    </header>
    <fieldset disabled={busy}>
      <legend>Se cierra los</legend>
      <div className="dispatch-days">
        {DIAS_LIQUIDACION.map(([dia, nombre]) => <label key={dia} className="checkbox-label"><input type="checkbox" checked={dias.includes(dia)} onChange={() => alternar(dia)} />{nombre}</label>)}
      </div>
    </fieldset>
    {error && <Feedback error={error} />}
    {saved && <p className="success" role="status">Guardamos tus días de liquidación.</p>}
  </section>;
}
