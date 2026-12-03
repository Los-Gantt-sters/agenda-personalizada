// Acceso a Supabase para la agenda del día del estudiante (T-06.2, HU-06).
// RF4.1: lee la secuencia del día con la función secuencia_dia (T-06.3, SCRUM-71).
// RF4.3: guarda la asignación como hecha.
// RF4.7: escucha los cambios del tutor con Supabase Realtime para actualizar sin recargar.
// T-08.1 (HU-08): RF6.1 «Empezar» pone la entrada en curso y RF6.4 «Terminar» la cierra, guardando
// las horas reales (RI6.1).
//
// Tablas del esquema (supabase/migrations): asignaciones (la entrada de agenda, RI4.1), tareas y
// pasos_tarea. Realtime se activa para ellas en 20261110100000_realtime_agenda.sql.
// HU-08: las horas reales de «Empezar» y «Terminar» (RI6.1) se guardan en ejecuciones (SCRUM-76).
import { supabase } from "../lib/supabaseClient";
import type { EntradaAgenda, RepositorioAgenda, Tarea } from "../componentes/agenda/tipos";
import { normalizarHora } from "../componentes/agenda/logica";
import type { Emocion } from "../componentes/ejecucion-tarea/emociones";
import { firmarMultimediaPasos } from "./pasosService";

/**
 * Fila de secuencia_dia. Desde 20261203190000_rendimiento_agenda_alumno.sql trae también si el Plan B
 * está activo y cuál es; con una base anterior no viene y se pide aparte.
 */
type FilaSecuencia = EntradaAgenda & {
  plan_b_activado?: boolean | null;
  plan_b_tarea_id?: string | null;
};

/** RF4.1: entradas del día del estudiante, ya en orden cronológico y sin las canceladas. */
export async function obtenerSecuenciaDia(
  estudianteId: string,
  fecha: string,
): Promise<EntradaAgenda[]> {
  const { data, error } = await supabase.rpc("secuencia_dia", {
    p_estudiante: estudianteId,
    p_fecha: fecha,
  });
  if (error) throw error;
  const entradas = await completarEntradas((data ?? []) as FilaSecuencia[]);
  // HU-10: la foto, el vídeo y el audio de los pasos están en un bucket privado; se ven con URL
  // firmada (pasosService). Se firma después del Plan B, para firmar los pasos que se van a ver.
  const pasos = await Promise.all(entradas.map((e) => firmarMultimediaPasos(e.tarea.pasos ?? [])));
  return entradas.map((e, i) => ({ ...e, tarea: { ...e.tarea, pasos: pasos[i] } }));
}

/**
 * Deja las filas de la base como entradas de la agenda: hora en HH:MM, pasos siempre en lista, horas
 * reales (RI6.1) y Plan B (HU-22). Lo que la base no trae se pide aparte, las dos cosas a la vez.
 */
async function completarEntradas(filas: FilaSecuencia[]): Promise<EntradaAgenda[]> {
  const [marcas, planesB] = await Promise.all([obtenerMarcasTiempo(filas), obtenerPlanesB(filas)]);
  return filas.map(({ plan_b_activado: _activado, plan_b_tarea_id: _planB, ...fila }) =>
    aplicarPlanB(planesB.get(fila.id), {
      ...fila,
      hora_inicio: normalizarHora(fila.hora_inicio),
      tarea: { ...fila.tarea, pasos: fila.tarea?.pasos ?? [] },
      // RI6.1: la hora real de inicio y de fin. Sin ella, al recargar después de «Empezar» se
      // perderían el reloj y «Empezaste a las...».
      inicio_real: fila.inicio_real ?? marcas.get(fila.id)?.inicio ?? null,
      fin_real: fila.fin_real ?? marcas.get(fila.id)?.fin ?? null,
    }),
  );
}

/**
 * Horas reales de inicio y fin (RI6.1) de las asignaciones del día. secuencia_dia las trae desde
 * 20261124230000_requiere_inicio_fin.sql: solo se leen de ejecuciones para las filas que no las
 * traen. Si no se pueden leer, la agenda se enseña igual, solo que sin esas horas.
 */
