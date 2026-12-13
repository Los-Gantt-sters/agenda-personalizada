/**
 * Servicio de lógica y validación para la Biblioteca unificada (31),
 * Editor F11 (28/28p/28ok), Asignación con alumnos marcados por defecto (28b)
 * y Horario único restringido por rol (28c: Tutor 08:00-15:00 vs Familia 15:00-08:00)
 * (SCRUM-89 / SCRUM-91 / SCRUM-92 · HU-07).
 */

import type {
  RolBibliotecaAdulto,
  TareaBiblioteca31,
} from "../componentes/tareas-personales/datosTareasPersonales";

export type DestinoRetorno28ok = "31" | "39" | "40";
/** Duración de la tarea en minutos: de `DURACION_MIN_28C` a `DURACION_MAX_28C`, de `PASO_MINUTOS_28C` en `PASO_MINUTOS_28C`. */
export type DuracionTarea28c = number;

/** Paso (en minutos) de los selectores de minutos de inicio y de duración. */
export const PASO_MINUTOS_28C = 5;
export const DURACION_MIN_28C = 5;
export const DURACION_MAX_28C = 120;

export interface ProgramacionHorario28c {
  rol: RolBibliotecaAdulto;
  tareaId: string;
  claseId: string;
  todasLasClases: boolean;
  alumnosIds: string[];
  diasSemana: string[];
  horaInicio: string;
  duracionMinutos: DuracionTarea28c;
}

export interface ResultadoValidacionHorario28c {
  valido: boolean;
  error?: string;
}

/**
 * Convierte una cadena `"HH:MM"` en minutos desde medianoche (`0..1439`).
 * @param hora Cadena en formato `"HH:MM"`
 * @returns Minutos desde las 00:00 o `NaN` si el formato no es válido
 */
