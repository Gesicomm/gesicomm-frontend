import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ControlCourier } from './control-courier';

vi.mock('../../components/TutorialDock', () => ({ TutorialHeaderAction: () => null }));
vi.mock('../../utils/auth', () => ({ verificarSesion: async () => ({ rol: 'usuario' }) }));
vi.mock('../../services/tiendaService', () => ({ tiendaService: { obtener: async () => ({}) } }));
vi.mock('../../services/courierApi', () => ({ getCouriers: async () => [], getEnvios: async () => [], getEnviosPaginados: vi.fn(), getDeliveryZonas: async () => [], createEnvio: vi.fn(), updateEstadoEnvio: vi.fn(), registrarDevolucion: vi.fn(), registrarPerdida: vi.fn() }));
vi.mock('./PedidosTable', () => ({ PedidosTable: () => <div>Tabla de pedidos comerciales</div> }));
vi.mock('./whatsapp-ventas/VentaWhatsApp', () => ({ VentaWhatsApp: ({ onVolver }) => <section aria-label="Bandeja integrada"><button onClick={onVolver}>Volver a Gestión Comercial</button></section> }));
vi.mock('./NuevoPedidoModal', () => ({ NuevoPedidoModal: () => null }));
vi.mock('./SeleccionProductosLead', () => ({ SeleccionProductosLead: () => null }));
vi.mock('./ImprimirPedidosModal', () => ({ ImprimirPedidosModal: () => null }));
vi.mock('./ReprogramarModal', () => ({ ReprogramarModal: () => null }));
vi.mock('./CostoViajeModal', () => ({ CostoViajeModal: () => null }));
vi.mock('./MarcarEntregadoModal', () => ({ MarcarEntregadoModal: () => null }));
vi.mock('./DevolucionModal', () => ({ DevolucionModal: () => null }));
vi.mock('./PerdidaModal', () => ({ PerdidaModal: () => null }));
vi.mock('./ResumenPedidoPanel', () => ({ ResumenPedidoPanel: () => null }));
vi.mock('./HistorialPedidoPanel', () => ({ HistorialPedidoPanel: () => null }));
vi.mock('./RendicionTab', () => ({ RendicionTab: () => null }));
vi.mock('./SeguimientoPanel', () => ({ SeguimientoPanel: () => null }));
vi.mock('./ConfirmacionPedidoWhatsappModal', () => ({ ConfirmacionPedidoWhatsappModal: () => null }));

function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname}{location.search}</output>; }

test('Venta por WhatsApp reemplaza la tabla y Volver restaura Gestión Comercial', async () => {
  render(<MemoryRouter initialEntries={['/mis-pedidos']}><ControlCourier etapaFija="comercial" /><Location /></MemoryRouter>);
  expect(screen.getByText('Tabla de pedidos comerciales')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Venta por WhatsApp' }));
  expect(screen.getByRole('region', { name: 'Bandeja integrada' })).toBeInTheDocument();
  expect(screen.queryByText('Tabla de pedidos comerciales')).not.toBeInTheDocument();
  expect(screen.getByTestId('location')).toHaveTextContent('/mis-pedidos?vista=whatsapp');
  expect(screen.getByRole('heading', { name: 'Gestión Comercial' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a Gestión Comercial' }));
  await waitFor(() => expect(screen.getByText('Tabla de pedidos comerciales')).toBeInTheDocument());
  expect(screen.getByTestId('location').textContent).toBe('/mis-pedidos');
  expect(screen.queryByRole('region', { name: 'Bandeja integrada' })).not.toBeInTheDocument();
});
