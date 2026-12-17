/**
 * Prueba de integración E2E (SCRUM-287 · T-E2E.2 / CA-5):
 *   Tutor crea tarea + pasos en biblioteca -> Tutor la asigna ->
 *   Alumno la ve en secuencia_dia, la inicia, la termina y marca emoción ->
 *   Tutor ve el resultado reflejado en progreso_alumno (Pantalla 43).
 */

import {
  guardarEmocion,
  marcarTareaEnCurso,
  marcarTareaHecha,
  obtenerSecuenciaDia,
} from "../../src/servicios/agendaService";
import { obtenerProgresoAlumno } from "../../src/servicios/progresoService";
import {
  fechasProximasParaDias,
  guardarTareaEnBiblioteca,
  programarAsignacionesEnSupabase,
} from "../../src/servicios/tareasBibliotecaService";

const UUID_TUTOR = "b0000000-0000-0000-0000-000000000002";
const UUID_ALUMNO = "e0000000-0000-0000-0000-000000000002";
const mockUuidTarea = "55555555-5555-4555-8555-555555555599";
const mockUuidAsignacion = "88888888-8888-4888-8888-888888888899";

interface BDMemoria {
  tareas: Map<
    string,
    { id: string; titulo: string; descripcion: string; pictograma_url: string; pasos: any[] }
  >;
  asignaciones: any[];
  ejecuciones: any[];
}

const mockBd: BDMemoria = {
  tareas: new Map(),
  asignaciones: [],
  ejecuciones: [],
};

jest.mock("../../src/servicios/pasosService", () => ({
  subirMultimedia: jest.fn(),
  firmarMultimediaPasos: jest.fn(async (pasos: any[]) => pasos),
}));

