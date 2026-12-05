import { useEffect, useRef } from 'react';
import { useVirtualList } from '../../hooks/useVirtualList';
import { ConversationItem } from './ConversationItem';

const ALTO_FILA = 76;

/**
 * Lista virtualizada con scroll infinito controlado: pide la página siguiente
 * cuando faltan pocas filas para el final, nunca dos a la vez (useConversations).
 */
export function ConversationList({ lista, estado, activaId, seleccion, todosLosResultados, modoSeleccion, etiquetasPorId, alAbrir, alSeleccionar, cargarMas, recargar }) {
  const contenedor = useRef(null);
  const { inicio, fin, altoTotal, desplazamiento } = useVirtualList({ total: lista.length, altoFila: ALTO_FILA, contenedor });

  useEffect(() => {
    if (estado.hayMas && !estado.cargandoMas && fin >= lista.length - 10) cargarMas();
  }, [fin, lista.length, estado.hayMas, estado.cargandoMas, cargarMas]);

  if (estado.cargando) {
    return <div className="wv-conv-list" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="wv-skeleton-row" style={{ height: ALTO_FILA }} />)}</div>;
  }
  return (
    <div ref={contenedor} className="wv-conv-list" role="list" aria-label="Conversaciones">
      {estado.error && <div className="wv-inline-error" role="alert">{estado.error}<button type="button" onClick={recargar}>Reintentar</button></div>}
      {!lista.length && !estado.error && <p className="wv-empty">No hay conversaciones para mostrar.</p>}
      <div style={{ height: altoTotal, position: 'relative' }}>
        <div style={{ transform: `translateY(${desplazamiento}px)` }}>
          {lista.slice(inicio, fin).map((c) => (
            <ConversationItem key={c.id} conversacion={c} alto={ALTO_FILA} activa={c.id === activaId} seleccionada={todosLosResultados || seleccion.has(c.id)} modoSeleccion={modoSeleccion}
              etiquetasPorId={etiquetasPorId} alAbrir={alAbrir} alSeleccionar={alSeleccionar} />
          ))}
        </div>
      </div>
      {estado.cargandoMas && <p className="wv-empty" role="status">Cargando más…</p>}
    </div>
  );
}
