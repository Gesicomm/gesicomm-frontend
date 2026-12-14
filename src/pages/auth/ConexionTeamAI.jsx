import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ClavesTeamAI from '../landing-simple/panels/ClavesTeamAI';
import useSesion from '../../hooks/useSesion';

export default function ConexionTeamAI() {
  const { usuario } = useSesion();
  return <main className="gc-panel min-h-screen bg-canvas px-5 py-10 text-fg">
    <div className="mx-auto max-w-2xl space-y-5">
      <Link className="inline-flex items-center gap-2 font-semibold" to="/seleccionar-modulo">
        <ArrowLeft size={18} aria-hidden="true" /> Volver a mis espacios
      </Link>
      <h1 className="text-[length:var(--ui-text-page)] font-bold">Conectar mi asistente</h1>
      <p>Cada asistente usa su propia clave para consultar los datos de tu negocio. Podés quitarle el acceso cuando quieras.</p>
      <ClavesTeamAI key={usuario?.id} />
    </div>
  </main>;
}
