import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { EnvioAutomaticoWhatsapp } from "./EnvioAutomaticoWhatsapp";

const servicio = (config) => ({
  getConfiguracion: vi.fn(async () => config),
  updateConfiguracion: vi.fn(async (p) => ({ ...config, ...p, envio_automatico_desde: "2026-12-04T15:00:00Z" })),
});

test("sin número conectado, el modo automático no se puede elegir", async () => {
  render(<EnvioAutomaticoWhatsapp servicio={servicio({ envio_automatico_whatsapp: false, whatsapp: { conectado: false } })} />);
  expect(await screen.findByRole("radio", { name: /Manual/ })).toBeChecked();
  expect(screen.getByRole("radio", { name: /Automático/ })).toBeDisabled();
  expect(screen.getByText(/Conectá tu número en el paso 1/)).toBeInTheDocument();
});

test("con número conectado, elegir Automático lo guarda para la cuenta", async () => {
  const s = servicio({ envio_automatico_whatsapp: false, whatsapp: { conectado: true, nombre: "Tienda", numero: "+595 981 000001" } });
  render(<EnvioAutomaticoWhatsapp servicio={s} />);
  fireEvent.click(await screen.findByRole("radio", { name: /Automático/ }));
  await waitFor(() => expect(s.updateConfiguracion).toHaveBeenCalledWith({ envio_automatico_whatsapp: true }));
  expect(await screen.findByText(/Se envían solos los pedidos que llegaron desde/)).toBeInTheDocument();
});
