import { describe, it, expect } from "vitest";
import {
  ALTO_CUERPO, ALTO_SALIDA, ANCHO_NODO, altoNodo, puntoSalida, puntoEntrada, salidaLibre, idNuevo,
  resumenNodo, configInicial, formatoTiempo,
} from "./nodos";

const catalogo = {
  disparadores: [{ evento: "palabra_clave", nombre: "Palabra clave" }],
  acciones: [
    { tipo: "enviar_mensaje", nombre: "Enviar mensaje", salidas: ["siguiente"] },
    { tipo: "condicion", nombre: "Condición", salidas: ["si", "no"] },
    { tipo: "agregar_etiqueta", nombre: "Agregar etiqueta", salidas: ["siguiente"] },
  ],
  etiquetas: [{ id: 7, nombre: "VIP" }],
  estados: { comercial: [], logistica: [] },
};

describe("geometría de los nodos", () => {
  const msg = { id: "n1", tipo: "enviar_mensaje", config: {}, posicion: { x: 100, y: 50 } };
  const cond = { id: "n2", tipo: "condicion", config: {}, posicion: { x: 400, y: 50 } };

  it("una sola salida 'siguiente' sale del costado del cuerpo", () => {
    expect(altoNodo(msg, catalogo)).toBe(ALTO_CUERPO);
    expect(puntoSalida(msg, "siguiente", catalogo)).toEqual({ x: 100 + ANCHO_NODO, y: 50 + ALTO_CUERPO / 2 });
    expect(puntoEntrada(msg)).toEqual({ x: 100, y: 50 + ALTO_CUERPO / 2 });
  });

  it("varias salidas van en filas con su propio punto", () => {
    expect(altoNodo(cond, catalogo)).toBe(ALTO_CUERPO + 2 * ALTO_SALIDA);
    expect(puntoSalida(cond, "no", catalogo).y).toBe(50 + ALTO_CUERPO + ALTO_SALIDA + ALTO_SALIDA / 2);
  });

  it("salidaLibre devuelve la primera salida sin conexión", () => {
    const def = { nodos: [cond], conexiones: [{ desde: "n2", salida: "si", hacia: "x" }] };
    expect(salidaLibre(def, cond, catalogo)).toBe("no");
  });

  it("idNuevo no repite ids existentes", () => {
    expect(idNuevo({ nodos: [{ id: "n1" }, { id: "n2" }] })).toBe("n3");
    expect(idNuevo({ nodos: [{ id: "inicio" }, { id: "n1" }] })).toBe("n2");
  });
});

describe("resumen de cada paso", () => {
  it("usa los nombres reales de la cuenta", () => {
    expect(resumenNodo({ tipo: "agregar_etiqueta", config: { etiqueta_id: 7 } }, catalogo)).toBe("VIP");
    expect(resumenNodo({ tipo: "disparador", config: { evento: "palabra_clave", palabras: ["precio", "envío"] } }, catalogo)).toBe("Contiene: precio, envío");
    expect(resumenNodo({ tipo: "esperar", config: { cantidad: 1, unidad: "dias" } }, catalogo)).toBe("Esperar 1 día");
  });

  it("los pasos nuevos arrancan con una configuración que el backend entiende", () => {
    expect(configInicial("condicion").reglas).toHaveLength(1);
    expect(configInicial("webhook_saliente").metodo).toBe("POST");
    expect(formatoTiempo(3, "horas")).toBe("3 horas");
  });
});

describe("disparador de anuncios", () => {
  const disp = (config) => resumenNodo({ tipo: "disparador", config: { evento: "anuncio_meta", ...config } }, catalogo);
  it("muestra el nombre del anuncio y cuántos más hay", () => {
    expect(disp({})).toBe("Cualquier anuncio");
    expect(disp({ anuncios: [{ id: "1", nombre: "Video crema" }] })).toBe("Video crema");
    expect(disp({ anuncios: [{ id: "1", nombre: "Video crema" }, { id: "2", nombre: "" }] })).toBe("Video crema y 1 más");
    expect(disp({ anuncio_id: "55" })).toBe("Anuncio 55");
  });
});
