import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin', ...init,
      headers: { ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('No pudimos conectar con Gesicom. Volvé a intentar.', 0);
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new ApiError(data?.message || data?.error || 'No pudimos completar la solicitud.', response.status);
  }
  return data;
}

let refreshing: Promise<unknown> | null = null;
export async function portal<T>(path: string, init?: RequestInit): Promise<T> {
  const url = '/api/portal-proveedores' + path;
  try { return await request<T>(url, init); }
  catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (!refreshing) refreshing = auth('refresh', {}).finally(() => { refreshing = null; });
    await refreshing;
    return request<T>(url, init);
  }
}
export const auth = <T,>(path: string, data: unknown) => request<T>('/api/auth/' + path, { method: 'POST', body: JSON.stringify(data) });
export const json = (method: string, data: unknown): RequestInit => ({ method, body: JSON.stringify(data) });
export const guaranies = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 });
export const numero = new Intl.NumberFormat('es-PY', { maximumFractionDigits: 0 });
export const fecha = new Intl.DateTimeFormat('es-PY', { dateStyle: 'medium', timeStyle: 'short' });

export function usePortal<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; error: Error | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState(previous => ({ ...previous, error: null, loading: true }));
    portal<T>(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ data, error: null, loading: false });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ data: null, error, loading: false });
    });
    return () => controller.abort();
  }, [path, revision]);
  return { ...state, refresh };
}
