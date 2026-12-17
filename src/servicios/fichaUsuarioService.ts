/**
 * Datos de la ficha de usuario (pantalla 50b, SCRUM-278): listas de los desplegables, la ficha que
 * se está editando y el guardado, que hacen las funciones de la migración
 * 20261211000000_alta_usuarios_50b.sql (solo administración).
 */

import { AVATAR_POR_DEFECTO } from "../componentes/tutor/avataresAlumno";
import { supabase } from "../lib/supabaseClient";
import type { AlumnosResult, DietaComedor } from "../tipos/alumnos";

export type RolFicha = "estudiante" | "tutor" | "familia" | "admin";

export interface FichaUsuario {
  /** null al dar de alta. */
  id: string | null;
  rol: RolFicha;
  nombre: string;
  apellidos: string;
  email: string;
  /** Contraseña temporal (solo al dar de alta a un adulto). */
  contrasena: string;
  activo: boolean;
  cursoId: string;
  aulaId: string;
  icono: string;
  tutorId: string;
  familiaId: string;
  dieta: DietaComedor;
  alergias: string[];
  /** Tutor: las aulas que lleva. */
  aulaIds: string[];
  /** Familia: su alumno. */
  alumnoId: string;
  /** Familia en edición: nombres de sus alumnos. */
  hijos: string[];
  /** Alumno: si su tutor ya le ha puesto los dibujos. */
  tieneDibujos: boolean;
}

export interface Opcion {
  id: string;
  nombre: string;
}

export interface ListasFicha {
  cursos: (Opcion & { activo: boolean })[];
  aulas: Opcion[];
  tutores: Opcion[];
  familias: Opcion[];
  alumnos: (Opcion & { tutor: string })[];
}

export const ERROR_GUARDAR_FICHA = "No se ha podido guardar. Inténtalo otra vez.";
export const ERROR_CARGAR_FICHA = "No se han podido cargar los datos. Inténtalo otra vez.";
export const ERROR_ELIMINAR_ALUMNO = "No se ha podido eliminar el alumno. Inténtalo otra vez.";

/** Mensajes de la base de datos que se pueden enseñar tal cual. */
const ERRORES_CONOCIDOS = [
  "Ya hay una cuenta con ese correo.",
  "La contraseña tiene que tener 6 caracteres como mínimo.",
  "Elige una contraseña distinta de la temporal.",
  "No puedes ponerte como inactivo.",
  "Ese alumno ya tiene otra familia. Cámbiala desde la ficha del alumno.",
  "No se ha encontrado ese alumno.",
];

const ROL_BD = { tutor: "tutor_docente", familia: "familiar", admin: "admin" } as const;

const nombreCompleto = (a: { nombre: string; apellidos?: string | null }) =>
  [a.nombre, a.apellidos].filter(Boolean).join(" ");

export function fichaVacia(rol: RolFicha, listas: ListasFicha): FichaUsuario {
  return {
    id: null,
    rol,
    nombre: "",
    apellidos: "",
    email: "",
    contrasena: "",
    activo: true,
    cursoId: listas.cursos.find((c) => c.activo)?.id ?? "",
    aulaId: "",
    // Administración no elige el avatar: el alumno nuevo lleva el de por defecto y su tutor lo
    // cambia desde la ficha del alumno (37)
    icono: AVATAR_POR_DEFECTO,
    tutorId: "",
    familiaId: "",
    dieta: "normal",
    alergias: [],
    aulaIds: [],
    alumnoId: "",
    hijos: [],
    tieneDibujos: false,
  };
}

