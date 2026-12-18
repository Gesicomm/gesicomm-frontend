import { Link } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { fecha, guaranies, usePortal } from './api';
import { Empty, Feedback, Loading, Section } from './ui';

// Billetera: junta lo que ya está en las liquidaciones. Gesicom no mueve plata:
// cada parte le transfiere a la otra. Los montos vienen desde el proveedor:
// positivo = te deben, negativo = debés.
type Counterpart = { id: number; nombre: string; me_deben: number; debo: number; en_curso: number; vencidas: number };
type WalletMovement = { id: number; tipo: string; concepto: string; monto: number; fecha: string; liquidacion_id: number; liquidacion_estado: string; contraparte: string };
type Wallet = {
  total: { me_deben: number; debo: number; en_curso: number; neto: number };
  ganado: { este_mes: number; total: number } | null;
  contrapartes: Counterpart[];
  movimientos: WalletMovement[];
};

const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + guaranies.format(Math.abs(value));

export function WalletPage() {
  const result = usePortal<Wallet>('/liquidaciones/billetera');
  const data = result.data;

  return <>
    <Section title="Billetera" description="Lo que te deben las tiendas, lo que les debés y lo que ganaste con tus pedidos. Gesicom no cobra ni paga: cada liquidación se transfiere entre vos y la tienda." />
    {result.loading && !data ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : data && <>
      <dl className="result-strip wallet-summary">
        <div><dt>Te deben</dt><dd>{guaranies.format(data.total.me_deben)}</dd><small>Liquidaciones cerradas</small></div>
        <div><dt>Debés</dt><dd>{guaranies.format(data.total.debo)}</dd><small>Liquidaciones cerradas</small></div>
        <div><dt>En curso</dt><dd>{signed(data.total.en_curso)}</dd><small>Todavía puede cambiar</small></div>
        {data.ganado && <div><dt>Ganaste este mes</dt><dd>{guaranies.format(data.ganado.este_mes)}</dd><small>Total: {guaranies.format(data.ganado.total)}</small></div>}
      </dl>

      <section className="panel" aria-labelledby="wallet-stores-title">
        <h2 id="wallet-stores-title">Por tienda</h2>
        {!data.contrapartes.length ? <Empty title="Sin saldos" description="Cuando entregues pedidos de una tienda, acá vas a ver cuánto te debe y cuánto le debés." />
          : <div className="table-scroll" tabIndex={0} aria-label="Saldos por tienda"><table>
            <thead><tr><th>Tienda</th><th className="num">Te debe</th><th className="num">Le debés</th><th className="num">En curso</th></tr></thead>
            <tbody>{data.contrapartes.map(store => <tr key={store.id}>
              <td>{store.nombre}{store.vencidas > 0 && <span className="wallet-overdue"><CircleAlert size={16} aria-hidden="true" />No pagó a tiempo: no puede vender tus productos hasta que confirmes el pago.</span>}</td>
              <td className="num">{guaranies.format(store.me_deben)}</td>
              <td className="num">{guaranies.format(store.debo)}</td>
              <td className="num">{signed(store.en_curso)}</td>
            </tr>)}</tbody>
          </table></div>}
        <p className="help">Para pagar, cobrar o confirmar un pago andá a <Link to="/liquidaciones">Liquidaciones</Link>.</p>
      </section>

      <section className="panel" aria-labelledby="wallet-moves-title">
        <h2 id="wallet-moves-title">Últimos movimientos</h2>
        {!data.movimientos.length ? <p className="help">Todavía no hay movimientos.</p>
          : <div className="table-scroll" tabIndex={0} aria-label="Últimos movimientos"><table>
            <thead><tr><th>Fecha</th><th>Tienda</th><th>Detalle</th><th className="num">Monto</th></tr></thead>
            <tbody>{data.movimientos.map(move => <tr key={move.id}>
              <td>{fecha.format(new Date(move.fecha))}</td>
              <td>{move.contraparte}</td>
              <td>{move.concepto}<small className="wallet-liq">Liquidación #{move.liquidacion_id}</small></td>
              <td className="num">{signed(move.monto)}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </>}
  </>;
}
