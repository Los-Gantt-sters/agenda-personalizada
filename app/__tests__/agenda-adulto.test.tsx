// Pantallas 39 (tutor) y 40 (familia), SCRUM-305: la ruta /agenda?estudiante=<id> abre la misma
// agenda que la del alumno, con la cabecera y las opciones de los bocetos para cada adulto.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Dimensions } from "react-native";

import PantallaAgenda from "../agenda";
import { PreferenciasProvider } from "../../src/preferencias";
import { TemaProvider } from "../../src/temas";
import type { UserRole } from "../../src/tipos/auth";

jest.setTimeout(20_000);

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockCerrarSesion = jest.fn(async () => {});
let mockRol: UserRole = "tutor_docente";

jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("../../src/servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ estudiante: "al-1" }),
}));
jest.mock("../../src/sesion", () => ({
  useSesionOpcional: () => ({
    sesion: {
      user: {
        id: "adulto-1",
        fullName: mockRol === "familiar" ? "Familia García" : "Carmen Ruiz López",
        role: mockRol,
        email: "",
      },
    },
    cargando: false,
    cerrarSesion: mockCerrarSesion,
  }),
}));
// La agenda del alumno «al-1» sale de la demo, con el lugar de cada tarea.
jest.mock("../../src/servicios/agendaAdultoService", () => {
  const agenda = jest.requireActual("../../src/componentes/agenda");
  const entradas = agenda.agendaDemo(agenda.hoyISO()).map((e: { tarea: object }) => ({
    ...e,
    estudiante_id: "al-1",
    tarea: { ...e.tarea, lugar: "clase" },
  }));
  return {
    obtenerAlumno: jest.fn(async () => ({
      estado: "ok",
      datos: [{ id: "al-1", nombre: "Alejandro", nombreCompleto: "Alejandro García" }],
    })),
    repositorioAgendaAdulto: agenda.crearRepositorioMemoria(entradas).repo,
  };
});

// Sin el aviso de 5 minutos, que sale justo antes de las tareas de la demo.
const Agenda = () => (
  <TemaProvider>
    <PreferenciasProvider preferenciasIniciales={{ avisoPrevio: "no" }}>
      <PantallaAgenda />
    </PreferenciasProvider>
  </TemaProvider>
);

/** Ancho de la ventana: 1280 en el ordenador y 1024 en la tableta. */
const fijarAncho = (width: number) =>
  Dimensions.set({ window: { width, height: 800, scale: 1, fontScale: 1 } });

beforeEach(() => {
  jest.clearAllMocks();
  mockRol = "tutor_docente";
  fijarAncho(1280);
});

describe("Pantalla 39: el tutor abre la agenda de un alumno", () => {
  it("cabecera del boceto: «Agenda de Alejandro», «Ver semana», su chip y «Salir»", async () => {
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    await waitFor(() =>
      expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Agenda de Alejandro"),
    );
    expect(screen.getByRole("button", { name: /Ver semana/ })).toBeTruthy();
    expect(screen.getByTestId("chip-usuario-agenda")).toHaveTextContent("CRCarmen Ruiz López");
    // Abajo, solo Atrás y Adelante: sin «Preferencias».
    expect(screen.queryByTestId("btn-barra-preferencias")).toBeNull();

    await fireEvent.press(screen.getByTestId("boton-salir-agenda"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    expect(mockCerrarSesion).toHaveBeenCalledTimes(1);
  });

  it("en la tableta (1024) el chip lleva solo las iniciales, para que quepa el título", async () => {
    fijarAncho(1024);
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    const chip = screen.getByTestId("chip-usuario-agenda");
    expect(chip).toHaveTextContent("CR");
    expect(chip.props.accessibilityLabel).toBe("Carmen Ruiz López");
    expect(screen.getByRole("button", { name: /Ver semana/ })).toBeTruthy();
    expect(screen.getByTestId("boton-salir-agenda")).toBeTruthy();
  });

  it("opciones del tutor: personalizar la tarea, lugar en las tarjetas y su progreso", async () => {
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("pildora-permiso-ahora")).toHaveTextContent(
      "Personalizar tarea del alumno",
    );
    expect(screen.getByTestId("mini-e1")).toHaveTextContent("Asamblea9:00 · Clase");
    expect(screen.getByTestId("texto-asignacion-panel")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("btn-progreso-agenda"));
    expect(mockPush).toHaveBeenCalledWith("/progreso?estudiante=al-1");
  });

  it("«Ver semana» abre la semana del alumno (06b)", async () => {
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    await fireEvent.press(screen.getByRole("button", { name: /Ver semana/ }));
    expect(await screen.findByText("Ver hoy")).toBeTruthy();
  });
});

describe("Pantalla 40: la familia abre la agenda de su hijo", () => {
  it("solo lectura en horario de clase y «Nueva tarea» lleva a su biblioteca", async () => {
    mockRol = "familiar";
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("chip-usuario-agenda")).toHaveTextContent("FGFamilia García");
    expect(screen.getByTestId("pildora-permiso-ahora")).toHaveTextContent(
      "En clase · Solo lectura (gestiona tutor)",
    );

    await fireEvent.press(screen.getByTestId("btn-nueva-tarea-agenda"));
    expect(mockPush).toHaveBeenCalledWith("/familiar/resumen?vista=31");
  });
});
