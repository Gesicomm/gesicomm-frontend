import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ConectarMcpPanel from './ConectarMcpPanel';
import { landingSimpleService } from '../../../services/landingSimpleService';
vi.mock('../../../services/api', () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: { url: null, claves: [], puedeEmitir: false } })) },
}));

vi.mock('../../../services/landingSimpleService', () => ({
  landingSimpleService: {
    generarTokenMCP: vi.fn(),
  },
}));

describe('ConectarMcpPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('renderiza título, descripción y botones de cliente', async () => {
    render(<ConectarMcpPanel tienda={{ id: 5 }} landing={{ id: 12 }} />);

    await screen.findByText(/todavía no está disponible/);
    expect(screen.getByText('Conectar un asistente')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Gesicom Team AI' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /En la web/ })).toHaveAttribute('aria-pressed', 'true');
    for (const name of [/Otro asistente/, /Claude Code/, /Codex · Terminal/, /Claude Desktop/, /Codex Desktop/]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('ofrece el paquete público en todos los clientes, incluso en localhost', async () => {
    const { container } = render(<ConectarMcpPanel tienda={{ id: 5 }} landing={{ id: 12 }} />);
    await screen.findByText(/todavía no está disponible/);
    fireEvent.click(screen.getByRole('button', { name: /Otro asistente/ }));
    const configuracion = JSON.parse(container.querySelector('pre').textContent);
    expect(configuracion.mcpServers.gesicomm.command).toBe('npx');
    expect(configuracion.mcpServers.gesicomm.args).toEqual(['-y', new URL('/conectores/gesicomm-mcp-1.5.0.tgz', window.location.origin).href]);
    for (const name of [/Claude Code/, /Codex · Terminal/, /Claude Desktop/, /Codex Desktop/, /Otro asistente/]) {
      fireEvent.click(screen.getByRole('button', { name, exact: true }));
      const codigo = container.querySelector('pre').textContent;
      expect(codigo).toContain('npx');
      expect(codigo).toContain('gesicomm-mcp');
      expect(codigo).not.toMatch(/C:[/\\]|Proyectos|bin[/\\]cli|command.*node/);
    }
    expect(screen.queryByRole('button', { name: /ruta local|comando universal/i })).toBeNull();
    expect(container.textContent).not.toContain('Prueba local');
  });

  it('permite generar un token y muestra el comando con el token', async () => {
    landingSimpleService.generarTokenMCP.mockResolvedValueOnce({
      ok: true,
      token: 'jwt_mock_token_12345',
      tiendaId: 5,
    });

    render(<ConectarMcpPanel tienda={{ id: 5 }} landing={{ id: 12 }} />);

    fireEvent.click(screen.getByRole('button', { name: /Claude Code/ }));
    const botonGenerar = screen.getByRole('button', { name: /Crear clave de conexión/i });
    fireEvent.click(botonGenerar);

    await waitFor(() => {
      expect(landingSimpleService.generarTokenMCP).toHaveBeenCalledWith(5);
      expect(screen.getByText(/Clave creada \(30 días\)/i)).toBeInTheDocument();
    });

    // Debe incluir el token generado en el comando de Claude
    expect(screen.getByText(/jwt_mock_token_12345/i)).toBeInTheDocument();
  });

  it('cambia entre clientes (Claude, Codex, Claude Desktop, Codex Desktop)', async () => {
    render(<ConectarMcpPanel tienda={{ id: 5 }} landing={{ id: 12 }} />);

    await screen.findByText(/todavía no está disponible/);
    const tabCodex = screen.getByRole('button', { name: /Codex · Terminal/i });
    fireEvent.click(tabCodex);

    expect(screen.getByText(/codex mcp add gesicomm/i)).toBeInTheDocument();

    const tabDesktop = screen.getByRole('button', { name: /Claude Desktop/i });
    fireEvent.click(tabDesktop);

    expect(screen.getByText(/claude_desktop_config\.json/i)).toBeInTheDocument();

    const tabCodexDesktop = screen.getByRole('button', { name: /Codex Desktop/i });
    fireEvent.click(tabCodexDesktop);

    expect(screen.getAllByText(/config\.toml/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/\[mcp_servers\.gesicomm\]/i)).toBeInTheDocument();
  });

  it('llama a onSincronizar al presionar el botón de sincronización', async () => {
    const onSincronizarMock = vi.fn().mockResolvedValueOnce();

    render(<ConectarMcpPanel tienda={{ id: 5 }} landing={{ id: 12 }} onSincronizar={onSincronizarMock} />);

    const botonSync = screen.getByRole('button', { name: /Sincronizar preview/i });
    fireEvent.click(botonSync);

    await waitFor(() => {
      expect(onSincronizarMock).toHaveBeenCalledTimes(1);
    });
  });
});
