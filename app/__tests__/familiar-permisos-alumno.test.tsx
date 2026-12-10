// La familia también da permisos a su hijo (26d): solo a sus alumnos, y la vista previa es su agenda.
import { fireEvent, render, screen } from "@testing-library/react-native";

import FamiliarPermisosAlumnoScreen from "../familiar/permisos-alumno";
import { obtenerAlumnosDeFamilia } from "../../src/servicios/agendaAdultoService";
import { obtenerPermisosAlumno26d } from "../../src/servicios/permisosAlumnoService";

const mockPush = jest.fn();
let mockParams: { alumnoId?: string } = {};

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("../../src/sesion", () => ({
  useSesion: () => ({
    sesion: { user: { id: "fam-1", fullName: "Familia Morales", role: "familiar", email: "" } },
    cargando: false,
    cerrarSesion: jest.fn(),
  }),
  useSesionOpcional: () => null,
}));
jest.mock("../../src/servicios/agendaAdultoService", () => ({
  obtenerAlumnosDeFamilia: jest.fn(),
}));
jest.mock("../../src/servicios/permisosAlumnoService", () => ({
  ...jest.requireActual("../../src/servicios/permisosAlumnoService"),
  obtenerPermisosAlumno26d: jest.fn(),
}));

const alumnos = obtenerAlumnosDeFamilia as jest.Mock;
const permisos = obtenerPermisosAlumno26d as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  alumnos.mockResolvedValue({ estado: "ok", datos: [{ id: "al-1", nombre: "Elena" }] });
  permisos.mockImplementation(async (alumnoId: string, nombreAlumno: string) => ({
    alumnoId,
    nombreAlumno,
    formatosPermitidos: ["pictograma", "texto"],
    entradaTrasLogin: "06b",
    mostrarBotonPreferencias16: true,
    actualizadoEn: "2026-12-10T10:00:00.000Z",
  }));
});

describe("Permisos del alumno (26d) desde la familia", () => {
  it("abre los permisos de su alumno con el nombre de la familia arriba", async () => {
    await render(<FamiliarPermisosAlumnoScreen />);

    expect(await screen.findByTestId("chip-tutor-26d")).toBeTruthy();
    expect(screen.getByText("Familia Morales")).toBeTruthy();
    expect(permisos).toHaveBeenCalledWith("al-1", "Elena", { forzarRemoto: true });
  });

  it("no abre los de un alumno que no es suyo aunque venga en la ruta", async () => {
    mockParams = { alumnoId: "otro-alumno" };
    await render(<FamiliarPermisosAlumnoScreen />);

    await screen.findByTestId("chip-tutor-26d");
    expect(permisos).toHaveBeenCalledWith("al-1", "Elena", { forzarRemoto: true });
    expect(permisos).not.toHaveBeenCalledWith("otro-alumno", expect.anything(), expect.anything());
  });

  it("la vista previa abre la agenda real del alumno", async () => {
    await render(<FamiliarPermisosAlumnoScreen />);
    await fireEvent.press(await screen.findByTestId("boton-vista-previa-07e"));
    expect(mockPush).toHaveBeenCalledWith("/agenda?estudiante=al-1");
  });

  it("si la familia no tiene alumnos, lo dice", async () => {
    alumnos.mockResolvedValue({ estado: "ok", datos: [] });
    await render(<FamiliarPermisosAlumnoScreen />);
    expect(await screen.findByText("No tienes ningún alumno vinculado.")).toBeTruthy();
  });
});
