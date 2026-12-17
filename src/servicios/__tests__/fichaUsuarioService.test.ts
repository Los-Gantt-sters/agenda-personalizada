import {
  cargarFicha,
  cargarListasFicha,
  eliminarAlumnoFicha,
  ERROR_ELIMINAR_ALUMNO,
  ERROR_GUARDAR_FICHA,
  fichaVacia,
  guardarFicha,
  ponerContrasenaTemporal,
  type ListasFicha,
} from "../fichaUsuarioService";
import { supabase } from "../../lib/supabaseClient";

jest.mock("../../lib/supabaseClient", () => ({
  supabase: { from: jest.fn(), rpc: jest.fn() },
}));

const mockFrom = supabase.from as jest.Mock;
const mockRpc = supabase.rpc as jest.Mock;

/** Consulta falsa: cada método devuelve la misma consulta y `await` da el resultado. */
function consulta(data: unknown) {
  const q: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const m of ["select", "eq", "neq", "not", "order", "maybeSingle"]) {
    q[m] = jest.fn(() => q);
  }
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok);
  return q;
}

/** Responde a cada `from(tabla)` con las filas dadas, en orden de llamada. */
function tablas(filas: Record<string, unknown[]>) {
  mockFrom.mockImplementation((tabla: string) => consulta(filas[tabla]?.shift() ?? null));
}

const LISTAS: ListasFicha = {
  cursos: [
    { id: "c0", nombre: "2025-2026", activo: false },
    { id: "c1", nombre: "2026-2027", activo: true },
  ],
  aulas: [],
  tutores: [],
  familias: [],
  alumnos: [],
};

