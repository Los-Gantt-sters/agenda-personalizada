/**
 * SCRUM-305: con la sesión del tutor, la 35 enseña solo sus aulas, la 36 los alumnos del aula
 * guardados en la base y la 37 la ficha de ese alumno; sus enlaces se abren fuera del flujo, en
 * rutas con datos de la base. Nunca salen los datos de ejemplo.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { NavegacionTutor } from "../NavegacionTutor";
import { cambiarAvatarAlumno } from "../../../servicios/avatarAlumnoService";
import { seleccionarArchivoImagenPropio } from "../../../servicios/bibliotecaPictogramasService";
import {
  obtenerAlumnosDelAula,
  obtenerAulaDelAlumno,
  obtenerAulasDelTutor,
} from "../../../servicios/aulasTutorService";
import type { AulaTutor } from "../datosAulasTutor";
import type { Estudiante } from "../../../tipos/estudiante";

jest.mock("../../../servicios/aulasTutorService", () => ({
  usaBaseDatosTutor: () => true,
  obtenerAulasDelTutor: jest.fn(),
  obtenerAlumnosDelAula: jest.fn(),
  obtenerAulaDelAlumno: jest.fn(),
}));
jest.mock("../../../servicios/avatarAlumnoService", () => ({ cambiarAvatarAlumno: jest.fn() }));
jest.mock("../../../servicios/bibliotecaPictogramasService", () => ({
  seleccionarArchivoImagenPropio: jest.fn(),
}));

const mockAulas = obtenerAulasDelTutor as jest.Mock;
const mockAlumnos = obtenerAlumnosDelAula as jest.Mock;
const mockAulaDelAlumno = obtenerAulaDelAlumno as jest.Mock;
const mockCambiarAvatar = cambiarAvatarAlumno as jest.Mock;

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
  mockAulaDelAlumno.mockResolvedValue({ estado: "ok", datos: [CIRCULO.id] });
  mockCambiarAvatar.mockResolvedValue({ fotoUrl: null });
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

  it("sin sesión de tutor, la 35 avisa y no enseña las aulas de ejemplo", async () => {
    await render(<NavegacionTutor />);

    expect(screen.getByText(/No se han podido cargar tus aulas/)).toBeTruthy();
    expect(screen.queryByText("Clase Triángulo")).toBeNull();
    expect(mockAulas).not.toHaveBeenCalled();
  });

  it("la 36 enseña los alumnos del aula y la 37 abre fuera sus pantallas con la base", async () => {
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
    expect(alAbrirDestinoFicha).toHaveBeenCalledWith("43", "al-1", "Lucía");

    await fireEvent.press(screen.getByTestId("enlace-ficha-16"));
    expect(alAbrirDestinoFicha).toHaveBeenCalledWith("16", "al-1", "Lucía");
    await fireEvent.press(screen.getByTestId("enlace-ficha-26d"));
    expect(alAbrirDestinoFicha).toHaveBeenCalledWith("26d", "al-1", "Lucía");
    expect(screen.queryByTestId("enlace-ficha-47b")).toBeNull();
    expect(screen.getByTestId("pantalla-37-ficha")).toBeTruthy();
  });

  it("abre directamente la ficha de un alumno y «Atrás» lleva a la 36 de su aula", async () => {
    await render(<NavegacionTutor tutorId="tutor-1" pasoInicial="37" alumnoInicialId="al-1" />);

    expect(await screen.findByText("Ficha del alumno · Lucía")).toBeTruthy();
    expect(mockAulaDelAlumno).toHaveBeenCalledWith("al-1");
    expect(mockAlumnos).toHaveBeenCalledWith("aula-cir");
    expect(screen.getByText(/Aula Círculo · Ficha individual/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByText("Alumnos · Aula Círculo")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-35-aulas")).toBeTruthy();
  });

  it("mientras carga la ficha abierta directamente, lo dice sin enseñar datos de ejemplo", async () => {
    mockAulaDelAlumno.mockReturnValue(new Promise(() => {}));
    await render(<NavegacionTutor tutorId="tutor-1" pasoInicial="37" alumnoInicialId="al-1" />);

    expect(screen.getByTestId("aviso-37")).toBeTruthy();
    expect(screen.getByText("Cargando la ficha del alumno…")).toBeTruthy();
    expect(screen.queryByTestId("pantalla-37-ficha")).toBeNull();
  });

  it("si no encuentra al alumno, lo dice y «Atrás» vuelve a la 35", async () => {
    mockAulaDelAlumno.mockResolvedValue({ estado: "ok", datos: [] });
    await render(<NavegacionTutor tutorId="tutor-1" pasoInicial="37" alumnoInicialId="otro" />);

    expect(await screen.findByText(/No se ha podido abrir la ficha de este alumno/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-35-aulas")).toBeTruthy();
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

  it("el lápiz de la 37 guarda el avatar en la base y se ve ya en la 37 y en la 36", async () => {
    await render(<NavegacionTutor tutorId="tutor-1" pasoInicial="37" alumnoInicialId="al-1" />);
    await screen.findByText("Ficha del alumno · Lucía");

    await fireEvent.press(screen.getByLabelText("Cambiar el avatar de Lucía"));
    await fireEvent.press(screen.getByLabelText("Avatar: Panda"));
    await fireEvent.press(screen.getByTestId("guardar-avatar"));

    expect(mockCambiarAvatar).toHaveBeenCalledWith("al-1", { icono: "🐼" }, null);
    await waitFor(() => expect(screen.queryByTestId("ventana-avatar")).toBeNull());
    expect(screen.getByTestId("cabecera-ficha-37")).toHaveTextContent(/🐼/);

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("tarjeta-alumno-al-1")).toHaveTextContent(/🐼/);
    // Los demás alumnos siguen con el suyo
    expect(screen.getByTestId("tarjeta-alumno-al-2")).toHaveTextContent(/🦊/);
  });

  it("si la base no deja guardar el avatar, lo dice y no lo cambia", async () => {
    mockCambiarAvatar.mockResolvedValue({
      error: "No se ha podido guardar el avatar. Inténtalo otra vez.",
    });
    await render(<NavegacionTutor tutorId="tutor-1" pasoInicial="37" alumnoInicialId="al-1" />);
    await screen.findByText("Ficha del alumno · Lucía");

    await fireEvent.press(screen.getByLabelText("Cambiar el avatar de Lucía"));
    await fireEvent.press(screen.getByLabelText("Avatar: Panda"));
    await fireEvent.press(screen.getByTestId("guardar-avatar"));

    expect(await screen.findByTestId("error-avatar")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cancelar-avatar"));
    expect(screen.getByTestId("cabecera-ficha-37")).toHaveTextContent(/🦊/);
  });

  it("con una foto de la galería, la guarda y se ve ya en la 37 y en la 36", async () => {
    const foto = "https://x.supabase.co/storage/v1/object/public/avatares-alumnos/al-1/1.webp";
    mockCambiarAvatar.mockResolvedValue({ fotoUrl: foto });
    await render(<NavegacionTutor tutorId="tutor-1" pasoInicial="37" alumnoInicialId="al-1" />);
    await screen.findByText("Ficha del alumno · Lucía");

    const archivo = new Blob(["png"], { type: "image/png" });
    (seleccionarArchivoImagenPropio as jest.Mock).mockResolvedValue({
      archivo,
      nombreArchivo: "gato.png",
      tipoMime: "image/png",
    });
    await fireEvent.press(screen.getByLabelText("Cambiar el avatar de Lucía"));
    await act(async () => {
      fireEvent.press(screen.getByTestId("subir-foto-avatar"));
    });
    await fireEvent.press(screen.getByLabelText("Guardar la foto como avatar"));
    await waitFor(() => expect(screen.queryByTestId("ventana-avatar")).toBeNull());

    expect(mockCambiarAvatar).toHaveBeenCalledWith("al-1", { foto: archivo }, null);
    expect(screen.getByTestId("foto-avatar-37").props.source).toEqual({ uri: foto });

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    const tarjeta = screen.getByTestId("tarjeta-alumno-al-1");
    expect(within(tarjeta).queryByText("🦊")).toBeNull();
    expect(screen.getByTestId("tarjeta-alumno-al-2")).toHaveTextContent(/🦊/);
  });
});
