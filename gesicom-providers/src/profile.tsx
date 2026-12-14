import { useRef, useState, type FormEvent } from 'react';
import { ImageUp, Trash2 } from 'lucide-react';
import { json, portal } from './api';
import { Feedback, Section } from './ui';

export type Profile = {
  nombre_comercial: string; razon_social: string; ruc: string; responsable: string; telefono: string; direccion: string;
  logo_url?: string | null;
};
export type Account = { usuario: { nombre: string; telefono: string; correo_electronico: string }; perfil: Profile | null };

// Logo del comercio: se sube al elegir el archivo, sin esperar a "Guardar cambios".
function LogoField({ profile, done }: { profile: Profile; done: (account: Account) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  async function send(init: RequestInit) {
    setBusy(true);
    setError(null);
    try { done(await portal<Account>('/logo', init)); }
    catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }
  function upload(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append('logo', file);
    void send({ method: 'POST', body: form });
  }
  return <div className="span-all logo-field">
    <span className="logo-preview" aria-hidden={!profile.logo_url}>
      {profile.logo_url ? <img src={profile.logo_url} alt={'Logo de ' + profile.nombre_comercial} /> : profile.nombre_comercial.slice(0, 2).toUpperCase()}
    </span>
    <div className="logo-copy">
      <strong>Logo del comercio</strong>
      <p className="help">Lo ven las tiendas junto a tus productos y en tus liquidaciones. PNG, JPG o WebP de hasta 4 MB; mejor con fondo transparente.</p>
      <div className="actions">
        <button type="button" className="button secondary" disabled={busy} onClick={() => input.current?.click()}><ImageUp size={18} />{busy ? 'Subiendo…' : profile.logo_url ? 'Cambiar logo' : 'Subir logo'}</button>
        {profile.logo_url && <button type="button" className="button subtle" disabled={busy} onClick={() => void send({ method: 'DELETE' })}><Trash2 size={18} />Quitar</button>}
      </div>
      {error && <Feedback error={error} />}
    </div>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
  </div>;
}

export function ProfilePage({ account, done }: { account: Account; done: (account: Account) => void }) {
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const profile = account.perfil;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await portal<Account>('/perfil', json('PUT', Object.fromEntries(form)));
      done(updated);
      setSaved(true);
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <>
    <Section title={profile ? 'Configuración' : 'Activá tu perfil de proveedor'} description={profile ? 'Datos de tu empresa y persona de contacto.' : 'Con tu cuenta de Gesicom ya podés ser proveedor. Completá los datos de tu empresa para empezar a cargar productos.'} />
    {!profile && <ol className="steps"><li aria-current="step">Perfil comercial</li><li>Carga de productos</li><li>Revisión del catálogo</li><li>Recepción de pedidos</li></ol>}
    {error && <Feedback error={error} />}
    {saved && <p className="success" role="status">Guardamos los datos de tu empresa.</p>}
    <form className="panel form form-grid" onSubmit={save}>
      {profile && <LogoField profile={profile} done={done} />}
      <label>Nombre comercial<input name="nombre_comercial" defaultValue={profile?.nombre_comercial} maxLength={150} required /></label>
      <label>Razón social<input name="razon_social" defaultValue={profile?.razon_social} maxLength={150} required /></label>
      <label>RUC o identificación fiscal<input name="ruc" defaultValue={profile?.ruc} maxLength={40} required /></label>
      <label>Persona responsable<input name="responsable" defaultValue={profile?.responsable || account.usuario.nombre} maxLength={150} required /></label>
      <label>Teléfono o WhatsApp<input name="telefono" type="tel" defaultValue={profile?.telefono || account.usuario.telefono} maxLength={40} required /></label>
      <label>Correo de la cuenta<input type="email" value={account.usuario.correo_electronico} readOnly /></label>
      <label className="span-all">Dirección comercial<input name="direccion" defaultValue={profile?.direccion} autoComplete="street-address" maxLength={250} required /></label>
      <div className="span-all actions"><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : profile ? 'Guardar cambios' : 'Guardar y continuar'}</button></div>
    </form>
  </>;
}
