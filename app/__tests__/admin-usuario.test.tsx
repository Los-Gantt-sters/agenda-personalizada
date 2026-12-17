import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import FichaDeUsuario from "../admin/usuario";
import {
  cargarFicha,
  cargarListasFicha,
  eliminarAlumnoFicha,
  fichaVacia,
  guardarFicha,
  ponerContrasenaTemporal,
  type FichaUsuario,
} from "../../src/servicios/fichaUsuarioService";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

jest.mock("../../src/lib/supabaseClient", () => ({ supabase: {} }));
jest.mock("../../src/servicios/fichaUsuarioService", () => ({
  ...jest.requireActual("../../src/servicios/fichaUsuarioService"),
  cargarListasFicha: jest.fn(),
  cargarFicha: jest.fn(),
  eliminarAlumnoFicha: jest.fn(),
  guardarFicha: jest.fn(),
  ponerContrasenaTemporal: jest.fn(),
}));

const mockListas = cargarListasFicha as jest.Mock;
const mockGuardar = guardarFicha as jest.Mock;
const mockEliminarAlumno = eliminarAlumnoFicha as jest.Mock;

const LISTAS = {
  cursos: [{ id: "c1", nombre: "2026-2027", activo: true }],
  aulas: [{ id: "a1", nombre: "Clase Triángulo" }],
  tutores: [{ id: "t1", nombre: "Carmen Ruiz" }],
  familias: [{ id: "f1", nombre: "Familia Gil" }],
  alumnos: [{ id: "al1", nombre: "Sergio Gil", tutor: "Carmen Ruiz" }],
};

async function abrir() {
  await render(<FichaDeUsuario />);
  await screen.findByLabelText("Nombre");
}

const escribir = (campo: string, texto: string) =>
  fireEvent.changeText(screen.getByLabelText(campo), texto);

async function elegir(campo: string, opcion: string) {
  await fireEvent.press(screen.getByLabelText(new RegExp(`^${campo}:`)));
  await fireEvent.press(screen.getByLabelText(opcion));
}

const guardar = () => fireEvent.press(screen.getByLabelText("Guardar usuario"));
const rol = (nombre: string) => fireEvent.press(screen.getByLabelText(`Rol: ${nombre}`));

