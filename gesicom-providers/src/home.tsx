import { ArrowUpRight, Boxes, ClipboardCheck, Code2, KeyRound, PackageCheck, PackageMinus, Plus, Sheet } from 'lucide-react';
import { usePortal } from './api';
import { Action, Feedback, Loading, RouteCard, Section } from './ui';
import type { Profile } from './profile';
import { OrderStatus, type Order } from './orders';
import { fecha, guaranies } from './api';
import { Link } from 'react-router-dom';
import { Notices } from './notices';

type Summary = { total: number; activos: number; sin_stock: number; en_revision: number; pedidos?: { estados: Record<string, number>; recientes: Order[] } };

export function Home({ profile }: { profile: Profile }) {
  const { data, error, loading, refresh } = usePortal<Summary>('/inicio');
  const firstName = profile.responsable.split(' ')[0];
  const metrics = [
    { icon: Boxes, label: 'Productos', value: data?.total },
    { icon: PackageCheck, label: 'Activos', value: data?.activos },
    { icon: PackageMinus, label: 'Sin stock', value: data?.sin_stock },
    { icon: ClipboardCheck, label: 'En revisión', value: data?.en_revision },
  ];
  return <>
    <Section title={'Hola, ' + firstName} description="Acá tenés el estado de tu catálogo en Gesicom." actions={<Action to="/productos?nuevo=1"><Plus size={18} />Nuevo producto</Action>} />
    {loading ? <Loading /> : error ? <Feedback error={error} retry={refresh} /> : <>
      <div className="metrics">{metrics.map(({ icon: Icon, label, value }) => <section className="panel metric" key={label}><span className="tile-icon"><Icon size={20} /></span><strong>{value?.toLocaleString('es-PY')}</strong><span>{label}</span></section>)}</div>
      {!data?.activos && <section className="onboarding panel">
        <div className="onboarding-title"><div><h2>Poné en marcha tu catálogo</h2><p>Elegí cómo cargar tus productos. Gesicom los revisará antes de publicarlos.</p></div><span className="tile-icon"><ArrowUpRight size={22} /></span></div>
        <ol className="steps"><li className="done">Perfil comercial</li><li aria-current={data?.total ? undefined : 'step'}>Carga de productos</li><li aria-current={data?.total ? 'step' : undefined}>Revisión del catálogo</li><li>Recepción de pedidos</li></ol>
      </section>}
    </>}
    {!!data?.pedidos && <section>
      <h2 className="history-title">Pedidos</h2>
      <div className="metrics">{[
        ['Esperando pago', 'Esperando pago'], ['Confirmado', 'Para preparar'], ['Preparado', 'Pendientes de despacho'],
        ['Despachado', 'Enviados'],
      ].map(([estado, label]) => <Link className="panel metric metric-link" to={'/pedidos?estado=' + estado} key={estado}>
        <strong>{data.pedidos?.estados[estado] || 0}</strong><span>{label}</span>
      </Link>)}</div>
      {!!data.pedidos.recientes.length && <div className="panel recent-orders">
        <div className="filters"><h3>Pedidos recientes</h3></div>
        <div className="table-scroll" tabIndex={0} aria-label="Pedidos recientes"><table><thead><tr><th>Pedido</th><th>Fecha</th><th className="num">Importe</th><th>Estado</th></tr></thead>
        <tbody>{data.pedidos.recientes.map(order => <tr key={order.id}><td><Link to={'/pedidos?id=' + order.id}>{order.referencia}</Link></td><td>{fecha.format(new Date(order.created_at))}</td><td className="num">{guaranies.format(order.importe)}</td><td><OrderStatus state={order.estado} /></td></tr>)}</tbody></table></div>
      </div>}
    </section>}
    <section className="quick-links"><h2>Acciones rápidas</h2><div className="quick-grid">
      <RouteCard to="/productos?nuevo=1" icon={<Plus size={20} />} title="Cargar un producto" description="Ingresá sus datos de forma manual." />
      <RouteCard to="/importaciones" icon={<Sheet size={20} />} title="Cargar con Excel" description="Descargá la plantilla, completala y subila." />
      <RouteCard to="/integraciones" icon={<KeyRound size={20} />} title="Conectar mi IA" description="Cargá productos conversando con Claude, Codex o Antigravity." />
      <RouteCard to="/api-gesicom" icon={<Code2 size={20} />} title="API de Gesicom" description="Conectá tu propio sistema (ERP, inventario o tienda)." />
    </div></section>
    <Notices />
  </>;
}
