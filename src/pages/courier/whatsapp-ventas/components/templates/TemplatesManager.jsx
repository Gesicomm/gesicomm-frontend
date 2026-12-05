import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { errorDe } from '../../services/whatsappVentas.service';

const VARIABLES = [
  ['{cliente_nombre}', 'Nombre del cliente'],
  ['{productos}', 'Productos del pedido'],
  ['{pedido_resumen}', 'Resumen del pedido'],
];
const VACIO = { nombre: '', categoria: '', mensaje: '' };

/**
 * Respuestas rápidas internas (whatsapp_plantillas). Se usan dentro de la
 * ventana de 24 h. Las plantillas oficiales de Meta (para escribir fuera de
 * la ventana) se gestionan en Flujos de WhatsApp: no se mezclan acá.
 * Las variables las completa el backend al enviar.
 */
export function TemplatesManager({ plantillas, alGuardar, alEliminar }) {
  const [busqueda, setBusqueda] = useState('');
  const [editando, setEditando] = useState(null); // null | 'nueva' | id
  const [borrador, setBorrador] = useState(VACIO);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return t ? plantillas.filter((p) => `${p.nombre} ${p.categoria || ''} ${p.mensaje}`.toLowerCase().includes(t)) : plantillas;
  }, [plantillas, busqueda]);

  const abrir = (p) => { setEditando(p ? p.id : 'nueva'); setBorrador(p ? { nombre: p.nombre, categoria: p.categoria || '', mensaje: p.mensaje } : VACIO); setError(''); };
  const guardar = async (e) => {
    e.preventDefault(); setOcupado(true); setError('');
    try {
      await alGuardar(editando === 'nueva' ? null : editando, { nombre: borrador.nombre.trim(), categoria: borrador.categoria.trim() || null, mensaje: borrador.mensaje.trim(), activo: true });
      setEditando(null);
    } catch (err) { setError(errorDe(err)); } finally { setOcupado(false); }
  };
  const eliminar = async (p) => {
    if (!window.confirm(`¿Eliminar la respuesta rápida "${p.nombre}"?`)) return;
    try { await alEliminar(p.id); } catch (err) { setError(errorDe(err)); }
  };

  if (editando) {
    return (
      <form className="wv-template-form" onSubmit={guardar}>
        <label>Nombre<input className="wv-input" required maxLength={120} value={borrador.nombre} onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })} /></label>
        <label>Categoría<input className="wv-input" maxLength={60} placeholder="Ej. Pagos, Envíos" value={borrador.categoria} onChange={(e) => setBorrador({ ...borrador, categoria: e.target.value })} /></label>
        <label>Mensaje<textarea className="wv-input" required rows={5} maxLength={4096} value={borrador.mensaje} onChange={(e) => setBorrador({ ...borrador, mensaje: e.target.value })} /></label>
        <div className="wv-variables" role="group" aria-label="Insertar variable">
          {VARIABLES.map(([v, desc]) => <button key={v} type="button" className="wv-chip" title={desc} onClick={() => setBorrador((b) => ({ ...b, mensaje: `${b.mensaje}${v}` }))}>{v}</button>)}
        </div>
        <p className="wv-help">Las variables se completan con los datos del cliente y su último pedido al enviar.</p>
        {borrador.mensaje && <div className="wv-preview"><span className="wv-help">Vista previa</span><div className="wv-bubble is-out"><span className="wv-bubble-text">{borrador.mensaje}</span></div></div>}
        {error && <p className="wv-inline-error" role="alert">{error}</p>}
        <div className="wv-form-actions">
          <button type="submit" className="wv-primary" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="wv-outline" onClick={() => setEditando(null)}>Cancelar</button>
        </div>
      </form>
    );
  }
  return (
    <div className="wv-templates">
      <div className="wv-templates-top">
        <label className="wv-search"><Search size={15} aria-hidden="true" /><input aria-label="Buscar respuestas rápidas" placeholder="Buscar" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} /></label>
        <button type="button" className="wv-outline" onClick={() => abrir(null)}><Plus size={15} aria-hidden="true" /> Nueva</button>
      </div>
      <p className="wv-help">Respuestas rápidas para usar dentro de las 24 h. Para escribir fuera de la ventana usá un flujo con plantilla aprobada por Meta.</p>
      {error && <p className="wv-inline-error" role="alert">{error}</p>}
      <ul className="wv-template-list">
        {visibles.map((p) => (
          <li key={p.id}>
            <div><strong>{p.nombre}</strong>{p.categoria && <span className="wv-chip">{p.categoria}</span>}<p>{p.mensaje}</p></div>
            <div className="wv-row-actions">
              <button type="button" className="wv-icon-btn" aria-label={`Editar ${p.nombre}`} onClick={() => abrir(p)}><Pencil size={15} /></button>
              <button type="button" className="wv-icon-btn" aria-label={`Eliminar ${p.nombre}`} onClick={() => eliminar(p)}><Trash2 size={15} /></button>
            </div>
          </li>
        ))}
        {!visibles.length && <li className="wv-help">{plantillas.length ? 'Sin resultados.' : 'Todavía no hay respuestas rápidas.'}</li>}
      </ul>
    </div>
  );
}
