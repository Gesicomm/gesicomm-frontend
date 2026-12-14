import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConexionTeamAI from './ConexionTeamAI';
import Login from '../Login';
import PrimerIngreso from './PrimerIngreso';
import { destinoPermitido, retornoPermitido } from './AutorizarTeamAI';
import { prepararSolicitudTeamAI, solicitudPendiente, retomarTeamAI } from '../../lib/solicitudTeamAI';
import API from '../../services/api';
import { api } from '../../utils/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../../hooks/useSesion', () => ({ default: () => ({ estado: 'autenticado', usuario: { nombre: 'Estudiante', email: 'qa@example.invalid', id: 101 } }) }));
vi.mock('../../utils/api', () => ({ api: { post: vi.fn() } }));
vi.mock('../../services/planesService', () => ({ planesService: { miEstado: async () => ({}) } }));
vi.mock('../../components/public/LoginCompanion', () => ({ default: () => null }));
vi.mock('../../components/public/ThemeToggle', () => ({ default: () => null }));
vi.mock('../../components/public/Logo', () => ({ default: () => null }));
vi.mock('../../lib/metaPixel', () => ({ trackearEvento: vi.fn(), trackearEventoPersonalizado: vi.fn(), generarEventId: () => 'test' }));

const solicitud = 'a-_'.padEnd(43, '0');
const destino = 'https://chatgpt.com/connector/oauth/id-1';
const local = 'http://127.0.0.1:45678/callback';
const headers = { 'X-Gesicom-Panel': '1' };
const aprobado = { destino, puedeEmitir: true, local: false };
const abrir = () => render(<MemoryRouter><ConexionTeamAI /></MemoryRouter>);
function llegada(id = solicitud) {
  window.history.replaceState(null, '', '/team-ai#autorizar=' + id);
  prepararSolicitudTeamAI(window);
}
const boton = name => screen.getByRole('button', { name });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  API.post.mockResolvedValue({ data: aprobado });
  API.get.mockResolvedValue({ data: { url: 'https://teamai.gesicomm.com/mcp', claves: [], puedeEmitir: true } });
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('retira el fragmento, conserva solo el id válido y nunca usa una URL suministrada para volver', () => {
  llegada();
  expect(window.location.hash).toBe('');
  expect(solicitudPendiente()).toBe(solicitud);
  expect(Object.values(window.sessionStorage)).toEqual([solicitud]);
  llegada(solicitud + '&destino=https://otro.invalid');
  expect(window.location.hash).toBe('');
  expect(solicitudPendiente()).toBeNull();
  expect(retomarTeamAI(vi.fn(), { rol: 'usuario' })).toBe(false);
});

it('regresa a la solicitud tras iniciar sesión y elegir el primer ingreso', async () => {
  llegada();
  api.post.mockResolvedValue({ usuario: { id: 101, rol: 'usuario', tipo_ingreso_inicial: null } });
  render(<MemoryRouter initialEntries={['/login']}><Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/primer-ingreso" element={<PrimerIngreso />} />
    <Route path="/team-ai" element={<ConexionTeamAI />} />
  </Routes></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'qa@example.invalid' } });
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'prueba-local' } });
  fireEvent.click(boton('Iniciar sesión'));
  fireEvent.click(await screen.findByRole('button', { name: /Continuar con Gesicom/ }));
  expect(await screen.findByText(destino)).toBeVisible();
  expect(screen.getByText(/qa@example.invalid/)).toBeVisible();
  expect(API.post).toHaveBeenCalledTimes(2);
  expect(API.post).toHaveBeenLastCalledWith('/agency/claves/solicitud', { solicitud }, { headers, signal: expect.any(AbortSignal) });
  expect(boton('Autorizar acceso')).toBeEnabled();
});

it('vuelve directamente al consentimiento si el usuario ya eligió y respeta roles ajenos', () => {
  llegada();
  const navegar = vi.fn();
  expect(retomarTeamAI(navegar, { rol: 'usuario', tipo_ingreso_inicial: 'usuario' })).toBe(true);
  expect(navegar).toHaveBeenCalledWith('/team-ai', { replace: true });
  expect(retomarTeamAI(navegar, { rol: 'colaborador' })).toBe(false);
  expect(solicitudPendiente()).toBeNull();
  expect(navegar).toHaveBeenCalledTimes(1);
});

