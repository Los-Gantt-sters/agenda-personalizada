// SCRUM-305: el panel del tutor (33) en /docente/panel, con el nombre y las iniciales de quien ha
// iniciado sesión, sin «Menú», y sus apartados enlazados (35, 31, 51, 47 y Plan B).
import { fireEvent, render, screen } from "@testing-library/react-native";
import PanelTutorScreen from "../docente/panel";
import {
  obtenerAlumnosDelAula,
  obtenerAulaDelAlumno,
  obtenerAulasDelTutor,
} from "../../src/servicios/aulasTutorService";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSetParams = jest.fn();
const mockCerrarSesion = jest.fn().mockResolvedValue(undefined);
let mockParams: { alumno?: string; vista?: string } = {};
let mockCargando = false;
let mockConBase = false;
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: () => false,
  }),
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ setParams: mockSetParams }),
}));
jest.mock("../../src/sesion", () => ({
  useSesion: () => ({
    sesion: {
      user: { id: "tutor-1", fullName: "Pablo Ruiz Alarcón", role: "tutor_docente", email: "" },
    },
    cargando: mockCargando,
    cerrarSesion: mockCerrarSesion,
  }),
}));
// Sin Supabase (mockConBase = false), la 35 a la 37 usan sus datos de ejemplo
jest.mock("../../src/servicios/aulasTutorService", () => ({
  usaBaseDatosTutor: () => mockConBase,
  obtenerAulasDelTutor: jest.fn(),
  obtenerAlumnosDelAula: jest.fn(),
  obtenerAulaDelAlumno: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockCargando = false;
  mockConBase = false;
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
      "Mi biblioteca de tareas",
      "Mi biblioteca de pictogramas",
      "Alertas SOS (Push)",
      "Plan B del día",
    ]) {
      expect(screen.getByText(titulo)).toBeTruthy();
    }
    expect(screen.queryByText(/^Menú/)).toBeNull();
  });

  it("«Preferencias» (abajo a la derecha) abre las suyas, para su propia interfaz", async () => {
    await render(<PanelTutorScreen />);

    const boton = screen.getByTestId("btn-barra-preferencias");
    expect(boton.props.accessibilityLabel).toBe("Mis preferencias: colores, letra y botones");
    await fireEvent.press(boton);
    expect(mockPush).toHaveBeenCalledWith("/preferencias");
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

  it("la 47 queda en la dirección (?vista=alertas) y «Atrás» la quita", async () => {
    await render(<PanelTutorScreen />);

    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-alertas-sos"));
    expect(mockSetParams).toHaveBeenLastCalledWith({ vista: "alertas" });

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(mockSetParams).toHaveBeenLastCalledWith({ vista: undefined });
  });

  it("al recargar con ?vista=alertas sigue en la 47", async () => {
    mockParams = { vista: "alertas" };
    await render(<PanelTutorScreen />);

    expect(screen.getByTestId("pantalla-47-alertas-sos")).toBeTruthy();
    expect(screen.queryByTestId("pantalla-33-panel-tutor")).toBeNull();
  });

  it("si la ventana del aviso pone ?vista=alertas estando en el panel, abre la 47", async () => {
    await render(<PanelTutorScreen />);
    expect(screen.getByTestId("pantalla-33-panel-tutor")).toBeTruthy();

    mockParams = { vista: "alertas" };
    await screen.rerender(<PanelTutorScreen />);
    expect(screen.getByTestId("pantalla-47-alertas-sos")).toBeTruthy();
  });

  it("con la base, la 47 dice «Cargando avisos…» mientras se carga la sesión", async () => {
    mockParams = { vista: "alertas" };
    mockConBase = true;
    mockCargando = true;
    await render(<PanelTutorScreen />);

    expect(screen.getByText("Cargando avisos…")).toBeTruthy();
    expect(screen.queryByText(/Alejandro/)).toBeNull();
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

  it("«Agenda y tareas» de la ficha abre la agenda de ese alumno", async () => {
    await render(<PanelTutorScreen />);

    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-mis-alumnos"));
    await fireEvent.press(screen.getByTestId("tarjeta-aula-cua"));
    await fireEvent.press(screen.getByTestId("tarjeta-alumno-luc"));
    await fireEvent.press(screen.getByTestId("enlace-ficha-39"));
    expect(mockPush).toHaveBeenCalledWith("/agenda?estudiante=luc");
    // Sigue en la ficha: al volver de la agenda, el tutor está donde estaba
    expect(screen.getByTestId("pantalla-37-ficha")).toBeTruthy();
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

  it("con «?alumno=» abre la ficha de ese alumno, quita el parámetro y «Atrás» sube hasta el panel", async () => {
    mockParams = { alumno: "luc" };
    await render(<PanelTutorScreen />);

    expect(screen.getByTestId("pantalla-37-ficha")).toBeTruthy();
    expect(mockSetParams).toHaveBeenCalledWith({ alumno: undefined });

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-36-alumnos")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-35-aulas")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-33-panel-tutor")).toBeTruthy();

    // Al volver a entrar en «Mis alumnos» ya empieza por las aulas
    await fireEvent.press(screen.getByTestId("tarjeta-tutor-33-mis-alumnos"));
    expect(screen.getByTestId("pantalla-35-aulas")).toBeTruthy();
  });

  it("con «?alumno=», mientras carga la sesión, dice que carga la ficha", async () => {
    mockParams = { alumno: "al-1" };
    mockCargando = true;
    await render(<PanelTutorScreen />);

    expect(screen.getByText("Cargando la ficha del alumno…")).toBeTruthy();
    expect(screen.queryByTestId("pantalla-37-ficha")).toBeNull();
  });

  it("con la base, la ficha abre los permisos y el Plan B del alumno en sus rutas", async () => {
    mockConBase = true;
    mockParams = { alumno: "al-1" };
    (obtenerAulaDelAlumno as jest.Mock).mockResolvedValue({ estado: "ok", datos: ["aula-cir"] });
    (obtenerAulasDelTutor as jest.Mock).mockResolvedValue({
      estado: "ok",
      datos: [
        {
          id: "aula-cir",
          nombre: "Aula Círculo",
          simbolo: "🔵",
          color: "#2F5FBF",
          totalAlumnos: 1,
          forma: "cir",
          iconoUrl: null,
        },
      ],
    });
    (obtenerAlumnosDelAula as jest.Mock).mockResolvedValue({
      estado: "ok",
      datos: [
        {
          id: "al-1",
          nombre: "Lucía",
          nombreCompleto: "Lucía Prueba",
          claseId: "aula-cir",
          icono: "🦊",
          color: "#B42318",
        },
      ],
    });
    await render(<PanelTutorScreen />);

    expect(await screen.findByText("Ficha del alumno · Lucía")).toBeTruthy();
    expect(obtenerAulasDelTutor).toHaveBeenCalledWith("tutor-1");

    await fireEvent.press(screen.getByTestId("enlace-ficha-39"));
    expect(mockPush).toHaveBeenCalledWith("/agenda?estudiante=al-1");
    await fireEvent.press(screen.getByTestId("enlace-ficha-16"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/preferencias",
      params: { alumnoId: "al-1", nombre: "Lucía" },
    });
    await fireEvent.press(screen.getByTestId("enlace-ficha-26d"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/docente/permisos-alumno",
      params: { alumnoId: "al-1", nombre: "Lucía" },
    });
    await fireEvent.press(screen.getByTestId("enlace-ficha-contrasena"));
    expect(mockPush).toHaveBeenCalledWith("/docente/contrasena?estudiante=al-1&nombre=Luc%C3%ADa");
    expect(screen.queryByTestId("enlace-ficha-47b")).toBeNull();
    expect(screen.getByTestId("pantalla-37-ficha")).toBeTruthy();
  });
});
