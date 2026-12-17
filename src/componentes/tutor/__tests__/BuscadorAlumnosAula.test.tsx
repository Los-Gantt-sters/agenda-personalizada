/**
 * Pruebas unitarias para la Pantalla 36 — Alumnos del aula y acceso a ficha (SCRUM-233 / SCRUM-253).
 */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { BuscadorAlumnosAula } from "../BuscadorAlumnosAula";

describe("BuscadorAlumnosAula - Pantalla 36 (SCRUM-253)", () => {
  it("muestra los alumnos del aula seleccionada, sin buscador por nombre", async () => {
    const alElegirAlumno = jest.fn();
    await render(<BuscadorAlumnosAula aulaId="cua" alElegirAlumno={alElegirAlumno} />);

    expect(screen.getByText("Alumnos · Clase Cuadrado")).toBeTruthy();
    expect(screen.getByText("3 alumnos en el aula · toca para abrir su ficha")).toBeTruthy();
    expect(screen.queryByTestId("buscador-alumnos-36")).toBeNull();
    expect(screen.queryByPlaceholderText("Buscar alumno por nombre...")).toBeNull();

    expect(screen.getByText("Lucas")).toBeTruthy();
    expect(screen.getByText("Sofía")).toBeTruthy();
    expect(screen.getByText("Hugo")).toBeTruthy();

    expect(screen.queryByText("Ayuda")).toBeNull();
    expect(screen.queryByText("Accesibilidad")).toBeNull();
  });

  it("navega a la ficha del alumno al tocar su tarjeta y ejecuta atrás/salir", async () => {
    const alElegirAlumno = jest.fn();
    const alAtras = jest.fn();
    const alCerrarSesion = jest.fn();

    await render(
      <BuscadorAlumnosAula
        aulaId="cua"
        alElegirAlumno={alElegirAlumno}
        alAtras={alAtras}
        alCerrarSesion={alCerrarSesion}
      />,
    );

    await fireEvent.press(screen.getByTestId("tarjeta-alumno-luc"));
    expect(alElegirAlumno).toHaveBeenCalledWith("luc");

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(alAtras).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId("boton-salir-36"));
    expect(alCerrarSesion).toHaveBeenCalledTimes(1);
  });
});
