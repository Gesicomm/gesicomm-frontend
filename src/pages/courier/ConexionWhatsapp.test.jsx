import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ConexionWhatsapp } from "./ConexionWhatsapp";

vi.mock("../../lib/whatsappEmbeddedSignup", () => ({
  abrirEmbeddedSignup: vi.fn(async () => ({ code: "c", waba_id: "111", phone_number_id: "5001" })),
}));

const servicio = (conexion = null) => ({
  getWhatsapp: vi.fn(async () => ({ disponible: true, puede_cambiar: true, conexion })),
  prepararWhatsapp: vi.fn(async () => ({ listo: true, app_id: "a", config_id: "cfg", version: "v23.0" })),
  conectarWhatsapp: vi.fn(async () => ({ conectado: "+595 981 000001", recepcion: { activa: true } })),
  desconectarWhatsapp: vi.fn(async () => ({ desconectada: "whatsapp" })),
  pedirHistorialWhatsapp: vi.fn(async () => ({ estado: "solicitado" })),
});

test("sin número muestra las dos formas de conectarlo", async () => {
  render(<ConexionWhatsapp servicio={servicio()} />);
  expect(await screen.findByText(/Coexistencia: mi número ya está/)).toBeInTheDocument();
  expect(screen.getByText("WhatsApp Cloud API: número nuevo")).toBeInTheDocument();
});

test('si falta la integración del servidor muestra el motivo y permite comprobarla nuevamente', async () => {
  const s = servicio();
  s.getWhatsapp.mockResolvedValueOnce({ disponible: false, puede_cambiar: true, conexion: null, configuracion_pendiente: ['Falta el alta integrada de WhatsApp.'] });
  render(<ConexionWhatsapp servicio={s} />);
  expect(await screen.findByText('Falta el alta integrada de WhatsApp.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Conectar coexistencia' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a comprobar' }));
  await screen.findByRole('button', { name: 'Conectar coexistencia' });
});

test("coexistencia: abre Meta y manda el código al backend", async () => {
  const s = servicio();
  const onCambio = vi.fn();
  render(<ConexionWhatsapp servicio={s} onCambio={onCambio} />);
  fireEvent.click(await screen.findByRole("button", { name: "Conectar coexistencia" }));
  await waitFor(() => expect(s.conectarWhatsapp).toHaveBeenCalledWith({ modo: "coexistencia", code: "c", waba_id: "111", phone_number_id: "5001" }));
  expect(s.prepararWhatsapp).toHaveBeenCalledWith("coexistencia");
  await waitFor(() => expect(onCambio).toHaveBeenCalled());
});

test("Cloud API: conecta sin PIN y lo pide solo si Meta lo exige", async () => {
  const s = servicio();
  s.conectarWhatsapp
    .mockRejectedValueOnce({ response: { data: { codigo: "PIN_REQUERIDO", error: "Este número tiene verificación en dos pasos: escribí su PIN de 6 números y volvé a conectar." } } });
  render(<ConexionWhatsapp servicio={s} />);
  expect(screen.queryByLabelText("PIN de 6 números")).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Conectar Cloud API" }));
  await waitFor(() => expect(s.conectarWhatsapp).toHaveBeenCalledWith({ modo: "api", code: "c", waba_id: "111", phone_number_id: "5001" }));
  fireEvent.change(await screen.findByLabelText("PIN de 6 números"), { target: { value: "12-34 56" } });
  fireEvent.click(screen.getByRole("button", { name: "Conectar Cloud API" }));
  await waitFor(() => expect(s.conectarWhatsapp).toHaveBeenLastCalledWith(expect.objectContaining({ modo: "api", pin: "123456" })));
});

test("con número conectado muestra desde dónde sale y deja desconectarlo", async () => {
  const s = servicio({ nombre: "Tienda", numero: "+595 981 000001", coexistencia: { activa: true } });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<ConexionWhatsapp servicio={s} />);
  expect(await screen.findByText(/Sale desde Tienda · \+595 981 000001/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Desconectar" }));
  await waitFor(() => expect(s.desconectarWhatsapp).toHaveBeenCalled());
});

test("con el número de prueba de Meta avisa y ofrece conectar el real", async () => {
  const s = servicio({ nombre: "Test Number", numero: "+1 555-665-2222", coexistencia: null });
  render(<ConexionWhatsapp servicio={s} />);
  expect(await screen.findByText(/número de prueba de Meta/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Conectar coexistencia" }));
  await waitFor(() => expect(s.conectarWhatsapp).toHaveBeenCalledWith(expect.objectContaining({ modo: "coexistencia" })));
});

test("con un número real conectado, «Cambiar número» muestra las opciones", async () => {
  render(<ConexionWhatsapp servicio={servicio({ nombre: "Tienda", numero: "+595 981 000001", coexistencia: null })} />);
  fireEvent.click(await screen.findByRole("button", { name: "Cambiar número" }));
  expect(screen.getByText("WhatsApp Cloud API: número nuevo")).toBeInTheDocument();
});
