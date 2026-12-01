// Pantallas 39 (tutor) y 40 (familia), SCRUM-305: lo que necesita la agenda del alumno cuando la
// mira un adulto. Es la misma agenda que la del alumno (06); aquí solo se añade:
// - el nombre del alumno, para el título «Agenda de Alejandro»;
// - el alumno que tiene vinculado una familia, para abrir su agenda desde el panel 34;
// - el lugar de cada tarea («Clase», «Tarea centro» o «Casa»), que secuencia_dia no trae.
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";
import { lugarDeTarea } from "../componentes/agenda/logica";
import type { LugarTarea, RepositorioAgenda } from "../componentes/agenda/tipos";
import type { Estudiante } from "../tipos/estudiante";
import { repositorioAgendaSupabase } from "./agendaService";
import { alumnoDesdeFila, type FilaAlumno, type ResultadoTutor } from "./aulasTutorService";

const COLUMNAS_ALUMNO = "id, nombre, apellidos, icono_personal, color_identificativo, aula_id";

/** El alumno `alumnoId` (si quien llama puede verlo por RLS: su tutor, su familia o administración). */
export async function obtenerAlumno(alumnoId: string): Promise<ResultadoTutor<Estudiante>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  try {
    const { data, error } = await supabase
      .from("alumnos")
      .select(COLUMNAS_ALUMNO)
      .eq("id", alumnoId)
      .maybeSingle();
    if (error) return { estado: "error" };
    const fila = data as FilaAlumno | null;
    return { estado: "ok", datos: fila ? [alumnoDesdeFila(fila)] : [] };
  } catch {
    return { estado: "error" };
  }
}

/** Alumnos que tiene vinculados la familia `familiarId` (vínculo «familiar» activo), por nombre. */
export async function obtenerAlumnosDeFamilia(
  familiarId: string,
): Promise<ResultadoTutor<Estudiante>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  try {
    const { data, error } = await supabase
      .from("vinculos_alumno_supervisor")
      .select(`alumnos(${COLUMNAS_ALUMNO})`)
      .eq("supervisor_id", familiarId)
      .eq("tipo_vinculo", "familiar")
      .eq("activo", true);
    if (error) return { estado: "error" };
    // Cada vínculo trae su alumno (un objeto; los tipos de Supabase lo dan como lista).
    const vinculos = (data ?? []) as unknown as { alumnos: FilaAlumno | FilaAlumno[] | null }[];
    const alumnos = vinculos
      .flatMap((v) => (Array.isArray(v.alumnos) ? v.alumnos : v.alumnos ? [v.alumnos] : []))
      .map(alumnoDesdeFila)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    return { estado: "ok", datos: alumnos };
  } catch {
    return { estado: "error" };
  }
}

/**
 * Lugar de cada tarea (por id). Si no se puede leer, la agenda se enseña igual, sin el lugar en las
 * tarjetas.
 */
export async function obtenerLugaresTareas(ids: string[]): Promise<Map<string, LugarTarea>> {
  const lugares = new Map<string, LugarTarea>();
  if (ids.length === 0) return lugares;
  try {
    const { data, error } = await supabase
      .from("tareas")
      .select("id, tipo, subtipo, ambito")
      .in("id", ids);
    if (error) return lugares;
    for (const fila of (data ?? []) as {
      id: string;
      tipo: string | null;
      subtipo: string | null;
      ambito: string | null;
    }[]) {
      lugares.set(fila.id, lugarDeTarea(fila));
    }
  } catch {
    // Sin el lugar, las tarjetas solo llevan la hora.
  }
  return lugares;
}

/** La agenda de Supabase, con el lugar de cada tarea (pantallas 39 y 40). */
export const repositorioAgendaAdulto: RepositorioAgenda = {
  ...repositorioAgendaSupabase,
  async obtenerSecuenciaDia(estudianteId, fecha) {
    const entradas = await repositorioAgendaSupabase.obtenerSecuenciaDia(estudianteId, fecha);
    const lugares = await obtenerLugaresTareas([...new Set(entradas.map((e) => e.tarea.id))]);
    return entradas.map((e) => ({
      ...e,
      tarea: { ...e.tarea, lugar: lugares.get(e.tarea.id) ?? null },
    }));
  },
};
