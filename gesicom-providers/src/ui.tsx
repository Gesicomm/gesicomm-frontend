import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CircleAlert, PackageOpen, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Section({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <header className="section-heading"><div><h1>{title}</h1><p>{description}</p></div>{actions && <div className="actions">{actions}</div>}</header>;
}

export function Action({ to, children, secondary = false }: { to: string; children: ReactNode; secondary?: boolean }) {
  return <Link className={'button ' + (secondary ? 'secondary' : 'primary')} to={to}>{children}</Link>;
}

export function Feedback({ error, retry }: { error: Error | string; retry?: () => void }) {
  return <div className="feedback" role="alert"><CircleAlert size={19} /><span>{typeof error === 'string' ? error : error.message}</span>{retry && <button className="button secondary" onClick={retry}>Reintentar</button>}</div>;
}

export function Loading() {
  return <div className="panel skeletons" aria-busy="true" aria-label="Cargando"><i /><i /><i /></div>;
}

export function Empty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="empty"><div className="tile-icon"><PackageOpen size={23} /></div><h2>{title}</h2><p>{description}</p>{action}</div>;
}

export function Dialog({ title, close, children, wide = false }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className={wide ? 'wide' : undefined} onCancel={event => { event.preventDefault(); close(); }} aria-label={title}>
    <header className="dialog-heading"><h2>{title}</h2><button className="icon-button" aria-label="Cerrar" onClick={close}><X size={20} /></button></header>
    {children}
  </dialog>;
}

export function RouteCard({ icon, title, description, to }: { icon: ReactNode; title: string; description: string; to: string }) {
  return <Link to={to} className="route-card"><span className="tile-icon">{icon}</span><div><strong>{title}</strong><p>{description}</p></div><ArrowRight className="route-arrow" size={18} /></Link>;
}

const miles = new Intl.NumberFormat('es-PY', { maximumFractionDigits: 0 });

/** Campo numérico con separador de miles (42.000). Envía el número sin formato en un input oculto. */
export function NumberField({ name, label, defaultValue, prefix, suffix, required, disabled, help, max = 2147483647 }: {
  name: string; label: string; defaultValue?: number; prefix?: string; suffix?: string; required?: boolean; disabled?: boolean; help?: ReactNode; max?: number;
}) {
  const [digits, setDigits] = useState(defaultValue === undefined || defaultValue === null ? '' : String(defaultValue));
  const shown = digits === '' ? '' : miles.format(Number(digits));
  return <label>{label}
    <span className={'affix-field' + (disabled ? ' disabled' : '')}>
      {prefix && <span className="affix">{prefix}</span>}
      <input inputMode="numeric" autoComplete="off" value={shown} disabled={disabled} required={required} placeholder="0"
        onChange={event => { const next = event.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10); setDigits(next === '' ? '' : String(Math.min(Number(next), max))); }} />
      {suffix && <span className="affix">{suffix}</span>}
    </span>
    <input type="hidden" name={name} value={digits} disabled={disabled} />
    {help && <small>{help}</small>}
  </label>;
}
