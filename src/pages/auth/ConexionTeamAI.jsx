import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ClavesTeamAI from '../landing-simple/panels/ClavesTeamAI';
import useSesion from '../../hooks/useSesion';
import { olvidarSolicitud, solicitudPendiente } from '../../lib/solicitudTeamAI';
import AutorizarTeamAI from './AutorizarTeamAI';
import GuiaTeamAI from './GuiaTeamAI';

export default function ConexionTeamAI() {
  const { usuario } = useSesion();
  const [solicitud, setSolicitud] = useState(solicitudPendiente);
  return <main className="gc-panel min-h-screen bg-canvas px-5 py-10 text-fg">
    <div className="mx-auto max-w-2xl space-y-5">
      <Link className="inline-flex items-center gap-2 font-semibold" to="/seleccionar-modulo" onClick={olvidarSolicitud}>
        <ArrowLeft size={18} aria-hidden="true" /> Volver a mis espacios
      </Link>
      <h1 className="font-display text-[length:var(--ui-text-page)] font-bold">{solicitud ? 'Autorizar Gesicom Team AI' : 'Conectar mi asistente'}</h1>
      {solicitud
        ? usuario && <AutorizarTeamAI key={usuario.id} solicitud={solicitud} usuario={usuario} volver={() => setSolicitud(null)} />
        : <ClavesTeamAI key={usuario?.id} guia={<GuiaTeamAI />} />}
    </div>
  </main>;
}
