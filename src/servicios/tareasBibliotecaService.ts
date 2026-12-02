/**
 * Persistencia en Supabase de la Biblioteca unificada (31), el editor de tareas y
 * pasos (28 / 28s), el borrado de tareas y la programación de asignaciones (28b / 28c).
 */

import { urlImagenPictograma } from "../arasaac/urls";
import type { PasoTarea } from "../componentes/agenda/tipos";
import type {
  PasoTareaEditor28,
  RolBibliotecaAdulto,
  TareaBiblioteca31,
} from "../componentes/tareas-personales/datosTareasPersonales";
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INDICE_DIA_SEMANA: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

export type ResultadoBiblioteca<T> =
  { estado: "ok"; datos: T } | { estado: "sin-supabase" } | { estado: "error"; mensaje: string };

interface FilaPasoBd {
  id: string;
  orden: number;
  titulo: string | null;
  texto: string | null;
  imagen_url: string | null;
  pictograma_id: number | null;
}

interface FilaTareaBd {
  id: string;
  alumno_id: string | null;
  titulo: string;
  descripcion: string | null;
  pictograma_id: number | null;
  pictograma_url: string | null;
  ambito: "centro" | "hogar" | string;
  creado_por: string | null;
  activo: boolean;
  pasos_tarea?: FilaPasoBd[] | null;
}

export function esUuidValido(valor: string | null | undefined): valor is string {
  return typeof valor === "string" && ES_UUID.test(valor.trim());
}

export function ambitoDeRol(rol: RolBibliotecaAdulto): "centro" | "hogar" {
  return rol === "tutor" ? "centro" : "hogar";
}

