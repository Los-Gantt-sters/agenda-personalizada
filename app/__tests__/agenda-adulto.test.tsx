// Pantallas 39 (tutor) y 40 (familia): al abrir /agenda?estudiante=<id>, el supervisor
// visualiza literalmente cómo es la agenda del alumno en ese momento, en modo solo lectura
// (sin poder empezar, terminar ni modificar tareas).
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";

import PantallaAgenda from "../agenda";
import {
  PREFERENCIAS_POR_DEFECTO,
  PreferenciasProvider,
  type PreferenciasApariencia,
} from "../../src/preferencias";
import { TEMAS, TemaProvider } from "../../src/temas";
import type { UserRole } from "../../src/tipos/auth";

jest.setTimeout(20_000);

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockCerrarSesion = jest.fn(async () => {});
let mockRol: UserRole = "tutor_docente";
let mockPrefsAlumno: PreferenciasApariencia | null = null;

jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("../../src/servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ estudiante: "al-1" }),
}));
function mockSesionAdulto() {
  return {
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
  };
}
jest.mock("../../src/sesion", () => ({ useSesionOpcional: () => mockSesionAdulto() }));
// El marco de la pantalla (scroll de los adultos) lee la sesión directamente de aquí
jest.mock("../../src/sesion/SesionProvider", () => ({
  ...jest.requireActual("../../src/sesion/SesionProvider"),
  useSesionOpcional: () => mockSesionAdulto(),
}));
jest.mock("../../src/servicios/preferenciasAlumnoService", () => {
  const real = jest.requireActual("../../src/servicios/preferenciasAlumnoService");
  return {
    ...real,
    cargarPreferenciasPersistidas: jest.fn(async () => mockPrefsAlumno),
  };
});
// Agenda real del alumno «al-1» con los datos de la demo, igual que la ve el estudiante.
jest.mock("../../src/servicios/agendaService", () => {
  const agenda = jest.requireActual("../../src/componentes/agenda");
  const entradas = agenda.agendaDemo(agenda.hoyISO()).map((e: { tarea: object }) => ({
    ...e,
    estudiante_id: "al-1",
  }));
  return {
    repositorioAgendaSupabase: agenda.crearRepositorioMemoria(entradas).repo,
  };
});
jest.mock("../../src/servicios/agendaAdultoService", () => ({
  obtenerAlumno: jest.fn(async () => ({
    estado: "ok",
    datos: [{ id: "al-1", nombre: "Alejandro", nombreCompleto: "Alejandro García" }],
  })),
}));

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
  mockPrefsAlumno = null;
  fijarAncho(1280);
});

