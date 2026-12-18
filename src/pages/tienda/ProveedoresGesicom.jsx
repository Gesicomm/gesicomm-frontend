import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Loader, Search, Truck, X } from 'lucide-react';
import { vitrinaService } from '../../services/vitrinaService';
import './conexion-logistica.css';

const gs = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 });
const fecha = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', dateStyle: 'medium' });
const PAGO_ESPECIAL = { 'Al Recibir': 'Solo contra entrega', Anticipado: 'Solo pagado antes' };
const mensajeError = (e, porDefecto) => e?.response?.data?.error || e?.response?.data?.message || porDefecto;

function unidades({ rango_min: min, rango_max: max }) {
  if (max === null || max === undefined) return min > 1 ? `Desde ${min} unidades` : null;
  if (min <= 1) return `Hasta ${max} ${max === 1 ? 'unidad' : 'unidades'}`;
  return `De ${min} a ${max} unidades`;
}
// 24 → "1 día", 48 → "2 días", 36 → "36 horas".
function duracion(horas) {
  if (horas >= 24 && horas % 24 === 0) return `${horas / 24} ${horas === 24 ? 'día' : 'días'}`;
  return `${horas} ${horas === 1 ? 'hora' : 'horas'}`;
}
function tiempo({ tiempo_entrega_min_hs: min, tiempo_entrega_max_hs: max }) {
  if (!min && !max) return null;
  if (min && max && min !== max) {
    if (min % 24 === 0 && max % 24 === 0) return `Llega en ${min / 24} a ${max / 24} días`;
    return `Llega en ${min} a ${max} horas`;
  }
  return `Llega en ${duracion(min || max)}`;
}

/**
 * El tarifario agrupado como lo piensa una persona: por departamento, con
 * cada ciudad y su costo; "resto del departamento" al final de su grupo y
 * "resto del país" en un grupo propio, último.
 */
function agrupar(tarifas) {
  const grupos = new Map();
  for (const t of tarifas) {
    const pais = t.tipo_cobertura === 'RESTO_PAIS';
    const titulo = pais ? 'Resto del país' : (t.departamento || t.ciudad || 'Otras zonas');
    const etiqueta = pais ? 'Cualquier otra ciudad del país'
      : t.tipo_cobertura === 'RESTO_DEPARTAMENTO' ? `Otras ciudades de ${t.departamento || 'este departamento'}` : t.ciudad;
    const orden = pais ? 2 : t.tipo_cobertura === 'RESTO_DEPARTAMENTO' ? 1 : 0;
    if (!grupos.has(titulo)) grupos.set(titulo, { titulo, pais, filas: [] });
    grupos.get(titulo).filas.push({ ...t, etiqueta, orden });
  }
  return [...grupos.values()]
    .map(g => ({ ...g, filas: g.filas.sort((a, b) => a.orden - b.orden || a.etiqueta.localeCompare(b.etiqueta, 'es') || a.rango_min - b.rango_min) }))
    .sort((a, b) => (a.pais - b.pais) || (b.titulo === 'Asunción') - (a.titulo === 'Asunción') || a.titulo.localeCompare(b.titulo, 'es'));
}
const lista = palabras => (palabras.length < 2 ? palabras.join('') : `${palabras.slice(0, -1).join(', ')} y ${palabras[palabras.length - 1]}`);

/**
 * Mi negocio → Proveedor: los proveedores de Gesicom. Todas las tiendas ven
 * sus productos en el catálogo, pero para publicarlos en su e-commerce tienen
 * que conectarse: buscan al proveedor, ven su tarifario de delivery (lo carga
 * en su portal) y sus condiciones de entrega (su configuración), y aceptan.
 */
