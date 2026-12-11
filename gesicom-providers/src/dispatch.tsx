import { useState, type FormEvent } from 'react';
import { Clock, Plus, Trash2, Truck } from 'lucide-react';
import { json, portal, usePortal } from './api';
import { Feedback, Loading, NumberField } from './ui';

export type DispatchRules = {
  despacho_propio: boolean; horarios: string[]; corte_minutos: number; dias: number[];
  zonas: string; costo_envio: number | null; notas: string;
  proxima_salida: string | null; proxima_salida_texto: string | null;
};

const days = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [0, 'Dom']] as const;
const cutoffs = [0, 15, 30, 45, 60, 90, 120, 180];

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
  const [next, setNext] = useState(rules.proxima_salida_texto);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const cost = String(form.get('costo_envio') || '');
    setBusy(true); setError(null); setSaved(false);
    try {
      const updated = await portal<DispatchRules>('/despacho', json('PUT', {
        horarios: times.filter(Boolean),
        corte_minutos: Number(form.get('corte_minutos')),
        dias: selectedDays,
        zonas: String(form.get('zonas') || ''),
        costo_envio: cost === '' ? null : Number(cost),
        notas: String(form.get('notas') || ''),
      }));
      setTimes(updated.horarios.length ? updated.horarios : times);
      setNext(updated.proxima_salida_texto);
      setSaved(true);
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  const toggleDay = (day: number) => setSelectedDays(previous => previous.includes(day) ? previous.filter(d => d !== day) : [...previous, day]);

  return <form className="panel form dispatch" onSubmit={save} aria-labelledby="dispatch-title">
    <header className="dispatch-head">
      <span className="tile-icon"><Truck size={21} /></span>
      <div><h2 id="dispatch-title">Despacho y entregas</h2><p>Tus pedidos los entregás vos, con tu delivery o con el que contrates. Cargá tus horarios de salida: cada pedido te va a decir cuándo sale y registrás la entrega desde Pedidos.</p><p className="help">Si un pedido trae productos de otros vendedores, llevás los tuyos a la tienda y la tienda hace la entrega.</p></div>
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

      <div className="dispatch-grid">
        <label>Hora de corte
          <select name="corte_minutos" defaultValue={String(rules.corte_minutos)}>
            {cutoffs.map(minutes => <option key={minutes} value={minutes}>{minutes === 0 ? 'Hasta la hora de salida' : minutes < 60 ? minutes + ' minutos antes' : (minutes / 60) + (minutes === 60 ? ' hora antes' : ' horas antes')}</option>)}
          </select>
          <small>Lo que se confirma después del corte sale en el horario siguiente.</small>
        </label>
        <NumberField name="costo_envio" label="Costo de tu envío" prefix="Gs" defaultValue={rules.costo_envio ?? undefined} help="Se sugiere al registrar cada entrega. Podés cambiarlo en cada pedido." />
      </div>

      <fieldset>
        <legend>Días que despachás</legend>
        <div className="dispatch-days">
          {days.map(([day, label]) => <label key={day} className="checkbox-label"><input type="checkbox" checked={selectedDays.includes(day)} onChange={() => toggleDay(day)} />{label}</label>)}
        </div>
      </fieldset>

      <label>Zonas que cubrís<textarea name="zonas" rows={2} maxLength={500} defaultValue={rules.zonas} placeholder="Ej.: Asunción, Lambaré, Fernando de la Mora y San Lorenzo" /></label>
      <label>Otras reglas para las tiendas<textarea name="notas" rows={2} maxLength={1000} defaultValue={rules.notas} placeholder="Ej.: Los sábados solo sale el delivery de la mañana." /></label>
    </>

    {error && <Feedback error={error} />}
    {saved && <p className="success" role="status">Guardamos tus reglas de despacho.</p>}
    {next && <p className="dispatch-next"><Clock size={18} />Un pedido confirmado ahora sale <strong>{next}</strong>.</p>}
    <div className="actions"><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar despacho'}</button></div>
  </form>;
}
