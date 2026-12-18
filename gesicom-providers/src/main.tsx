import '@fontsource-variable/inter';
import '@fontsource-variable/instrument-sans';
import './styles.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { Bot, Boxes, ChevronDown, ClipboardList, Code2, House, LogOut, Menu, Scale, Settings, Sheet, Truck, Wallet } from 'lucide-react';
import { Access, Brand } from './access';
import { ApiError, auth, usePortal } from './api';
import { Products } from './catalog';
import { Home } from './home';
import { ProfilePage, type Account } from './profile';
import { Feedback, Loading } from './ui';
import { Imports } from './imports';
import { Integrations } from './integrations';
import { Developer } from './developer';
import { Orders } from './orders';
import { DispatchSettings } from './dispatch';
import { WalletPage } from './wallet';
import { DeliveryCoverage, MissingCoverage } from './delivery';
import { PayoutSettings } from './payout';
import { Settlements } from './settlements';
import { PendingSettlements } from './pending';
import { BuyerTracking } from './tracking';

const navigation = [
  { path: '/', title: 'Inicio', icon: House },
  { path: '/productos', title: 'Mis productos', icon: Boxes },
  { path: '/importaciones', title: 'Cargar con Excel', icon: Sheet },
  { path: '/pedidos', title: 'Pedidos', icon: ClipboardList },
  { path: '/mi-delivery', title: 'Mi delivery', icon: Truck },
  { path: '/billetera', title: 'Billetera', icon: Wallet },
  { path: '/liquidaciones', title: 'Liquidaciones', icon: Scale },
  { path: '/integraciones', title: 'Conectar mi IA', icon: Bot },
  { path: '/api-gesicom', title: 'API de Gesicom', icon: Code2 },
  { path: '/configuracion', title: 'Configuración', icon: Settings },
];

function App() {
  const session = usePortal<Account>('/perfil');
  const [changed, setChanged] = useState<Account | null>(null);
  const [menu, setMenu] = useState(false);
  const [exitError, setExitError] = useState<Error | null>(null);
  const navigate = useNavigate();
  const account = changed || session.data;

  async function logout() {
    setExitError(null);
    try { await auth('logout', {}); }
    catch (error) { setExitError(error as Error); return; }
    // Recarga completa: descarta el estado en memoria de la cuenta anterior.
    window.location.replace('/');
  }

  if (!account && session.loading) return <main className="session-loading"><Brand /><Loading /></main>;
  if (session.error instanceof ApiError && session.error.status === 401) return <Access onSession={session.refresh} />;
  if (!account || session.error) return <main className="session-loading"><Brand /><Feedback error={session.error || 'No pudimos cargar tu cuenta.'} retry={session.refresh} /><button className="button secondary" onClick={logout}>Cerrar sesión</button>{exitError && <Feedback error={exitError} />}</main>;

  const profile = account.perfil;
  return <div className="app-layout">
    <a className="skip" href="#content">Saltar al contenido</a>
    <header className="mobile-header"><Brand /><button className="icon-button" aria-label="Abrir navegación" aria-controls="primary-nav" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={23} /></button></header>
    <aside className={'sidebar' + (menu ? ' open' : '')}>
      <div className="sidebar-brand"><Brand /></div>
      <div className="workspace"><span className="avatar">{profile?.logo_url ? <img src={profile.logo_url} alt="" /> : (profile?.nombre_comercial || account.usuario.nombre).slice(0, 2).toUpperCase()}</span><div><strong>{profile?.nombre_comercial || account.usuario.nombre}</strong><small>Espacio de proveedor</small></div><ChevronDown size={15} aria-hidden="true" /></div>
      <nav aria-label="Navegación principal" id="primary-nav">{navigation.filter(item => profile || item.path === '/configuracion').map(({ path, title, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} onClick={() => setMenu(false)}><Icon size={19} />{title}</NavLink>)}</nav>
      <button className="logout" onClick={logout}><LogOut size={18} />Cerrar sesión</button>
    </aside>
    <main className="workspace-main" id="content" tabIndex={-1}>
      {exitError && <Feedback error={exitError} />}
      {profile && <MissingCoverage />}
      {profile && <PendingSettlements />}
      {!profile ? <ProfilePage account={account} done={updated => { setChanged(updated); navigate('/'); }} /> : <Routes>
        <Route path="/" element={<Home profile={profile} />} />
        <Route path="/productos" element={<Products />} />
        <Route path="/importaciones" element={<Imports />} />
        <Route path="/pedidos" element={<Orders />} />
        <Route path="/mi-delivery" element={<DeliveryCoverage />} />
        <Route path="/billetera" element={<WalletPage />} />
        <Route path="/liquidaciones" element={<Settlements />} />
        <Route path="/integraciones" element={<Integrations />} />
        <Route path="/api-gesicom" element={<Developer />} />
        <Route path="/configuracion" element={<><ProfilePage account={account} done={setChanged} /><DispatchSettings /><PayoutSettings /></>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>}
    </main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><Routes>
  <Route path="/seguimiento-pedido" element={<BuyerTracking />} />
  <Route path="/validar-cuenta" element={<Access onSession={() => window.location.replace('/')} />} />
  <Route path="*" element={<App />} />
</Routes></BrowserRouter>);