function urlPictogramaSegura(pictogramaId: number | null | undefined, url?: string | null): string {
  if (url && /^https:\/\//i.test(url.trim())) return url.trim();
  const idValido =
    typeof pictogramaId === "number" && Number.isFinite(pictogramaId) && pictogramaId > 0
      ? pictogramaId
      : 2443;
  return urlImagenPictograma(idValido);
}

function normalizarNombreDia(dia: string): string {
  return dia
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatearFechaLocalSql(fecha: Date): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Devuelve las próximas fechas `YYYY-MM-DD` (desde `desde`, 7 días inclusive) que caen
 * en alguno de los días de la semana seleccionados en la Pantalla 28c.
 */
export function fechasProximasParaDias(diasSemana: string[], desde: Date = new Date()): string[] {
  const diasObjetivo = new Set<number>();
  for (const dia of diasSemana) {
    const idx = INDICE_DIA_SEMANA[normalizarNombreDia(dia)];
    if (idx !== undefined) diasObjetivo.add(idx);
  }
  if (diasObjetivo.size === 0) return [];

  const fechas: string[] = [];
  const base = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  for (let offset = 0; offset < 7; offset += 1) {
    const candidato = new Date(base);
    candidato.setDate(base.getDate() + offset);
    if (diasObjetivo.has(candidato.getDay())) {
      fechas.push(formatearFechaLocalSql(candidato));
    }
  }
  return fechas;
}

/** Suma `duracionMinutos` a una hora `"HH:MM"` y devuelve `"HH:MM:00"`. */
export function calcularHoraFinSql(horaInicio: string, duracionMinutos: number): string {
  const partes = /^(\d{2}):(\d{2})$/.exec(horaInicio.trim());
  if (!partes) return "09:30:00";
  const totalMin = (Number(partes[1]) * 60 + Number(partes[2]) + duracionMinutos) % (24 * 60);
  const hh = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const mm = String(totalMin % 60).padStart(2, "0");
  return `${hh}:${mm}:00`;
}

function pasoBdAEditor(fila: FilaPasoBd, indice: number): PasoTareaEditor28 {
  const pictogramaId = fila.pictograma_id ?? 2443;
  return {
    numero: fila.orden || indice + 1,
    titulo: (fila.titulo ?? fila.texto ?? `Paso ${indice + 1}`).trim(),
    pictogramaId,
    pictogramaUrl: urlPictogramaSegura(pictogramaId, fila.imagen_url),
    formatosResumen: "Pictograma · Texto",
  };
}

function tareaBdABiblioteca(
  fila: FilaTareaBd,
  rol: RolBibliotecaAdulto,
  usuarioId?: string | null,
): TareaBiblioteca31 {
  const pasosOrdenados = [...(fila.pasos_tarea ?? [])]
    .sort((a, b) => a.orden - b.orden)
    .map(pasoBdAEditor);
  const pictogramaId = fila.pictograma_id ?? 2443;
  const mine = !esUuidValido(usuarioId) || fila.creado_por === usuarioId || fila.alumno_id === null;
  const etiquetaOrigen = mine ? "Creada por mí" : "Compartida";
  const pasosCount = pasosOrdenados.length;
  return {
    id: fila.id,
    owner: rol,
    mine,
    titulo: fila.titulo,
    descripcion: fila.descripcion ?? "",
    pictogramaId,
    pictogramaUrl: urlPictogramaSegura(pictogramaId, fila.pictograma_url),
    pasosCount,
    subtitulo: `${etiquetaOrigen} · ${pasosCount} ${pasosCount === 1 ? "paso" : "pasos"}`,
    pasos: pasosOrdenados.length > 0 ? pasosOrdenados : undefined,
  };
}

/** Lista las tareas activas de la biblioteca común / del ámbito correspondiente al rol. */
export async function listarTareasBiblioteca(
  rol: RolBibliotecaAdulto,
  usuarioId?: string | null,
): Promise<ResultadoBiblioteca<TareaBiblioteca31[]>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  try {
    const { data, error } = await supabase
      .from("tareas")
      .select(
        "id, alumno_id, titulo, descripcion, pictograma_id, pictograma_url, ambito, creado_por, activo, pasos_tarea(id, orden, titulo, texto, imagen_url, pictograma_id)",
      )
      .eq("activo", true)
      .eq("ambito", ambitoDeRol(rol))
      .order("creado_en", { ascending: false });

    if (error) {
      return { estado: "error", mensaje: error.message };
    }

    const filas = (data ?? []) as unknown as FilaTareaBd[];
    return {
      estado: "ok",
      datos: filas.map((f) => tareaBdABiblioteca(f, rol, usuarioId)),
    };
  } catch (err) {
    return {
      estado: "error",
      mensaje: err instanceof Error ? err.message : "No se pudo cargar la biblioteca de tareas.",
    };
  }
}

export interface GuardarTareaBibliotecaParams {
  rol: RolBibliotecaAdulto;
  usuarioId?: string | null;
  tarea: TareaBiblioteca31;
  pasos: PasoTarea[];
}

/**
 * Crea o actualiza una tarea en `public.tareas` y guarda sus pasos mediante la función
 * transaccional `guardar_pasos` (T-10.1).
 */
export async function guardarTareaEnBiblioteca({
  rol,
  usuarioId,
  tarea,
  pasos,
}: GuardarTareaBibliotecaParams): Promise<ResultadoBiblioteca<TareaBiblioteca31>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  try {
    const tituloLimpio = tarea.titulo.trim();
    if (!tituloLimpio) {
      return { estado: "error", mensaje: "La tarea debe tener un título." };
    }

    const pictogramaId = tarea.pictogramaId > 0 ? tarea.pictogramaId : 2443;
    const pictogramaUrl = urlPictogramaSegura(pictogramaId, tarea.pictogramaUrl);
    const ambito = ambitoDeRol(rol);

    let tareaId = esUuidValido(tarea.id) ? tarea.id : "";

    if (tareaId) {
      const { error: errorUpdate } = await supabase
        .from("tareas")
        .update({
          titulo: tituloLimpio,
          descripcion: tarea.descripcion.trim(),
          pictograma_id: pictogramaId,
          pictograma_url: pictogramaUrl,
          ambito,
        })
        .eq("id", tareaId);

      if (errorUpdate) {
        return { estado: "error", mensaje: errorUpdate.message };
      }
    } else {
      const insercion: Record<string, unknown> = {
        alumno_id: null,
        titulo: tituloLimpio,
        descripcion: tarea.descripcion.trim(),
        tipo: "personal",
        subtipo: "general",
        pictograma_id: pictogramaId,
        pictograma_url: pictogramaUrl,
        ambito,
        activo: true,
      };
      if (esUuidValido(usuarioId)) {
        insercion.creado_por = usuarioId;
      }

      const { data: creada, error: errorInsert } = await supabase
        .from("tareas")
        .insert(insercion)
        .select("id")
        .single();

      if (errorInsert || !creada?.id) {
        return {
          estado: "error",
          mensaje: errorInsert?.message ?? "No se pudo crear la tarea en la base de datos.",
        };
      }
      tareaId = String(creada.id);
    }

    const pasosPayload = pasos.map((p, idx) => {
      const tituloPaso = (p.titulo ?? p.texto ?? `Paso ${idx + 1}`).trim() || `Paso ${idx + 1}`;
      const textoPaso = (p.texto ?? tituloPaso).trim() || tituloPaso;
      const picUrl = urlPictogramaSegura(p.pictograma_id, p.pictograma_url);
      return {
        id: esUuidValido(p.id) ? p.id : null,
        titulo: tituloPaso.slice(0, 80),
        texto: textoPaso,
        pictograma_id:
          typeof p.pictograma_id === "number" && p.pictograma_id > 0 ? p.pictograma_id : null,
        pictograma_url: picUrl,
        pictograma_origen: p.pictograma_origen === "propio" ? "propio" : "arasaac",
      };
    });

    const { error: errorPasos } = await supabase.rpc("guardar_pasos", {
      p_tarea: tareaId,
      p_pasos: pasosPayload,
    });

    if (errorPasos) {
      return { estado: "error", mensaje: errorPasos.message };
    }

    const pasosEditor: PasoTareaEditor28[] = pasos.map((p, idx) => ({
      numero: idx + 1,
      titulo: (p.titulo ?? p.texto ?? `Paso ${idx + 1}`).trim(),
      pictogramaId: p.pictograma_id ?? pictogramaId,
      pictogramaUrl: urlPictogramaSegura(p.pictograma_id ?? pictogramaId, p.pictograma_url),
      formatosResumen: "Pictograma · Texto",
    }));

    const pasosCount = pasosEditor.length;
    return {
      estado: "ok",
      datos: {
        ...tarea,
        id: tareaId,
        owner: rol,
        mine: true,
        titulo: tituloLimpio,
        descripcion: tarea.descripcion.trim(),
        pictogramaId,
        pictogramaUrl,
        pasosCount,
        subtitulo: `Creada por mí · ${pasosCount} ${pasosCount === 1 ? "paso" : "pasos"}`,
        pasos: pasosEditor,
      },
    };
  } catch (err) {
    return {
      estado: "error",
      mensaje: err instanceof Error ? err.message : "Error inesperado al guardar la tarea.",
    };
  }
}

