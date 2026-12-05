import { Search, X } from 'lucide-react';

const ESTADOS = ['Pendiente', 'EnSeguimiento', 'Confirmado', 'Cancelado'];
const alternar = (lista, v) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

/** Búsqueda y filtros: todo se resuelve en el backend sobre todas las conversaciones. */
export function ConversationFilters({ filtros, setFiltros, etiquetas, conFiltros, limpiar }) {
  return (
    <div className="wv-filters">
      <label className="wv-search">
        <Search size={16} aria-hidden="true" />
        <input aria-label="Buscar conversaciones" placeholder="Buscar nombre o teléfono" value={filtros.busqueda} maxLength={100}
          onChange={(e) => setFiltros({ busqueda: e.target.value })} />
        {filtros.busqueda && <button type="button" aria-label="Borrar búsqueda" onClick={() => setFiltros({ busqueda: '' })}><X size={14} /></button>}
      </label>
      <div className="wv-filter-chips" role="group" aria-label="Filtros">
        <button type="button" className={`wv-filter${filtros.no_leidos ? ' is-on' : ''}`} aria-pressed={filtros.no_leidos} onClick={() => setFiltros({ no_leidos: !filtros.no_leidos })}>No leídos</button>
        {ESTADOS.map((e) => (
          <button key={e} type="button" className={`wv-filter${filtros.estados_comerciales.includes(e) ? ' is-on' : ''}`} aria-pressed={filtros.estados_comerciales.includes(e)}
            onClick={() => setFiltros({ estados_comerciales: alternar(filtros.estados_comerciales, e) })}>{e === 'EnSeguimiento' ? 'En seguimiento' : e}</button>
        ))}
        {etiquetas.map((t) => (
          <button key={t.id} type="button" className={`wv-filter${filtros.etiquetas.includes(t.id) ? ' is-on' : ''}`} aria-pressed={filtros.etiquetas.includes(t.id)}
            onClick={() => setFiltros({ etiquetas: alternar(filtros.etiquetas, t.id) })}>{t.nombre}</button>
        ))}
        {conFiltros && <button type="button" className="wv-filter wv-filter--clear" onClick={limpiar}>Limpiar</button>}
      </div>
    </div>
  );
}
