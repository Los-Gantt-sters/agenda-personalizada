// SCRUM-305: el panel del tutor (33) en /docente/panel, con el nombre y las iniciales de quien ha
// iniciado sesión, sin «Menú», y sus apartados enlazados (35, 31, 51, 47 y Plan B).
import { fireEvent, render, screen } from "@testing-library/react-native";
import PanelTutorScreen from "../docente/panel";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockCerrarSesion = jest.fn().mockResolvedValue(undefined);
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: () => false,
  }),
}));
jest.mock("../../src/sesion", () => ({
  useSesion: () => ({
    sesion: {
      user: { id: "tutor-1", fullName: "Pablo Ruiz Alarcón", role: "tutor_docente", email: "" },
    },
    cerrarSesion: mockCerrarSesion,
  }),
}));
// Sin Supabase: la 35 a la 37 usan sus datos de ejemplo
jest.mock("../../src/servicios/aulasTutorService", () => ({
  usaBaseDatosTutor: () => false,
  obtenerAulasDelTutor: jest.fn(),
  obtenerAlumnosDelAula: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe("/docente/panel (pantalla 33)", () => {
  it("enseña el nombre del tutor con sus iniciales y los 5 apartados, sin «Menú»", async () => {
    await render(<PanelTutorScreen />);

    expect(screen.getByTestId("pantalla-33-panel-tutor")).toBeTruthy();
    expect(screen.getByText("Pablo Ruiz Alarcón")).toBeTruthy();
    expect(screen.getByText("PR")).toBeTruthy();
    expect(screen.queryByText("CR")).toBeNull();
    for (const titulo of [
      "Mis alumnos",
      "Biblioteca de tareas",
      "Mi biblioteca de pictogramas",
      "Alertas SOS (Push)",
      "Plan B del día",
    ]) {
      expect(screen.getByText(titulo)).toBeTruthy();
    }
    expect(screen.queryByText(/^Menú/)).toBeNull();
  });

  it("«Alertas SOS» abre la 47 y «Atrás» vuelve al panel", async () => {
    await render(<PanelTutorScreen />);

    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-alertas-sos"));
    expect(screen.getByTestId("pantalla-47-alertas-sos")).toBeTruthy();
    expect(screen.getByText("PR")).toBeTruthy();
    // No lleva a la agenda del alumno ni a otras rutas
    expect(mockPush).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-33-panel-tutor")).toBeTruthy();
  });

  it("«Mis alumnos» abre la 35, «Atrás» vuelve al panel y el progreso del alumno va a /progreso", async () => {
    await render(<PanelTutorScreen />);

    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-mis-alumnos"));
    expect(screen.getByTestId("pantalla-35-aulas")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-33-panel-tutor")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-mis-alumnos"));
    await fireEvent.press(screen.getByTestId("tarjeta-aula-cua"));
    await fireEvent.press(screen.getByTestId("tarjeta-alumno-luc"));
    await fireEvent.press(screen.getByTestId("enlace-ficha-43"));
    expect(mockPush).toHaveBeenCalledWith("/progreso?estudiante=luc");
  });

  it("Mi biblioteca y Plan B abren sus rutas, y «Salir» cierra la sesión", async () => {
    await render(<PanelTutorScreen />);

    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-biblioteca-pictogramas"));
    expect(mockPush).toHaveBeenCalledWith("/biblioteca-pictogramas");
    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-plan-b"));
    expect(mockPush).toHaveBeenCalledWith("/docente/plan-b");

    await fireEvent.press(screen.getByTestId("boton-salir-panel-adulto"));
    expect(mockCerrarSesion).toHaveBeenCalledTimes(1);
  });
});
