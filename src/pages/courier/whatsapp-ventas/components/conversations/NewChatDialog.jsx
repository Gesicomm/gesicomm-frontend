import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { whatsappVentasService, errorDe, esCancelacion } from '../../services/whatsappVentas.service';

/** Abrir un chat con un cliente del comercio (de sus pedidos) o con un número nuevo. */
export function NewChatDialog({ alCerrar, alElegir, servicio = whatsappVentasService }) {
  const [texto, setTexto] = useState('');
  const busqueda = useDebouncedValue(texto, 300);
  const [resultados, setResultados] = useState([]);
  const [numero, setNumero] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (busqueda.trim().length < 2) { setResultados([]); setNumero(null); return undefined; }
    const ctrl = new AbortController();
    servicio.buscarClientes(busqueda.trim(), { signal: ctrl.signal }).then((r) => { setResultados(r.items); setNumero(r.numero); setError(''); })
      .catch((e) => { if (!esCancelacion(e)) setError(errorDe(e)); });
    return () => ctrl.abort();
  }, [busqueda, servicio]);
  return (
    <div className="wv-overlay" role="dialog" aria-modal="true" aria-labelledby="wv-nuevo-chat" onKeyDown={(e) => e.key === 'Escape' && alCerrar()}>
      <div className="wv-dialog">
        <header><h3 id="wv-nuevo-chat">Nuevo chat</h3><button type="button" aria-label="Cerrar" onClick={alCerrar}><X size={18} /></button></header>
        <input autoFocus className="wv-input" placeholder="Nombre del cliente o teléfono (0981 123 456)" value={texto} onChange={(e) => setTexto(e.target.value)} />
        {error && <p role="alert" className="wv-inline-error">{error}</p>}
        <ul className="wv-result-list">
          {resultados.map((r) => <li key={r.contacto}><button type="button" onClick={() => alElegir(r)}><strong>{r.nombre || `+${r.contacto}`}</strong><span>+{r.contacto}{r.conversacion_id ? ' · ya tiene chat' : ''}</span></button></li>)}
        </ul>
        {numero && !resultados.some((r) => r.contacto === numero) && <button type="button" className="wv-primary" onClick={() => alElegir({ contacto: numero, nombre: null, conversacion_id: null })}>Escribir a +{numero}</button>}
        <p className="wv-help">Para iniciar una conversación fuera de las 24 h se necesita un mensaje de flujo con plantilla aprobada por Meta.</p>
      </div>
    </div>
  );
}
