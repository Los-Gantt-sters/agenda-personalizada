/**
 * Aulas y alumnos del tutor para las pantallas 35, 36 y 37 (SCRUM-305).
 * - 35: las aulas de las que es tutor titular quien ha iniciado sesión (`aulas.tutor_titular_id`),
 *   en el orden que pone el administrador en la 48b, con su número de alumnos activos.
 * - 36 y 37: los alumnos activos del aula elegida.
 * - 37 sin pasar por la 35 y la 36 (al volver de la agenda del alumno tras recargar): el aula del
 *   alumno.
 *
 * Lee las tablas con la sesión del tutor: las políticas RLS ya le dejan ver los alumnos de las
 * aulas de las que es titular (`is_tutor_docente_of_student`).
 *
 * Tres resultados posibles, como en accesoAlumnosService:
 * - "sin-supabase": la app no tiene proyecto de Supabase (pruebas, demos): se usan los datos de
 *   ejemplo de la pantalla.
 * - "error": no se ha podido leer (sin red, sin permiso...): la pantalla avisa y nunca enseña datos
 *   de ejemplo en su lugar.
 * - "ok": los datos.
 */
import type { AulaTutor } from "../componentes/tutor/datosAulasTutor";
import { FORMAS_AULA, idFormaAula } from "../componentes/administracion/formasAula";
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";
import type { Estudiante } from "../tipos/estudiante";

export type ResultadoTutor<T> =
  { estado: "sin-supabase" } | { estado: "error" } | { estado: "ok"; datos: T[] };

/** Fila de aulas con sus alumnos (solo los que el tutor puede ver por RLS). */
interface FilaAula {
  id: string;
  nombre: string | null;
  icono_forma: string | null;
  icono_url: string | null;
  color_distintivo: string | null;
  alumnos: { id: string; activo: boolean | null }[] | null;
}

export interface FilaAlumno {
  id: string;
  nombre: string | null;
  apellidos: string | null;
  icono_personal: string | null;
  color_identificativo: string | null;
  aula_id: string;
}

const COLOR_AULA = "#7A1F4D";
const COLOR_ALUMNO = "#2f62b8";
const ICONO_ALUMNO = "⭐";

/** true si las pantallas del tutor deben pedir los datos a la base de datos. */
export function usaBaseDatosTutor(): boolean {
  return supabaseConfigurado;
}

/** Convierte una fila de `aulas` en el aula que pintan la 35 y la 36. */
export function aulaDesdeFila(fila: FilaAula): AulaTutor {
  const forma = idFormaAula(fila.icono_forma);
  return {
    id: fila.id,
    nombre: fila.nombre ?? "",
    simbolo: FORMAS_AULA.find((f) => f.id === forma)?.simbolo ?? "⬜",
    color: fila.color_distintivo ?? COLOR_AULA,
    totalAlumnos: (fila.alumnos ?? []).filter((a) => a.activo !== false).length,
    forma,
    iconoUrl: fila.icono_url ?? null,
  };
}

/** Convierte una fila de `alumnos` en el alumno que pintan la 36 y la 37. */
export function alumnoDesdeFila(fila: FilaAlumno): Estudiante {
  const nombre = fila.nombre ?? "";
  return {
    id: fila.id,
    nombre,
    nombreCompleto: [nombre, fila.apellidos].filter(Boolean).join(" "),
    claseId: fila.aula_id,
    icono: fila.icono_personal || ICONO_ALUMNO,
    color: fila.color_identificativo || COLOR_ALUMNO,
  };
}

/** Aulas de las que es tutor titular `tutorId`, en el orden de la 48b. */
export async function obtenerAulasDelTutor(tutorId: string): Promise<ResultadoTutor<AulaTutor>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  try {
    const { data, error } = await supabase
      .from("aulas")
      .select("id, nombre, icono_forma, icono_url, color_distintivo, alumnos(id, activo)")
      .eq("tutor_titular_id", tutorId)
      .order("orden", { ascending: true })
      .order("nombre", { ascending: true });
    if (error) return { estado: "error" };
    return { estado: "ok", datos: ((data ?? []) as FilaAula[]).map(aulaDesdeFila) };
  } catch {
    return { estado: "error" };
  }
}

/**
 * Aula del alumno `alumnoId`, para abrir su ficha (37) sin pasar por la 35 y la 36. `datos` lleva
 * el id del aula, o va vacío si el alumno no existe o el tutor no puede verlo.
 */
export async function obtenerAulaDelAlumno(alumnoId: string): Promise<ResultadoTutor<string>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  try {
    const { data, error } = await supabase
      .from("alumnos")
      .select("aula_id")
      .eq("id", alumnoId)
      .maybeSingle();
    if (error) return { estado: "error" };
    const aulaId = (data as { aula_id: string | null } | null)?.aula_id;
    return { estado: "ok", datos: aulaId ? [aulaId] : [] };
  } catch {
    return { estado: "error" };
  }
}

/** Alumnos activos de un aula, por orden alfabético. */
export async function obtenerAlumnosDelAula(aulaId: string): Promise<ResultadoTutor<Estudiante>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  try {
    const { data, error } = await supabase
      .from("alumnos")
      .select("id, nombre, apellidos, icono_personal, color_identificativo, aula_id")
      .eq("aula_id", aulaId)
      .eq("activo", true)
      .order("nombre", { ascending: true });
    if (error) return { estado: "error" };
    return { estado: "ok", datos: ((data ?? []) as FilaAlumno[]).map(alumnoDesdeFila) };
  } catch {
    return { estado: "error" };
  }
}

export const ERROR_GUARDAR_AVATAR = "No se ha podido guardar el avatar. Inténtalo otra vez.";

/**
 * Cambia el avatar (alumnos.icono_personal) de un alumno desde su ficha (37). Lo guarda el tutor con
 * su sesión: la política RLS de UPDATE de alumnos solo deja a su tutor (o a administración). Si la
 * fila no cambia (sin permiso) también es un fallo. Devuelve el mensaje para el tutor, o null si se
 * ha guardado. Sin Supabase (pruebas, demos) no hay nada que guardar.
 */
export async function cambiarAvatarAlumno(alumnoId: string, icono: string): Promise<string | null> {
  if (!supabaseConfigurado) return null;
  if (!alumnoId || !icono) return ERROR_GUARDAR_AVATAR;
  try {
    const { data, error } = await supabase
      .from("alumnos")
      .update({ icono_personal: icono })
      .eq("id", alumnoId)
      .select("id");
    return error || !data?.length ? ERROR_GUARDAR_AVATAR : null;
  } catch {
    return ERROR_GUARDAR_AVATAR;
  }
}
