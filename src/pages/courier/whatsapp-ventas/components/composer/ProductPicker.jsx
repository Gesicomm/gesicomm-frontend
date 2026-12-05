import { useEffect, useState } from 'react';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { whatsappVentasService, errorDe, esCancelacion } from '../../services/whatsappVentas.service';
import { guaranies } from '../../utils/formato';

export const precioDe = (p) => p.precio_base ?? p.precio_venta ?? p.precio ?? null;

/** Busca en el catálogo existente de Gesicom e inserta el producto en el mensaje. */
export function ProductPicker({ alElegir, servicio = whatsappVentasService }) {
  const [texto, setTexto] = useState('');
  const busqueda = useDebouncedValue(texto, 300);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
    servicio.buscarProductos(busqueda.trim(), { signal: ctrl.signal })
      .then((r) => { setItems(r?.productos || []); setError(''); })
      .catch((e) => { if (!esCancelacion(e)) setError(errorDe(e)); });
    return () => ctrl.abort();
  }, [busqueda, servicio]);
  return (
    <div className="wv-popover wv-product-picker" role="dialog" aria-label="Productos">
      <input autoFocus className="wv-input" placeholder="Buscar producto" value={texto} onChange={(e) => setTexto(e.target.value)} />
      {error && <p className="wv-inline-error" role="alert">{error}</p>}
      <ul className="wv-result-list">
        {items.map((p) => (
          <li key={p.id}><button type="button" onClick={() => alElegir(p)}><strong>{p.nombre}</strong><span>{guaranies(precioDe(p))}</span></button></li>
        ))}
        {!items.length && !error && <li className="wv-help">Sin resultados.</li>}
      </ul>
    </div>
  );
}
