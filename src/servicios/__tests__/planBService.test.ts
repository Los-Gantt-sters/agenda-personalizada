import {
  activarPlanB,
  cargarPlanB,
  ERROR_SIN_PERMISO_PLAN_B,
  vincularPlanB,
} from "../planBService";
import { supabase } from "../../lib/supabaseClient";

jest.mock("../../lib/supabaseClient", () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

// Consulta encadenable de Supabase: cada método devuelve la misma consulta y al final se resuelve.
function consultaFalsa(resultado: { data?: unknown; error: unknown }) {
  const q: Record<string, jest.Mock> & { then?: unknown } = {} as never;
  for (const m of ["select", "eq", "neq", "order", "update", "in"]) q[m] = jest.fn(() => q);
  q.then = (ok: (r: unknown) => unknown, ko: (e: unknown) => unknown) =>
    Promise.resolve(resultado).then(ok, ko);
  return q;
}

const from = supabase.from as unknown as jest.Mock;
const rpc = supabase.rpc as unknown as jest.Mock;

const tarea = (id: string, titulo: string, extra: object = {}) => ({
  id,
  titulo,
  pictograma_url: null,
  hora_inicio: null,
  ambito: "centro",
  alumno_id: null,
  plan_b_tarea_id: null,
  activo: true,
  ...extra,
});
const asignacion = (id: string, tareaId: string, extra: object = {}) => ({
  id,
  tarea_id: tareaId,
  hora_inicio: "11:30:00",
  estado: "pendiente",
  plan_b_activado: false,
  plan_b_tarea_id: null,
  ...extra,
});

const TAREAS = [
  tarea("recreo", "Recreo"),
  tarea("juegos", "Juegos en clase"),
  tarea("cuento", "Cuento"),
  tarea("casa", "Merienda", { ambito: "hogar" }),
  tarea("de-luc", "Tarea de Lucas", { alumno_id: "luc" }),
];

const conDatos = (asignaciones: unknown[]) =>
  from.mockImplementation((t: string) =>
    consultaFalsa({ data: t === "tareas" ? TAREAS : asignaciones, error: null }),
  );

describe("planBService (SCRUM-138)", () => {
  afterEach(() => jest.clearAllMocks());

  it("agrupa la clase por tarea y hora; está activo solo si lo está en todos", async () => {
    conDatos([
      asignacion("a1", "recreo", { plan_b_tarea_id: "juegos", plan_b_activado: true }),
      asignacion("a2", "recreo", { plan_b_tarea_id: "juegos" }),
    ]);

    const { filas } = await cargarPlanB(["ale", "luc"], "2026-11-26");

    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      asignacionIds: ["a1", "a2"],
      titulo: "Recreo",
      hora: "11:30",
      planB: { id: "juegos", titulo: "Juegos en clase", pictogramaUrl: null },
      activo: false,
    });
  });

  it("no enseña las tareas terminadas ni las de casa; ordena por hora", async () => {
    conDatos([
      asignacion("a1", "recreo"),
      asignacion("a2", "cuento", { hora_inicio: "09:00:00" }),
      asignacion("a3", "juegos", { estado: "hecho" }),
      asignacion("a4", "casa"),
    ]);

    const { filas } = await cargarPlanB(["ale"], "2026-11-26");

    expect(filas.map((f) => f.titulo)).toEqual(["Cuento", "Recreo"]);
  });

  it("permite elegir cualquier tarea normal activa como Plan B (comunes, hogar y de alumnos)", async () => {
    conDatos([]);
    const clase = await cargarPlanB(["ale", "luc"], "2026-11-26");
    expect(clase.biblioteca.map((t) => t.id)).toEqual([
      "recreo",
      "juegos",
      "cuento",
      "casa",
      "de-luc",
    ]);
    const uno = await cargarPlanB(["luc"], "2026-11-26");
    expect(uno.biblioteca.map((t) => t.id)).toContain("de-luc");
  });

  it("vincula la tarea Plan B en todas las asignaciones", async () => {
    const q = consultaFalsa({ data: [{ id: "a1" }, { id: "a2" }], error: null });
    from.mockReturnValue(q);

    await vincularPlanB(["a1", "a2"], "juegos");

    expect(q.update).toHaveBeenCalledWith({ plan_b_tarea_id: "juegos" });
    expect(q.in).toHaveBeenCalledWith("id", ["a1", "a2"]);
  });

  it("avisa si la base de datos no deja cambiar alguna", async () => {
    from.mockReturnValue(consultaFalsa({ data: [], error: null }));
    await expect(vincularPlanB(["a1"], "juegos")).rejects.toThrow(ERROR_SIN_PERMISO_PLAN_B);
  });

  describe("activarPlanB (SCRUM-293)", () => {
    it("lo activa con una sola llamada a la base de datos, sin cambios sueltos", async () => {
      rpc.mockResolvedValue({ data: 2, error: null });

      await activarPlanB(["a1", "a2"], true);

      expect(rpc).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledWith("activar_plan_b", {
        p_asignaciones: ["a1", "a2"],
        p_activo: true,
      });
      // Todo lo hace la función en una transacción: la app no cambia `asignaciones` por su cuenta
      expect(from).not.toHaveBeenCalled();
    });

    it("lo desactiva con la misma llamada", async () => {
      rpc.mockResolvedValue({ data: 1, error: null });
      await activarPlanB(["a1"], false);
      expect(rpc).toHaveBeenCalledWith("activar_plan_b", {
        p_asignaciones: ["a1"],
        p_activo: false,
      });
    });

    it("sin asignaciones no llama a la base de datos", async () => {
      await activarPlanB([], true);
      expect(rpc).not.toHaveBeenCalled();
    });

    it("avisa si alguna no es de los alumnos del tutor (y no se ha cambiado ninguna)", async () => {
      rpc.mockResolvedValue({
        data: null,
        error: { code: "42501", message: "No se ha podido cambiar el Plan B de esta tarea." },
      });
      await expect(activarPlanB(["a1", "ajena"], true)).rejects.toThrow(ERROR_SIN_PERMISO_PLAN_B);
    });

    it("deja pasar los demás errores de la base de datos", async () => {
      const fallo = { code: "23514", message: "Hay tareas sin Plan B vinculado." };
      rpc.mockResolvedValue({ data: null, error: fallo });
      await expect(activarPlanB(["a1"], true)).rejects.toBe(fallo);
    });
  });
});
