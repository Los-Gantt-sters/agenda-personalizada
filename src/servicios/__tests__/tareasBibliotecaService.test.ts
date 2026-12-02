import { supabase } from "../../lib/supabaseClient";
import {
  calcularHoraFinSql,
  eliminarTareaDeBiblioteca,
  fechasProximasParaDias,
  guardarTareaEnBiblioteca,
  listarTareasBiblioteca,
  programarAsignacionesEnSupabase,
} from "../tareasBibliotecaService";

type Respuesta = { data: unknown; error: unknown };

const mockConfigurado = { valor: true };
const mockColaRespuestas: Respuesta[] = [];
const mockLlamadas: [string, unknown[]][] = [];

function mockSiguienteRespuesta(): Respuesta {
  return mockColaRespuestas.shift() ?? { data: [], error: null };
}

function mockConsulta() {
  const consulta: Record<string, unknown> = {};
  for (const metodo of ["select", "insert", "update", "delete", "eq", "in", "order", "single"]) {
    consulta[metodo] = (...args: unknown[]) => {
      mockLlamadas.push([metodo, args]);
      return consulta;
    };
  }
  consulta.then = (ok: (r: Respuesta) => unknown, ko: (e: unknown) => unknown) =>
    Promise.resolve(mockSiguienteRespuesta()).then(ok, ko);
  return consulta;
}

jest.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: jest.fn((tabla: string) => {
      mockLlamadas.push(["from", [tabla]]);
      return mockConsulta();
    }),
    rpc: jest.fn((fn: string, params: unknown) => {
      mockLlamadas.push(["rpc", [fn, params]]);
      return Promise.resolve(mockSiguienteRespuesta());
    }),
  },
  get supabaseConfigurado() {
    return mockConfigurado.valor;
  },
}));

const UUID_TAREA = "11111111-1111-4111-8111-111111111111";
const UUID_TUTOR = "22222222-2222-4222-8222-222222222222";
const UUID_ALUMNO = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  mockConfigurado.valor = true;
  mockColaRespuestas.length = 0;
  mockLlamadas.length = 0;
  (supabase.from as jest.Mock).mockClear();
  (supabase.rpc as jest.Mock).mockClear();
});

describe("tareasBibliotecaService", () => {
  it("calcula fechas próximas locales para días de la semana y hora de fin", () => {
    // 2026-12-02 es miércoles
    const ref = new Date(2026, 11, 2, 10, 0, 0);
    expect(fechasProximasParaDias(["Miércoles", "Viernes"], ref)).toEqual([
      "2026-12-02",
      "2026-12-04",
    ]);
    expect(calcularHoraFinSql("08:00", 30)).toBe("08:30:00");
    expect(calcularHoraFinSql("14:00", 60)).toBe("15:00:00");
    expect(calcularHoraFinSql("23:30", 60)).toBe("00:30:00");
  });

  it("lista tareas activas por ámbito y ordena los pasos", async () => {
    mockColaRespuestas.push({
      data: [
        {
          id: UUID_TAREA,
          alumno_id: null,
          titulo: "Regar las plantas",
          descripcion: "Cuidado del huerto",
          pictograma_id: 2443,
          pictograma_url: null,
          ambito: "centro",
          creado_por: UUID_TUTOR,
          activo: true,
          pasos_tarea: [
            {
              id: "p2",
              orden: 2,
              titulo: "Paso 2",
              texto: "Regar",
              imagen_url: null,
              pictograma_id: 2443,
            },
            {
              id: "p1",
              orden: 1,
              titulo: "Paso 1",
              texto: "Llenar regadera",
              imagen_url: null,
              pictograma_id: 2248,
            },
          ],
        },
      ],
      error: null,
    });

    const res = await listarTareasBiblioteca("tutor", UUID_TUTOR);
    expect(res.estado).toBe("ok");
    if (res.estado === "ok") {
      expect(res.datos).toHaveLength(1);
      expect(res.datos[0].pasosCount).toBe(2);
      expect(res.datos[0].pasos?.[0].titulo).toBe("Paso 1");
    }
    expect(mockLlamadas).toContainEqual(["eq", ["activo", true]]);
    expect(mockLlamadas).toContainEqual(["eq", ["ambito", "centro"]]);
  });

  it("crea una tarea nueva en Supabase y guarda sus pasos vía guardar_pasos", async () => {
    mockColaRespuestas.push({ data: { id: UUID_TAREA }, error: null }); // insert tareas
    mockColaRespuestas.push({ data: [], error: null }); // rpc guardar_pasos

    const res = await guardarTareaEnBiblioteca({
      rol: "tutor",
      usuarioId: UUID_TUTOR,
      tarea: {
        id: "",
        owner: "tutor",
        mine: true,
        titulo: "Nueva tarea en aula",
        descripcion: "Descripción en lectura fácil",
        pictogramaId: 2443,
        pictogramaUrl: "https://static.arasaac.org/pictograms/2443/2443_500.png",
        pasosCount: 1,
        subtitulo: "Creada por mí · 1 paso",
      },
      pasos: [{ orden: 1, titulo: "Preparar material", texto: "Coger lápiz", pictograma_id: 2443 }],
    });

    expect(res.estado).toBe("ok");
    if (res.estado === "ok") {
      expect(res.datos.id).toBe(UUID_TAREA);
      expect(res.datos.titulo).toBe("Nueva tarea en aula");
    }
    expect(mockLlamadas.some(([fn]) => fn === "insert")).toBe(true);
    expect(mockLlamadas.some(([fn, args]) => fn === "rpc" && args[0] === "guardar_pasos")).toBe(
      true,
    );
  });

  it("desactiva la tarea con activo=false si el borrado físico choca por FK (23503)", async () => {
    mockColaRespuestas.push({ data: null, error: { code: "23503", message: "foreign key" } });
    mockColaRespuestas.push({ data: null, error: null });

    const res = await eliminarTareaDeBiblioteca(UUID_TAREA);
    expect(res).toEqual({ estado: "ok", datos: null });
    expect(mockLlamadas).toContainEqual(["delete", []]);
    expect(mockLlamadas).toContainEqual(["update", [{ activo: false }]]);
  });

  it("programa asignaciones nuevas en Supabase evitando duplicados", async () => {
    mockColaRespuestas.push({ data: null, error: null }); // update tareas metadata
    mockColaRespuestas.push({ data: [], error: null }); // select existentes
    mockColaRespuestas.push({ data: null, error: null }); // insert asignaciones

    const res = await programarAsignacionesEnSupabase({
      tareaId: UUID_TAREA,
      alumnosIds: [UUID_ALUMNO],
      diasSemana: ["Lunes"],
      horaInicio: "09:30",
      duracionMinutos: 30,
    });

    expect(res).toEqual({ estado: "ok", datos: 1 });
    expect(mockLlamadas).toContainEqual(["from", ["asignaciones"]]);
  });
});
