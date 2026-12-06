import { useEffect, useState } from 'react';
import { ChevronRight, Package, Truck } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Brand } from './access';
import { fecha, json, request } from './api';
import { Feedback, Loading } from './ui';

export type Tracking = { transportista: string; guia: string | null; url: string | null };
type Status = { estado: string; titulo: string };
type Hito = Status & { fecha: string | null };
type Grupo = { nombre: string; estado: Status | null; productos: { nombre: string; cantidad: number | null }[]; eventos: Hito[] };
type Pedido = { numero: string; tienda: string | null; estado: Status | null; eventos: Hito[]; grupos: Grupo[]; rastreo: Tracking | null };

export function CarrierTracking({ data }: { data: Tracking }) {
  return <div className="shipping-code">
    <Truck size={21} aria-hidden="true" />
    <div><strong>{data.transportista}</strong>{data.guia && <p>Guía {data.guia}</p>}</div>
    {data.url && <a href={data.url} target="_blank" rel="noreferrer">Ver en la transportadora <ChevronRight size={16} aria-hidden="true" /></a>}
  </div>;
}

function Timeline({ events }: { events: Hito[] }) {
  return <ol className="buyer-events">
    {events.map((event, index) => <li key={event.estado + ':' + index} aria-current={index === events.length - 1 ? 'step' : undefined}>
      <span className="event-dot" aria-hidden="true" />
      <div><strong>{event.titulo}</strong>{event.fecha && <time dateTime={event.fecha}>{fecha.format(new Date(event.fecha))}</time>}</div>
    </li>)}
  </ol>;
}

export function BuyerTracking() {
  const token = useLocation().hash.slice(1);
  const [state, setState] = useState<{ data: Pedido | null; error: Error | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const fetchOrder = () => request<Pedido>('/api/seguimiento-cliente', {
      ...json('POST', { token }), credentials: 'omit', signal: controller.signal, referrerPolicy: 'no-referrer',
    }).then(data => {
      if (!controller.signal.aborted) setState({ data, loading: false, error: null });
    }).catch(error => {
      if (!controller.signal.aborted) setState(previous => ({ data: error.status === 404 ? null : previous.data, loading: false, error }));
    });
    void fetchOrder();
    const timer = window.setInterval(fetchOrder, 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [token, revision]);

  const { data, error, loading } = state;
  return <main className="buyer-page">
    <header className="buyer-brand"><Brand subtitle="Seguimiento de pedidos" /></header>
    <section className="buyer-hero">
      <div className="tile-icon"><Package size={24} aria-hidden="true" /></div>
      <h1>{data?.numero && data.numero !== '—' ? 'Pedido ' + data.numero : 'Seguimiento de tu pedido'}</h1>
      {data?.tienda && <p>{data.tienda}</p>}
      {data?.estado && <span className="badge buyer-status">{data.estado.titulo}</span>}
    </section>
    {!token ? <Feedback error="Abrí el enlace de seguimiento que recibiste al hacer tu pedido." /> : loading ? <Loading /> : <>
      {error && <Feedback error={error} retry={() => setRevision(value => value + 1)} />}
      {data && <>
        {data.rastreo && <section className="panel content-panel"><h2>Guía de envío</h2><CarrierTracking data={data.rastreo} /></section>}
        <section className="panel content-panel"><h2>Historial del pedido</h2><Timeline events={data.eventos} /></section>
        <section className="buyer-groups">
          <h2>Productos por proveedor</h2>
          {data.grupos.map((grupo, index) => <article className="panel content-panel" key={index}>
            <header><h3>{grupo.nombre}</h3>{grupo.estado && <span className="badge buyer-status">{grupo.estado.titulo}</span>}</header>
            <ul className="buyer-products">{grupo.productos.map((producto, index) => <li key={index}>{producto.cantidad !== null && <strong>{producto.cantidad} × </strong>}{producto.nombre}</li>)}</ul>
            <Timeline events={grupo.eventos} />
          </article>)}
        </section>
      </>}
    </>}
  </main>;
}