export async function cargarListasFicha(): Promise<AlumnosResult<ListasFicha>> {
  try {
    const [cursos, aulas, perfiles, alumnos, vinculos] = await Promise.all([
      supabase
        .from("cursos_lectivos")
        .select("id, anio_escolar, activo")
        .order("anio_escolar", { ascending: false }),
      supabase.from("aulas").select("id, nombre").order("orden", { ascending: true }),
      supabase
        .from("perfiles")
        .select("id, nombre_completo, rol")
        .eq("activo", true)
        .neq("rol", "estudiante")
        .order("nombre_completo", { ascending: true }),
      supabase
        .from("alumnos")
        .select("id, nombre, apellidos")
        .eq("activo", true)
        .order("nombre", { ascending: true }),
      supabase
        .from("vinculos_alumno_supervisor")
        .select("alumno_id, supervisor_id")
        .eq("activo", true)
        .eq("tipo_vinculo", "aula"),
    ]);
    if ([cursos, aulas, perfiles, alumnos, vinculos].some((r) => r.error)) {
      return { success: false, error: ERROR_CARGAR_FICHA };
    }
    const filas: any[] = perfiles.data || [];
    const de = (rol: string) =>
      filas.filter((p) => p.rol === rol).map((p) => ({ id: p.id, nombre: p.nombre_completo }));
    const nombrePerfil = new Map<string, string>(filas.map((p) => [p.id, p.nombre_completo]));
    const tutorDe = (alumnoId: string) => {
      const v = (vinculos.data || []).find((x: any) => x.alumno_id === alumnoId);
      return (v && nombrePerfil.get((v as any).supervisor_id)) || "Sin tutor todavía";
    };
    return {
      success: true,
      data: {
        cursos: (cursos.data || []).map((c: any) => ({
          id: c.id,
          nombre: c.anio_escolar,
          activo: c.activo,
        })),
        aulas: (aulas.data || []).map((a: any) => ({ id: a.id, nombre: a.nombre })),
        tutores: de("tutor_docente"),
        familias: de("familiar"),
        alumnos: (alumnos.data || []).map((a: any) => ({
          id: a.id,
          nombre: nombreCompleto(a),
          tutor: tutorDe(a.id),
        })),
      },
    };
  } catch {
    return { success: false, error: ERROR_CARGAR_FICHA };
  }
}