it.each([true, false])('requiere una decisión explícita y corta una redirección diferente. Aceptar %s', async aceptar => {
  llegada();
  API.post.mockResolvedValueOnce({ data: { ...aprobado, local: true, destino: local } })
    .mockResolvedValueOnce({ data: { redireccion: destino + '?code=otro' } });
  abrir();
  expect(await screen.findByText(/desde tu terminal/)).toBeVisible();
  expect(API.post).toHaveBeenCalledTimes(1);
  fireEvent.click(boton(aceptar ? 'Autorizar acceso' : 'Cancelar'));
  expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos confirmar');
  expect(API.post).toHaveBeenLastCalledWith('/agency/claves/autorizar', { solicitud, aceptar }, { headers });
  expect(solicitudPendiente()).toBeNull();
  fireEvent.click(boton('Ver mis accesos'));
  expect(await screen.findByRole('button', { name: 'Codex' })).toBeVisible();
});

it('bloquea el consentimiento si el titular perdió el acceso', async () => {
  llegada();
  API.post.mockResolvedValue({ data: { ...aprobado, puedeEmitir: false } });
  abrir();
  expect(await screen.findByRole('alert')).toHaveTextContent('suscripción vigente');
  expect(screen.queryByRole('button', { name: 'Autorizar acceso' })).toBeNull();
  expect(boton('Cancelar')).toBeEnabled();
});

it('descarta la solicitud vencida y ofrece volver a empezar', async () => {
  llegada();
  API.post.mockRejectedValueOnce({ response: { status: 410 } });
  abrir();
  expect(await screen.findByRole('alert')).toHaveTextContent('venció');
  expect(solicitudPendiente()).toBeNull();
  expect(API.post).toHaveBeenCalledTimes(1);
});

it('comprueba protocolo, dominio, puerto, ruta, coincidencia del callback y resultado', () => {
  for (const sitio of [destino, 'https://chatgpt.com/connector_platform_oauth_redirect',
    local, 'http://localhost:3210/oauth/callback', 'http://127.0.0.1:8999/callback/abc_1']) {
    const info = { destino: sitio, local: sitio.startsWith('http:') };
    expect(retornoPermitido(info, sitio + '?code=ok&state=123', true)).toBe(true);
    expect(retornoPermitido(info, sitio + '?error=access_denied', false)).toBe(true);
    for (const extra of ['', '?code=ok&error=error', '?code=ok#otro', '?code=a&code=b', '?error=access_denied']) {
      expect(retornoPermitido(info, sitio + extra, true)).toBe(false);
    }
  }
  for (const url of ['https://chatgpt.com@otro.invalid/connector/oauth/id', 'https://otro.invalid@chatgpt.com/connector/oauth/id',
    'https://chatgpt.com/connector/oauth/../id', 'http://localhost/callback', 'http://localhost:99999/callback',
    'http://localhost:9000/redir', 'http://localhost:9000/callback?url=otra', 'https://chatgpt.com.ejemplo.com/connector/oauth/id']) {
    expect(destinoPermitido(url, url.startsWith('http:'))).toBe(false);
  }
});

it('guía por asistente, copia solo texto público y mantiene la alternativa de clave', async () => {
  const copiar = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText: copiar } });
  abrir();
  fireEvent.click(await screen.findByRole('button', { name: 'Copiar dirección' }));
  expect(copiar).toHaveBeenCalledWith('https://teamai.gesicomm.com/mcp');
  fireEvent.click(boton('Prefiero usar la terminal'));
  fireEvent.click(boton('Copiar comando'));
  expect(copiar).toHaveBeenCalledWith('codex mcp add gesicom-team-ai --url https://teamai.gesicomm.com/mcp');
  fireEvent.click(boton('Claude Code'));
  fireEvent.click(boton('Copiar comando'));
  expect(copiar).toHaveBeenCalledWith('claude mcp add --transport http --scope user gesicom-team-ai https://teamai.gesicomm.com/mcp');
  fireEvent.click(boton('ChatGPT'));
  expect(screen.getByText('Agregar servidor MCP personalizado')).toBeVisible();
  fireEvent.click(boton('Copiar dirección'));
  await waitFor(() => expect(copiar).toHaveBeenCalledWith('https://teamai.gesicomm.com/mcp'));
  expect(screen.queryByRole('button', {name:'Crear clave de Team AI'})).toBeNull();
  fireEvent.click(boton('Conectar con una clave manual'));
  expect(boton('Copiar URL')).toBeVisible();
  expect(screen.getByLabelText('Nombre del asistente')).toBeVisible();
  expect(API.post).not.toHaveBeenCalled();
});
