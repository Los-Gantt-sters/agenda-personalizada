// Lógica de la agenda del día (T-06.1, HU-06): ordena las tareas (RF4.1) y las reparte en
// «Hecho», «Ahora» y «Después» (RF4.2). T-06.2 añade el avance al confirmar (RF4.3).
// T-08.1 (HU-08) añade «Empezar» (RF6.1) y guarda las horas reales de inicio y fin (RI6.1).
// Sin React ni Supabase, para poder probarla aparte.
import type { BloquesAgenda, EntradaAgenda, LugarTarea } from "./tipos";

/** Normaliza "09:00:00" o "9:00" a "09:00". Una tarea sin hora fija se queda con "". */
export function normalizarHora(hora: string | null | undefined): string {
  if (!hora) return "";
  const [h = "0", m = "0"] = hora.split(":");
  return `${h.padStart(2, "0")}:${m.padStart(2, "0")}`;
}

/** Las tareas sin hora fija van al final del día (como en secuencia_dia, SCRUM-71). */
const SIN_HORA = 24 * 60;

function aMinutos(hora: string): number {
  if (!hora) return SIN_HORA;
  const [h, m] = normalizarHora(hora).split(":").map(Number);
  return h * 60 + m;
}

function deMinutos(total: number): string {
  const t = ((total % 1440) + 1440) % 1440;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** "9:00 a 9:45", para mostrar en la tarjeta. */
export function franjaHoraria(entrada: EntradaAgenda): string {
  if (!entrada.hora_inicio) return "Sin hora fija";
  const inicio = aMinutos(entrada.hora_inicio);
  return `${deMinutos(inicio)} a ${deMinutos(inicio + entrada.duracion_prevista_min)}`;
}

export function horaCorta(entrada: EntradaAgenda): string {
  if (!entrada.hora_inicio) return "Sin hora";
  return deMinutos(aMinutos(entrada.hora_inicio));
}

/** Pantallas 39 y 40: cómo se escribe cada lugar en las tarjetas («9:00 · Clase»). */
export const ETIQUETA_LUGAR: Record<LugarTarea, string> = {
  clase: "Clase",
  centro: "Tarea centro",
  casa: "Casa",
};

/**
 * Lugar de una tarea según sus columnas en `tareas`: las de casa (ámbito «hogar») son de casa; los
 * encargos del centro (reprografía, comedor, reparto del menú, visita) son «Tarea centro»; el
 * resto, de clase.
 */
export function lugarDeTarea(fila: {
  tipo?: string | null;
  subtipo?: string | null;
  ambito?: string | null;
}): LugarTarea {
  if (fila.ambito === "hogar") return "casa";
  if (fila.tipo === "encargo" || (fila.subtipo && fila.subtipo !== "general")) return "centro";
  return "clase";
}

/** Inicio y fin del horario lectivo (SCRUM-144): de 8:00 a 15:00 pone las tareas el tutor. */
const INICIO_TRAMO_TUTOR = 8 * 60;
const FIN_TRAMO_TUTOR = 15 * 60;

/**
 * Quién gestiona una tarea de la agenda, con la misma regla que la base de datos (SCRUM-144): de
 * 8:00 a 15:00 el tutor y de 15:00 a 8:00 la familia. Sin hora, manda el lugar: casa es de la
 * familia y lo demás, del tutor.
 */
export function quienGestiona(entrada: EntradaAgenda): "tutor" | "familia" {
  if (!entrada.hora_inicio) return entrada.tarea.lugar === "casa" ? "familia" : "tutor";
  const inicio = aMinutos(entrada.hora_inicio);
  return inicio >= INICIO_TRAMO_TUTOR && inicio < FIN_TRAMO_TUTOR ? "tutor" : "familia";
}

/**
 * RF4.1: secuencia cronológica ordenada. Primero por hora de inicio; si dos
 * tareas empiezan a la vez, decide el campo `orden` que pone el tutor.
 * Las tareas canceladas no se muestran.
 */
export function ordenarSecuencia(entradas: readonly EntradaAgenda[]): EntradaAgenda[] {
  return entradas
    .filter((e) => e.estado !== "cancelada")
    .slice()
    .sort(
      (a, b) =>
        aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio) ||
        a.orden - b.orden ||
        a.id.localeCompare(b.id),
    );
}