async function cargarAlumno(id: string, base: FichaUsuario): Promise<FichaUsuario | null> {
  const [alumno, vinculos, dibujos] = await Promise.all([
    supabase
      .from("alumnos")
      .select(
        "id, nombre, apellidos, activo, curso_lectivo_id, aula_id, icono_personal, dieta_comedor, alergias",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("vinculos_alumno_supervisor")
      .select("supervisor_id, tipo_vinculo")
      .eq("alumno_id", id)
      .eq("activo", true),
    // Solo se pregunta si tiene dibujos: la secuencia no se descarga
    supabase
      .from("alumnos")
      .select("id")
      .eq("id", id)
      .not("secuencia_acceso", "is", null)
      .maybeSingle(),
  ]);
  const a: any = alumno.data;
  if (alumno.error || vinculos.error || dibujos.error || !a) return null;
  const supervisor = (tipo: string) =>
    (vinculos.data || []).find((v: any) => v.tipo_vinculo === tipo) as any;
  return {
    ...base,
    id,
    nombre: a.nombre,
    apellidos: a.apellidos ?? "",
    activo: a.activo,
    cursoId: a.curso_lectivo_id ?? "",
    aulaId: a.aula_id ?? "",
    icono: a.icono_personal ?? "",
    tutorId: supervisor("aula")?.supervisor_id ?? "",
    familiaId: supervisor("familiar")?.supervisor_id ?? "",
    dieta: a.dieta_comedor ?? "normal",
    alergias: a.alergias ?? [],
    tieneDibujos: Boolean(dibujos.data),
  };
}

async function cargarAdulto(id: string, base: FichaUsuario): Promise<FichaUsuario | null> {
  const perfil = await supabase
    .from("perfiles")
    .select("id, nombre_completo, email, activo")
    .eq("id", id)
    .maybeSingle();
  const p: any = perfil.data;
  if (perfil.error || !p) return null;
  const ficha: FichaUsuario = {
    ...base,
    id,
    nombre: p.nombre_completo,
    email: p.email,
    activo: p.activo,
  };
  if (base.rol === "tutor") {
    const aulas = await supabase.from("aulas").select("id").eq("tutor_titular_id", id);
    if (aulas.error) return null;
    ficha.aulaIds = (aulas.data || []).map((a: any) => a.id);
  }
  if (base.rol === "familia") {
    const vinculos = await supabase
      .from("vinculos_alumno_supervisor")
      .select("alumno_id, alumnos(nombre, apellidos)")
      .eq("supervisor_id", id)
      .eq("tipo_vinculo", "familiar")
      .eq("activo", true);
    if (vinculos.error) return null;
    const filas: any[] = vinculos.data || [];
    ficha.hijos = filas.filter((v) => v.alumnos).map((v) => nombreCompleto(v.alumnos));
    ficha.alumnoId = filas.length === 1 ? filas[0].alumno_id : "";
  }
  return ficha;
}

export async function cargarFicha(id: string, rol: RolFicha): Promise<AlumnosResult<FichaUsuario>> {
  try {
    const base = fichaVacia(rol, {
      cursos: [],
      aulas: [],
      tutores: [],
      familias: [],
      alumnos: [],
    });
    const ficha =
      rol === "estudiante" ? await cargarAlumno(id, base) : await cargarAdulto(id, base);
    return ficha ? { success: true, data: ficha } : { success: false, error: ERROR_CARGAR_FICHA };
  } catch {
    return { success: false, error: ERROR_CARGAR_FICHA };
  }
}

async function llamar<T>(
  funcion: string,
  parametros: Record<string, unknown>,
  errorPorDefecto = ERROR_GUARDAR_FICHA,
): Promise<AlumnosResult<T>> {
  try {
    const { data, error } = await supabase.rpc(funcion, parametros);
    if (!error) return { success: true, data: data as T };
    return {
      success: false,
      error: ERRORES_CONOCIDOS.includes(error.message) ? error.message : errorPorDefecto,
    };
  } catch {
    return { success: false, error: errorPorDefecto };
  }
}

export function guardarFicha(f: FichaUsuario): Promise<AlumnosResult<string>> {
  if (f.rol === "estudiante") {
    return llamar<string>("admin_guardar_alumno", {
      p_id: f.id,
      p_nombre: f.nombre.trim(),
      p_apellidos: f.apellidos.trim() || null,
      p_activo: f.activo,
      p_curso: f.cursoId || null,
      p_aula: f.aulaId || null,
      p_icono: f.icono || null,
      p_tutor: f.tutorId || null,
      p_familia: f.familiaId || null,
      p_dieta: f.dieta,
      p_alergias: f.alergias,
    });
  }
  return llamar<string>("admin_guardar_adulto", {
    p_id: f.id,
    p_rol: ROL_BD[f.rol],
    p_nombre: f.nombre.trim(),
    p_email: f.email.trim(),
    p_activo: f.activo,
    p_contrasena: f.id ? null : f.contrasena,
    p_aulas: f.rol === "tutor" ? f.aulaIds : null,
    // Con varios alumnos no se manda ninguno: sus vínculos se cambian en la ficha de cada alumno
    p_alumno: f.rol === "familia" && f.hijos.length < 2 ? f.alumnoId || null : null,
    p_curso: f.cursoId || null,
  });
}

export function ponerContrasenaTemporal(
  id: string,
  contrasena: string,
): Promise<AlumnosResult<null>> {
  return llamar<null>("admin_poner_contrasena_temporal", {
    p_id: id,
    p_contrasena: contrasena,
  });
}

export function eliminarAlumnoFicha(id: string): Promise<AlumnosResult<null>> {
  if (!id.trim()) {
    return Promise.resolve({ success: false, error: ERROR_ELIMINAR_ALUMNO });
  }
  return llamar<null>("admin_eliminar_alumno", { p_id: id.trim() }, ERROR_ELIMINAR_ALUMNO);
}
