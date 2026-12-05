import { useCallback, useEffect, useState } from 'react';
import { whatsappVentasService, errorDe } from '../services/whatsappVentas.service';

/** Flujos, respuestas rápidas y etiquetas existentes de Gesicom (una carga al abrir el módulo). */
export function useCatalogos(servicio = whatsappVentasService) {
  const [flujos, setFlujos] = useState([]);
  const [plantillas, setPlantillas] = useState([]);
  const [etiquetas, setEtiquetas] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    Promise.all([servicio.flujos(), servicio.plantillas(), servicio.etiquetas()])
      .then(([f, p, e]) => { if (vivo) { setFlujos(f || []); setPlantillas(p || []); setEtiquetas((e || []).filter((x) => x.activo !== false)); } })
      .catch((e) => vivo && setError(errorDe(e)));
    return () => { vivo = false; };
  }, [servicio]);

  const guardarPlantilla = useCallback(async (id, datos) => {
    const guardada = id ? await servicio.editarPlantilla(id, datos) : await servicio.crearPlantilla(datos);
    setPlantillas((l) => [...l.filter((p) => p.id !== guardada.id), guardada].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    return guardada;
  }, [servicio]);

  const eliminarPlantilla = useCallback(async (id) => {
    await servicio.eliminarPlantilla(id);
    setPlantillas((l) => l.filter((p) => p.id !== id));
  }, [servicio]);

  return { flujos, plantillas, etiquetas, error, guardarPlantilla, eliminarPlantilla };
}
