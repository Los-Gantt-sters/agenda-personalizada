// SCRUM-305: los paneles del tutor (33) y de la familia (34) no tienen botón «Accesibilidad» en la
// barra de abajo, como en los bocetos.
import { render, screen } from "@testing-library/react-native";

import { PanelInicioFamilia34 } from "../PanelInicioFamilia34";
import { PanelInicioTutor33 } from "../PanelInicioTutor33";

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => false,
  }),
}));
// El botón solo se pinta si hay preferencias: aquí las damos por hechas.
jest.mock("../../../preferencias/PreferenciasProvider", () => ({
  usePreferenciasOpcional: () => ({
    preferencias: { canal: "ambos", caja: "normal" },
    estilos: { fuenteNormal: "System", fuenteNegrita: "System" },
  }),
}));
jest.mock("../../../preferencias/PantallaVistaAccesible", () => ({
  PantallaVistaAccesible: () => null,
}));

describe("Botón «Accesibilidad» en los paneles de adultos", () => {
  it("el panel del tutor (33) no lo tiene", async () => {
    await render(
      <PanelInicioTutor33 nombreTutor="Pablo Ruiz Alarcón" alCerrarSesion={jest.fn()} />,
    );

    expect(screen.getByTestId("pantalla-33-panel-tutor")).toBeTruthy();
    expect(screen.queryByTestId("btn-barra-accesibilidad")).toBeNull();
  });

  it("el panel de la familia (34) tampoco", async () => {
    await render(
      <PanelInicioFamilia34 nombreFamilia="Familia García" alCerrarSesion={jest.fn()} />,
    );

    expect(screen.getByTestId("pantalla-34-panel-familia")).toBeTruthy();
    expect(screen.queryByTestId("btn-barra-accesibilidad")).toBeNull();
  });
});