export default function ProveedoresGesicom() {
  const [busqueda, setBusqueda] = useState('');
  const [proveedores, setProveedores] = useState(null);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(null);
  const [hayAlguno, setHayAlguno] = useState(false);
  const pedido = useRef(0);

  const cargar = (texto = busqueda) => {
    const numero = ++pedido.current;
    setError('');
    return vitrinaService.proveedores(texto)
      .then(lista => {
        if (numero !== pedido.current) return;
        setProveedores(lista);
        if (lista.length) setHayAlguno(true);
      })
      .catch(e => { if (numero === pedido.current) setError(mensajeError(e, 'No pudimos traer los proveedores. Volvé a intentar.')); });
  };

  useEffect(() => {
    const espera = setTimeout(() => cargar(busqueda), busqueda ? 300 : 0);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda]);

  // Sin proveedores en el catálogo (y sin buscar) la sección no ocupa lugar.
  if (!error && proveedores && !proveedores.length && !busqueda && !hayAlguno) return null;

  const actualizar = detalle => {
    setProveedores(actual => (actual || []).map(p => (p.id === detalle.id ? { ...p, conectado: detalle.conectado, conectado_en: detalle.conectado_en } : p)));
  };

  return (
    <section className="tarifario" aria-labelledby="tarifario-titulo">
      <h3 id="tarifario-titulo">Proveedores de Gesicom</h3>
      <p className="tarifario-intro">
        Sus productos ya se ven en tu catálogo. Para publicarlos en tu e-commerce, conectá tu tienda con el proveedor:
        revisá su tarifario de delivery y sus condiciones de entrega, y aceptá.
      </p>
      <label className="tarifario-buscador">
        <Search size={18} aria-hidden="true" />
        <span className="tarifario-oculto">Buscar proveedor</span>
        <input type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar proveedor por nombre" maxLength={100} />
      </label>
      {error && <p className="tarifario-error" role="alert">{error}</p>}
      {proveedores === null && !error ? (
        <p className="tarifario-cargando" role="status"><Loader size={16} className="spin-icon" /> Buscando proveedores…</p>
      ) : proveedores && !proveedores.length ? (
        <p className="tarifario-cargando">No encontramos proveedores con "{busqueda}".</p>
      ) : (
        <ul className="logistica-providers">
          {(proveedores || []).map(p => (
            <li key={p.id} className="logistica-provider">
              <div className="logistica-provider-main">
                <div className="logistica-logo" data-inicial={p.logo_url ? undefined : p.nombre.trim()[0]}>
                  {p.logo_url && <img src={p.logo_url} alt="" onError={e => { e.currentTarget.hidden = true; e.currentTarget.parentElement.dataset.inicial = p.nombre.trim()[0]; }} />}
                </div>
                <div className="logistica-provider-copy">
                  <h3>{p.nombre} {p.conectado ? <span className="tarifario-estado tarifario-conectado">Conectado</span> : <span className="tarifario-estado">Sin conectar</span>}</h3>
                  <p>{p.productos} {p.productos === 1 ? 'producto' : 'productos'} en tu catálogo</p>
                  {p.a_la_venta ? (
                    <p className="logistica-provider-data"><Truck size={16} aria-hidden="true" /> Entrega en {p.zonas} {p.zonas === 1 ? 'zona' : 'zonas'} · envío desde {gs.format(p.envio_desde)}</p>
                  ) : (
                    <p className="tarifario-aviso"><CircleAlert size={16} aria-hidden="true" /> Todavía no cargó a dónde entrega. Sus productos no se pueden vender hasta que lo haga.</p>
                  )}
                </div>
              </div>
              <div className="tarifario-detalle">
                <button type="button" className="tarifario-boton" aria-expanded={abierto === p.id} onClick={() => setAbierto(abierto === p.id ? null : p.id)}>
                  {abierto === p.id ? 'Ocultar detalles' : p.conectado ? 'Ver detalles' : 'Ver detalles y conectar'}
                </button>
                {abierto === p.id && <DetalleProveedor id={p.id} alCambiar={actualizar} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DetalleProveedor({ id, alCambiar }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [acepta, setAcepta] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [desconectando, setDesconectando] = useState(false);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vigente = true;
    vitrinaService.proveedor(id)
      .then(datos => { if (vigente) setD(datos); })
      .catch(e => { if (vigente) setError(mensajeError(e, 'No pudimos abrir los detalles del proveedor.')); });
    return () => { vigente = false; };
  }, [id]);

  const ejecutar = async (accion, mensaje) => {
    setOcupado(true); setError(''); setAviso('');
    try {
      const nuevo = await accion();
      setD(nuevo); alCambiar(nuevo); setAviso(mensaje(nuevo)); setDesconectando(false); setAcepta(false);
    } catch (e) {
      setError(mensajeError(e, 'No pudimos guardar el cambio. Volvé a intentar.'));
    } finally {
      setOcupado(false);
    }
  };

  if (error && !d) return <p className="tarifario-error" role="alert">{error}</p>;
  if (!d) return <p className="tarifario-cargando" role="status"><Loader size={16} className="spin-icon" /> Abriendo detalles…</p>;
  const { entrega, cobro } = d;
  const grupos = agrupar(d.tarifas);
  const desde = d.tarifas.length ? Math.min(...d.tarifas.map(t => t.costo)) : null;
  const diasLiquidacion = lista(cobro.dias_de_liquidacion) || 'lunes';
  const salidaCargada = entrega.delivery_propio && entrega.horarios_de_salida.length > 0;

  return (
    <div className="prov-detalle">
      <dl className="prov-resumen">
        <div><dt>Zonas de entrega</dt><dd>{d.tarifas.length || '—'}</dd></div>
        <div><dt>Envío desde</dt><dd>{desde === null ? '—' : gs.format(desde)}</dd></div>
        <div><dt>{cobro.modo === 'PAGO_ANTICIPADO' ? 'Pago' : 'Liquidación'}</dt><dd>{cobro.modo === 'PAGO_ANTICIPADO' ? 'Por adelantado' : `Los ${diasLiquidacion}`}</dd></div>
      </dl>

      <section className="prov-bloque" aria-labelledby={`prov-tarifas-${d.id}`}>
        <h4 id={`prov-tarifas-${d.id}`}><span className="prov-paso" aria-hidden="true">1</span>A dónde entrega y cuánto cuesta el envío</h4>
        {!grupos.length ? (
          <p className="tarifario-aviso"><CircleAlert size={16} aria-hidden="true" /> Todavía no cargó a dónde entrega. Podés conectarte, pero sus productos no se venden hasta que lo haga.</p>
        ) : (
          <>
            <div className="prov-grupos">
              {grupos.map(g => (
                <div className="prov-grupo" key={g.titulo}>
                  <h5>{g.titulo}</h5>
                  <ul aria-label={`Envíos en ${g.titulo}`}>
                    {g.filas.map((t, i) => {
                      const extras = [PAGO_ESPECIAL[t.tipo_pago], unidades(t), tiempo(t)].filter(Boolean);
                      return (
                        <li key={`${t.etiqueta}-${i}`}>
                          <span className="prov-ciudad">
                            <strong>{t.etiqueta}</strong>
                            {extras.length > 0 && <span className="prov-extras">{extras.map(x => <span key={x}>{x}</span>)}</span>}
                          </span>
                          <span className="prov-costo">{gs.format(t.costo)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <p className="prov-nota">Tus clientes solo pueden elegir estas zonas para los productos de {d.nombre}. El envío se rinde en la liquidación con el proveedor.</p>
          </>
        )}
      </section>

      <section className="prov-bloque" aria-labelledby={`prov-entrega-${d.id}`}>
        <h4 id={`prov-entrega-${d.id}`}><span className="prov-paso" aria-hidden="true">2</span>Cuándo sale el delivery</h4>
        {!salidaCargada ? (
          <p className="prov-pendiente">{d.nombre} todavía no cargó sus días y horarios de salida.</p>
        ) : (
          <ul className="prov-lista">
            <li><strong>Días:</strong> {lista(entrega.dias_de_salida)}</li>
            <li><strong>Horarios:</strong> {lista(entrega.horarios_de_salida)}</li>
            {entrega.corte_minutos ? <li>Lo que confirmás hasta <strong>{entrega.corte_minutos} minutos antes</strong> de un horario sale en esa salida.</li> : null}
            {entrega.notas && <li className="prov-cita">“{entrega.notas}”</li>}
          </ul>
        )}
      </section>

      <section className="prov-bloque" aria-labelledby={`prov-cobro-${d.id}`}>
        <h4 id={`prov-cobro-${d.id}`}><span className="prov-paso" aria-hidden="true">3</span>Cómo se paga</h4>
        <p>{cobro.modo === 'PAGO_ANTICIPADO'
          ? 'Le pagás cada pedido por adelantado, antes de que lo prepare.'
          : `Al confirmar un pedido no pagás nada. Todo se suma en una liquidación que se cierra los ${diasLiquidacion}, y ahí ves cuánto le debés o cuánto te transfiere.`}</p>
      </section>

      {error && <p className="tarifario-error" role="alert">{error}</p>}
      {aviso && <p className="tarifario-ok" role="status"><CheckCircle2 size={16} aria-hidden="true" /> {aviso}</p>}

      {d.conectado ? (
        <div className="tarifario-conexion">
          <p role="status"><CheckCircle2 size={16} aria-hidden="true" /> Tu tienda está conectada con {d.nombre}{d.conectado_en ? ` desde el ${fecha.format(new Date(d.conectado_en))}` : ''}. Ya podés publicar sus productos en tu e-commerce.</p>
          {!desconectando ? (
            <button type="button" className="tarifario-boton" onClick={() => setDesconectando(true)}>Desconectar</button>
          ) : (
            <div className="tarifario-confirmar">
              <p>Si te desconectás, los productos de {d.nombre} dejan de verse y venderse en tu e-commerce.</p>
              <div className="tarifario-acciones">
                <button type="button" className="tarifario-boton" disabled={ocupado} onClick={() => setDesconectando(false)}><X size={16} aria-hidden="true" /> Cancelar</button>
                <button type="button" className="tarifario-boton tarifario-peligro" disabled={ocupado}
                  onClick={() => ejecutar(() => vitrinaService.desconectarProveedor(d.id), n => `Te desconectaste de ${n.nombre}.`)}>
                  {ocupado ? 'Desconectando…' : `Sí, desconectar de ${d.nombre}`}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="tarifario-conexion">
          <label className="tarifario-acepto">
            <input type="checkbox" checked={acepta} onChange={e => setAcepta(e.target.checked)} />
            <span>Revisé el tarifario y las condiciones de entrega de {d.nombre} y las acepto.</span>
          </label>
          <button type="button" className="btn-primary tarifario-conectar" disabled={!acepta || ocupado}
            onClick={() => ejecutar(() => vitrinaService.conectarProveedor(d.id), () => '')}>
            {ocupado ? 'Conectando…' : `Conectar con ${d.nombre}`}
          </button>
        </div>
      )}
    </div>
  );
}
