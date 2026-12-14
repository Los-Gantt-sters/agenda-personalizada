// SCRUM-305: desde el panel de la familia (34), «Agenda de <alumno>» abre la agenda común (40) del
// alumno vinculado y «Progreso e historial», su progreso. Con ?vista=31 se abre la biblioteca.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import FamiliarResumenScreen from "../familiar/resumen";
import { obtenerAlumnosDeFamilia } from "../../src/servicios/agendaAdultoService";

const mockPush = jest.fn();
let mockParams: { vista?: string } = {};

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("../../src/sesion", () => ({
  useSesion: () => ({
    sesion: { user: { id: "fam-1", fullName: "Rosa Martín", role: "familiar", email: "" } },
    cargando: false,
    cerrarSesion: jest.fn(),
  }),
  useSesionOpcional: () => null,
}));
jest.mock("../../src/servicios/agendaAdultoService", () => ({
  obtenerAlumnosDeFamilia: jest.fn(),
}));

const alumnos = obtenerAlumnosDeFamilia as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  alumnos.mockResolvedValue({ estado: "ok", datos: [{ id: "al-1", nombre: "Alejandro" }] });
});

describe("Panel de la familia (34) con el alumno vinculado", () => {
  it("pide los alumnos de la familia que ha entrado y lleva sus iniciales", async () => {
    await render(<FamiliarResumenScreen />);

    expect(alumnos).toHaveBeenCalledWith("fam-1");
    expect(screen.getByTestId("chip-usuario-panel-adulto")).toHaveTextContent("RMRosa Martín");
    await waitFor(() =>
      expect(screen.getByTestId("tarjeta-familia-34-agenda")).toHaveTextContent(
        /Agenda de Alejandro/,
      ),
    );
  });

  it("«Agenda de Alejandro» abre su agenda (40) y «Progreso e historial», su progreso", async () => {
    await render(<FamiliarResumenScreen />);
    await waitFor(() =>
      expect(screen.getByTestId("tarjeta-familia-34-agenda")).toHaveTextContent(/Alejandro/),
    );

    await fireEvent.press(screen.getByTestId("tarjeta-familia-34-agenda"));
    expect(mockPush).toHaveBeenCalledWith("/agenda?estudiante=al-1");

    await fireEvent.press(screen.getByTestId("tarjeta-familia-34-progreso"));
    expect(mockPush).toHaveBeenCalledWith("/progreso?estudiante=al-1");
  });

  it("sin alumno vinculado no abre ninguna agenda de ejemplo", async () => {
    alumnos.mockResolvedValue({ estado: "ok", datos: [] });
    await render(<FamiliarResumenScreen />);
    await waitFor(() => expect(alumnos).toHaveBeenCalled());

    expect(screen.getByTestId("tarjeta-familia-34-agenda")).toHaveTextContent(/Agenda de su hijo/);
    await fireEvent.press(screen.getByTestId("tarjeta-familia-34-agenda"));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("sin base de datos (demo), abre la agenda de ejemplo de Alejandro", async () => {
    alumnos.mockResolvedValue({ estado: "sin-supabase" });
    await render(<FamiliarResumenScreen />);
    await waitFor(() =>
      expect(screen.getByTestId("tarjeta-familia-34-agenda")).toHaveTextContent(/Alejandro/),
    );

    await fireEvent.press(screen.getByTestId("tarjeta-familia-34-agenda"));
    expect(mockPush).toHaveBeenCalledWith("/agenda");
  });

  it("con ?vista=31 («Nueva tarea» en la 40) abre directamente la biblioteca de tareas", async () => {
    mockParams = { vista: "31" };
    await render(<FamiliarResumenScreen />);

    expect(screen.getByTestId("pantalla-31-biblioteca-tareas")).toBeTruthy();
  });
});

describe("Panel de la familia (34): permisos del alumno (26d)", () => {
  it("«Permisos de <alumno>» abre la 26d de la familia con su alumno", async () => {
    await render(<FamiliarResumenScreen />);
    await waitFor(() => expect(screen.getByText("Permisos de Alejandro")).toBeTruthy());

    await fireEvent.press(screen.getByTestId("tarjeta-familia-34-permisos"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/familiar/permisos-alumno",
      params: { alumnoId: "al-1", nombre: "Alejandro" },
    });
  });
});
