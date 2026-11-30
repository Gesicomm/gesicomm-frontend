import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { canalesIntegracionService } from '../../services/canalesIntegracionService';
import './importarCatalogoRga.css';

const sinArticulos = { creados: 0, actualizados: 0, errores: 0 };
const guaranies = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG' });

export default function ImportarCatalogoRga({ tienda, alTerminar }) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState(null);
  const [precioEnPyg, setPrecioEnPyg] = useState(false);
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');
  const [pagina, setPagina] = useState(1);
  const [totales, setTotales] = useState(sinArticulos);
  const [terminado, setTerminado] = useState(false);

  async function previsualizar(evento) {
    evento.preventDefault();
    const form = evento.currentTarget;
    const { user, pass } = Object.fromEntries(new FormData(form));
    form.elements.pass.value = '';
    setOcupado('consulta');
    setError('');
    try {
      const datos = await canalesIntegracionService.previsualizarRga({ user, pass });
      setVista(datos);
      setPagina(1);
      setTotales(sinArticulos);
      setPrecioEnPyg(false);
      setTerminado(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado('');
    }
  }

  async function importar() {
    if (!vista || !precioEnPyg || ocupado) return;
    setOcupado('importacion');
    setError('');
    let siguiente = pagina;
    try {
      for (;;) {
        const resultado = await canalesIntegracionService.importarPaginaRga({
          sesion: vista.sesion, pagina: siguiente, precioEnPyg,
        });
        setTotales(actual => ({
          creados: actual.creados + resultado.creados,
          actualizados: actual.actualizados + resultado.actualizados,
          errores: actual.errores + resultado.errores_total,
        }));
        if (resultado.terminado) {
          setTerminado(true);
          alTerminar?.();
          break;
        }
        setPagina(++siguiente);
      }
    } catch (err) {
      setError(err.message);
      if (err.status === 410) setVista(null);
    } finally {
      setOcupado('');
    }
  }

  return <section className="card rga-importar" aria-labelledby={`${id}-titulo`}>
    <div className="rga-importar__fila">
      <div>
        <h3 id={`${id}-titulo`} className="oms-canal-card-title">Catálogo de RGA</h3>
        <p>Consultá los artículos de RGA e importalos a Mi catálogo de <strong>{tienda.nombre}</strong>.</p>
      </div>
      {!abierto && <button type="button" className="oms-btn oms-btn-primary" onClick={() => setAbierto(true)}>Importar desde RGA</button>}
    </div>
    {abierto && !vista && !terminado && <form onSubmit={previsualizar} className="rga-importar__formulario">
      <p>Ingresá el usuario y la contraseña que RGA te dio para su API. Gesicom usa el acceso para esta importación.</p>
      <div className="oms-form-grid">
        <div className="oms-field">
          <label htmlFor={`${id}-usuario`}>Usuario de RGA</label>
          <input id={`${id}-usuario`} name="user" autoComplete="off" maxLength={120} required disabled={Boolean(ocupado)} />
        </div>
        <div className="oms-field">
          <label htmlFor={`${id}-clave`}>Contraseña de RGA</label>
          <input id={`${id}-clave`} name="pass" type="password" autoComplete="new-password" maxLength={256} required disabled={Boolean(ocupado)} />
        </div>
      </div>
      <div className="rga-importar__acciones">
        <button type="submit" className="oms-btn oms-btn-primary" disabled={Boolean(ocupado)}>{ocupado ? 'Consultando RGA…' : 'Probar acceso y ver muestra'}</button>
        <button type="button" className="oms-btn" disabled={Boolean(ocupado)} onClick={() => { setError(''); setAbierto(false); }}>Cancelar</button>
      </div>
    </form>}
    {vista && !terminado && <div className="rga-importar__formulario">
      <p>Conexión correcta. Estos son algunos de los artículos que ingresarán en <strong>{vista.tienda.nombre}</strong>.</p>
      <ul className="rga-importar__muestra" aria-label="Muestra de artículos de RGA">
        {vista.muestra.map(p => <li key={p.sku}>
          <strong>{p.nombre}</strong>
          <span>SKU {p.sku} · Stock {p.stock} · {guaranies.format(p.precio)}</span>
        </li>)}
      </ul>
      <label className="rga-importar__confirmacion">
        <input type="checkbox" checked={precioEnPyg} disabled={Boolean(ocupado)} onChange={e => setPrecioEnPyg(e.target.checked)} />
        <span>El precio de RGA está en guaraníes y quiero usarlo como precio de venta en esta tienda.</span>
      </label>
      <p>Al volver a importar, los artículos de RGA se actualizan por SKU. Los productos ausentes del listado quedan en tu catálogo.</p>
      <div className="rga-importar__acciones">
        <button type="button" className="oms-btn oms-btn-primary" disabled={!precioEnPyg || Boolean(ocupado)} onClick={importar}>
          {ocupado ? 'Importando artículos…' : error ? 'Reanudar importación' : 'Importar catálogo'}
        </button>
        {!ocupado && <button type="button" className="oms-btn" onClick={() => { setVista(null); setError(''); }}>Volver al acceso</button>}
      </div>
    </div>}
    {(ocupado === 'importacion' || terminado || totales.creados > 0 || totales.actualizados > 0 || totales.errores > 0) && (
      <div className="rga-importar__formulario" role="status">
        <p>{terminado ? 'Importación terminada.' : ocupado ? `Procesando página ${pagina}…` : 'Resultado hasta ahora.'} {totales.creados} nuevos, {totales.actualizados} actualizados y {totales.errores} con errores.</p>
        {terminado && <div className="rga-importar__acciones">
          <Link className="oms-btn" to="/mi-catalogo">Ver Mi catálogo</Link>
          <button type="button" className="oms-btn" onClick={() => { setTerminado(false); setVista(null); setTotales(sinArticulos); }}>Importar de nuevo</button>
        </div>}
      </div>
    )}
    {error && <p className="oms-alert oms-alert-err" role="alert">{error}</p>}
  </section>;
}