/**
 * Elimina una tarea de `public.tareas`. Si tiene historial o ejecuciones que impiden el
 * borrado físico (código FK `23503`), la desactiva con `activo = false` para retirarla de la biblioteca.
 */
export async function eliminarTareaDeBiblioteca(
  tareaId: string,
): Promise<ResultadoBiblioteca<null>> {
  if (!esUuidValido(tareaId)) return { estado: "ok", datos: null };
  if (!supabaseConfigurado) return { estado: "sin-supabase" };

  try {
    const { error } = await supabase.from("tareas").delete().eq("id", tareaId);
    if (!error) return { estado: "ok", datos: null };

    if (error.code === "23503") {
      const { error: errorSoft } = await supabase
        .from("tareas")
        .update({ activo: false })
        .eq("id", tareaId);
      if (!errorSoft) return { estado: "ok", datos: null };
      return { estado: "error", mensaje: errorSoft.message };
    }

    return { estado: "error", mensaje: error.message };
  } catch (err) {
    return {
      estado: "error",
      mensaje: err instanceof Error ? err.message : "No se pudo eliminar la tarea.",
    };
  }
}

export interface ProgramarAsignacionesParams {
  tareaId: string;
  alumnosIds: string[];
  diasSemana: string[];
  horaInicio: string;
  duracionMinutos: number;
}

