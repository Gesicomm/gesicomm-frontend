import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import GrupoSoporteWhatsapp, { GRUPO_SOPORTE_WHATSAPP_URL } from './GrupoSoporteWhatsapp';

afterEach(cleanup);

it('muestra la invitación y el enlace directo al grupo de soporte de WhatsApp', () => {
  render(<GrupoSoporteWhatsapp />);
  expect(screen.getByText('Grupo de soporte en WhatsApp')).toBeInTheDocument();
  expect(screen.getByText(/Ingresá a este grupo de soporte/)).toBeInTheDocument();
  const enlace = screen.getByRole('link', { name: /Ingresar al grupo de soporte/i });
  expect(enlace).toHaveAttribute('href', GRUPO_SOPORTE_WHATSAPP_URL);
  expect(enlace).toHaveAttribute('target', '_blank');
  expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
});