jest.mock("../../src/lib/supabaseClient", () => {
  const crearBuilder = (tabla: string) => {
    const filtros: Record<string, unknown> = {};
    const filtrosIn: Record<string, unknown[]> = {};
    let pendiente: {
      op: "insert" | "update" | "upsert" | "select";
      payload?: any;
    } = { op: "select" };

    const ejecutar = async () => {
      if (tabla === "tareas" && pendiente.op === "insert") {
        const fila = {
          id: mockUuidTarea,
          titulo: pendiente.payload.titulo,
          descripcion: pendiente.payload.descripcion ?? "",
          pictograma_url: pendiente.payload.pictograma_url ?? "",
          pasos: [],
        };
        mockBd.tareas.set(mockUuidTarea, fila);
        return { data: { id: mockUuidTarea }, error: null };
      }
      if (tabla === "tareas" && pendiente.op === "update") {
        return { data: [], error: null };
      }
      if (tabla === "asignaciones" && pendiente.op === "select") {
        return {
          data: mockBd.asignaciones.filter(
            (a) =>
              (!filtros.tarea_id || a.tarea_id === filtros.tarea_id) &&
              (!filtrosIn.estudiante_id || filtrosIn.estudiante_id.includes(a.estudiante_id)),
          ),
          error: null,
        };
      }
      if (tabla === "asignaciones" && pendiente.op === "insert") {
        for (const row of pendiente.payload as any[]) {
          mockBd.asignaciones.push({ id: mockUuidAsignacion, ...row });
        }
        return { data: mockBd.asignaciones, error: null };
      }
      if (tabla === "asignaciones" && pendiente.op === "update") {
        const actualizadas = mockBd.asignaciones.filter((a) => a.id === filtros.id);
        for (const a of actualizadas) {
          Object.assign(a, pendiente.payload);
        }
        return { data: actualizadas, error: null };
      }
      if (tabla === "ejecuciones" && pendiente.op === "upsert") {
        const idx = mockBd.ejecuciones.findIndex(
          (e) => e.asignacion_id === pendiente.payload.asignacion_id,
        );
        if (idx >= 0) {
          mockBd.ejecuciones[idx] = { ...mockBd.ejecuciones[idx], ...pendiente.payload };
        } else {
          mockBd.ejecuciones.push({ ...pendiente.payload });
        }
        return { data: [], error: null };
      }
      if (tabla === "ejecuciones" && pendiente.op === "update") {
        for (const e of mockBd.ejecuciones) {
          if (e.asignacion_id === filtros.asignacion_id) {
            Object.assign(e, pendiente.payload);
          }
        }
        return { data: [], error: null };
      }
      if (tabla === "alumnos" && pendiente.op === "select") {
        return { data: { dieta_comedor: "normal" }, error: null };
      }
      return { data: [], error: null };
    };

    const builder: any = {
      select: () => builder,
      insert: (payload: any) => {
        pendiente = { op: "insert", payload };
        return builder;
      },
      update: (payload: any) => {
        pendiente = { op: "update", payload };
        return builder;
      },
      upsert: (payload: any) => {
        pendiente = { op: "upsert", payload };
        return builder;
      },
      eq: (col: string, val: unknown) => {
        filtros[col] = val;
        return builder;
      },
      in: (col: string, vals: unknown[]) => {
        filtrosIn[col] = vals;
        return builder;
      },
      gte: () => builder,
      lte: () => builder,
      not: () => builder,
      order: () => builder,
      limit: () => builder,
      single: () => ejecutar(),
      maybeSingle: () => ejecutar(),
      then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => ejecutar().then(ok, ko),
    };
    return builder;
  };

  return {
    supabaseConfigurado: true,
    supabase: {
      from: jest.fn((tabla: string) => crearBuilder(tabla)),
      rpc: jest.fn(async (fn: string, params: Record<string, any>) => {
        if (fn === "guardar_pasos") {
          const t = mockBd.tareas.get(params.p_tarea);
          if (t) {
            t.pasos = (params.p_pasos as any[]).map((p, idx) => ({
              id: `paso-${idx + 1}`,
              orden: idx + 1,
              titulo: p.titulo,
              texto: p.texto,
              pictograma_url: p.pictograma_url,
            }));
          }
          return { data: t?.pasos ?? [], error: null };
        }
        if (fn === "secuencia_dia") {
          const filas = mockBd.asignaciones
            .filter((a) => a.estudiante_id === params.p_estudiante && a.fecha === params.p_fecha)
            .map((a) => {
              const t = mockBd.tareas.get(a.tarea_id)!;
              const ej = mockBd.ejecuciones.find((e) => e.asignacion_id === a.id);
              return {
                id: a.id,
                estudiante_id: a.estudiante_id,
                tarea_id: a.tarea_id,
                fecha: a.fecha,
                hora_inicio: a.hora_inicio,
                duracion_prevista_min: 30,
                orden: a.orden,
                estado: a.estado === "hecho" ? "hecha" : a.estado,
                plan_b_activado: false,
                plan_b_tarea_id: null,
                inicio_real: ej?.inicio ?? null,
                fin_real: ej?.fin ?? null,
                tarea: {
                  id: t.id,
                  titulo: t.titulo,
                  descripcion: t.descripcion,
                  pictograma_url: t.pictograma_url,
                  pasos: t.pasos,
                },
              };
            });
          return { data: filas, error: null };
        }
        if (fn === "progreso_alumno") {
          const filas = mockBd.asignaciones.filter(
            (a) =>
              a.estudiante_id === params.p_estudiante &&
              a.fecha >= params.p_desde &&
              a.fecha <= params.p_hasta,
          );
          const hechas = filas.filter((a) => a.estado === "hecho").length;
          return {
            data: {
              alumno: { id: params.p_estudiante, nombre: "Lucas" },
              desde: params.p_desde,
              hasta: params.p_hasta,
              resumen: {
                total: filas.length,
                hechas,
                pendientes: filas.length - hechas,
                en_curso: 0,
                sin_terminar: 0,
                planes_b: 0,
                porcentaje_hechas: filas.length > 0 ? Math.round((100 * hechas) / filas.length) : 0,
              },
              emociones: mockBd.ejecuciones
                .filter((e) => e.valoracion_emocional)
                .map((e) => ({ emocion: e.valoracion_emocional, total: 1, porcentaje: 100 })),
              dias: [],
              tareas: filas.map((a) => {
                const t = mockBd.tareas.get(a.tarea_id)!;
                const ej = mockBd.ejecuciones.find((e) => e.asignacion_id === a.id);
                return {
                  id: a.id,
                  fecha: a.fecha,
                  hora: a.hora_inicio,
                  titulo: t.titulo,
                  pictograma_url: t.pictograma_url,
                  ambito: "centro",
                  estado: a.estado === "hecho" ? "hecha" : "pendiente",
                  plan_b: false,
                  emocion: ej?.valoracion_emocional ?? null,
                  inicio_real: ej?.inicio ?? null,
                  fin_real: ej?.fin ?? null,
                };
              }),
              avisos: [],
            },
            error: null,
          };
        }
        return { data: null, error: null };
      }),
    },
  };
});

