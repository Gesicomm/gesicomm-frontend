import { useEffect, useState } from 'react';

/** Valor que se actualiza recién cuando deja de cambiar durante `ms`. */
export function useDebouncedValue(valor, ms = 300) {
  const [demorado, setDemorado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setDemorado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return demorado;
}
