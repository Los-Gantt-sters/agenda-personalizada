// SCRUM-305 (pantallas 39 y 40): datos de la agenda del alumno cuando la mira un adulto.
import {
  obtenerAlumno,
  obtenerAlumnosDeFamilia,
  obtenerLugaresTareas,
  repositorioAgendaAdulto,
} from "../agendaAdultoService";
import { repositorioAgendaSupabase } from "../agendaService";
import type { EntradaAgenda } from "../../componentes/agenda/tipos";

type Respuesta = { data: unknown; error: unknown };

const mockConfigurado = { valor: true };
const mockRespuesta: { valor: Respuesta | Error } = { valor: { data: [], error: null } };
const mockLlamadas: [string, unknown[]][] = [];

/** Consulta encadenable que al esperarla devuelve `mockRespuesta`. */
function mockConsulta() {
  const consulta: Record<string, unknown> = {};
  for (const metodo of ["select", "eq", "in", "maybeSingle"]) {
    consulta[metodo] = (...args: unknown[]) => {
      mockLlamadas.push([metodo, args]);
      return consulta;
    };
  }
  consulta.then = (ok: (r: Respuesta) => unknown, ko: (e: unknown) => unknown) =>
    (mockRespuesta.valor instanceof Error
      ? Promise.reject(mockRespuesta.valor)
      : Promise.resolve(mockRespuesta.valor)
    ).then(ok, ko);
  return consulta;
}

jest.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: jest.fn((tabla: string) => {
      mockLlamadas.push(["from", [tabla]]);
      return mockConsulta();
    }),
  },
  get supabaseConfigurado() {
    return mockConfigurado.valor;
  },
}));

jest.mock("../agendaService", () => ({
  repositorioAgendaSupabase: {
    obtenerSecuenciaDia: jest.fn(),
    marcarEnCurso: jest.fn(),
    marcarHecha: jest.fn(),
    desmarcarEnCurso: jest.fn(),
    desmarcarHecha: jest.fn(),
    guardarEmocion: jest.fn(),
    suscribir: jest.fn(),
  },
}));

const FILA_ALEJANDRO = {
  id: "al-1",
  nombre: "Alejandro",
  apellidos: "García Pérez",
  icono_personal: null,
  color_identificativo: null,
  aula_id: "aula-1",
};

beforeEach(() => {
  mockConfigurado.valor = true;
  mockRespuesta.valor = { data: [], error: null };
  mockLlamadas.length = 0;
});

describe("obtenerAlumno (título «Agenda de Alejandro»)", () => {
  it("lee el alumno por su id", async () => {
    mockRespuesta.valor = { data: FILA_ALEJANDRO, error: null };
    const r = await obtenerAlumno("al-1");

    expect(mockLlamadas).toContainEqual(["from", ["alumnos"]]);
    expect(mockLlamadas).toContainEqual(["eq", ["id", "al-1"]]);
    expect(r).toMatchObject({ estado: "ok", datos: [{ id: "al-1", nombre: "Alejandro" }] });
  });

  it("sin base de datos no pregunta; si falla o no lo ve, lo dice", async () => {
    mockConfigurado.valor = false;
    expect(await obtenerAlumno("al-1")).toEqual({ estado: "sin-supabase" });

    mockConfigurado.valor = true;
    mockRespuesta.valor = { data: null, error: { message: "RLS" } };
    expect(await obtenerAlumno("al-1")).toEqual({ estado: "error" });

    mockRespuesta.valor = { data: null, error: null };
    expect(await obtenerAlumno("al-1")).toEqual({ estado: "ok", datos: [] });

    mockRespuesta.valor = new Error("sin red");
    expect(await obtenerAlumno("al-1")).toEqual({ estado: "error" });
  });
});