/** T-08.6: tarea que se quedó a medias. Sale en «Hecho» en ámbar y se retoma desde la pantalla 10b. */
export function esPendienteRetomar(entrada: EntradaAgenda): boolean {
  return entrada.estado === "pendiente" && Boolean(entrada.pendiente_motivo);
}

/**
 * Índice de la tarea de «Ahora»: la que está en curso o, si no hay, la
 * primera pendiente. Las bloqueadas por el tutor y las que hay que retomar se saltan.
 */
export function indiceAhora(secuencia: readonly EntradaAgenda[]): number {
  const enCurso = secuencia.findIndex((e) => e.estado === "en_curso");
  if (enCurso >= 0) return enCurso;
  return secuencia.findIndex((e) => e.estado === "pendiente" && !esPendienteRetomar(e));
}

export interface OpcionesBloques {
  /** Cuántas tareas hechas enseñar como máximo (las más recientes). */
  maxHecho?: number;
  /** Cuántas tareas siguientes enseñar como máximo. */
  maxDespues?: number;
}

/** RF4.2: reparte la secuencia del día en «Hecho», «Ahora» y «Después». */
export function dividirEnBloques(
  entradas: readonly EntradaAgenda[],
  { maxHecho = 2, maxDespues = 2 }: OpcionesBloques = {},
): BloquesAgenda {
  const secuencia = ordenarSecuencia(entradas);
  const i = indiceAhora(secuencia);
  const hechas = secuencia.filter((e) => e.estado === "hecha");
  const porRetomar = secuencia.filter(esPendienteRetomar);
  // Las que hay que retomar van las últimas: así nunca se esconden detrás de «y 2 antes».
  // Ojo: `slice(-0)` es `slice(0)` y devolvería todas; con 0 no se enseña ninguna (SCRUM-303).
  const hecho = maxHecho > 0 ? [...hechas, ...porRetomar].slice(-maxHecho) : [];

  if (i < 0) {
    return {
      hecho,
      ahora: null,
      despues: [],
      // Si solo quedan bloqueadas, el día tampoco tiene nada que hacer ahora.
      diaTerminado: porRetomar.length === 0,
    };
  }

  // Al retomar una tarea, las pendientes de antes de ella también siguen en «Después».
  const despues = secuencia
    .filter(
      (e, j) =>
        j !== i &&
        e.estado !== "hecha" &&
        !esPendienteRetomar(e) &&
        (j > i || e.estado === "pendiente"),
    )
    .slice(0, maxDespues);

  return {
    hecho,
    ahora: secuencia[i],
    despues,
    diaTerminado: false,
  };
}

/**
 * RF4.3: al confirmar el fin de la tarea actual, pasa a «Hecho». La siguiente
 * queda automáticamente en «Ahora» porque es la primera pendiente.
 * Si el id no es la tarea de «Ahora» (doble pulsación, dato viejo), no cambia nada.
 */
export function confirmarFin(
  entradas: readonly EntradaAgenda[],
  idEntrada: string,
  fin: string = new Date().toISOString(),
): EntradaAgenda[] {
  const actual = entradaAhora(entradas);
  if (!actual || actual.id !== idEntrada) return entradas.slice();
  return entradas.map((e) => (e.id === idEntrada ? { ...e, estado: "hecha", fin_real: fin } : e));
}

function entradaAhora(entradas: readonly EntradaAgenda[]): EntradaAgenda | undefined {
  const secuencia = ordenarSecuencia(entradas);
  return secuencia[indiceAhora(secuencia)];
}

