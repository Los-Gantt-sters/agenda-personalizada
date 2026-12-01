/**
 * Pruebas unitarias de la revisión integral de la interfaz de Alumno (pantallas 01-26)
 * frente a los bocetos definitivos de `Prototipo/definitiva_v2/pantallas/`.
 */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import LoginEstudiantesScreen from "../login-estudiantes";
import { PantallaPlanBActivo } from "../../src/componentes/ejecucion-tarea/PantallaPlanBActivo";
import { RefuerzoPositivo } from "../../src/componentes/ejecucion-tarea/RefuerzoPositivo";
import { PantallaNecesidades } from "../../src/necesidades/PantallaNecesidades";
import { AYUDAS_POR_DEFECTO } from "../../src/preferencias/ayudas";
import { PanelPreferencias } from "../../src/preferencias/PanelPreferencias";
import { PreferenciasProvider } from "../../src/preferencias/PreferenciasProvider";
import { TemaProvider } from "../../src/temas/TemaProvider";
import { ChipAlumno } from "../../src/ui/ChipAlumno";

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  }),
  Stack: { Screen: () => null },
}));

jest.mock("../../src/servicios/accesoAlumnosService", () => ({
  usaBaseDatos: () => false,
  obtenerAulasAcceso: jest.fn(),
  obtenerAlumnosAcceso: jest.fn(),
}));

describe("Revisión interfaz de Alumno frente a los bocetos definitivos (01-26)", () => {
  it("oculta los botones Ayuda y Accesibilidad en el login de alumno (01, 01b, 02, 03/04)", async () => {
    await render(
      <TemaProvider>
        <PreferenciasProvider>
          <LoginEstudiantesScreen />
        </PreferenciasProvider>
      </TemaProvider>,
    );

    expect(screen.getByText("¿Cuál es tu clase?")).toBeTruthy();
    expect(screen.queryByTestId("btn-necesidades")).toBeNull();
    expect(screen.queryByTestId("btn-barra-accesibilidad")).toBeNull();

    // Página 2 de aulas (01b) refleja el número de página en el título como en 01b.html
    const masAulas = screen.queryByText("Más aulas");
    if (masAulas) {
      await fireEvent.press(masAulas);
      expect(screen.getByText("¿Cuál es tu clase? (Página 2)")).toBeTruthy();
      expect(screen.queryByTestId("btn-barra-accesibilidad")).toBeNull();
    }
  });

  it("muestra el chip del alumno en la cabecera de Plan B (08c), Refuerzo (09) y Ayuda (14/14b)", async () => {
    await render(
      <PantallaPlanBActivo
        original={{ titulo: "Recreo en el patio" }}
        nueva={{ titulo: "Juegos en clase" }}
        onSiguiente={jest.fn()}
        derecha={<ChipAlumno nombre="Alejandro" />}
      />,
    );
    expect(screen.getByText("Cambio de actividad · Plan B")).toBeTruthy();
    expect(screen.getByText("Alejandro")).toBeTruthy();

    await render(
      <RefuerzoPositivo
        tarea="Lavarse las manos"
        nombre="Alejandro"
        preferencias={{ animacion: "ninguna", sonido: false }}
        onSeguir={jest.fn()}
        derecha={<ChipAlumno nombre="Alejandro" />}
      />,
    );
    expect(screen.getByText("¡Muy bien, Alejandro!")).toBeTruthy();
    expect(screen.getAllByText("Alejandro").length).toBeGreaterThan(0);

    await render(
      <PantallaNecesidades
        visible
        ayudas={AYUDAS_POR_DEFECTO}
        alSolicitar={jest.fn()}
        alCerrar={jest.fn()}
        derecha={<ChipAlumno nombre="Alejandro" />}
      />,
    );
    expect(screen.getByText("¿Qué necesitas?")).toBeTruthy();
    expect(screen.getAllByText("Alejandro").length).toBeGreaterThan(0);
  });

  it("oculta el botón redundante de Accesibilidad dentro del propio panel de Preferencias (16-26)", async () => {
    await render(
      <TemaProvider>
        <PreferenciasProvider>
          <PanelPreferencias />
        </PreferenciasProvider>
      </TemaProvider>,
    );

    expect(screen.getByText("Preferencias · Alejandro")).toBeTruthy();
    expect(screen.queryByTestId("btn-barra-accesibilidad")).toBeNull();
  });
});
