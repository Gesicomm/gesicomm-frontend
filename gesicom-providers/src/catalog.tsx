import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ChevronLeft, ChevronRight, ImageIcon, Plus, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { fecha, guaranies, json, portal, usePortal } from './api';
import { Action, Dialog, Empty, Feedback, Loading, Section } from './ui';

type Product = {
  id: number; sku: string; nombre: string; descripcion?: string; precio: number; stock: number; activo: boolean;
  estado_revision: string; tiene_variantes?: boolean; categoria?: string; imagen?: string; editable: boolean; updated_at: string;
};
type Catalog = { items: Product[]; total: number; pagina: number; limite: number };

type Variant = { id: number; nombre: string; sku_variante?: string; stock: number };

function VariantStock({ productId }: { productId: number }) {
  const path = '/productos/' + productId + '/variantes';
  const variants = usePortal<Variant[]>(path);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault();
    const stock = Number(new FormData(event.currentTarget).get('stock'));
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      await portal(path + '/' + id + '/stock', json('PATCH', { stock }));
      variants.refresh();
      setNotice('Stock de la variante actualizado.');
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <section className="variant-stock">
    <h3>Stock por variante</h3>
    {error && <Feedback error={error} />}
    {notice && <p className="success" role="status">{notice}</p>}
    {variants.loading ? <Loading /> : variants.error ? <Feedback error={variants.error} retry={variants.refresh} /> : variants.data?.map(variant => <form className="actions" key={variant.id} onSubmit={event => save(event, variant.id)}>
      <label>{variant.nombre}{variant.sku_variante && <small>{variant.sku_variante}</small>}<input type="number" step={1} min={0} max={2147483647} defaultValue={variant.stock} name="stock" required /></label>
      <button className="button secondary" disabled={busy}>Actualizar stock</button>
    </form>)}
  </section>;
}

