import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClavesTeamAI from './ClavesTeamAI';
import API from '../../../services/api';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
const url = 'https://equipo.example.invalid/mcp';
const clave = 'gsk_prueba_ficticia';
const alta = { nombre: 'Asistente de ventas', id: 'c72a0801-2ed1-44f5-842f-bbfd159d6c69', creada_at: '2026-12-14T13:00:00Z' };
const tipo = { headers: { 'X-Gesicom-Panel': '1' } };
const boton = name => screen.getByRole('button', { name });
const copiar = vi.fn();

describe('Claves del equipo', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('navigator', { clipboard: { writeText: copiar } });
    API.get.mockResolvedValue({ data: { url, puedeEmitir: true, claves: [] } });
    API.post.mockResolvedValue({ data: { ...alta, url, clave }, status: 201 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('copia URL y clave por separado, sin guardar el secreto ni volver a mostrarlo', async () => {
    const guardar = vi.spyOn(Storage.prototype, 'setItem');
    render(<ClavesTeamAI />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar URL' }));
    expect(API.get).toHaveBeenCalledWith('/agency/claves', { signal: expect.any(AbortSignal) });
    expect(copiar).toHaveBeenCalledWith(url);
    fireEvent.change(screen.getByLabelText('Nombre del asistente'), { target: { value: '  ' + alta.nombre + ' ' } });
    fireEvent.click(boton('Crear clave de Team AI'));
    expect(await screen.findByText(clave)).toBeInTheDocument();
    expect(API.post).toHaveBeenCalledWith('/agency/claves', { nombre: alta.nombre }, tipo);
    expect(screen.getByText(/Solo se muestra una vez/)).toBeInTheDocument();
    fireEvent.click(boton('Copiar clave'));
    expect(await screen.findByText('Clave copiada.')).toBeInTheDocument();
    expect(copiar).toHaveBeenLastCalledWith(clave);
    fireEvent.click(boton('Cerrar y ocultar clave'));
    expect(document.body.textContent).not.toContain(clave);
    expect(guardar).not.toHaveBeenCalled();
    expect(screen.getByText(alta.nombre)).toBeInTheDocument();
  });

  it('oculta la clave al salir de la página', async () => {
    render(<ClavesTeamAI />);
    fireEvent.click(await screen.findByRole('button', { name: 'Crear clave de Team AI' }));
    await screen.findByText(clave);
    fireEvent(window, new Event('pagehide'));
    expect(screen.queryByText(clave)).toBeNull();
  });

  it('permite quitar solo la clave elegida aunque haya vencido la suscripción', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    API.get.mockResolvedValue({ data: { url: null, puedeEmitir: false, claves: [
      { ...alta, clave }, { ...alta, nombre: 'Anterior', revocada_at: alta.creada_at },
    ] } });
    API.delete.mockResolvedValue({ status: 204 });
    render(<ClavesTeamAI />);
    const revocar = await screen.findByRole('button', { name: 'Revocar ' + alta.nombre });
    expect(screen.queryByText('Anterior')).toBeNull();
    expect(screen.queryByText(clave)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Crear clave de Team AI' })).toBeNull();
    fireEvent.click(revocar);
    expect(confirmar).toHaveBeenCalledOnce();
    expect(API.delete).not.toHaveBeenCalled();
    fireEvent.click(revocar);
    await screen.findByText('Clave revocada.');
    expect(API.delete).toHaveBeenCalledWith('/agency/claves/' + alta.id, tipo);
    expect(screen.queryByText(alta.nombre)).toBeNull();
  });

  it('descarta direcciones con credenciales o parámetros', async () => {
    API.get.mockResolvedValue({ data: { url: url + '?token=' + clave, puedeEmitir: true, claves: [] } });
    render(<ClavesTeamAI />);
    await screen.findByText(/todavía no está disponible/);
    expect(document.body.textContent).not.toContain(clave);
    expect(screen.queryByRole('button', { name: 'Copiar URL' })).toBeNull();
  });

  it('permite reintentar sin exponer errores internos y respeta puedeEmitir', async () => {
    API.get.mockRejectedValueOnce(new Error(clave)).mockResolvedValue({ data: { url, puedeEmitir: false, claves: [] } });
    render(<ClavesTeamAI />);
    expect(await screen.findByRole('alert')).not.toHaveTextContent(clave);
    fireEvent.click(boton('Reintentar'));
    await screen.findByText(/Revisá tu suscripción/);
    expect(screen.queryByRole('button', { name: 'Crear clave de Team AI' })).toBeNull();
    await waitFor(() => expect(API.get).toHaveBeenCalledTimes(2));
  });
});