describe("obtenerAlumnosDeFamilia (panel 34 → agenda 40)", () => {
  it("lee los vínculos «familiar» activos de la familia y devuelve sus alumnos por nombre", async () => {
    mockRespuesta.valor = {
      data: [
        { alumnos: { ...FILA_ALEJANDRO, id: "al-2", nombre: "Zoe" } },
        { alumnos: FILA_ALEJANDRO },
        // Por si los tipos de Supabase lo devuelven como lista, o un vínculo sin alumno visible.
        { alumnos: [{ ...FILA_ALEJANDRO, id: "al-3", nombre: "Lucía" }] },
        { alumnos: null },
      ],
      error: null,
    };
    const r = await obtenerAlumnosDeFamilia("fam-1");

    expect(mockLlamadas).toContainEqual(["from", ["vinculos_alumno_supervisor"]]);
    expect(mockLlamadas).toContainEqual(["eq", ["supervisor_id", "fam-1"]]);
    expect(mockLlamadas).toContainEqual(["eq", ["tipo_vinculo", "familiar"]]);
    expect(mockLlamadas).toContainEqual(["eq", ["activo", true]]);
    expect(r.estado === "ok" && r.datos.map((a) => a.nombre)).toEqual([
      "Alejandro",
      "Lucía",
      "Zoe",
    ]);
  });

  it("sin base de datos, con error o sin red, nunca inventa un alumno", async () => {
    mockConfigurado.valor = false;
    expect(await obtenerAlumnosDeFamilia("fam-1")).toEqual({ estado: "sin-supabase" });

    mockConfigurado.valor = true;
    mockRespuesta.valor = { data: null, error: { message: "RLS" } };
    expect(await obtenerAlumnosDeFamilia("fam-1")).toEqual({ estado: "error" });

    mockRespuesta.valor = new Error("sin red");
    expect(await obtenerAlumnosDeFamilia("fam-1")).toEqual({ estado: "error" });
  });
});

describe("obtenerLugaresTareas y repositorioAgendaAdulto («9:00 · Clase»)", () => {
  it("calcula el lugar de cada tarea con su tipo, subtipo y ámbito", async () => {
    mockRespuesta.valor = {
      data: [
        { id: "t1", tipo: "rutina", subtipo: "general", ambito: "centro" },
        { id: "t2", tipo: "rutina", subtipo: "reprografia", ambito: "centro" },
        { id: "t3", tipo: "personal", subtipo: "general", ambito: "hogar" },
      ],
      error: null,
    };
    const lugares = await obtenerLugaresTareas(["t1", "t2", "t3"]);

    expect(mockLlamadas).toContainEqual(["in", ["id", ["t1", "t2", "t3"]]]);
    expect(Object.fromEntries(lugares)).toEqual({ t1: "clase", t2: "centro", t3: "casa" });
  });

  it("sin tareas no pregunta; si falla, la agenda sigue sin el lugar", async () => {
    expect((await obtenerLugaresTareas([])).size).toBe(0);
    expect(mockLlamadas).toEqual([]);

    mockRespuesta.valor = { data: null, error: { message: "RLS" } };
    expect((await obtenerLugaresTareas(["t1"])).size).toBe(0);

    mockRespuesta.valor = new Error("sin red");
    expect((await obtenerLugaresTareas(["t1"])).size).toBe(0);
  });

  it("la agenda de los adultos es la de Supabase con el lugar de cada tarea", async () => {
    const entrada = (id: string, tareaId: string) =>
      ({ id, tarea: { id: tareaId, titulo: tareaId } }) as unknown as EntradaAgenda;
    (repositorioAgendaSupabase.obtenerSecuenciaDia as jest.Mock).mockResolvedValue([
      entrada("e1", "t1"),
      entrada("e2", "t2"),
      entrada("e3", "t1"),
    ]);
    mockRespuesta.valor = {
      data: [{ id: "t1", tipo: "rutina", subtipo: "general", ambito: "centro" }],
      error: null,
    };

    const entradas = await repositorioAgendaAdulto.obtenerSecuenciaDia("al-1", "2026-12-01");

    expect(repositorioAgendaSupabase.obtenerSecuenciaDia).toHaveBeenCalledWith(
      "al-1",
      "2026-12-01",
    );
    // Cada tarea se pregunta una vez, aunque salga dos veces en el día.
    expect(mockLlamadas).toContainEqual(["in", ["id", ["t1", "t2"]]]);
    expect(entradas.map((e) => e.tarea.lugar)).toEqual(["clase", null, "clase"]);
    // Lo demás (Empezar, Terminar, Realtime...) es lo de Supabase.
    expect(repositorioAgendaAdulto.marcarHecha).toBe(repositorioAgendaSupabase.marcarHecha);
  });
});
