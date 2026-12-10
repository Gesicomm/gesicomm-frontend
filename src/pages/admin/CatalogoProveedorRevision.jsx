import { useEffect, useRef, useState } from 'react';
import { Calendar, Check, CheckCheck, ImageOff, PackageSearch, RefreshCw, Search, X } from 'lucide-react';
import API from '../../services/api';
import './catalogoProveedorRevision.css';

/**
 * Qué quiere ofrecer cada proveedor.
 *
 * Un proveedor aceptado sube su catálogo por API, pero nada se publica
 * solo: hasta que un administrador lo apruebe, el producto no aparece en
 * Mi catálogo de ningún comercio ni se puede usar en una landing. Acá se
 * ve lo que mandaron —foto, precio, categoría— y se aprueba o se rechaza,
 * de a uno o varios juntos.
 */

const ESTADOS = { pendiente: 'Esperando revisión', aprobado: 'Aprobados', rechazado: 'Rechazados' };
const ETIQUETAS = { pendiente: 'Pendiente', aprobado: 'Aprobado', rechazado: 'Rechazado' };
const ORDENES = [
  { value: 'recientes', label: 'Más recientes' },
  { value: 'antiguos', label: 'Más antiguos' },
  { value: 'nombre', label: 'Nombre A-Z' },
  { value: 'precio_asc', label: 'Menor precio' },
  { value: 'precio_desc', label: 'Mayor precio' },
];
const guaranies = valor => (valor == null ? 'Sin precio' : `Gs ${Number(valor).toLocaleString('es-PY')}`);
const fecha = valor => (valor ? new Date(valor).toLocaleString('es-PY') : '—');

