/**
 * Preparación de archivos antes de subirlos. Los límites vienen del backend
 * (GET /seguimiento/whatsapp → `archivos`); acá solo se usan para avisar
 * antes de subir. La validación que vale es la del servidor.
 */
export const LIMITES_POR_DEFECTO = {
  image: { max_bytes: 5 * 1048576, mimes: ['image/jpeg', 'image/png'] },
  video: { max_bytes: 16 * 1048576, mimes: ['video/mp4', 'video/3gpp'] },
  audio: { max_bytes: 16 * 1048576, mimes: ['audio/aac', 'audio/mp4', 'audio/mpeg', 'audio/amr', 'audio/ogg'] },
  document: { max_bytes: 25 * 1048576, mimes: ['application/pdf'] },
};

const mimeDe = (archivo) => String(archivo?.type || '').split(';')[0].toLowerCase();
export const tipoDe = (archivo, limites = LIMITES_POR_DEFECTO) => Object.keys(limites).find((t) => limites[t].mimes.includes(mimeDe(archivo))) || null;
export const aceptados = (limites = LIMITES_POR_DEFECTO, tipos = Object.keys(limites)) => tipos.flatMap((t) => limites[t]?.mimes || []).join(',');
export const tamano = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const LADO_MAX = 1600;
const CALIDAD = 0.82;

function cargarImagen(archivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });
}

/**
 * Fotos: si no es JPG/PNG (p. ej. WEBP o HEIC), pesa más de 1,5 MB o es muy
 * grande, se reescala a 1600 px y se convierte a JPG, como hace WhatsApp.
 */
export async function prepararImagen(archivo) {
  const mime = mimeDe(archivo);
  if (!mime.startsWith('image/')) return archivo;
  const compatible = mime === 'image/jpeg' || mime === 'image/png';
  if (compatible && archivo.size <= 1.5 * 1048576) return archivo;
  let img;
  try { img = await cargarImagen(archivo); } catch { return archivo; }
  const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((img.naturalWidth || 1) * escala);
  canvas.height = Math.round((img.naturalHeight || 1) * escala);
  const ctx = canvas.getContext('2d');
  if (!ctx) return archivo;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', CALIDAD));
  if (!blob) return archivo;
  const nombre = String(archivo.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
  return new File([blob], nombre, { type: 'image/jpeg', lastModified: Date.now() });
}

/** Valida contra los límites del backend. Devuelve { tipo } o { error }. */
export function revisar(archivo, limites = LIMITES_POR_DEFECTO) {
  const tipo = tipoDe(archivo, limites);
  if (!tipo) return { error: `“${archivo.name || 'Archivo'}”: WhatsApp no admite este tipo de archivo.` };
  if (!archivo.size) return { error: `“${archivo.name || 'Archivo'}” está vacío.` };
  if (archivo.size > limites[tipo].max_bytes) return { error: `“${archivo.name || 'Archivo'}” supera el máximo de ${tamano(limites[tipo].max_bytes)}.` };
  return { tipo };
}
