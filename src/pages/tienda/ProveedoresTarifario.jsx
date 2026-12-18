import React, { useEffect, useState } from 'react';
import { ChevronDown, CircleAlert, Truck } from 'lucide-react';
import { vitrinaService } from '../../services/vitrinaService';

const gs = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 });
const PAGO = { Ambos: 'Contra entrega o pagado antes', 'Al Recibir': 'Solo contra entrega', Anticipado: 'Solo pagado antes' };
const COBERTURA = { CIUDAD: 'Ciudad', RESTO_DEPARTAMENTO: 'Resto del departamento', RESTO_PAIS: 'Resto del país' };

function unidades({ rango_min: min, rango_max: max }) {
  if (max === null || max === undefined) return min > 1 ? `${min} o más` : 'Cualquier cantidad';
  return min === max ? `${min}` : `${min} a ${max}`;
}
function tiempo({ tiempo_entrega_min_hs: min, tiempo_entrega_max_hs: max }) {
  if (!min && !max) return '—';
  if (min && max && min !== max) return `${min} a ${max} h`;
  return `${min || max} h`;
}
function desde(tarifas) {
  return Math.min(...tarifas.map(t => t.costo));
}

/**
 * Mi negocio → Proveedor: los proveedores de Gesicom cuyos productos podés
 * vender, con su tarifario de delivery por zona. Cada proveedor entrega lo
 * suyo con su delivery y el envío se rinde en la liquidación con él, así que
 * la tienda tiene que ver a dónde llega y cuánto cobra antes de vender.
 */
export default function ProveedoresTarifario() {
  const [proveedores, setProveedores] = useState(null);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(null);

  useEffect(() => {
    let vigente = true;
    vitrinaService.proveedoresDelivery()
      .then(lista => { if (vigente) { setProveedores(lista); if (lista.length === 1) setAbierto(lista[0].id); } })
      .catch(() => { if (vigente) setError('No pudimos traer los tarifarios de los proveedores. Volvé a intentar más tarde.'); });
    return () => { vigente = false; };
  }, []);

  if (error) return <section className="tarifario"><p className="tarifario-error" role="alert">{error}</p></section>;
  if (!proveedores || !proveedores.length) return null;

  return (
    <section className="tarifario" aria-labelledby="tarifario-titulo">
      <h3 id="tarifario-titulo">Proveedores de Gesicom</h3>
      <p className="tarifario-intro">
        Podés vender sus productos sin conectarte: cada uno entrega con su propio delivery.
        Acá ves a dónde llega cada uno y cuánto cobra por envío. Ese costo se rinde en la liquidación con el proveedor.
      </p>
      <ul className="logistica-providers">
        {proveedores.map(p => {
          const abiertoEste = abierto === p.id;
          return (
            <li key={p.id} className="logistica-provider">
              <div className="logistica-provider-main">
                <div className="logistica-logo" data-inicial={p.logo_url ? undefined : p.nombre.trim()[0]}>
                  {p.logo_url && <img src={p.logo_url} alt="" onError={e => { e.currentTarget.hidden = true; e.currentTarget.parentElement.dataset.inicial = p.nombre.trim()[0]; }} />}
                </div>
                <div className="logistica-provider-copy">
                  <h3>{p.nombre}</h3>
                  <p>{p.productos} {p.productos === 1 ? 'producto' : 'productos'} en tu catálogo</p>
                  {p.a_la_venta ? (
                    <p className="logistica-provider-data"><Truck size={16} aria-hidden="true" /> Entrega en {p.tarifas.length} {p.tarifas.length === 1 ? 'zona' : 'zonas'} · envío desde {gs.format(desde(p.tarifas))}</p>
                  ) : (
                    <p className="tarifario-aviso"><CircleAlert size={16} aria-hidden="true" /> Todavía no cargó a dónde entrega. Sus productos no se pueden vender hasta que lo haga.</p>
                  )}
                </div>
              </div>
              {p.a_la_venta && (
                <div className="tarifario-detalle">
                  <button type="button" className="tarifario-boton" aria-expanded={abiertoEste} aria-controls={`tarifario-${p.id}`} onClick={() => setAbierto(abiertoEste ? null : p.id)}>
                    {abiertoEste ? 'Ocultar tarifario de delivery' : 'Ver tarifario de delivery'}
                    <ChevronDown size={16} aria-hidden="true" className={abiertoEste ? 'tarifario-girado' : ''} />
                  </button>
                  {abiertoEste && (
                    <div className="tarifario-tabla-envoltura" id={`tarifario-${p.id}`}>
                      <table className="tarifario-tabla">
                        <caption>Tarifario de delivery de {p.nombre}</caption>
                        <thead>
                          <tr><th scope="col">Zona</th><th scope="col">Cobertura</th><th scope="col">Pago</th><th scope="col">Unidades</th><th scope="col">Tiempo</th><th scope="col">Costo</th></tr>
                        </thead>
                        <tbody>
                          {p.tarifas.map((t, i) => (
                            <tr key={i}>
                              <td>{t.zona}</td>
                              <td>{COBERTURA[t.tipo_cobertura] || t.tipo_cobertura}</td>
                              <td>{PAGO[t.tipo_pago] || t.tipo_pago}</td>
                              <td>{unidades(t)}</td>
                              <td className="tarifario-sin-corte">{tiempo(t)}</td>
                              <td className="tarifario-costo">{gs.format(t.costo)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="tarifario-nota">Tus clientes solo pueden elegir estas zonas para los productos de {p.nombre}.</p>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