export function convertirHoraAMinutos(hora: string): number {
  const partes = /^(\d{2}):(\d{2})$/.exec(hora.trim());
  if (!partes) return Number.NaN;
  const hh = Number(partes[1]);
  const mm = Number(partes[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return Number.NaN;
  return hh * 60 + mm;
}

/**
 * Comprueba si una hora de inicio pertenece a la franja permitida del rol activo:
 * - Tutor / Profesor: solo horario lectivo de mañana (`08:00` a `15:00`, inicio en `[08:00, 15:00)`).
 * - Familia: resto del día (`15:00` a `08:00`, inicio `>= 15:00` o `< 08:00`).
 * @param rol Rol activo (`"tutor"` o `"familia"`)
 * @param horaInicio Hora en formato `"HH:MM"`
 * @returns `true` si la hora está permitida para el rol
 */
export function esHoraPermitidaParaRol28c(rol: RolBibliotecaAdulto, horaInicio: string): boolean {
  const minutos = convertirHoraAMinutos(horaInicio);
  if (Number.isNaN(minutos)) return false;

  const OCHO_MANANA = 8 * 60; // 480
  const TRES_TARDE = 15 * 60; // 900

  if (rol === "tutor") {
    return minutos >= OCHO_MANANA && minutos < TRES_TARDE;
  }
  return minutos >= TRES_TARDE || minutos < OCHO_MANANA;
}

/**
 * Comprueba que tanto el inicio como el fin (`horaInicio + duracionMinutos`) queden dentro
 * de la franja del rol activo (Tutor 08:00–15:00; Familia 15:00–08:00), igual que `tramo_horario`
 * en PostgreSQL.
 */
export function esTramoPermitidoParaRol28c(
  rol: RolBibliotecaAdulto,
  horaInicio: string,
  duracionMinutos: number,
): boolean {
  const inicio = convertirHoraAMinutos(horaInicio);
  if (Number.isNaN(inicio) || !Number.isFinite(duracionMinutos) || duracionMinutos <= 0) {
    return false;
  }

  const OCHO_MANANA = 8 * 60; // 480
  const TRES_TARDE = 15 * 60; // 900
  const DIA = 24 * 60; // 1440
  const fin = inicio + duracionMinutos;

  if (rol === "tutor") {
    return inicio >= OCHO_MANANA && fin <= TRES_TARDE;
  }
  if (inicio >= TRES_TARDE) {
    return fin <= DIA + OCHO_MANANA;
  }
  return inicio < OCHO_MANANA && fin <= OCHO_MANANA;
}

/**
 * Horas (0-23) que puede elegir cada rol, en el orden en que las recorre el selector «−/+»:
 * - Tutor: de 8 a 14.
 * - Familia: de 15 a 23 y, pasada la medianoche, de 0 a 7.
 * @param rol Rol activo (`"tutor"` o `"familia"`)
 * @returns Lista ordenada de horas permitidas
 */
export function horasPermitidasRol28c(rol: RolBibliotecaAdulto): number[] {
  if (rol === "tutor") return [8, 9, 10, 11, 12, 13, 14];
  return [15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7];
}

/**
 * Formatea horas y minutos como `"HH:MM"`.
 * @param horas Hora (0-23)
 * @param minutos Minutos (0-59)
 * @returns Cadena `"HH:MM"` con ceros a la izquierda
 */
export function formatearHora28c(horas: number, minutos: number): string {
  return `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}`;
}

/**
 * Sube o baja la hora (sin tocar los minutos) dentro de la franja del rol. En los extremos
 * de la franja se queda donde está (no da la vuelta) para que el adulto no se pierda.
 * @param rol Rol activo
 * @param hora Hora actual `"HH:MM"`
 * @param sentido `1` para subir, `-1` para bajar
 * @returns Nueva hora `"HH:MM"`
 */
export function moverHoraInicio28c(
  rol: RolBibliotecaAdulto,
  hora: string,
  sentido: 1 | -1,
): string {
  const [hh, mm] = hora.split(":").map(Number);
  const horas = horasPermitidasRol28c(rol);
  const indice = horas.indexOf(hh);
  if (indice === -1) return formatearHora28c(horas[0], 0);
  const nuevoIndice = Math.min(horas.length - 1, Math.max(0, indice + sentido));
  return formatearHora28c(horas[nuevoIndice], mm);
}

/**
 * Sube o baja los minutos de `PASO_MINUTOS_28C` en `PASO_MINUTOS_28C`, sin tocar la hora.
 * Los minutos dan la vuelta (55 → 00 y 00 → 55), como en un reloj.
 * @param hora Hora actual `"HH:MM"`
 * @param sentido `1` para subir, `-1` para bajar
 * @returns Nueva hora `"HH:MM"`
 */
export function moverMinutosInicio28c(hora: string, sentido: 1 | -1): string {
  const [hh, mm] = hora.split(":").map(Number);
  const redondeados = Math.round(mm / PASO_MINUTOS_28C) * PASO_MINUTOS_28C;
  const nuevos = (((redondeados + sentido * PASO_MINUTOS_28C) % 60) + 60) % 60;
  return formatearHora28c(hh, nuevos);
}

/**
 * Indica si la hora ya está en el extremo de la franja del rol (para desactivar «−» o «+»).
 * @param rol Rol activo
 * @param hora Hora actual `"HH:MM"`
 * @param sentido `1` para el extremo superior, `-1` para el inferior
 * @returns `true` si no se puede mover más en ese sentido
 */
export function esLimiteHora28c(rol: RolBibliotecaAdulto, hora: string, sentido: 1 | -1): boolean {
  const horas = horasPermitidasRol28c(rol);
  const hh = Number(hora.split(":")[0]);
  return hh === (sentido === 1 ? horas[horas.length - 1] : horas[0]);
}

/**
 * Sube o baja la duración de `PASO_MINUTOS_28C` en `PASO_MINUTOS_28C`, entre
 * `DURACION_MIN_28C` y `DURACION_MAX_28C`.
 * @param duracion Duración actual en minutos
 * @param sentido `1` para subir, `-1` para bajar
 * @returns Nueva duración en minutos
 */
export function moverDuracion28c(duracion: number, sentido: 1 | -1): DuracionTarea28c {
  const siguiente = duracion + sentido * PASO_MINUTOS_28C;
  return Math.min(DURACION_MAX_28C, Math.max(DURACION_MIN_28C, siguiente));
}

/**
 * Comprueba que una duración es válida: entera, múltiplo de `PASO_MINUTOS_28C`
 * y entre `DURACION_MIN_28C` y `DURACION_MAX_28C`.
 * @param duracion Duración en minutos
 * @returns `true` si es válida
 */
export function esDuracionValida28c(duracion: number): boolean {
  return (
    Number.isInteger(duracion) &&
    duracion % PASO_MINUTOS_28C === 0 &&
    duracion >= DURACION_MIN_28C &&
    duracion <= DURACION_MAX_28C
  );
}

/**
 * Valida una programación de horario en la Pantalla 28c según el perfil activo.
 * @param datos Configuración de días, hora de inicio y duración
 * @returns Resultado de validación con mensaje claro si hay error
 */
export function validarProgramacionHorario28c(
  datos: Pick<
    ProgramacionHorario28c,
    "rol" | "diasSemana" | "horaInicio" | "duracionMinutos" | "alumnosIds"
  >,
): ResultadoValidacionHorario28c {
  if (!datos.alumnosIds || datos.alumnosIds.length === 0) {
    return {
      valido: false,
      error: "Debes mantener al menos un alumno marcado para asignar la tarea.",
    };
  }

  if (!datos.diasSemana || datos.diasSemana.length === 0) {
    return {
      valido: false,
      error: "Selecciona al menos un día de la semana para realizar la tarea.",
    };
  }

  if (!esHoraPermitidaParaRol28c(datos.rol, datos.horaInicio)) {
    return {
      valido: false,
      error:
        datos.rol === "tutor"
          ? "El perfil Tutor solo puede programar tareas entre las 08:00 y las 15:00."
          : "El perfil Familia solo puede programar tareas entre las 15:00 y las 08:00.",
    };
  }

  if (convertirHoraAMinutos(datos.horaInicio) % PASO_MINUTOS_28C !== 0) {
    return {
      valido: false,
      error: `Los minutos de la hora de inicio deben ir de ${PASO_MINUTOS_28C} en ${PASO_MINUTOS_28C}.`,
    };
  }

  if (!esDuracionValida28c(datos.duracionMinutos)) {
    return {
      valido: false,
      error: `La duración debe estar entre ${DURACION_MIN_28C} y ${DURACION_MAX_28C} minutos, de ${PASO_MINUTOS_28C} en ${PASO_MINUTOS_28C}.`,
    };
  }

  if (!esTramoPermitidoParaRol28c(datos.rol, datos.horaInicio, datos.duracionMinutos)) {
    return {
      valido: false,
      error:
        datos.rol === "tutor"
          ? "El perfil Tutor solo puede programar tareas entre las 08:00 y las 15:00."
          : "El perfil Familia solo puede programar tareas entre las 15:00 y las 08:00.",
    };
  }

  return { valido: true };
}

/**
 * Resuelve la pantalla de destino tras pulsar «Aceptar» en la Pantalla 28ok:
 * - Si se editó para un alumno concreto desde su agenda (41/42b), vuelve a `39` (Tutor) o `40` (Familia).
 * - Si se creó o editó desde la Biblioteca de tareas, vuelve a `31`.
 * @param rol Rol activo (`"tutor"` o `"familia"`)
 * @param alumnoEditado Nombre del alumno si fue edición individual, o `null` si fue en biblioteca
 * @returns Pantalla destino (`"31"`, `"39"` o `"40"`)
 */
export function resolverDestinoConfirmacion28ok(
  rol: RolBibliotecaAdulto,
  alumnoEditado?: string | null,
): DestinoRetorno28ok {
  if (alumnoEditado && alumnoEditado.trim().length > 0) {
    return rol === "familia" ? "40" : "39";
  }
  return "31";
}

/**
 * Aplica una edición de tarea garantizando que:
 * - Si `alumnoEditado` está definido, NO modifica la tarea base de la Biblioteca general,
 *   sino que devuelve una copia personalizada únicamente para ese alumno.
 * - Si `alumnoEditado` es `null`, actualiza o inserta la tarea en la Biblioteca del rol activo (`mine: true`).
 * @param catalogo Catálogo actual de tareas
 * @param rol Rol activo (`"tutor"` o `"familia"`)
 * @param cambios Datos generales editados en la Pantalla 28
 * @param tareaIdEditar ID de la tarea editada (o `null` si es nueva)
 * @param alumnoEditado Nombre del alumno concreto si es edición individual
 * @returns Nuevo catálogo de biblioteca y registro de personalización por alumno
 */
export function aplicarGuardadoTarea28(
  catalogo: TareaBiblioteca31[],
  rol: RolBibliotecaAdulto,
  cambios: {
    titulo: string;
    descripcion: string;
    pictogramaId: number;
    pictogramaUrl: string;
    pasosCount: number;
  },
  tareaIdEditar: string | null = null,
  alumnoEditado: string | null = null,
): {
  catalogoActualizado: TareaBiblioteca31[];
  overrideAlumno: { alumno: string; tarea: TareaBiblioteca31 } | null;
} {
  if (alumnoEditado && alumnoEditado.trim().length > 0) {
    const base =
      catalogo.find((t) => t.id === tareaIdEditar) ??
      catalogo.find((t) => t.owner === rol) ??
      catalogo[0];

    const tareaPersonalizada: TareaBiblioteca31 = {
      ...base,
      id: `${base.id}-alumno-${alumnoEditado.toLowerCase().replace(/\s+/g, "-")}`,
      owner: rol,
      titulo: cambios.titulo,
      descripcion: cambios.descripcion,
      pictogramaId: cambios.pictogramaId,
      pictogramaUrl: cambios.pictogramaUrl,
      pasosCount: cambios.pasosCount,
      subtitulo: `Personalizada para ${alumnoEditado} · ${cambios.pasosCount} pasos`,
    };

    // El catálogo general permanece intacto cuando se edita solo para un alumno concreto
    return {
      catalogoActualizado: catalogo,
      overrideAlumno: {
        alumno: alumnoEditado,
        tarea: tareaPersonalizada,
      },
    };
  }

  if (tareaIdEditar) {
    const existe = catalogo.some((t) => t.id === tareaIdEditar && t.owner === rol);
    if (existe) {
      return {
        catalogoActualizado: catalogo.map((t) =>
          t.id === tareaIdEditar && t.owner === rol
            ? {
                ...t,
                mine: true,
                titulo: cambios.titulo,
                descripcion: cambios.descripcion,
                pictogramaId: cambios.pictogramaId,
                pictogramaUrl: cambios.pictogramaUrl,
                pasosCount: cambios.pasosCount,
                subtitulo: `${cambios.pasosCount} ${cambios.pasosCount === 1 ? "paso" : "pasos"}`,
              }
            : t,
        ),
        overrideAlumno: null,
      };
    }
  }

  const nuevaTarea: TareaBiblioteca31 = {
    id: `${rol}-nueva-${catalogo.length + 1}`,
    owner: rol,
    mine: true,
    titulo: cambios.titulo,
    descripcion: cambios.descripcion,
    pictogramaId: cambios.pictogramaId,
    pictogramaUrl: cambios.pictogramaUrl,
    pasosCount: cambios.pasosCount,
    subtitulo: `${cambios.pasosCount} ${cambios.pasosCount === 1 ? "paso" : "pasos"}`,
  };

  return {
    catalogoActualizado: [nuevaTarea, ...catalogo],
    overrideAlumno: null,
  };
}