/**
 * La tarea de «Ahora» pide pulsar «Empezar» mientras no se ha empezado. Con la pantalla de la tarea
 * de la profesora (al empezar solo se ve la tarea), todas empiezan así por defecto. RF6.8: solo si
 * el tutor lo quita a propósito (requiere_inicio_fin = false) se enseña directamente «Terminar».
 * La base de datos todavía no tiene esa columna, así que con Supabase todas piden «Empezar».
 */
export function necesitaEmpezar(entrada: EntradaAgenda): boolean {
  return entrada.requiere_inicio_fin !== false && entrada.estado === "pendiente";
}

/**
 * RF6.1: pone en curso la tarea de «Ahora» y guarda la hora de inicio (RI6.1).
 * Solo vale para la tarea de «Ahora» y si está pendiente; si no, no cambia nada.
 */
export function empezarTarea(
  entradas: readonly EntradaAgenda[],
  idEntrada: string,
  inicio: string = new Date().toISOString(),
): EntradaAgenda[] {
  const actual = entradaAhora(entradas);
  if (!actual || actual.id !== idEntrada || actual.estado !== "pendiente") return entradas.slice();
  return entradas.map((e) =>
    e.id === idEntrada ? { ...e, estado: "en_curso", inicio_real: inicio } : e,
  );
}

/**
 * T-08.6: «Retomar tarea» (pantalla 10b). La pone en curso con una hora de inicio nueva. Conserva el
 * motivo para que, si se deshace, vuelva a salir en ámbar. No hace nada si ya hay otra en curso.
 */
export function retomarTarea(
  entradas: readonly EntradaAgenda[],
  idEntrada: string,
  inicio: string = new Date().toISOString(),
): EntradaAgenda[] {
  const actual = entradas.find((e) => e.id === idEntrada);
  if (!actual || !esPendienteRetomar(actual)) return entradas.slice();
  if (entradas.some((e) => e.estado === "en_curso")) return entradas.slice();
  return entradas.map((e) =>
    e.id === idEntrada ? { ...e, estado: "en_curso", inicio_real: inicio, fin_real: null } : e,
  );
}

/**
 * Mejora de la profesora (noviembre de 2026): «Atrás» deshace «Empezar» por si el alumno se ha
 * equivocado. La tarea en curso vuelve a pendiente y se olvida la hora de inicio.
 * Si la tarea no está en curso, no cambia nada.
 */
export function deshacerEmpezar(
  entradas: readonly EntradaAgenda[],
  idEntrada: string,
): EntradaAgenda[] {
  const actual = entradas.find((e) => e.id === idEntrada);
  if (!actual || actual.estado !== "en_curso") return entradas.slice();
  return entradas.map((e) =>
    e.id === idEntrada ? { ...e, estado: "pendiente", inicio_real: null } : e,
  );
}

/** A qué estado vuelve una tarea hecha al deshacer «Terminar»: en curso si se había empezado. */
export function estadoAlDeshacerFin(entrada: EntradaAgenda): "en_curso" | "pendiente" {
  return entrada.inicio_real ? "en_curso" : "pendiente";
}

/**
 * Mejora de la profesora (noviembre de 2026): «Atrás» en la felicitación deshace «Terminar».
 * La tarea vuelve a «Ahora» (en curso si se había empezado, si no pendiente) y se olvida la hora
 * de fin. No cambia nada si la tarea no está hecha o si ya hay otra en curso.
 */
export function deshacerFin(
  entradas: readonly EntradaAgenda[],
  idEntrada: string,
): EntradaAgenda[] {
  const actual = entradas.find((e) => e.id === idEntrada);
  if (!actual || actual.estado !== "hecha") return entradas.slice();
  if (entradas.some((e) => e.id !== idEntrada && e.estado === "en_curso")) return entradas.slice();
  const estado = estadoAlDeshacerFin(actual);
  return entradas.map((e) => (e.id === idEntrada ? { ...e, estado, fin_real: null } : e));
}
