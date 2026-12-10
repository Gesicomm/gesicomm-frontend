import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { vi, beforeEach, test, expect } from "vitest";
import { SeguimientoPanel } from "./SeguimientoPanel";
import { seguimientoService } from "../../services/seguimiento.service";
import { flujosConstructorService } from "../../services/flujosConstructor.service";

vi.mock("../../services/seguimiento.service", () => ({
  seguimientoService: {
    getFlujosPedido: vi.fn(),
    getEtiquetasPedido: vi.fn(),
    getEtiquetas: vi.fn(),
    agregarEtiquetaPedido: vi.fn(),
    quitarEtiquetaPedido: vi.fn(),
    getImagenProducto: vi.fn(),
  },
}));

vi.mock("../../services/flujosConstructor.service", () => ({
  flujosConstructorService: {
    listar: vi.fn(),
    ejecuciones: vi.fn(),
    ejecutar: vi.fn(),
    detener: vi.fn(),
  },
  mensajeDeError: (e, def = "Error") => e?.message || def,
}));

const pedido = (extra = {}) => ({
  id: 50,
  estado: "Pendiente",
  origen: "Tienda",
  nombre_cliente: "María",
  apellido_cliente: "González",
  telefono: "0981 111 222",
  monto: 150000,
  items: [{ nombre_producto: "Zapatilla", cantidad: 1 }],
  ...extra,
});

const FLUJO_CONFIRMACION = {
  id: 10,
  nombre: "Confirmación de pedido web",
  tipo: "CONFIRMACION_PEDIDO_WEB",
  predeterminado: true,
  envios_totales: 0,
  fases: [
    { id: 101, orden: 1, nombre: "Confirmación", espera_sugerida_minutos: 0, envios: 1, completada: true, enviada_automaticamente: true, ultimo_envio_en: "2026-12-09T13:00:00.000Z", mensaje_resuelto: "¡Hola María! Recibimos tu pedido." },
    { id: 102, orden: 2, nombre: "Recordatorio", espera_sugerida_minutos: 240, envios: 0, completada: false, mensaje_resuelto: "Hola María, pasamos a recordarte sobre tu pedido." },
  ],
};

const FLUJO_ENVIO = {
  id: 30,
  nombre: "Seguimiento de envío",
  tipo: "SEGUIMIENTO_ENVIO",
  predeterminado: true,
  envios_totales: 0,
  fases: [
    { id: 300, orden: 1, nombre: "Pedido confirmado", estado_activador: "Confirmado", espera_sugerida_minutos: 2, envios: 1, completada: true, enviada_automaticamente: true, ultimo_envio_en: "2026-12-09T13:02:00.000Z", mensaje_resuelto: "Tu pedido ya fue confirmado." },
    { id: 301, orden: 2, nombre: "Pedido preparado", estado_activador: "Preparado", espera_sugerida_minutos: 2, envios: 0, completada: false, mensaje_resuelto: "Tu pedido ya está preparado." },
    { id: 302, orden: 3, nombre: "Pedido despachado", estado_activador: "Despachado", espera_sugerida_minutos: 2, envios: 0, completada: false, mensaje_resuelto: "Tu pedido ya fue despachado." },
    { id: 303, orden: 4, nombre: "Entrega reprogramada", estado_activador: "Reprogramado", espera_sugerida_minutos: 2, envios: 0, completada: false, mensaje_resuelto: "La entrega de tu pedido fue reprogramada." },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  seguimientoService.getEtiquetasPedido.mockResolvedValue([]);
  seguimientoService.getEtiquetas.mockResolvedValue([]);
  seguimientoService.getFlujosPedido.mockResolvedValue([FLUJO_CONFIRMACION, FLUJO_ENVIO]);
  flujosConstructorService.listar.mockResolvedValue({
    items: [
      { id: 90, nombre: "Promo clientes VIP", activo: true },
      { id: 91, nombre: "Recordatorio de pago", activo: true },
    ],
  });
  flujosConstructorService.ejecuciones.mockResolvedValue({ items: [] });
  flujosConstructorService.ejecutar.mockResolvedValue({ id: 500 });
});

test("muestra el envío de flujo manual visible por defecto y elimina los botones legacy de Abrir en WhatsApp", async () => {
  render(<SeguimientoPanel open envio={pedido()} onClose={() => {}} onConfirmarPedido={vi.fn()} />);

  expect(await screen.findByRole("region", { name: "Enviar flujo manual" })).toBeInTheDocument();
  const select = await screen.findByRole("combobox", { name: "Flujo manual a enviar" });
  const btnEnviar = screen.getByRole("button", { name: /Enviar flujo/ });
  expect(btnEnviar).toBeDisabled();

  fireEvent.change(select, { target: { value: "90" } });
  expect(btnEnviar).not.toBeDisabled();
  fireEvent.click(btnEnviar);

  await waitFor(() => expect(flujosConstructorService.ejecutar).toHaveBeenCalledWith(90, { envioId: 50 }));
  expect(await screen.findByText(/Flujo enviado por WhatsApp \(Meta\)/)).toBeInTheDocument();

  expect(screen.queryByRole("button", { name: /Abrir en WhatsApp/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Ya lo envié/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/Abrir WhatsApp solo no lo mueve/)).not.toBeInTheDocument();
});

test("muestra el avance automático por Meta y permite previsualizar los mensajes de cada fase", async () => {
  render(<SeguimientoPanel open envio={pedido()} onClose={() => {}} />);

  expect(await screen.findByText(/Flujo automático · Confirmación de pedido web/)).toBeInTheDocument();
  expect(screen.getByText(/Fase 1 — Confirmación/)).toBeInTheDocument();
  expect(screen.getByText(/Enviado automáticamente/)).toBeInTheDocument();
  expect(screen.getByText(/Fase 2 — Recordatorio/)).toBeInTheDocument();
  expect(screen.getByText("Siguiente envío")).toBeInTheDocument();
  expect(screen.getByText("Hola María, pasamos a recordarte sobre tu pedido.")).toBeInTheDocument();
});

test("en seguimiento de envío muestra la fase del estado logístico actual y omite las superadas sin completar", async () => {
  render(<SeguimientoPanel open envio={pedido({ estado: "Despachado" })} onClose={() => {}} />);

  expect(await screen.findByText(/Flujo automático · Seguimiento de envío/)).toBeInTheDocument();
  expect(screen.getByText(/Fase 1 — Pedido confirmado/)).toBeInTheDocument();
  expect(screen.queryByText(/Fase 2 — Pedido preparado/)).not.toBeInTheDocument();
  expect(screen.getByText(/Fase 3 — Pedido despachado/)).toBeInTheDocument();
  expect(screen.getByText("Tu pedido ya fue despachado.")).toBeInTheDocument();
});
