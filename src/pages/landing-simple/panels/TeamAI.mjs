import API from '../../../services/api';

const ruta = '/agency/claves';
const headers = { 'X-Gesicom-Panel': '1' };

// La identidad llega en la cookie de sesión. Ninguna solicitud envía el secreto de Team AI.
function metadatos({ id, nombre, creada_at, revocada_at }) {
  return { id, nombre, creada_at, revocada_at };
}

function direccionSegura(valor) {
  if (!valor) return null;
  const url = new URL(valor);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
  return url.href;
}

export async function consultarClaves(signal) {
  const { data } = await API.get(ruta, { signal });
  return { url: direccionSegura(data.url), puedeEmitir: data.puedeEmitir === true, claves: data.claves.map(metadatos) };
}

export async function crearClave(nombre) {
  const { data } = await API.post(ruta, { nombre }, { headers });
  if (!data.id || !/^gsk_[A-Za-z0-9_-]+$/.test(data.clave)) throw new Error('Respuesta de emisión inválida.');
  return { alta: metadatos(data), clave: data.clave, url: direccionSegura(data.url) };
}

export function revocarClave(id) {
  return API.delete(`${ruta}/${encodeURIComponent(id)}`, { headers });
}
