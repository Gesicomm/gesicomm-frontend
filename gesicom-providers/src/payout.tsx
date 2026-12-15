import { useState, type FormEvent } from 'react';
import { Check, CircleAlert, Copy, Landmark } from 'lucide-react';
import { json, portal, usePortal } from './api';
import { Feedback, Loading } from './ui';

// Datos de cobro: a qué cuenta le transfieren al proveedor en sus
// liquidaciones. Los carga en Configuración (o desde la liquidación, si
// faltan) y la tienda los ve cuando le toca pagar. Y al revés: cuando paga
// él, ve los de la tienda.
export type Payout = { banco: string; titular: string; documento: string; cuenta: string; alias_tipo?: AliasType | null; alias: string | null };
type AliasType = 'CI' | 'RUC' | 'CELULAR' | 'EMAIL';
// El alias de transferencia (SIPAP) siempre es de un tipo; el backend lo valida según ese tipo.
const aliasTypes: [AliasType, string, string, string][] = [
  ['CI', 'Cédula (CI)', 'Ej.: 4567890', 'numeric'], ['RUC', 'RUC', 'Ej.: 80012345-6', 'text'],
  ['CELULAR', 'Celular', 'Ej.: 0981123456', 'tel'], ['EMAIL', 'Correo electrónico', 'Ej.: cobros@miempresa.com.py', 'email'],
];
const aliasNames: Record<AliasType, string> = { CI: 'cédula', RUC: 'RUC', CELULAR: 'celular', EMAIL: 'correo electrónico' };
const aliasLabel = (type?: AliasType | null) => 'Alias' + (type ? ' (' + aliasNames[type] + ')' : '');
export type Collect = { de: 'PROVEEDOR' | 'TIENDA'; datos: Payout | null; donde_se_cargan: string };

const labels: [keyof Payout, string][] = [['banco', 'Banco'], ['titular', 'Titular'], ['documento', 'CI o RUC'], ['cuenta', 'Número de cuenta'], ['alias', 'Alias']];
const shown = (data: Payout) => labels.filter(([field]) => data[field]).map(([field, label]) => [field, field === 'alias' ? aliasLabel(data.alias_tipo) : label, String(data[field])] as const);

export function PayoutForm({ initial, saved, cancel }: { initial: Payout | null; saved: (data: Payout) => void; cancel?: () => void }) {
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [aliasType, setAliasType] = useState<AliasType | ''>(initial?.alias_tipo || '');
  const selected = aliasTypes.find(([value]) => value === aliasType);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, string> = { ...Object.fromEntries(labels.map(([field]) => [field, String(form.get(field) || '').trim()])), alias_tipo: aliasType };
    if (!aliasType) body.alias = '';
    setBusy(true); setError(null);
    try { saved((await portal<{ datos: Payout }>('/liquidaciones/datos-cobro', json('PUT', body))).datos); }
    catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <form className="form payout-form" onSubmit={save}>
    <div className="payout-grid">
      <label>Banco<input name="banco" required minLength={2} maxLength={80} defaultValue={initial?.banco} placeholder="Ej.: Banco Itaú" autoComplete="off" /></label>
      <label>Titular de la cuenta<input name="titular" required minLength={2} maxLength={120} defaultValue={initial?.titular} autoComplete="off" /></label>
      <label>CI o RUC del titular<input name="documento" required minLength={3} maxLength={30} defaultValue={initial?.documento} autoComplete="off" /></label>
      <label>Número de cuenta<input name="cuenta" required minLength={3} maxLength={40} defaultValue={initial?.cuenta} inputMode="numeric" autoComplete="off" /></label>
      <label>Tipo de alias (opcional)<select value={aliasType} onChange={event => setAliasType(event.target.value as AliasType | '')}>
        <option value="">Sin alias</option>{aliasTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select><small>Si tu banco te deja transferir con alias, elegí con qué lo registraste.</small></label>
      {selected && <label>{selected[1]} del alias<input name="alias" required maxLength={80} defaultValue={initial?.alias_tipo === aliasType ? initial?.alias ?? '' : ''} placeholder={selected[2]} inputMode={selected[3] as 'numeric' | 'text' | 'tel' | 'email'} autoComplete="off" /></label>}
    </div>
    {error && <Feedback error={error} />}
    <div className="actions">
      {cancel && <button type="button" className="button secondary" disabled={busy} onClick={cancel}>Volver</button>}
      <button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar datos de cobro'}</button>
    </div>
  </form>;
}

function PayoutList({ data }: { data: Payout }) {
  return <dl className="payout-list">{shown(data).map(([field, label, value]) => <div key={field}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function CopyButton({ data }: { data: Payout }) {
  const [copied, setCopied] = useState(false);
  const text = shown(data).map(([, label, value]) => label + ': ' + value).join('\n');
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* sin portapapeles */ }
  }
  return <button type="button" className="button secondary" onClick={copy}>{copied ? <Check size={18} /> : <Copy size={18} />}{copied ? 'Copiado' : 'Copiar datos'}</button>;
}

/** Configuración → Datos de cobro. */
export function PayoutSettings() {
  const result = usePortal<{ datos: Payout | null }>('/liquidaciones/datos-cobro');
  const [savedNow, setSavedNow] = useState(false);
  return <section className="panel form dispatch" aria-labelledby="payout-title">
    <header className="dispatch-head">
      <span className="tile-icon"><Landmark size={21} /></span>
      <div><h2 id="payout-title">Datos de cobro</h2><p>La cuenta a la que las tiendas te transfieren tus productos antes de que prepares cada pedido. La ven solo cuando tienen que pagarte.</p></div>
    </header>
    {result.loading ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : <>
      <PayoutForm initial={result.data?.datos ?? null} saved={() => { setSavedNow(true); result.refresh(); }} />
      {savedNow && <p className="success" role="status">Guardamos tus datos de cobro.</p>}
    </>}
  </section>;
}

/** En el detalle de una liquidación por pagar: a qué cuenta va la plata. */
export function PayoutBox({ collect, store, refresh }: { collect: Collect; store: string; refresh: () => void }) {
  const [editing, setEditing] = useState(false);
  if (collect.de === 'TIENDA') {
    return <section className="payout-box" aria-labelledby="payout-box-title">
      <h3 id="payout-box-title">A dónde transferir</h3>
      {collect.datos ? <><p>Transferile a {store} a esta cuenta y después subí el comprobante.</p><PayoutList data={collect.datos} /><div className="actions"><CopyButton data={collect.datos} /></div></>
        : <p className="payout-missing"><CircleAlert size={19} /><span>{store} todavía no cargó sus datos de cobro. Ya le avisamos; mientras tanto podés pedírselos por WhatsApp.</span></p>}
    </section>;
  }
  return <section className="payout-box" aria-labelledby="payout-box-title">
    <h3 id="payout-box-title">Tu cuenta para cobrar</h3>
    {editing || !collect.datos ? <>
      {!collect.datos && <p className="payout-missing"><CircleAlert size={19} /><span>{store} te tiene que pagar y no sabe a qué cuenta. Cargá tus datos de cobro: quedan guardados para las próximas liquidaciones.</span></p>}
      <PayoutForm initial={collect.datos} saved={() => { setEditing(false); refresh(); }} cancel={collect.datos ? () => setEditing(false) : undefined} />
    </> : <><p>{store} ve estos datos para transferirte.</p><PayoutList data={collect.datos} /><div className="actions"><button type="button" className="button secondary" onClick={() => setEditing(true)}>Cambiar mis datos</button></div></>}
  </section>;
}