describe("Pantalla 50b · alta de usuario (SCRUM-277)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockListas.mockResolvedValue({ success: true, data: LISTAS });
    mockGuardar.mockResolvedValue({ success: true, data: "nuevo" });
  });

  it("el alumno no pide contraseña y avisa de que la pone su tutor", async () => {
    await abrir();

    expect(screen.getByLabelText("Apellidos")).toBeTruthy();
    expect(screen.getByLabelText(/^Aula asignada:/)).toBeTruthy();
    expect(screen.getByText("Pendiente del tutor/a")).toBeTruthy();
    expect(screen.queryByLabelText("Contraseña temporal")).toBeNull();
    expect(screen.queryByLabelText(/^Correo/)).toBeNull();
  });

  it("los roles se llaman Estudiante, Tutor, Familia y Admin", async () => {
    await abrir();

    for (const nombre of ["Estudiante", "Tutor", "Familia", "Admin"]) {
      expect(screen.getByLabelText(`Rol: ${nombre}`)).toBeTruthy();
    }
    expect(screen.queryByText("Tutor / Docente")).toBeNull();
    expect(screen.queryByText("Admin / Cocina")).toBeNull();
  });

  it("el avatar del alumno no se elige aquí: lo cambia su tutor", async () => {
    await abrir();

    expect(screen.queryByLabelText(/^Avatar:/)).toBeNull();
    expect(screen.getByText("⭐ Estrella · Lo cambia su tutor/a")).toBeTruthy();
  });

  it("cada rol enseña solo sus campos", async () => {
    await abrir();

    await rol("Tutor");
    expect(screen.getByLabelText("Correo institucional")).toBeTruthy();
    expect(screen.getByLabelText(/^Aulas asignadas:/)).toBeTruthy();
    expect(screen.getByLabelText("Contraseña temporal")).toBeTruthy();
    expect(screen.queryByLabelText(/^Menú de comedor:/)).toBeNull();

    await rol("Familia");
    expect(screen.getByLabelText("Correo de acceso")).toBeTruthy();
    expect(screen.getByLabelText(/^Alumno vinculado:/)).toBeTruthy();
    await elegir("Alumno vinculado", "Sergio Gil");
    expect(screen.getByText("Carmen Ruiz")).toBeTruthy();

    await rol("Admin");
    expect(screen.queryByLabelText(/^Curso escolar:/)).toBeNull();
    expect(screen.queryByLabelText(/^Alumno vinculado:/)).toBeNull();
  });

  it("si falta un dato obligatorio lo dice y no guarda", async () => {
    await abrir();

    await guardar();

    expect(screen.getByRole("alert")).toHaveTextContent("Falta: nombre.");
    expect(mockGuardar).not.toHaveBeenCalled();
  });

  it("rechaza una contraseña temporal corta", async () => {
    await abrir();
    await rol("Admin");
    await escribir("Nombre y apellidos", "Marta Soler");
    await escribir("Correo institucional", "marta@x.es");
    await escribir("Contraseña temporal", "123");

    await guardar();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "La contraseña tiene que tener 6 caracteres como mínimo.",
    );
    expect(mockGuardar).not.toHaveBeenCalled();
  });

  it("«Generar» rellena una contraseña temporal", async () => {
    await abrir();
    await rol("Tutor");

    await fireEvent.press(screen.getByLabelText("Generar una contraseña temporal"));

    expect(screen.getByLabelText("Contraseña temporal").props.value).toMatch(/^Agensible-\d{4}$/);
  });

  it("guarda un alumno con sus alergias y vuelve al panel", async () => {
    await abrir();
    await escribir("Nombre", "Lucía");
    await escribir("Apellidos", "Gómez");
    await elegir("Tutor asignado", "Carmen Ruiz");
    await elegir("Aula asignada", "Clase Triángulo");
    await elegir("Menú de comedor", "Sin gluten");
    await elegir("Alergias", "Huevo");
    await escribir("Otra alergia", "Kiwi");
    await fireEvent.press(screen.getByLabelText("Añadir la alergia"));

    await guardar();

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/admin"));
    expect(mockGuardar.mock.calls[0][0]).toMatchObject({
      id: null,
      rol: "estudiante",
      nombre: "Lucía",
      apellidos: "Gómez",
      tutorId: "t1",
      aulaId: "a1",
      icono: "⭐",
      familiaId: "",
      dieta: "sin_gluten",
      alergias: ["huevo", "Kiwi"],
    });
  });

  it("dos pulsaciones seguidas guardan una sola vez", async () => {
    let terminar: (r: unknown) => void = () => {};
    mockGuardar.mockReturnValue(new Promise((r) => (terminar = r)));
    await abrir();
    await rol("Admin");
    await escribir("Nombre y apellidos", "Marta Soler");
    await escribir("Correo institucional", "marta@x.es");
    await escribir("Contraseña temporal", "temporal1");

    await guardar();
    await guardar();

    expect(mockGuardar).toHaveBeenCalledTimes(1);
    await act(async () => terminar({ success: true, data: "x" }));
  });

  it("si el servicio falla lo dice y se queda en la ficha", async () => {
    mockGuardar.mockResolvedValue({ success: false, error: "Ya hay una cuenta con ese correo." });
    await abrir();
    await rol("Admin");
    await escribir("Nombre y apellidos", "Marta Soler");
    await escribir("Correo institucional", "marta@x.es");
    await escribir("Contraseña temporal", "temporal1");

    await guardar();

    expect(await screen.findByRole("alert")).toHaveTextContent("Ya hay una cuenta con ese correo.");
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("en el alta de un alumno nuevo no muestra el botón de eliminar", async () => {
    await abrir();
    expect(screen.queryByLabelText("Eliminar alumno")).toBeNull();
  });
});