describe("fichaUsuarioService - SCRUM-278", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRpc.mockResolvedValue({ data: "nuevo-id", error: null });
  });

  it("una ficha vacía nace activa, en el curso activo y con menú normal", () => {
    expect(fichaVacia("estudiante", LISTAS)).toMatchObject({
      id: null,
      activo: true,
      cursoId: "c1",
      dieta: "normal",
      alergias: [],
      tieneDibujos: false,
    });
  });

  it("guarda un alumno sin contraseña ni dibujos", async () => {
    const r = await guardarFicha({
      ...fichaVacia("estudiante", LISTAS),
      nombre: " Lucía ",
      apellidos: "Gómez",
      aulaId: "a1",
      icono: "🦁",
      tutorId: "t1",
    });

    expect(r).toEqual({ success: true, data: "nuevo-id" });
    expect(mockRpc).toHaveBeenCalledWith("admin_guardar_alumno", {
      p_id: null,
      p_nombre: "Lucía",
      p_apellidos: "Gómez",
      p_activo: true,
      p_curso: "c1",
      p_aula: "a1",
      p_icono: "🦁",
      p_tutor: "t1",
      p_familia: null,
      p_dieta: "normal",
      p_alergias: [],
    });
  });

  it("guarda un tutor con su rol de la base y sus aulas", async () => {
    await guardarFicha({
      ...fichaVacia("tutor", LISTAS),
      nombre: "Ana",
      email: "ana@x.es",
      contrasena: "temporal1",
      aulaIds: ["a1"],
    });

    expect(mockRpc).toHaveBeenCalledWith("admin_guardar_adulto", {
      p_id: null,
      p_rol: "tutor_docente",
      p_nombre: "Ana",
      p_email: "ana@x.es",
      p_activo: true,
      p_contrasena: "temporal1",
      p_aulas: ["a1"],
      p_alumno: null,
      p_curso: "c1",
    });
  });

  it("una familia con varios alumnos no manda ninguno, para no cambiar sus vínculos", async () => {
    await guardarFicha({
      ...fichaVacia("familia", LISTAS),
      id: "f1",
      nombre: "Familia Gil",
      email: "gil@x.es",
      alumnoId: "al1",
      hijos: ["Sergio", "Nora"],
    });

    expect(mockRpc.mock.calls[0][1]).toMatchObject({
      p_rol: "familiar",
      p_alumno: null,
      p_aulas: null,
    });
  });

  it("conserva los errores conocidos y sustituye los demás", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "Ya hay una cuenta con ese correo." },
    });
    const ficha = { ...fichaVacia("admin", LISTAS), nombre: "M", email: "m@x.es" };
    expect((await guardarFicha(ficha)).error).toBe("Ya hay una cuenta con ese correo.");

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "duplicate key value" } });
    expect((await guardarFicha(ficha)).error).toBe(ERROR_GUARDAR_FICHA);

    mockRpc.mockRejectedValueOnce(new Error("sin red"));
    expect((await guardarFicha(ficha)).error).toBe(ERROR_GUARDAR_FICHA);
  });

  it("dice que el alumno ya tiene otra familia", async () => {
    const error = "Ese alumno ya tiene otra familia. Cámbiala desde la ficha del alumno.";
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: error } });

    expect((await guardarFicha(fichaVacia("familia", LISTAS))).error).toBe(error);
  });

  it("pone una contraseña temporal", async () => {
    expect((await ponerContrasenaTemporal("t1", "temporal2")).success).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("admin_poner_contrasena_temporal", {
      p_id: "t1",
      p_contrasena: "temporal2",
    });
  });

  it("carga las listas, con el tutor de cada alumno", async () => {
    tablas({
      cursos_lectivos: [[{ id: "c1", anio_escolar: "2026-2027", activo: true }]],
      aulas: [[{ id: "a1", nombre: "Triángulo" }]],
      perfiles: [
        [
          { id: "t1", nombre_completo: "Ana", rol: "tutor_docente" },
          { id: "f1", nombre_completo: "Familia Gil", rol: "familiar" },
        ],
      ],
      alumnos: [[{ id: "al1", nombre: "Sergio", apellidos: "Gil" }]],
      vinculos_alumno_supervisor: [[{ alumno_id: "al1", supervisor_id: "t1" }]],
    });

    const r = await cargarListasFicha();

    expect(r.data).toEqual({
      cursos: [{ id: "c1", nombre: "2026-2027", activo: true }],
      aulas: [{ id: "a1", nombre: "Triángulo" }],
      tutores: [{ id: "t1", nombre: "Ana" }],
      familias: [{ id: "f1", nombre: "Familia Gil" }],
      alumnos: [{ id: "al1", nombre: "Sergio Gil", tutor: "Ana" }],
    });
  });

  it("carga la ficha de un alumno sabiendo si tiene dibujos, sin descargarlos", async () => {
    const dibujos = consulta({ id: "al1" });
    const alumno = consulta({
      id: "al1",
      nombre: "Sergio",
      apellidos: "Gil",
      activo: false,
      curso_lectivo_id: "c1",
      aula_id: "a1",
      icono_personal: "🦁",
      dieta_comedor: "turmix",
      alergias: ["huevo"],
    });
    const consultasAlumnos = [alumno, dibujos];
    mockFrom.mockImplementation((tabla: string) =>
      tabla === "alumnos"
        ? consultasAlumnos.shift()
        : consulta([
            { supervisor_id: "t1", tipo_vinculo: "aula" },
            { supervisor_id: "f1", tipo_vinculo: "familiar" },
          ]),
    );

    const r = await cargarFicha("al1", "estudiante");

    expect(r.data).toMatchObject({
      nombre: "Sergio",
      activo: false,
      tutorId: "t1",
      familiaId: "f1",
      dieta: "turmix",
      alergias: ["huevo"],
      tieneDibujos: true,
    });
    expect(alumno.select.mock.calls[0][0]).not.toContain("secuencia_acceso");
    expect(dibujos.not).toHaveBeenCalledWith("secuencia_acceso", "is", null);
  });

  it("carga la ficha de una familia con los nombres de sus alumnos", async () => {
    tablas({
      perfiles: [{ id: "f1", nombre_completo: "Familia Gil", email: "gil@x.es", activo: true }],
      vinculos_alumno_supervisor: [
        [
          { alumno_id: "al1", alumnos: { nombre: "Sergio", apellidos: "Gil" } },
          { alumno_id: "al2", alumnos: { nombre: "Nora", apellidos: null } },
        ],
      ],
    });

    const r = await cargarFicha("f1", "familia");

    expect(r.data).toMatchObject({
      email: "gil@x.es",
      hijos: ["Sergio Gil", "Nora"],
      alumnoId: "",
    });
  });

  it("elimina un alumno con admin_eliminar_alumno y devuelve errores claros", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await eliminarAlumnoFicha("  al1  ")).toEqual({ success: true, data: null });
    expect(mockRpc).toHaveBeenCalledWith("admin_eliminar_alumno", { p_id: "al1" });

    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "No se ha encontrado ese alumno." },
    });
    expect(await eliminarAlumnoFicha("al-inexistente")).toEqual({
      success: false,
      error: "No se ha encontrado ese alumno.",
    });

    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "error interno de red" },
    });
    expect(await eliminarAlumnoFicha("al1")).toEqual({
      success: false,
      error: ERROR_ELIMINAR_ALUMNO,
    });

    expect(await eliminarAlumnoFicha("   ")).toEqual({
      success: false,
      error: ERROR_ELIMINAR_ALUMNO,
    });
  });
});