describe("Pantalla 39: el tutor visualiza la agenda del alumno en modo solo lectura", () => {
  it("mantiene cabecera de tutor («Agenda de Alejandro», chip y «Salir») sin Preferencias", async () => {
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    await waitFor(() =>
      expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Agenda de Alejandro"),
    );
    expect(screen.getByTestId("chip-usuario-agenda")).toHaveTextContent("CRCarmen Ruiz López");
    expect(screen.queryByTestId("btn-barra-preferencias")).toBeNull();

    await fireEvent.press(screen.getByTestId("boton-salir-agenda"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    expect(mockCerrarSesion).toHaveBeenCalledTimes(1);
  });

  it("cabe en la pantalla: sin el scroll general de los adultos, como la ve el alumno (17/12)", async () => {
    for (const rol of ["tutor_docente", "familiar"] as const) {
      mockRol = rol;
      const { unmount } = await render(<Agenda />);
      await screen.findByTestId("bloque-ahora");
      expect(screen.queryByTestId("contenido-desplazable")).toBeNull();
      await unmount();
    }
  });

  it("en la tableta (1024) el chip lleva solo las iniciales", async () => {
    fijarAncho(1024);
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    const chip = screen.getByTestId("chip-usuario-agenda");
    expect(chip).toHaveTextContent("CR");
    expect(chip.props.accessibilityLabel).toBe("Carmen Ruiz López");
    expect(screen.getByTestId("boton-salir-agenda")).toBeTruthy();
  });

  it("muestra literalmente la agenda del alumno sin opciones de edición ni completar tareas", async () => {
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("bloque-hecho")).toBeTruthy();
    expect(screen.getByTestId("bloque-despues")).toBeTruthy();
    expect(screen.getByTestId("aviso-solo-mirar")).toBeTruthy();

    // No se pueden empezar, terminar ni modificar tareas desde aquí.
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
    expect(screen.queryByTestId("pildora-permiso-ahora")).toBeNull();
    expect(screen.queryByTestId("btn-abrir-tarea")).toBeNull();
    expect(screen.queryByTestId("btn-progreso-agenda")).toBeNull();
    expect(screen.queryByTestId("texto-asignacion-panel")).toBeNull();
    expect(screen.queryByTestId("btn-nueva-tarea-agenda")).toBeNull();

    // Tarjetas idénticas a las del alumno (sin etiquetas «· Clase»).
    expect(screen.getByTestId("mini-e1")).not.toHaveTextContent("Clase");

    // Tocar el dibujo de «Ahora» no abre nada (17/12)
    await fireEvent.press(screen.getByTestId("ahora-e2"));
    expect(screen.queryByTestId("pantalla-tarea")).toBeNull();
    expect(screen.getByTestId("bloque-ahora")).toBeTruthy();

    // Las tarjetas pequeñas sí abren el detalle, en solo lectura y sin botón «Terminar».
    await fireEvent.press(screen.getByTestId("mini-e3"));
    expect(await screen.findByTestId("pantalla-tarea")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
  });

  it("refleja las preferencias del alumno (p. ej. vista semanal) en solo visualización", async () => {
    mockPrefsAlumno = {
      ...PREFERENCIAS_POR_DEFECTO,
      avisoPrevio: "no",
      vistaAgenda: "semanal",
    };
    await render(<Agenda />);

    expect(await screen.findByTestId("pantalla-06b-semana")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver hoy" }));
    await screen.findByTestId("bloque-ahora");
    expect(screen.getByTestId("aviso-solo-mirar")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver semana" })).toBeTruthy();
  });

  it("«Atrás» vuelve a la pantalla anterior: del día a la semana y de la semana a la ficha (17/12)", async () => {
    mockPrefsAlumno = { ...PREFERENCIAS_POR_DEFECTO, avisoPrevio: "no", vistaAgenda: "semanal" };
    mockBack.mockClear();
    await render(<Agenda />);

    expect(await screen.findByTestId("pantalla-06b-semana")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver hoy" }));
    await screen.findByTestId("bloque-ahora");

    // Del día, a la semana (sin salir de la agenda)
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(await screen.findByTestId("pantalla-06b-semana")).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();

    // De la semana, a la pantalla de antes (la ficha del alumno)
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("si el alumno nunca ha cambiado las suyas, la ve con las de siempre y no con las del tutor", async () => {
    // El tutor ve su interfaz en oscuro y con la semana; el alumno no tiene nada guardado
    await render(
      <TemaProvider temaInicial="oscuro">
        <PreferenciasProvider
          preferenciasIniciales={{ tema: "oscuro", avisoPrevio: "no", vistaAgenda: "semanal" }}
        >
          <PantallaAgenda />
        </PreferenciasProvider>
      </TemaProvider>,
    );

    await screen.findByTestId("bloque-ahora");
    expect(screen.queryByTestId("pantalla-06b-semana")).toBeNull();
    const titulo = StyleSheet.flatten(screen.getByTestId("titulo-pantalla").props.style);
    expect(titulo.color).toBe(TEMAS.claro.paleta.texto);
    expect(TEMAS.oscuro.paleta.texto).not.toBe(TEMAS.claro.paleta.texto);
  });
});

describe("Pantalla 40: la familia visualiza también la agenda exacta del alumno en solo lectura", () => {
  it("muestra aviso de solo lectura sin acciones de edición ni «Nueva tarea»", async () => {
    mockRol = "familiar";
    await render(<Agenda />);
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("chip-usuario-agenda")).toHaveTextContent("FGFamilia García");
    expect(screen.getByTestId("aviso-solo-mirar")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
    expect(screen.queryByTestId("pildora-permiso-ahora")).toBeNull();
    expect(screen.queryByTestId("btn-nueva-tarea-agenda")).toBeNull();
  });
});
