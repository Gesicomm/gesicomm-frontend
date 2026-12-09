import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TutorEdicion from './TutorEdicion';
import { marketingMachineMcpService } from '../services/marketingMachineMcpService';

vi.mock('../components/public/ThemeProvider', () => ({
  useTema: () => ({ tema: 'claro' }),
}));

vi.mock('../services/marketingMachineMcpService', () => ({
  marketingMachineMcpService: {
    estado: vi.fn(),
    conectar: vi.fn(),
    desconectar: vi.fn(),
  },
}));

describe('TutorEdicion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: (k) => (k === 'X-Gesicom-Director' ? '1' : null) },
    });
    marketingMachineMcpService.estado.mockResolvedValue({
      url: 'https://mcp.gesicomm.com/mcp',
      conectada: false,
      ultimo_uso: null,
    });
  });

  it('muestra la pestaña de Director de Edición y permite pasar a Conectar tu IA (Marketing Machine y Meta Ads)', async () => {
    render(
      <MemoryRouter>
        <TutorEdicion />
      </MemoryRouter>
    );

    const tabMcp = await screen.findByRole('tab', { name: /Conectar tu IA · Marketing Machine y Meta Ads/i });
    expect(tabMcp).toBeInTheDocument();

    fireEvent.click(tabMcp);

    expect(await screen.findByText(/Conectá tu IA a Marketing Machine y Meta Ads/i)).toBeInTheDocument();
    expect(screen.getByText('Marketing Machine (Videos y guiones)')).toBeInTheDocument();
    expect(screen.getByText('Estrategia de Meta Ads')).toBeInTheDocument();
    expect(screen.getByText(/Empezá a usarla así/i)).toBeInTheDocument();
  });

  it('genera la conexión y muestra el mensaje listo para copiar y pegar sin tecnicismos', async () => {
    marketingMachineMcpService.conectar.mockResolvedValueOnce({
      url: 'https://mcp.gesicomm.com/mcp',
      token: 'token-demo-123',
      expira_en_dias: 365,
    });

    render(
      <MemoryRouter>
        <TutorEdicion />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('tab', { name: /Conectar tu IA · Marketing Machine y Meta Ads/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^Conectar mi IA$/i }));

    await waitFor(() => {
      expect(marketingMachineMcpService.conectar).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByRole('button', { name: /Copiar mensaje para mi IA/i })).toBeInTheDocument();
    expect(screen.getAllByText(/claude mcp add --transport http marketing-machine https:\/\/mcp\.gesicomm\.com\/mcp --header "Authorization: Bearer token-demo-123"/i).length).toBeGreaterThan(0);
  });
});