async function obtenerMarcasTiempo(
  filas: FilaSecuencia[],
): Promise<Map<string, { inicio: string | null; fin: string | null }>> {
  const marcas = new Map<string, { inicio: string | null; fin: string | null }>();
  const ids = filas.filter((f) => !("inicio_real" in f)).map((f) => f.id);
  if (ids.length === 0) return marcas;
  try {
    const { data, error } = await supabase
      .from("ejecuciones")
      .select("asignacion_id, inicio, fin")
      .in("asignacion_id", ids);
    if (error) return marcas;
    for (const m of (data ?? []) as {
      asignacion_id: string;
      inicio: string | null;
      fin: string | null;
    }[])
      marcas.set(m.asignacion_id, { inicio: m.inicio, fin: m.fin });
  } catch {
    // Sin las horas reales la agenda sigue funcionando.
  }
  return marcas;
}

/**
 * HU-22 (08c): tarea Plan B de las entradas que lo tienen activo. El vínculo es el de la asignación
 * y, si no tiene, el de la tarea. Si algo falla, la agenda sigue enseñando las tareas de siempre.
 */
async function obtenerPlanesB(filas: FilaSecuencia[]): Promise<Map<string, Tarea>> {
  const planes = new Map<string, Tarea>();
  if (filas.length === 0) return planes;
  try {
    // Desde 20261203190000 secuencia_dia ya dice qué entradas tienen el Plan B activo y cuál es: sin
    // ninguno activo (lo normal) no hace falta ninguna consulta más.
    const planDe = filas.every((f) => "plan_b_activado" in f)
      ? new Map(
          filas
            .filter((f) => f.plan_b_activado && f.plan_b_tarea_id)
            .map((f) => [f.id, f.plan_b_tarea_id as string] as const),
        )
      : await planesBActivos(filas);
    const idsPlan = [...new Set(planDe.values())];
    if (idsPlan.length === 0) return planes;

    const [{ data: tareas }, { data: pasos }] = await Promise.all([
      supabase.from("tareas").select("id, titulo, pictograma_url, descripcion").in("id", idsPlan),
      supabase
        .from("pasos_tarea")
        .select("tarea_id, orden, texto, imagen_url")
        .in("tarea_id", idsPlan)
        .order("orden"),
    ]);
    const filasPasos = (pasos ?? []) as {
      tarea_id: string;
      orden: number;
      texto: string;
      imagen_url: string | null;
    }[];
    for (const [idEntrada, idPlan] of planDe) {
      const tarea = ((tareas ?? []) as Tarea[]).find((t) => t.id === idPlan);
      if (!tarea) continue;
      planes.set(idEntrada, {
        ...tarea,
        pasos: filasPasos
          .filter((p) => p.tarea_id === idPlan)
          .map((p) => ({ orden: p.orden, texto: p.texto, pictograma_url: p.imagen_url })),
      });
    }
  } catch {
    // Sin el Plan B la agenda sigue funcionando.
  }
  return planes;
}

/**
 * Con una base anterior a 20261203190000 (secuencia_dia sin columnas de Plan B): qué entradas tienen
 * el Plan B activo y con qué tarea, preguntando a asignaciones y, si hace falta, a tareas.
 */
async function planesBActivos(filas: FilaSecuencia[]): Promise<Map<string, string>> {
  const planDe = new Map<string, string>();
  const { data } = await supabase
    .from("asignaciones")
    .select("id, tarea_id, plan_b_activado, plan_b_tarea_id")
    .in(
      "id",
      filas.map((f) => f.id),
    );
  const activas = (
    (data ?? []) as {
      id: string;
      tarea_id: string;
      plan_b_activado: boolean | null;
      plan_b_tarea_id: string | null;
    }[]
  ).filter((a) => a.plan_b_activado);
  if (activas.length === 0) return planDe;

  const sinVinculo = activas.filter((a) => !a.plan_b_tarea_id).map((a) => a.tarea_id);
  const porDefecto = new Map<string, string>();
  if (sinVinculo.length > 0) {
    const { data: tareas } = await supabase
      .from("tareas")
      .select("id, plan_b_tarea_id")
      .in("id", sinVinculo);
    for (const t of (tareas ?? []) as { id: string; plan_b_tarea_id: string | null }[]) {
      if (t.plan_b_tarea_id) porDefecto.set(t.id, t.plan_b_tarea_id);
    }
  }
  for (const a of activas) {
    const plan = a.plan_b_tarea_id ?? porDefecto.get(a.tarea_id);
    if (plan) planDe.set(a.id, plan);
  }
  return planDe;
}

