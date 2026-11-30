/**
 * SCRUM-305: con la sesión del tutor, la 35 enseña solo sus aulas, la 36 los alumnos del aula
 * guardados en la base y la 37 la ficha de ese alumno, con «Progreso e historial» hacia /progreso.
 */
import { fireEvent, render, screen } from "@testing-library/react-native";
import { NavegacionTutor } from "../NavegacionTutor";
import { obtenerAlumnosDelAula, obtenerAulasDelTutor } from "../../../servicios/aulasTutorService";
import type { AulaTutor } from "../datosAulasTutor";
import type { Estudiante } from "../../../tipos/estudiante";

jest.mock("../../../servicios/aulasTutorService", () => ({
  usaBaseDatosTutor: () => true,
  obtenerAulasDelTutor: jest.fn(),
  obtenerAlumnosDelAula: jest.fn(),
}));

const mockAulas = obtenerAulasDelTutor as jest.Mock;
const mockAlumnos = obtenerAlumnosDelAula as jest.Mock;

const CIRCULO: AulaTutor = {
  id: "aula-cir",
  nombre: "Aula Círculo",
  simbolo: "🔵",
  color: "#2F5FBF",
  totalAlumnos: 2,
  forma: "cir",
  iconoUrl: null,
};

function alumno(id: string, nombre: string): Estudiante {
  return {
    id,
    nombre,
    nombreCompleto: `${nombre} Prueba`,
    claseId: CIRCULO.id,
    icono: "🦊",
    color: "#B42318",
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAulas.mockResolvedValue({ estado: "ok", datos: [CIRCULO] });
  mockAlumnos.mockResolvedValue({
    estado: "ok",
    datos: [alumno("al-1", "Lucía"), alumno("al-2", "Mateo")],
  });
});

describe("NavegacionTutor con datos de la base (SCRUM-305)", () => {
  it("la 35 enseña solo las aulas del tutor y «Atrás» vuelve al panel", async () => {
    const alAtras = jest.fn();
    await render(<NavegacionTutor tutorId="tutor-1" nombreTutor="Ana Ruiz" alAtras={alAtras} />);

    expect(await screen.findByTestId("tarjeta-aula-aula-cir")).toBeTruthy();
    expect(mockAulas).toHaveBeenCalledWith("tutor-1");
    expect(screen.getByText("Aula Círculo")).toBeTruthy();
    expect(screen.getByText("2 alumnos")).toBeTruthy();
    // Solo sus aulas: ninguna de las 9 de ejemplo
    expect(screen.queryByText("Clase Triángulo")).toBeNull();
    // «Adelante» apagado hasta elegir un aula, como en el boceto
    expect(screen.getByTestId("btn-barra-adelante").props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(alAtras).toHaveBeenCalledTimes(1);
  });

  it("mientras llegan las aulas, dice que está cargando", async () => {
    mockAulas.mockReturnValue(new Promise(() => {}));
    await render(<NavegacionTutor tutorId="tutor-1" />);

    expect(screen.getByText("Cargando tus aulas…")).toBeTruthy();
  });

  it("si el tutor no tiene aulas, lo dice en lugar de enseñar ninguna", async () => {
    mockAulas.mockResolvedValue({ estado: "ok", datos: [] });
    await render(<NavegacionTutor tutorId="tutor-1" />);

    expect(await screen.findByText(/Todavía no eres tutor de ningún aula/)).toBeTruthy();
  });

  it("si no se pueden leer las aulas, avisa y no enseña datos de ejemplo", async () => {
    mockAulas.mockResolvedValue({ estado: "error" });
    await render(<NavegacionTutor tutorId="tutor-1" />);

    expect(await screen.findByText(/No se han podido cargar tus aulas/)).toBeTruthy();
    expect(screen.queryByText("Clase Triángulo")).toBeNull();
  });

  it("la 36 enseña los alumnos del aula y la 37 abre el progreso del alumno", async () => {
    const alAbrirDestinoFicha = jest.fn();
    await render(<NavegacionTutor tutorId="tutor-1" alAbrirDestinoFicha={alAbrirDestinoFicha} />);

    await fireEvent.press(await screen.findByTestId("tarjeta-aula-aula-cir"));
    expect(mockAlumnos).toHaveBeenCalledWith("aula-cir");
    expect(await screen.findByTestId("tarjeta-alumno-al-1")).toBeTruthy();
    expect(screen.getByText("Alumnos · Aula Círculo")).toBeTruthy();
    expect(screen.getByText("Mateo")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("tarjeta-alumno-al-1"));
    expect(screen.getByTestId("pantalla-37-ficha")).toBeTruthy();
    expect(screen.getByText("Ficha del alumno · Lucía")).toBeTruthy();
    expect(screen.getByText(/Aula Círculo · Ficha individual/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("enlace-ficha-43"));
    expect(alAbrirDestinoFicha).toHaveBeenCalledWith("43", "al-1");

    // Permisos (26d) se abre dentro del flujo, sin pasar por fuera
    await fireEvent.press(screen.getByTestId("enlace-ficha-26d"));
    expect(alAbrirDestinoFicha).toHaveBeenCalledTimes(1);
  });

  it("con más de 9 alumnos, la 36 los reparte en páginas (sin scroll)", async () => {
    mockAlumnos.mockResolvedValue({
      estado: "ok",
      datos: Array.from({ length: 12 }, (_, i) => alumno(`al-${i + 1}`, `Alumno ${i + 1}`)),
    });
    await render(<NavegacionTutor tutorId="tutor-1" />);

    await fireEvent.press(await screen.findByTestId("tarjeta-aula-aula-cir"));
    expect(await screen.findByTestId("tarjeta-alumno-al-9")).toBeTruthy();
    expect(screen.queryByTestId("tarjeta-alumno-al-10")).toBeNull();

    await fireEvent.press(screen.getByTestId("cuadricula-alumnos-36-siguiente"));
    expect(screen.getByTestId("tarjeta-alumno-al-10")).toBeTruthy();
  });

  it("si no se pueden leer los alumnos, la 36 lo dice", async () => {
    mockAlumnos.mockResolvedValue({ estado: "error" });
    await render(<NavegacionTutor tutorId="tutor-1" />);

    await fireEvent.press(await screen.findByTestId("tarjeta-aula-aula-cir"));
    expect(await screen.findByText(/No se han podido cargar los alumnos/)).toBeTruthy();
  });
});
