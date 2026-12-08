// Fechas de calendario completas; evita pedir un período distinto al visible.
export function rangoPersonalizadoValido(desde, hasta) {
  const valida = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  return valida(desde) && valida(hasta) && desde <= hasta;
}
