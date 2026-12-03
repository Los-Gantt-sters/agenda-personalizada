// «Salir» del alumno (03/12/2026): como el del tutor, pero solo en su agenda (la del día y la
// semana), no en sus tareas ni en Preferencias.
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import PantallaAgenda from "../agenda";
import { PreferenciasProvider } from "../../src/preferencias";
import { TemaProvider } from "../../src/temas";

jest.setTimeout(20_000);

const mockReplace = jest.fn();
const mockCerrarSesion = jest.fn(async () => {});
let mockParams: { vista?: string } = {};
let mockConSesion = true;

jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("../../src/servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("../../src/sesion", () => ({
  useSesionOpcional: () =>
    mockConSesion
      ? {
          sesion: { user: { id: "alu-1", fullName: "Elena Ruiz", role: "estudiante", email: "" } },
          cargando: false,
          cerrarSesion: mockCerrarSesion,
        }
      : null,
}));

// Sin el aviso de 5 minutos, que sale justo antes de las tareas de la demo.
const Agenda = () => (
  <TemaProvider>
    <PreferenciasProvider preferenciasIniciales={{ avisoPrevio: "no" }}>
      <PantallaAgenda />
    </PreferenciasProvider>
  </TemaProvider>
);

// Un botón recién aparecido no hace caso durante 0,8 s (el mismo toque no vale para dos cosas).
const pasaElBloqueo = () => act(() => new Promise<void>((r) => setTimeout(r, 850)));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockConSesion = true;
});

describe("«Salir» del alumno", () => {
  it("sale arriba en su agenda del día; cierra la sesión y vuelve a la entrada del alumnado", async () => {
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    const salir = screen.getByTestId("boton-salir-alumno");
    expect(salir.props.accessibilityLabel).toBe("Salir de mi agenda");
    expect(salir).toHaveTextContent("Salir");
    // Solo el botón: sin el chip con el nombre de los adultos
    expect(screen.queryByTestId("chip-usuario")).toBeNull();

    await fireEvent.press(salir);
    expect(mockCerrarSesion).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("también en la semana (06b), que es su agenda si así la tiene", async () => {
    mockParams = { vista: "semanal" };
    await render(<Agenda />);
    await screen.findByTestId("pantalla-06b-semana");
    expect(screen.getByTestId("boton-salir-alumno")).toBeTruthy();
  });

  it("no sale dentro de una tarea", async () => {
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");
    await pasaElBloqueo();
    await fireEvent.press(screen.getByRole("button", { name: "Empezar" }));
    await screen.findByTestId("pantalla-07-pasos");
    expect(screen.queryByTestId("boton-salir-alumno")).toBeNull();
  });

  it("sin sesión (la demo) no hay nada de lo que salir", async () => {
    mockConSesion = false;
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");
    expect(screen.queryByTestId("boton-salir-alumno")).toBeNull();
  });
});
