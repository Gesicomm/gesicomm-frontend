// T2E OS se sirve en un origen separado: mantiene sus rutas y su propia sesión.
// En desarrollo apunta a la copia local (t2e-os-v2/gesicomm-dev-server.cjs),
// que usa la sesión del backend local; VITE_MARCA_PERSONAL_URL lo reemplaza.
export const MARCA_PERSONAL_URL = import.meta.env.VITE_MARCA_PERSONAL_URL
  || (import.meta.env.DEV ? 'http://localhost:3002/' : 'https://automation.gesicomm.com/');

// Marca Personal atiende a Productos digitales y a Servicios con la misma
// aplicación y una paleta propia para cada uno. El espacio elegido viaja en una
// cookie compartida entre gesicomm.com y automation.gesicomm.com (no en la URL).
export const ESPACIOS_MARCA = ['digital', 'servicios'];
export function guardarEspacioMarca(espacio) {
  if (!ESPACIOS_MARCA.includes(espacio)) return;
  const { hostname } = new URL(MARCA_PERSONAL_URL);
  const partes = hostname.split('.');
  const dominio = /^[a-z]/i.test(hostname) && partes.length > 1 && hostname !== 'localhost'
    ? `; domain=.${partes.slice(-2).join('.')}` : '';
  const seguro = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `gc_modulo=${espacio}; path=/; max-age=31536000; samesite=lax${dominio}${seguro}`;
}
