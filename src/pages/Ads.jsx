import { TutorialHeaderAction } from '../components/TutorialDock';
import AdsEnVivo from './ads/AdsEnVivo';
import './ads/publicidad.css';

export default function Ads() {
  return (
    <div className="ads-page settings-container" style={{ maxWidth: '100%' }}>
      <header className="settings-header flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1>Publicidad</h1>
          <p>Revisá el rendimiento de tus campañas y gestioná su estado desde Gesicom.</p>
        </div>
        <TutorialHeaderAction />
      </header>
      <AdsEnVivo />
    </div>
  );
}