export default function CatalogoProveedorRevision() {
  const [estado, setEstado] = useState('pendiente');
  const [proveedorId, setProveedorId] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [texto, setTexto] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [ordenarPor, setOrdenarPor] = useState('recientes');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [resultado, setResultado] = useState({ productos: [], proveedores: [], categorias: [], total: 0, total_paginas: 0, resumen: {} });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [elegidos, setElegidos] = useState([]);
  const [decision, setDecision] = useState(null); // 'aprobado' | 'rechazado'
  const [nota, setNota] = useState('');
  const [errorDecision, setErrorDecision] = useState('');
  const [guardando, setGuardando] = useState(false);
  // URLs de imagen que el navegador no pudo traer (la URL del proveedor
  // responde con un error, una redirección a un login, o no existe).
  const [rotas, setRotas] = useState(() => new Set());
  const notaRef = useRef(null);
  const avisoRef = useRef(null);

  const marcarRota = url => setRotas(prev => (prev.has(url) ? prev : new Set(prev).add(url)));

  useEffect(() => {
    const termino = texto.trim();
    if (termino === busqueda) return;
    const timer = setTimeout(() => {
      setBusqueda(termino);
      setPage(1);
      setDecision(null);
    }, termino ? 220 : 0);
    return () => clearTimeout(timer);
  }, [texto, busqueda]);

  // Los filtros de la pantalla, sin paginación: los mismos sirven para
  // listar y para "Aprobar todos", así se aprueba exactamente lo que se ve.
  const filtrosActivos = {
    ...(proveedorId ? { proveedorId: Number(proveedorId) } : {}),
    ...(categoriaId ? { categoriaId: Number(categoriaId) } : {}),
    ...(busqueda ? { busqueda } : {}),
    ...(fechaDesde ? { fechaDesde } : {}),
    ...(fechaHasta ? { fechaHasta } : {}),
  };

  useEffect(() => {
    let vigente = true;
    setCargando(true); setError('');
    const filtros = {
      estado,
      page,
      limit: 20,
      ...(proveedorId ? { proveedorId } : {}),
      ...(categoriaId ? { categoriaId } : {}),
      ...(busqueda ? { busqueda } : {}),
      ...(fechaDesde ? { fechaDesde } : {}),
      ...(fechaHasta ? { fechaHasta } : {}),
      ...(ordenarPor && ordenarPor !== 'recientes' ? { ordenarPor } : {}),
    };
    const peticion = typeof API.post === 'function'
      ? API.post('/publico/admin/solicitudes-proveedores/catalogo/buscar', filtros)
      : API.get('/publico/admin/solicitudes-proveedores/catalogo', { params: filtros });

    peticion
      .then(({ data }) => {
        if (!vigente) return;
        if (page > 1 && !data.productos.length) { setPage(p => p - 1); return; }
        setResultado({
          productos: data.productos || [],
          proveedores: data.proveedores || [],
          categorias: data.categorias || [],
          total: data.total || 0,
          total_paginas: data.total_paginas || 0,
          resumen: data.resumen || {},
        });
        setElegidos([]);
      })
      .catch(err => { if (vigente) setError(err.response?.data?.message || 'No pudimos cargar el catálogo de los proveedores. Volvé a intentar.'); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [estado, proveedorId, categoriaId, busqueda, fechaDesde, fechaHasta, ordenarPor, page, revision]);

  const hayFiltrosActivos = Boolean(texto.trim() || busqueda || proveedorId || categoriaId || fechaDesde || fechaHasta || ordenarPor !== 'recientes');
  const limpiarFiltros = () => {
    setTexto('');
    setBusqueda('');
    setProveedorId('');
    setCategoriaId('');
    setFechaDesde('');
    setFechaHasta('');
    setOrdenarPor('recientes');
    setPage(1);
    setDecision(null);
  };

  useEffect(() => { if (decision) notaRef.current?.focus(); }, [decision]);
  useEffect(() => { if (aviso) avisoRef.current?.focus(); }, [aviso]);

  const alternar = id => setElegidos(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  const todos = () => setElegidos(elegidos.length === resultado.productos.length ? [] : resultado.productos.map(p => p.id));

  const empezar = siguiente => {
    if (!elegidos.length && siguiente !== 'todos') return;
    setDecision(siguiente); setNota(''); setErrorDecision(''); setAviso('');
  };

  const nombreProveedor = proveedorId ? resultado.proveedores.find(p => String(p.id) === String(proveedorId))?.nombre : null;
  const alcanceTodos = (resultado.total === 1 ? 'el único producto pendiente' : `los ${resultado.total} productos pendientes`)
    + (nombreProveedor ? ` de ${nombreProveedor}` : '')
    + (Object.keys(filtrosActivos).some(k => k !== 'proveedorId') ? ' que coinciden con los filtros' : '');

  const guardar = async event => {
    event.preventDefault();
    if (guardando || !decision) return;
    if (decision === 'rechazado' && nota.trim().length < 3) {
      setErrorDecision('Indicá el motivo del rechazo: es lo que se le explica al proveedor.');
      notaRef.current?.focus();
      return;
    }
    setGuardando(true); setErrorDecision('');
    try {
      const { data } = decision === 'todos'
        ? await API.patch('/publico/admin/solicitudes-proveedores/catalogo/aprobar-todos', {
          filtros: filtrosActivos, total_esperado: resultado.total, nota: nota.trim(),
        })
        : await API.patch('/publico/admin/solicitudes-proveedores/catalogo', {
          ids: elegidos, estado: decision, nota: nota.trim(),
        });
      setAviso(data.estado === 'aprobado'
        ? `${data.revisados} ${data.revisados === 1 ? 'producto aprobado' : 'productos aprobados'}. Ya se ven en el catálogo de todos los comercios.`
        : `${data.revisados} ${data.revisados === 1 ? 'producto rechazado' : 'productos rechazados'}. No se publican y el motivo queda guardado.`);
      setDecision(null); setNota(''); setElegidos([]); setRevision(r => r + 1);
    } catch (err) {
      // La lista cambió mientras se decidía: se recarga para que el número
      // del título sea el real antes de volver a confirmar.
      if (decision === 'todos' && err.response?.status === 409) setRevision(r => r + 1);
      setErrorDecision(err.response?.data?.errores?.map(e => e.mensaje).join(' ') || err.response?.data?.message || 'No pudimos guardar la decisión. Tu nota se conserva para reintentar.');
    } finally { setGuardando(false); }
  };

  return <section className="prov-catalogo" aria-labelledby="prov-catalogo-titulo">
    <header className="prov-catalogo-head">
      <div>
        <span className="provider-eyebrow">Mercadería</span>
        <h2 id="prov-catalogo-titulo">Qué quieren ofrecer</h2>
        <p>Los productos que los proveedores subieron por su API. Hasta que los apruebes acá, no se ven en el catálogo de ningún comercio ni se pueden usar en una landing.</p>
      </div>
      <button type="button" disabled={cargando || guardando} onClick={() => { setDecision(null); setRevision(r => r + 1); }}>
        <RefreshCw size={18} /> Actualizar
      </button>
    </header>

    <nav className="provider-status-filters" aria-label="Estado de los productos">
      {Object.entries(ESTADOS).map(([key, label]) => <button type="button" key={key} aria-pressed={estado === key} disabled={guardando}
        onClick={() => { setEstado(key); setPage(1); setDecision(null); setAviso(''); }}>
        <span>{label}</span><strong>{cargando || error ? '—' : resultado.resumen[key] ?? 0}</strong>
      </button>)}
    </nav>

    <section className="prov-catalogo-filtros" aria-label="Filtros de productos">
      <div className="prov-catalogo-campo prov-catalogo-campo--busqueda">
        <label htmlFor="prov-catalogo-busqueda">Buscar producto</label>
        <div className="prov-catalogo-input-wrap">
          <Search size={16} className="prov-catalogo-input-icon" aria-hidden="true" />
          <input
            id="prov-catalogo-busqueda"
            type="search"
            value={texto}
            disabled={guardando}
            placeholder="Nombre, SKU o referencia…"
            onChange={e => setTexto(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                const termino = texto.trim();
                if (termino !== busqueda) {
                  setBusqueda(termino);
                  setPage(1);
                  setDecision(null);
                }
              }
            }}
          />
          {texto && (
            <button
              type="button"
              className="prov-catalogo-input-clear"
              aria-label="Limpiar búsqueda"
              disabled={guardando}
              onClick={() => { setTexto(''); setBusqueda(''); setPage(1); setDecision(null); }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="prov-catalogo-campo">
        <label htmlFor="prov-catalogo-proveedor">Proveedor</label>
        <select id="prov-catalogo-proveedor" value={proveedorId} disabled={guardando}
          onChange={e => { setProveedorId(e.target.value); setPage(1); setDecision(null); }}>
          <option value="">Todos los proveedores</option>
          {resultado.proveedores.map(p => (
            <option key={p.id} value={p.id}>
              {p.nombre} ({p.en_estado ?? p.pendientes ?? 0})
            </option>
          ))}
        </select>
      </div>

      {resultado.categorias?.length > 0 && (
        <div className="prov-catalogo-campo">
          <label htmlFor="prov-catalogo-categoria">Categoría</label>
          <select id="prov-catalogo-categoria" value={categoriaId} disabled={guardando}
            onChange={e => { setCategoriaId(e.target.value); setPage(1); setDecision(null); }}>
            <option value="">Todas las categorías</option>
            {resultado.categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
      )}

      <div className="prov-catalogo-campo">
        <label htmlFor="prov-catalogo-desde">Desde fecha</label>
        <div className="prov-catalogo-input-wrap">
          <Calendar size={16} className="prov-catalogo-input-icon" aria-hidden="true" />
          <input
            id="prov-catalogo-desde"
            type="date"
            value={fechaDesde}
            max={fechaHasta || undefined}
            disabled={guardando}
            onChange={e => { setFechaDesde(e.target.value); setPage(1); setDecision(null); }}
          />
        </div>
      </div>

      <div className="prov-catalogo-campo">
        <label htmlFor="prov-catalogo-hasta">Hasta fecha</label>
        <div className="prov-catalogo-input-wrap">
          <Calendar size={16} className="prov-catalogo-input-icon" aria-hidden="true" />
          <input
            id="prov-catalogo-hasta"
            type="date"
            value={fechaHasta}
            min={fechaDesde || undefined}
            disabled={guardando}
            onChange={e => { setFechaHasta(e.target.value); setPage(1); setDecision(null); }}
          />
        </div>
      </div>

      <div className="prov-catalogo-campo">
        <label htmlFor="prov-catalogo-orden">Ordenar por</label>
        <select id="prov-catalogo-orden" value={ordenarPor} disabled={guardando}
          onChange={e => { setOrdenarPor(e.target.value); setPage(1); setDecision(null); }}>
          {ORDENES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {hayFiltrosActivos && (
        <div className="prov-catalogo-filtros-acciones">
          <button type="button" className="prov-catalogo-limpiar" disabled={guardando} onClick={limpiarFiltros}>
            <X size={16} /> Limpiar filtros
          </button>
        </div>
      )}
    </section>

    {aviso && <p className="provider-notice" role="status" tabIndex={-1} ref={avisoRef}>{aviso}</p>}

    {cargando ? <p role="status">Cargando productos…</p>
      : error ? <div role="alert"><p>{error}</p><button type="button" onClick={() => setRevision(r => r + 1)}>Reintentar</button></div>
        : !resultado.productos.length ? <div className="web-requests-empty">
          <PackageSearch size={32} />
          <h3>
            {hayFiltrosActivos
              ? 'No encontramos productos con esos filtros'
              : `No hay productos ${estado === 'pendiente' ? 'esperando revisión' : ESTADOS[estado].toLowerCase()}`}
          </h3>
          <p>
            {hayFiltrosActivos
              ? 'Probá cambiar el nombre, el rango de fechas o limpiar los filtros.'
              : 'Cuando un proveedor cargue su catálogo con su API Key, cada producto llega acá antes de publicarse.'}
          </p>
          {hayFiltrosActivos && (
            <button type="button" onClick={limpiarFiltros} style={{ marginTop: 12 }}>
              Limpiar filtros
            </button>
          )}
        </div> : <>

          {estado === 'pendiente' && <div className="prov-catalogo-barra">
            <label className="prov-catalogo-todos">
              <input type="checkbox" checked={elegidos.length === resultado.productos.length} onChange={todos} disabled={guardando} />
              Seleccionar los {resultado.productos.length} de esta página
            </label>
            <span className="prov-catalogo-elegidos">{elegidos.length} {elegidos.length === 1 ? 'elegido' : 'elegidos'}</span>
            <div className="provider-actions">
              <button type="button" className="provider-accept" disabled={!elegidos.length || guardando} onClick={() => empezar('aprobado')}>
                <Check size={18} /> Aprobar
              </button>
              <button type="button" className="provider-reject" disabled={!elegidos.length || guardando} onClick={() => empezar('rechazado')}>
                <X size={18} /> Rechazar
              </button>
              <button type="button" className="provider-accept prov-catalogo-aprobar-todos" disabled={!resultado.total || guardando} onClick={() => empezar('todos')}>
                <CheckCheck size={18} /> Aprobar todos ({resultado.total})
              </button>
            </div>
          </div>}

          {decision && <form className="provider-decision" onSubmit={guardar} aria-label="Confirmar la decisión">
            <h3>{decision === 'todos'
              ? `Aprobar ${alcanceTodos}`
              : `${decision === 'aprobado' ? 'Aprobar' : 'Rechazar'} ${elegidos.length} ${elegidos.length === 1 ? 'producto' : 'productos'}`}</h3>
            <label htmlFor="prov-catalogo-nota">{decision === 'rechazado' ? 'Motivo del rechazo (obligatorio)' : 'Nota de revisión (opcional)'}</label>
            <textarea id="prov-catalogo-nota" ref={notaRef} value={nota} onChange={e => setNota(e.target.value)} maxLength={2000} rows={3}
              required={decision === 'rechazado'} disabled={guardando} aria-describedby="prov-catalogo-nota-ayuda" />
            <p id="prov-catalogo-nota-ayuda">
              {decision === 'todos'
                ? 'Incluye todas las páginas, no solo la que estás viendo. Todos quedan visibles en el catálogo de los comercios y se pueden usar en landings y páginas de venta.'
                : decision === 'aprobado'
                ? 'Al aprobar, el producto queda visible en el catálogo de todos los comercios y se puede usar en landings y páginas de venta.'
                : 'El motivo queda guardado junto con la decisión y es lo que se le explica al proveedor.'}
            </p>
            {errorDecision && <p role="alert" className="provider-error">{errorDecision}</p>}
            <div className="provider-actions">
              <button type="submit" disabled={guardando} className={decision === 'rechazado' ? 'provider-reject' : 'provider-accept'}>
                {guardando ? 'Guardando…' : decision === 'todos' ? (resultado.total === 1 ? 'Aprobar el producto' : `Aprobar los ${resultado.total}`) : decision === 'aprobado' ? 'Confirmar aprobación' : 'Confirmar rechazo'}
              </button>
              <button type="button" onClick={() => { setDecision(null); setErrorDecision(''); }} disabled={guardando}>Cancelar</button>
            </div>
          </form>}

          <ul className="prov-catalogo-lista">
            {resultado.productos.map(p => <li key={p.id}>
              <article className={`prov-producto ${elegidos.includes(p.id) ? 'is-selected' : ''}`}>
                {estado === 'pendiente' && <label className="prov-producto-check">
                  <input type="checkbox" checked={elegidos.includes(p.id)} onChange={() => alternar(p.id)} disabled={guardando}
                    aria-label={`Elegir ${p.nombre}`} />
                </label>}

                {/* "Sin foto" y "la foto no carga" se veían igual —un marco
                    vacío—, y son cosas distintas al decidir: una es un
                    producto incompleto, la otra una URL que el proveedor
                    tiene que corregir. */}
                <div className="prov-producto-foto">
                  {!p.imagenes[0]
                    ? <span className="prov-producto-sinfoto"><ImageOff size={22} /> Sin foto</span>
                    : rotas.has(p.imagenes[0])
                      ? <span className="prov-producto-sinfoto prov-producto-rota" title={p.imagenes[0]}>
                        <ImageOff size={22} />
                        <strong>No carga</strong>
                        <small>{p.imagenes[0]}</small>
                      </span>
                      : <img src={p.imagenes[0]} alt="" loading="lazy" onError={() => marcarRota(p.imagenes[0])} />}
                </div>

                <div className="prov-producto-datos">
                  <div className="prov-producto-top">
                    {p.proveedor && <span className="prov-producto-proveedor">
                      {p.proveedor.logo_url && <img src={p.proveedor.logo_url} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none'; }} />}
                      {p.proveedor.nombre}
                    </span>}
                    <span className="provider-status" data-state={p.estado === 'aprobado' ? 'aceptada' : p.estado === 'rechazado' ? 'rechazada' : 'pendiente'}>
                      {ETIQUETAS[p.estado]}
                    </span>
                  </div>

                  <h3>{p.nombre}</h3>
                  {p.descripcion && <p className="prov-producto-desc">{p.descripcion}</p>}

                  <dl className="prov-producto-meta">
                    <div><dt>Precio</dt><dd>{guaranies(p.precio)}</dd></div>
                    <div><dt>Stock</dt><dd>{p.stock ?? 0}</dd></div>
                    <div><dt>Categoría</dt><dd>{p.categoria || 'Sin categoría'}</dd></div>
                    <div><dt>SKU</dt><dd>{p.sku || '—'}</dd></div>
                  </dl>

                  {/* Las miniaturas que no cargan se quitan: un marco vacío
                      no aporta nada al lado de la foto principal. */}
                  {p.imagenes.slice(1).some(url => !rotas.has(url)) && <div className="prov-producto-galeria">
                    {p.imagenes.slice(1).filter(url => !rotas.has(url)).map(url => (
                      <img key={url} src={url} alt="" loading="lazy" onError={() => marcarRota(url)} />
                    ))}
                  </div>}

                  <p className="prov-producto-recibido">Recibido el {fecha(p.recibido_en)}</p>
                  {p.estado !== 'pendiente' && <div className="provider-reviewed">
                    <p><strong>{ETIQUETAS[p.estado]}</strong> el {fecha(p.revisado_en)}</p>
                    {p.nota_revision && <p className="provider-note">{p.nota_revision}</p>}
                  </div>}
                </div>
              </article>
            </li>)}
          </ul>

          <nav className="web-requests-pagination" aria-label="Páginas de productos">
            <button type="button" disabled={page <= 1 || guardando} onClick={() => { setPage(p => p - 1); setDecision(null); }}>Anterior</button>
            <span>Página {page} de {Math.max(1, resultado.total_paginas)}</span>
            <button type="button" disabled={page >= resultado.total_paginas || guardando} onClick={() => { setPage(p => p + 1); setDecision(null); }}>Siguiente</button>
          </nav>
        </>}
  </section>;
}
