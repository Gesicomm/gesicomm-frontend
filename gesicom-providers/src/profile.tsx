import { useState, type FormEvent } from 'react';
import { json, portal } from './api';
import { Feedback, Section } from './ui';

export type Profile = {
  nombre_comercial: string; razon_social: string; ruc: string; responsable: string; telefono: string; direccion: string;
};
export type Account = { usuario: { nombre: string; telefono: string; correo_electronico: string }; perfil: Profile | null };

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
