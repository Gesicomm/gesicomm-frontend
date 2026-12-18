import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotificationBell from './NotificationBell';

vi.mock('../services/notifications.service', () => ({ notificationsService: {} }));

const aviso = (id, extra = {}) => ({ id, leida: false, titulo: 'Pedido actualizado por el proveedor', mensaje: `Pedido TIE-${id}: el proveedor ya lo preparó.`, created_at: new Date().toISOString(), ...extra });

function campana(props) {
  return <MemoryRouter><NotificationBell onMarkAsRead={vi.fn()} onMarkAllAsRead={vi.fn()} onRefresh={vi.fn()} {...props} /></MemoryRouter>;
}

describe('NotificationBell', () => {
  it('titila mientras hay avisos sin leer', () => {
    render(campana({ notifications: [aviso(1)], unreadCount: 1 }));
    expect(screen.getByRole('button', { name: 'Notificaciones: 1 sin leer' })).toHaveClass('con-avisos');
  });

  it('quieta cuando no hay nada sin leer', () => {
    render(campana({ notifications: [], unreadCount: 0 }));
    expect(screen.getByRole('button', { name: 'Notificaciones' })).not.toHaveClass('con-avisos');
  });

  it('al abrir la página no repite el cartel de avisos viejos', () => {
    const viejo = aviso(1, { created_at: new Date(Date.now() - 10 * 60000).toISOString() });
    const { rerender } = render(campana({ notifications: [], unreadCount: 0 }));
    rerender(campana({ notifications: [viejo], unreadCount: 1 }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('cuando llega un aviso nuevo abre el cartel con su texto', () => {
    const { rerender } = render(campana({ notifications: [], unreadCount: 0 }));
    rerender(campana({ notifications: [aviso(2)], unreadCount: 1 }));
    const cartel = screen.getByRole('alert');
    expect(cartel).toHaveTextContent('Pedido actualizado por el proveedor');
    expect(cartel).toHaveTextContent('Pedido TIE-2: el proveedor ya lo preparó.');
  });
});
