import { fireEvent, render, screen } from '@testing-library/react';
import { VentaWhatsApp } from '../VentaWhatsApp';

test('abre directo el panel de agentes, sin pedir conectar nada antes', () => {
  const onVolver = vi.fn();
  render(<VentaWhatsApp onVolver={onVolver} />);

  const marco = screen.getByTitle('Bandeja de Venta por WhatsApp');
  expect(marco.tagName).toBe('IFRAME');
  expect(marco.getAttribute('src')).toBe('https://chatbot.gesicomm.com/inbox');
  expect(screen.getByRole('link', { name: /abrir en otra pestaña/i })).toHaveAttribute('target', '_blank');
  expect(screen.queryByText(/conectá tus canales/i)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /canales/i })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /gestión comercial/i }));
  expect(onVolver).toHaveBeenCalled();
});
