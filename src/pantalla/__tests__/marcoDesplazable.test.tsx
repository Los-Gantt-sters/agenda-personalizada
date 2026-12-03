// El contenido de las pantallas se puede desplazar si no cabe con la sesión de un adulto (tutor,
// familia, administración...). Con la del alumno, o sin sesión, sigue siendo una sola pantalla sin
// scroll (regla de la profesora para el alumno).
import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { MarcoPantalla } from "../MarcoPantalla";

let mockRol: string | null = null;
jest.mock("../../sesion/SesionProvider", () => ({
  useSesionOpcional: () =>
    mockRol === null
      ? { sesion: null, cargando: false, cerrarSesion: jest.fn() }
      : {
          sesion: { user: { id: "u1", role: mockRol, fullName: "Persona", email: "" } },
          cargando: false,
          cerrarSesion: jest.fn(),
        },
}));

function pintar(desplazable?: boolean) {
  return render(
    <MarcoPantalla titulo="Pantalla" atras={null} desplazable={desplazable}>
      <Text>Contenido</Text>
    </MarcoPantalla>,
  );
}

beforeEach(() => {
  mockRol = null;
});

describe("MarcoPantalla: scroll en las pantallas de los adultos", () => {
  it.each(["tutor_docente", "familiar", "admin", "cocina", "especialista"])(
    "con la sesión de %s el contenido se puede desplazar",
    async (rol) => {
      mockRol = rol;
      await pintar();
      expect(screen.getByTestId("contenido-desplazable")).toBeTruthy();
      expect(screen.getByText("Contenido")).toBeTruthy();
    },
  );

  it("con la sesión del alumno no hay scroll", async () => {
    mockRol = "estudiante";
    await pintar();
    expect(screen.queryByTestId("contenido-desplazable")).toBeNull();
    expect(screen.getByText("Contenido")).toBeTruthy();
  });

  it("sin sesión (elegir clase, entrar) no hay scroll", async () => {
    await pintar();
    expect(screen.queryByTestId("contenido-desplazable")).toBeNull();
  });

  it("una pantalla puede decidirlo ella misma con «desplazable»", async () => {
    mockRol = "tutor_docente";
    await pintar(false);
    expect(screen.queryByTestId("contenido-desplazable")).toBeNull();

    mockRol = "estudiante";
    await pintar(true);
    expect(screen.getByTestId("contenido-desplazable")).toBeTruthy();
  });
});