describe("SCRUM-287 (T-E2E.2) · Flujo completo Tutor -> Supabase -> Alumno -> Progreso 43", () => {
  beforeEach(() => {
    mockBd.tareas.clear();
    mockBd.asignaciones.length = 0;
    mockBd.ejecuciones.length = 0;
  });

  it("el tutor crea y asigna una tarea, el alumno la completa en su agenda y el tutor ve el progreso", async () => {
    // 1. Tutor crea tarea con 2 pasos en Biblioteca
    const creada = await guardarTareaEnBiblioteca({
      rol: "tutor",
      usuarioId: UUID_TUTOR,
      tarea: {
        id: "",
        owner: "tutor",
        mine: true,
        titulo: "Regar el huerto escolar",
        descripcion: "Coger regadera y regar macetas.",
        pictogramaId: 2443,
        pictogramaUrl: "https://static.arasaac.org/pictograms/2443/2443_500.png",
        pasosCount: 2,
        subtitulo: "2 pasos",
      },
      pasos: [
        { orden: 1, titulo: "Coger regadera", texto: "Llenar con agua", pictograma_id: 2443 },
        { orden: 2, titulo: "Regar plantas", texto: "Echar agua despacio", pictograma_id: 2443 },
      ],
    });
    expect(creada.estado).toBe("ok");
    if (creada.estado !== "ok") return;

    // 2. Tutor programa la asignación para hoy
    const dias = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const nombreHoy = dias[new Date().getDay()];
    const [fechaHoy] = fechasProximasParaDias([nombreHoy]);

    const asignada = await programarAsignacionesEnSupabase({
      tareaId: creada.datos.id,
      alumnosIds: [UUID_ALUMNO],
      diasSemana: [nombreHoy],
      horaInicio: "11:00",
      duracionMinutos: 30,
    });
    expect(asignada).toEqual({ estado: "ok", datos: 1 });

    // 3. Alumno consulta secuencia_dia y ve la tarea con sus 2 pasos
    const agenda = await obtenerSecuenciaDia(UUID_ALUMNO, fechaHoy);
    expect(agenda).toHaveLength(1);
    expect(agenda[0].tarea.titulo).toBe("Regar el huerto escolar");
    expect(agenda[0].tarea.pasos).toHaveLength(2);
    expect(agenda[0].estado).toBe("pendiente");

    // 4. Alumno la inicia, termina y marca emoción «contento»
    await marcarTareaEnCurso(agenda[0].id, `${fechaHoy}T11:01:00.000Z`);
    await marcarTareaHecha(agenda[0].id, `${fechaHoy}T11:20:00.000Z`);
    await guardarEmocion(agenda[0].id, "contento");

    // 5. Tutor consulta Progreso e historial (43) y ve la tarea completada con la emoción
    const progreso = await obtenerProgresoAlumno(UUID_ALUMNO, fechaHoy, fechaHoy);
    expect(progreso.resumen.total).toBe(1);
    expect(progreso.resumen.hechas).toBe(1);
    expect(progreso.emociones).toEqual([{ emocion: "contento", total: 1, porcentaje: 100 }]);
    expect(progreso.tareas[0]).toMatchObject({
      titulo: "Regar el huerto escolar",
      estado: "hecha",
      emocion: "contento",
    });
  });
});
