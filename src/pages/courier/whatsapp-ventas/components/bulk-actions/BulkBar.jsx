import { Send, Tag, X } from 'lucide-react';

/** Barra de selección: individual, página visible o todos los resultados del filtro (resuelto en el backend). */
export function BulkBar({ bulk, visibles, hayMas, alEnviar, alEtiquetar }) {
  const cantidad = bulk.todosLosResultados ? 'Todos los resultados' : `${bulk.seleccion.size} seleccionadas`;
  return (
    <div className="wv-bulk-bar" role="toolbar" aria-label="Acciones masivas">
      <strong>{cantidad}</strong>
      {!bulk.todosLosResultados && <button type="button" className="wv-link" onClick={() => bulk.seleccionarPagina(visibles)}>Seleccionar visibles</button>}
      {!bulk.todosLosResultados && hayMas && <button type="button" className="wv-link" onClick={bulk.seleccionarTodo}>Todos los resultados del filtro</button>}
      <span className="wv-spacer" />
      <button type="button" className="wv-icon-btn" aria-label="Enviar flujo o plantilla" title="Enviar" onClick={alEnviar}><Send size={16} /></button>
      <button type="button" className="wv-icon-btn" aria-label="Etiquetar" title="Etiquetar" onClick={alEtiquetar}><Tag size={16} /></button>
      <button type="button" className="wv-icon-btn" aria-label="Quitar selección" onClick={bulk.limpiar}><X size={16} /></button>
    </div>
  );
}