/** Cambia la tarea de la entrada por su Plan B y recuerda la que tocaba. */
function aplicarPlanB(planB: Tarea | undefined, entrada: EntradaAgenda): EntradaAgenda {
  if (!planB) return entrada;
  const { titulo, pictograma_url } = entrada.tarea;
  return { ...entrada, tarea: planB, plan_b: { original: { titulo, pictograma_url } } };
}

/**
 * RF6.1: pone la asignación en curso, solo si seguía pendiente, y guarda la hora real de inicio
 * en ejecuciones (RI6.1, SCRUM-76).
 */
export async function marcarTareaEnCurso(idEntrada: string, inicio: string): Promise<void> {
  const { data, error } = await supabase
    .from("asignaciones")
    .update({ estado: "en_curso" })
    .eq("id", idEntrada)
    .eq("estado", "pendiente")
    .select("estudiante_id");
  if (error) throw error;
  const fila = (data as { estudiante_id: string }[] | null)?.[0];
  if (!fila) return; // ya no estaba pendiente (el tutor la cambió o se pulsó dos veces)
  const { error: errorEjecucion } = await supabase
    .from("ejecuciones")
    .upsert(
      { asignacion_id: idEntrada, estudiante_id: fila.estudiante_id, inicio },
      { onConflict: "asignacion_id" },
    );
  if (errorEjecucion) throw errorEjecucion;
}

/**
 * RF4.3 y RF6.4: marca la asignación como hecha («hecho» en el esquema), salvo que el tutor la
 * haya bloqueado o cancelado justo antes, y guarda la hora real de fin en ejecuciones (RI6.1).
 */
export async function marcarTareaHecha(
  idEntrada: string,
  fin: string = new Date().toISOString(),
): Promise<void> {
  const { data, error } = await supabase
    .from("asignaciones")
    .update({ estado: "hecho" })
    .eq("id", idEntrada)
    .in("estado", ["pendiente", "en_curso"])
    .select("id");
  if (error) throw error;
  if (!(data as unknown[] | null)?.length) return;
  // Solo hay ejecución si la tarea se empezó con «Empezar»; si no, este update no cambia nada.
  const { error: errorEjecucion } = await supabase
    .from("ejecuciones")
    .update({ fin })
    .eq("asignacion_id", idEntrada);
  if (errorEjecucion) throw errorEjecucion;
}

/**
 * «Atrás» tras «Empezar» (mejora de la profesora, noviembre de 2026): la asignación en curso vuelve
 * a pendiente y se borra su ejecución, porque la hora de inicio es obligatoria en ejecuciones.
 */
export async function desmarcarTareaEnCurso(idEntrada: string): Promise<void> {
  const { data, error } = await supabase
    .from("asignaciones")
    .update({ estado: "pendiente" })
    .eq("id", idEntrada)
    .eq("estado", "en_curso")
    .select("id");
  if (error) throw error;
  if (!(data as unknown[] | null)?.length) return; // ya no estaba en curso
  const { error: errorEjecucion } = await supabase
    .from("ejecuciones")
    .delete()
    .eq("asignacion_id", idEntrada);
  if (errorEjecucion) throw errorEjecucion;
}

/**
 * «Atrás» tras «Terminar» (mejora de la profesora, noviembre de 2026): la asignación hecha vuelve a
 * en curso (si se había empezado) o a pendiente, y se borra la hora de fin.
 */
export async function desmarcarTareaHecha(
  idEntrada: string,
  volverA: "pendiente" | "en_curso",
): Promise<void> {
  const { data, error } = await supabase
    .from("asignaciones")
    .update({ estado: volverA })
    .eq("id", idEntrada)
    .eq("estado", "hecho")
    .select("id");
  if (error) throw error;
  if (!(data as unknown[] | null)?.length) return; // ya no estaba hecha
  const { error: errorEjecucion } = await supabase
    .from("ejecuciones")
    .update({ fin: null })
    .eq("asignacion_id", idEntrada);
  if (errorEjecucion) throw errorEjecucion;
}

