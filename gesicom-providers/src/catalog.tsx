import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ChevronLeft, ChevronRight, ClipboardCheck, ImageIcon, ImagePlus, Plus, Search, Star, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { fecha, guaranies, json, numero, portal, usePortal } from './api';
import { Action, Dialog, Empty, Feedback, Loading, NumberField, Section } from './ui';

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

type Photo = { key: string; url?: string; preview: string; uploading: boolean; error?: string };

function PhotoUploader({ photos, setPhotos }: { photos: Photo[]; setPhotos: (update: (previous: Photo[]) => Photo[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const limit = 8;

  async function add(files: FileList | File[]) {
    const list = Array.from(files).filter(file => /^image\/(jpeg|png|webp)$/.test(file.type)).slice(0, Math.max(0, limit - photos.length));
    for (const file of list) {
      const key = Math.random().toString(36).slice(2);
      setPhotos(previous => [...previous, { key, preview: URL.createObjectURL(file), uploading: true }]);
      const body = new FormData();
      body.append('imagen', file);
      portal<{ url: string }>('/imagenes', { method: 'POST', body })
        .then(({ url }) => setPhotos(previous => previous.map(photo => photo.key === key ? { ...photo, url, uploading: false } : photo)))
        .catch(failure => setPhotos(previous => previous.map(photo => photo.key === key ? { ...photo, uploading: false, error: (failure as Error).message } : photo)));
    }
  }
  function move(index: number) {
    setPhotos(previous => { const next = [...previous]; const [item] = next.splice(index, 1); next.unshift(item); return next; });
  }

  return <div className="photo-uploader">
    <div className="photo-grid">
      {photos.map((photo, index) => <figure key={photo.key} className="photo" data-state={photo.error ? 'error' : photo.uploading ? 'uploading' : 'ok'}>
        <img src={photo.preview} alt={'Foto ' + (index + 1)} />
        {index === 0 && !photo.error && <span className="photo-main">Principal</span>}
        {photo.uploading && <span className="photo-overlay"><span className="spinner" />Subiendo…</span>}
        {photo.error && <span className="photo-overlay error">{photo.error}</span>}
        <div className="photo-actions">
          {index > 0 && !photo.error && <button type="button" onClick={() => move(index)} aria-label="Usar como principal" title="Usar como principal"><Star size={14} /></button>}
          <button type="button" onClick={() => setPhotos(previous => previous.filter(item => item.key !== photo.key))} aria-label="Quitar foto" title="Quitar foto"><Trash2 size={14} /></button>
        </div>
      </figure>)}
      {photos.length < limit && <button type="button" className="photo-add" data-dragging={dragging} data-empty={!photos.length}
        onClick={() => input.current?.click()}
        onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
        onDrop={event => { event.preventDefault(); setDragging(false); void add(event.dataTransfer.files); }}>
        <ImagePlus size={photos.length ? 22 : 30} />
        <strong>{photos.length ? 'Agregar' : 'Arrastrá tus fotos o tocá para elegirlas'}</strong>
        {!photos.length && <small>JPG, PNG o WebP · hasta {limit} fotos · la primera es la principal</small>}
      </button>}
    </div>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={event => { if (event.target.files) void add(event.target.files); event.target.value = ''; }} />
  </div>;
}

function ProductDialog({ product, close, done, categories }: { product: Product | null; close: () => void; done: () => void; categories: string[] }) {
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [photos, setPhotosState] = useState<Photo[]>([]);
  const [touched, setTouched] = useState(false);
  const [description, setDescription] = useState(product?.descripcion || '');
  const detail = usePortal<Product & { imagenes?: string[] }>(product ? '/productos/' + product.id : null);
  const setPhotos = (update: (previous: Photo[]) => Photo[]) => { setTouched(true); setPhotosState(update); };

  useEffect(() => {
    if (detail.data?.imagenes && !touched) setPhotosState(detail.data.imagenes.map(url => ({ key: url, url, preview: url, uploading: false })));
    if (detail.data?.descripcion && !description) setDescription(detail.data.descripcion);
  }, [detail.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const uploading = photos.some(photo => photo.uploading);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { precio, stock, ...fields } = Object.fromEntries(new FormData(event.currentTarget));
    const imagenes = photos.filter(photo => photo.url && !photo.error).map(photo => photo.url as string);
    const payload = {
      ...fields, descripcion: description, precio: Number(precio),
      ...(!product?.tiene_variantes ? { stock: Number(stock) } : {}),
      ...(!product || touched ? { imagenes } : {}),
    };
    setBusy(true);
    setError(null);
    try {
      await portal('/productos' + (product ? '/' + product.id : ''), json(product ? 'PUT' : 'POST', { ...payload, activo: product?.activo ?? true }));
      done();
    } catch (failure) { setError(failure as Error); }
    finally { setBusy(false); }
  }

  return <Dialog title={product ? 'Editar producto' : 'Nuevo producto'} close={close} wide>
    <form className="product-form" onSubmit={save}>
      <section className="form-section">
        <header><span className="section-index">1</span><div><h3>Fotos</h3><p>Las fotos venden: usá fondo claro y buena luz.</p></div></header>
        <PhotoUploader photos={photos} setPhotos={setPhotos} />
      </section>
      <section className="form-section">
        <header><span className="section-index">2</span><div><h3>Datos del producto</h3><p>Así lo van a ver las tiendas.</p></div></header>
        <div className="form form-grid">
          <label className="span-all">Nombre del producto<input name="nombre" defaultValue={product?.nombre} maxLength={255} placeholder="Ej.: Cuaderno A5 tapa dura 96 hojas" required /></label>
          <label>Código (SKU)<input name="sku" defaultValue={product?.sku} readOnly={!!product} maxLength={100} placeholder="Ej.: CUA-A5-96" required /><small>{product ? 'El código no se puede cambiar.' : 'Tu código interno. No se puede repetir.'}</small></label>
          <label>Categoría<input name="categoria" list="product-categories" defaultValue={product?.categoria} maxLength={150} placeholder="Ej.: Papelería" /><datalist id="product-categories">{categories.map(name => <option value={name} key={name} />)}</datalist></label>
          <label className="span-all">Descripción<textarea rows={4} maxLength={10000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Medidas, materiales, colores, qué incluye…" /><small className="counter">{numero.format(description.length)} / 10.000</small></label>
        </div>
      </section>
      <section className="form-section">
        <header><span className="section-index">3</span><div><h3>Precio y stock</h3><p>Tu precio de venta a Gesicom, en guaraníes.</p></div></header>
        <div className="form form-grid">
          <NumberField name="precio" label="Precio de proveedor" prefix="Gs." defaultValue={product?.precio} required />
          <NumberField name="stock" label="Unidades disponibles" suffix="u." defaultValue={product?.stock} disabled={product?.tiene_variantes} required={!product?.tiene_variantes} help={product?.tiene_variantes ? 'Este producto tiene variantes: cargá el stock de cada una abajo.' : undefined} />
        </div>
      </section>
      {!product && <p className="help review-note"><ClipboardCheck size={16} />Los productos nuevos se publican después de la revisión de Gesicom.</p>}
      {error && <Feedback error={error} />}
      <footer className="dialog-footer"><button type="button" className="button secondary" onClick={close}>Cancelar</button><button className="button primary" disabled={busy || uploading}>{uploading ? 'Esperando fotos…' : busy ? 'Guardando…' : product ? 'Guardar cambios' : 'Crear producto'}</button></footer>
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
    <Section title="Mis productos" description="Gestioná los precios, el stock y la publicación de tu catálogo." actions={<><Action to="/importaciones" secondary><ArrowDownToLine size={17} />Cargar con Excel</Action><button className="button primary" onClick={() => setEditor('new')}><Plus size={18} />Nuevo producto</button></>} />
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
              <td className="pp-category">{product.categoria || 'Sin categoría'}</td><td className="num pp-price" data-label="Precio">{guaranies.format(product.precio)}</td><td className="num pp-stock" data-label="Stock">{numero.format(product.stock)}</td><td className="pp-status"><ProductStatus product={product} /></td><td className="pp-updated">{fecha.format(new Date(product.updated_at))}</td>
              <td className="pp-action"><button className="button subtle" disabled={!product.editable} onClick={() => setEditor(product)}>Editar</button></td>
            </tr>)}</tbody>
          </table>
        </div>
        {current && <footer className="pagination"><span>{current.total.toLocaleString('es-PY')} productos · Página {current.pagina} de {totalPages}</span><div className="actions"><button className="icon-button" aria-label="Página anterior" disabled={current.pagina <= 1} onClick={() => filter({ pagina: String(current.pagina - 1) })}><ChevronLeft size={20} /></button><button className="icon-button" aria-label="Página siguiente" disabled={current.pagina >= totalPages} onClick={() => filter({ pagina: String(current.pagina + 1) })}><ChevronRight size={20} /></button></div></footer>}
      </> : <Empty title={query ? 'Sin resultados' : 'Tu catálogo está vacío'} description={query ? 'Probá con otro término o cambiá los filtros.' : 'Creá tu primer producto o cargá un catálogo desde una planilla.'} action={query ? <button className="button secondary" onClick={() => { setInput(''); setParams({}); }}>Limpiar filtros</button> : <button className="button primary" onClick={() => setEditor('new')}><Plus size={18} />Crear producto</button>} />}
    </div>
    {editor && <ProductDialog categories={(categories.data || []).map(item => item.nombre)} product={editor === 'new' ? null : editor} close={() => { if (typeof editor === 'object' && editor.tiene_variantes) result.refresh(); setEditor(null); }} done={() => { setEditor(null); setNotice('Producto guardado.'); result.refresh(); categories.refresh(); }} />}
    {confirm !== null && <Dialog title={confirm ? 'Activar productos' : 'Desactivar productos'} close={() => { if (!busy) setConfirm(null); }}>
      <p>Vas a cambiar la disponibilidad de {selected.length} productos. La publicación sigue sujeta a revisión.</p>
      {error && <Feedback error={error} />}
      <div className="actions"><button className="button secondary" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</button><button className="button primary" disabled={busy} onClick={changeAvailability}>{busy ? 'Actualizando…' : 'Confirmar cambio'}</button></div>
    </Dialog>}
  </>;
}