/**
 * Inserta las asignaciones correspondientes en `public.asignaciones` para los alumnos
 * marcados y los días de la semana elegidos en la Pantalla 28c.
 */
export async function programarAsignacionesEnSupabase({
  tareaId,
  alumnosIds,
  diasSemana,
  horaInicio,
  duracionMinutos,
}: ProgramarAsignacionesParams): Promise<ResultadoBiblioteca<number>> {
  if (!supabaseConfigurado) return { estado: "sin-supabase" };
  if (!esUuidValido(tareaId)) {
    return {
      estado: "error",
      mensaje: "Guarda primero la tarea antes de asignarla en la base de datos.",
    };
  }

  const alumnosReales = alumnosIds.filter(esUuidValido);
  if (alumnosReales.length === 0) {
    return { estado: "error", mensaje: "No hay alumnos reales seleccionados para asignar." };
  }

  const fechas = fechasProximasParaDias(diasSemana);
  if (fechas.length === 0) {
    return { estado: "error", mensaje: "Selecciona al menos un día de la semana." };
  }

  const horaInicioSql = `${horaInicio.trim()}:00`;
  const horaFinSql = calcularHoraFinSql(horaInicio, duracionMinutos);

  try {
    // Actualizar duración y días orientativos en la definición de la tarea (si falla por permisos no bloquea).
    await supabase
      .from("tareas")
      .update({
        duracion_estimada_minutos: duracionMinutos,
        duracion_minutos: duracionMinutos,
        hora_inicio: horaInicioSql,
        hora_fin: horaFinSql,
      })
      .eq("id", tareaId);

    const { data: existentes } = await supabase
      .from("asignaciones")
      .select("estudiante_id, fecha, hora_inicio")
      .eq("tarea_id", tareaId)
      .in("estudiante_id", alumnosReales)
      .in("fecha", fechas);

    const clavesExistentes = new Set(
      (
        (existentes ?? []) as { estudiante_id: string; fecha: string; hora_inicio: string | null }[]
      ).map((e) => `${e.estudiante_id}|${e.fecha}|${(e.hora_inicio ?? "").slice(0, 5)}`),
    );

    const nuevasFilas: {
      estudiante_id: string;
      tarea_id: string;
      fecha: string;
      hora_inicio: string;
      hora_fin: string;
      orden: number;
      estado: string;
    }[] = [];

    for (const estudianteId of alumnosReales) {
      for (const fecha of fechas) {
        const clave = `${estudianteId}|${fecha}|${horaInicio.trim()}`;
        if (!clavesExistentes.has(clave)) {
          nuevasFilas.push({
            estudiante_id: estudianteId,
            tarea_id: tareaId,
            fecha,
            hora_inicio: horaInicioSql,
            hora_fin: horaFinSql,
            orden: 1,
            estado: "pendiente",
          });
        }
      }
    }

    if (nuevasFilas.length === 0) {
      return { estado: "ok", datos: 0 };
    }

    const { error } = await supabase.from("asignaciones").insert(nuevasFilas);
    if (error) {
      return { estado: "error", mensaje: error.message };
    }

    return { estado: "ok", datos: nuevasFilas.length };
  } catch (err) {
    return {
      estado: "error",
      mensaje: err instanceof Error ? err.message : "No se pudieron programar las asignaciones.",
    };
  }
}