/**
 * HU-21 (09): guarda en ejecuciones cómo se ha sentido el alumno al terminar la tarea. Si la tarea
 * no pedía «Empezar» (RF6.8) todavía no hay ejecución: se crea con la hora actual como inicio y fin,
 * porque el inicio es obligatorio.
 */
export async function guardarEmocion(idEntrada: string, emocion: Emocion): Promise<void> {
  const { data, error } = await supabase
    .from("ejecuciones")
    .update({ valoracion_emocional: emocion })
    .eq("asignacion_id", idEntrada)
    .select("id");
  if (error) throw error;
  if ((data as unknown[] | null)?.length) return;

  const { data: asignaciones, error: errorAsignacion } = await supabase
    .from("asignaciones")
    .select("estudiante_id")
    .eq("id", idEntrada);
  if (errorAsignacion) throw errorAsignacion;
  const fila = (asignaciones as { estudiante_id: string }[] | null)?.[0];
  if (!fila) return; // el tutor ha borrado la asignación
  const ahora = new Date().toISOString();
  const { error: errorEjecucion } = await supabase.from("ejecuciones").upsert(
    {
      asignacion_id: idEntrada,
      estudiante_id: fila.estudiante_id,
      inicio: ahora,
      fin: ahora,
      valoracion_emocional: emocion,
    },
    { onConflict: "asignacion_id" },
  );
  if (errorEjecucion) throw errorEjecucion;
}

/** RF4.7: suscripción Realtime a la agenda del estudiante. Devuelve la función para darse de baja. */
export function suscribirseAgenda(
  estudianteId: string,
  fecha: string,
  alCambiar: () => void,
  idsVisibles: () => ReadonlySet<string>,
): () => void {
  const filtro = `estudiante_id=eq.${estudianteId}`;
  const enPantalla = (clave: string | undefined) => !!clave && idsVisibles().has(clave);
  const canal = supabase
    .channel(`agenda:${estudianteId}:${fecha}`)
    // Altas y cambios de asignaciones de este estudiante (crear, modificar, bloquear, cancelar).
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "asignaciones", filter: filtro },
      alCambiar,
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "asignaciones", filter: filtro },
      alCambiar,
    )
    // Realtime no deja filtrar los DELETE: se comprueba si la fila borrada estaba en pantalla.
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "asignaciones" }, (p) => {
      if (enPantalla((p.old as { id?: string } | null)?.id)) alCambiar();
    })
    // El tutor cambia el título, el pictograma o desactiva una tarea que está en la agenda.
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tareas" }, (p) => {
      const id = (p.new as { id?: string } | null)?.id;
      if (enPantalla(id && `tarea:${id}`)) alCambiar();
    })
    // El tutor cambia los pasos de una tarea que está en la agenda.
    .on("postgres_changes", { event: "*", schema: "public", table: "pasos_tarea" }, (p) => {
      const fila = (p.new ?? p.old) as { tarea_id?: string } | null;
      if (enPantalla(fila?.tarea_id && `tarea:${fila.tarea_id}`)) alCambiar();
    })
    .subscribe((estado) => {
      // Al (re)conectar se recarga, por si hubo cambios mientras la tableta estaba sin conexión.
      if (estado === "SUBSCRIBED") alCambiar();
    });

  return () => {
    supabase.removeChannel(canal);
  };
}

/** Repositorio de la agenda contra Supabase, para pasárselo a la pantalla. */
export const repositorioAgendaSupabase: RepositorioAgenda = {
  obtenerSecuenciaDia,
  marcarEnCurso: marcarTareaEnCurso,
  marcarHecha: marcarTareaHecha,
  desmarcarEnCurso: desmarcarTareaEnCurso,
  desmarcarHecha: desmarcarTareaHecha,
  guardarEmocion,
  suscribir: suscribirseAgenda,
};