function ProductDialog({ product, close, done }: { product: Product | null; close: () => void; done: () => void }) {
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { imagen, precio, stock, ...fields } = Object.fromEntries(new FormData(event.currentTarget));
    const payload = { ...fields, precio: Number(precio), ...(!product?.tiene_variantes ? { stock: Number(stock) } : {}), ...(imagen ? { imagenes: [imagen] } : {}) };
    setBusy(true);
    setError(null);
    try {
      await portal('/productos' + (product ? '/' + product.id : ''), json(product ? 'PUT' : 'POST', { ...payload, activo: product?.activo ?? true }));
      done();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <Dialog title={product ? 'Editar producto' : 'Nuevo producto'} close={close}>
    {error && <Feedback error={error} />}
    <form className="form form-grid" onSubmit={save}>
      <label className="span-all">Nombre<input name="nombre" defaultValue={product?.nombre} maxLength={255} required /></label>
      <label>SKU<input name="sku" defaultValue={product?.sku} readOnly={!!product} maxLength={100} required /></label>
      <label>Categoría<input name="categoria" defaultValue={product?.categoria} maxLength={150} /></label>
      <label>Precio de proveedor en Gs.<input name="precio" type="number" min={0} max={2147483647} step={1} defaultValue={product?.precio} required /></label>
      <label>Unidades disponibles<input name="stock" type="number" min={0} max={2147483647} step={1} defaultValue={product?.stock} disabled={product?.tiene_variantes} required /></label>
      <label className="span-all">Descripción<textarea name="descripcion" rows={3} maxLength={10000} defaultValue={product?.descripcion} /></label>
      <label className="span-all">URL HTTPS de imagen<input name="imagen" type="url" placeholder="https://" pattern="https://.*" maxLength={500} /><small>{product ? 'Si agregás una URL, reemplazará las imágenes actuales.' : 'Podés agregar una imagen pública del producto.'}</small></label>
      {!product && <p className="span-all help">Los productos nuevos se publican después de la revisión de Gesicom.</p>}
      <div className="span-all actions"><button type="button" className="button secondary" onClick={close}>Cancelar</button><button className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar producto'}</button></div>
    </form>
    {product?.tiene_variantes && <VariantStock productId={product.id} />}
  </Dialog>;
}

function ProductStatus({ product }: { product: Product }) {
  if (product.estado_revision === 'pendiente') return <span className="badge amber">En revisión</span>;
  if (product.estado_revision === 'rechazado') return <span className="badge red">Rechazado</span>;
  if (!product.activo) return <span className="badge">Inactivo</span>;
  if (!product.stock) return <span className="badge amber">Sin stock</span>;
  return <span className="badge green">Activo</span>;
}

export function Products() {
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(params.get('q') || '');
  const [selected, setSelected] = useState<number[]>([]);
  const [editor, setEditor] = useState<Product | 'new' | null>(params.get('nuevo') ? 'new' : null);
  const [confirm, setConfirm] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const filtros = new URLSearchParams(params);
  filtros.delete('nuevo');
  const query = filtros.toString();
  const result = usePortal<Catalog>('/productos?' + query);
  const categories = usePortal<{ id: number; nombre: string }[]>('/productos/categorias');
  const current = result.data;
  const items = current?.items || [];
  const editable = items.filter(item => item.editable).map(item => item.id);
  const totalPages = Math.ceil((current?.total || 0) / (current?.limite || 50));

  useEffect(() => { setSelected([]); }, [query]);

  function filter(values: Record<string, string>) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  }

  async function changeAvailability() {
    if (confirm === null) return;
    setBusy(true);
    setError(null);
    try {
      const results = await portal<{ aplicado: boolean }[]>('/productos/disponibilidad', json('PATCH', { ids: selected, activo: confirm }));
      const applied = results.filter(item => item.aplicado).length;
      setNotice(applied + ' productos actualizados.' + (applied < results.length ? ' Los demás requieren revisión.' : ''));
      setSelected([]);
      setConfirm(null);
      result.refresh();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  const toggle = (id: number) => setSelected(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);

  return <>
    <Section title="Mis productos" description="Gestioná los precios, el stock y la publicación de tu catálogo." actions={<><Action to="/importaciones" secondary><ArrowDownToLine size={17} />Importar</Action><button className="button primary" onClick={() => setEditor('new')}><Plus size={18} />Nuevo producto</button></>} />
    <div className="panel catalog-panel">
      <div className="filters">
        <form className="search" onSubmit={event => { event.preventDefault(); filter({ q: input.trim(), pagina: '' }); }}>
          <Search size={18} /><input value={input} onChange={event => setInput(event.target.value)} aria-label="Buscar por nombre o SKU" placeholder="Buscar por nombre o SKU" /><button className="button secondary">Buscar</button>
        </form>
        <select aria-label="Disponibilidad" value={params.get('estado') || ''} onChange={event => filter({ estado: event.target.value, pagina: '' })}><option value="">Todos los estados</option><option value="activo">Activos</option><option value="inactivo">Inactivos</option><option value="sin_stock">Sin stock</option><option value="pendiente">En revisión</option></select>
        <select aria-label="Categoría" value={params.get('categoria') || ''} onChange={event => filter({ categoria: event.target.value, pagina: '' })}><option value="">Todas las categorías</option>{categories.data?.map(item => <option value={item.id} key={item.id}>{item.nombre}</option>)}</select>
        <select aria-label="Ordenar productos" value={params.get('orden') || 'reciente'} onChange={event => filter({ orden: event.target.value, pagina: '' })}><option value="reciente">Más recientes</option><option value="nombre">Nombre</option><option value="precio_asc">Menor precio</option><option value="precio_desc">Mayor precio</option><option value="stock">Menor stock</option></select>
      </div>
      {notice && <p className="success" role="status">{notice}</p>}
      {error && confirm === null && <Feedback error={error} />}
      {selected.length > 0 && <div className="selection actions"><strong>{selected.length} seleccionados</strong><button className="button secondary" onClick={() => setConfirm(true)}>Activar</button><button className="button secondary" onClick={() => setConfirm(false)}>Desactivar</button></div>}
      {result.loading ? <Loading /> : result.error ? <Feedback error={result.error} retry={result.refresh} /> : items.length ? <>
        <div className="table-scroll" tabIndex={0} aria-label="Tabla de productos">
          <table>
            <thead><tr><th><input type="checkbox" aria-label="Seleccionar página" disabled={!editable.length} checked={editable.length > 0 && editable.length === selected.length} onChange={() => setSelected(editable.length === selected.length ? [] : editable)} /></th><th>Producto</th><th className="pp-category">Categoría</th><th className="num">Precio</th><th className="num">Stock</th><th>Estado</th><th className="pp-updated">Actualizado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>{items.map(product => <tr key={product.id}>
              <td><input type="checkbox" aria-label={'Seleccionar ' + product.nombre} disabled={!product.editable} checked={selected.includes(product.id)} onChange={() => toggle(product.id)} /></td>
              <td><div className="product-cell">{product.imagen && /^https:\/\//i.test(product.imagen) ? <img src={product.imagen} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="product-image"><ImageIcon size={17} /></span>}<div><strong>{product.nombre}</strong><small>{product.sku}</small></div></div></td>
              <td className="pp-category">{product.categoria || 'Sin categoría'}</td><td className="num pp-price" data-label="Precio">{guaranies.format(product.precio)}</td><td className="num pp-stock" data-label="Stock">{product.stock}</td><td className="pp-status"><ProductStatus product={product} /></td><td className="pp-updated">{fecha.format(new Date(product.updated_at))}</td>
              <td className="pp-action"><button className="button subtle" disabled={!product.editable} onClick={() => setEditor(product)}>Editar</button></td>
            </tr>)}</tbody>
          </table>
        </div>
        {current && <footer className="pagination"><span>{current.total.toLocaleString('es-PY')} productos · Página {current.pagina} de {totalPages}</span><div className="actions"><button className="icon-button" aria-label="Página anterior" disabled={current.pagina <= 1} onClick={() => filter({ pagina: String(current.pagina - 1) })}><ChevronLeft size={20} /></button><button className="icon-button" aria-label="Página siguiente" disabled={current.pagina >= totalPages} onClick={() => filter({ pagina: String(current.pagina + 1) })}><ChevronRight size={20} /></button></div></footer>}
      </> : <Empty title={query ? 'Sin resultados' : 'Tu catálogo está vacío'} description={query ? 'Probá con otro término o cambiá los filtros.' : 'Creá tu primer producto o cargá un catálogo desde una planilla.'} action={query ? <button className="button secondary" onClick={() => { setInput(''); setParams({}); }}>Limpiar filtros</button> : <button className="button primary" onClick={() => setEditor('new')}><Plus size={18} />Crear producto</button>} />}
    </div>
    {editor && <ProductDialog product={editor === 'new' ? null : editor} close={() => { if (typeof editor === 'object' && editor.tiene_variantes) result.refresh(); setEditor(null); }} done={() => { setEditor(null); setNotice('Producto guardado.'); result.refresh(); categories.refresh(); }} />}
    {confirm !== null && <Dialog title={confirm ? 'Activar productos' : 'Desactivar productos'} close={() => { if (!busy) setConfirm(null); }}>
      <p>Vas a cambiar la disponibilidad de {selected.length} productos. La publicación sigue sujeta a revisión.</p>
      {error && <Feedback error={error} />}
      <div className="actions"><button className="button secondary" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</button><button className="button primary" disabled={busy} onClick={changeAvailability}>{busy ? 'Actualizando…' : 'Confirmar cambio'}</button></div>
    </Dialog>}
  </>;
}