describe("Pantalla 50b · editar (SCRUM-277)", () => {
  const ficha = (cambios: Partial<FichaUsuario>): FichaUsuario => ({
    ...fichaVacia("estudiante", LISTAS),
    nombre: "Sergio",
    apellidos: "Gil",
    aulaId: "a1",
    tutorId: "t1",
    icono: "🦁",
    ...cambios,
  });

  async function editar(cambios: Partial<FichaUsuario>) {
    const datos = ficha(cambios);
    mockParams = { id: datos.id as string, rol: datos.rol };
    (cargarFicha as jest.Mock).mockResolvedValue({ success: true, data: datos });
    await render(<FichaDeUsuario />);
    await screen.findByText("Administración · Ficha y configuración de usuario");
    await screen.findByLabelText(/^Estado:/);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockListas.mockResolvedValue({ success: true, data: LISTAS });
    mockGuardar.mockResolvedValue({ success: true, data: "x" });
    mockEliminarAlumno.mockResolvedValue({ success: true, data: null });
    (ponerContrasenaTemporal as jest.Mock).mockResolvedValue({ success: true });
  });

  it("carga la ficha sin dejar cambiar de rol y guarda sobre la misma persona", async () => {
    await editar({ id: "al1", tieneDibujos: true });

    expect(cargarFicha).toHaveBeenCalledWith("al1", "estudiante");
    expect(screen.getByLabelText("Nombre").props.value).toBe("Sergio");
    expect(screen.queryByLabelText("Rol: Familia")).toBeNull();
    expect(screen.getByText("Ya puesta por su tutor/a")).toBeTruthy();
    // El avatar que puso su tutor se ve, no se puede cambiar y se guarda tal cual
    expect(screen.getByText("🦁 León · Lo cambia su tutor/a")).toBeTruthy();

    await guardar();
    expect(mockGuardar.mock.calls[0][0]).toMatchObject({ id: "al1", icono: "🦁" });
  });

  it("tocar su propio rol no vacía la ficha ni la convierte en un alta", async () => {
    await editar({ id: "al1" });

    await fireEvent.press(screen.getByLabelText("Estudiante"));
    await guardar();

    expect(screen.getByLabelText("Nombre").props.value).toBe("Sergio");
    expect(mockGuardar.mock.calls[0][0]).toMatchObject({ id: "al1" });
  });

  it("un tutor que ya no está en las listas no se enseña con su identificador", async () => {
    await editar({ id: "al1", tutorId: "t-baja" });

    expect(screen.getByLabelText("Tutor asignado: Persona inactiva")).toBeTruthy();
  });

  it("una familia con dos alumnos los enseña fijos", async () => {
    await editar({
      id: "f1",
      rol: "familia",
      nombre: "Familia Gil",
      email: "gil@x.es",
      hijos: ["Sergio Gil", "Nora Ruiz"],
    });

    expect(screen.getByText("Sergio Gil · Nora Ruiz")).toBeTruthy();
    expect(screen.queryByLabelText(/^Alumno vinculado:/)).toBeNull();
  });

  it("«Poner una temporal» restablece la contraseña", async () => {
    await editar({ id: "t1", rol: "tutor", nombre: "Carmen", email: "c@x.es" });
    expect(screen.queryByLabelText("Contraseña temporal")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Poner una temporal"));
    await escribir("Contraseña temporal", "123");
    await fireEvent.press(screen.getByLabelText("Guardar la contraseña temporal"));
    expect(ponerContrasenaTemporal).not.toHaveBeenCalled();

    await escribir("Contraseña temporal", "temporal2");
    await fireEvent.press(screen.getByLabelText("Guardar la contraseña temporal"));

    expect(ponerContrasenaTemporal).toHaveBeenCalledWith("t1", "temporal2");
    expect(await screen.findByText(/Contraseña temporal puesta/)).toBeTruthy();
    expect(screen.queryByLabelText("Eliminar alumno")).toBeNull();
  });

  it("permite eliminar un alumno tras confirmar en línea (o cancelar sin borrar)", async () => {
    await editar({ id: "al1", tieneDibujos: true });

    await fireEvent.press(screen.getByLabelText("Eliminar alumno"));
    expect(screen.getByText(/¿Eliminar definitivamente a Sergio Gil\?/)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Cancelar eliminación"));
    expect(screen.queryByLabelText("Confirmar eliminación")).toBeNull();
    expect(mockEliminarAlumno).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("Eliminar alumno"));
    await fireEvent.press(screen.getByLabelText("Confirmar eliminación"));

    await waitFor(() => {
      expect(mockEliminarAlumno).toHaveBeenCalledWith("al1");
      expect(mockRouter.replace).toHaveBeenCalledWith("/admin");
    });
  });

  it("si falla la eliminación del alumno muestra el error y permanece en la pantalla", async () => {
    mockEliminarAlumno.mockResolvedValueOnce({
      success: false,
      error: "No se ha encontrado ese alumno.",
    });
    await editar({ id: "al1" });

    await fireEvent.press(screen.getByLabelText("Eliminar alumno"));
    await fireEvent.press(screen.getByLabelText("Confirmar eliminación"));

    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha encontrado ese alumno.");
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Eliminar alumno")).toBeTruthy();
  });
});
