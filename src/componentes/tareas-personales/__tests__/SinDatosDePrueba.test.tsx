/**
 * Con Supabase (la app de verdad) no se enseña ningún dato de prueba: los pictogramas salen de
 * ARASAAC o de «Mi biblioteca» en la base, la biblioteca de tareas de la base y una tarea nueva
 * empieza en blanco.
 */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { BuscadorPictogramas28p } from "../BuscadorPictogramas28p";
import { FlujoTareasPersonales } from "../FlujoTareasPersonales";

jest.mock("../../../lib/supabaseClient", () => ({
  supabaseConfigurado: true,
  supabase: {},
}));

const mockBuscar = jest.fn();
jest.mock("../../../arasaac/useBuscadorPictogramas", () => ({
  useBuscadorPictogramas: (texto: string) => mockBuscar(texto),
}));

beforeEach(() => {
  mockBuscar.mockImplementation((texto: string) =>
    texto.trim().length > 0
      ? {
          estado: "listo",
          error: null,
          resultados: [
            {
              id: 2964,
              palabraClave: "jabón",
              urlImagen: "https://static.arasaac.org/pictograms/2964/2964_500.png",
            },
          ],
        }
      : { estado: "inactivo", error: null, resultados: [] },
  );
});

describe("Sin datos de prueba con Supabase", () => {
  it("el buscador 28p no enseña pictogramas de ejemplo: pide escribir y busca en ARASAAC", async () => {
    await render(<BuscadorPictogramas28p rol="tutor" nombreUsuario="Tutora" />);

    expect(screen.getByText("Escribe una palabra para buscar en ARASAAC.")).toBeTruthy();
    expect(screen.queryByTestId("tarjeta-picto-28p-p-arasaac-jabon")).toBeNull();
    expect(screen.queryByText("Dispensador del aula")).toBeNull();
    expect(screen.getByText("Mi biblioteca (0)")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("input-buscar-picto-28p"), "jabón");
    expect(screen.getByTestId("tarjeta-picto-28p-arasaac-2964")).toBeTruthy();
    expect(screen.queryByText("Escribe una palabra para buscar en ARASAAC.")).toBeNull();
  });

  it("la biblioteca 31 no trae tareas de ejemplo y una tarea nueva empieza en blanco", async () => {
    await render(<FlujoTareasPersonales rol="tutor" nombreUsuario="Tutora" />);

    expect(screen.queryByText("Lavarse las manos")).toBeNull();

    await fireEvent.press(screen.getByTestId("btn-31-crear-nueva-tarea"));
    expect(screen.getByTestId("input-titulo-tarea-28").props.value).toBe("");
    expect(screen.getByText("Todavía sin pictograma")).toBeTruthy();

    // Sin título ni pictograma no se pasa a los pasos
    await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
    expect(screen.getByText("Escribe el título de la tarea.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("input-titulo-tarea-28"), "Ir al baño");
    await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
    expect(screen.getByText("Elige el pictograma de la tarea.")).toBeTruthy();
    expect(screen.getByTestId("pantalla-28-editor-tarea")).toBeTruthy();
  });
});
