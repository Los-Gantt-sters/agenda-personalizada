// Tipos de la pantalla 43 «Progreso e historial» (HU-25, SCRUM-146). Son los del JSON que devuelve
// la función progreso_alumno de Supabase (SCRUM-145, supabase/migrations/20261128000000_progreso_alumno.sql;
// porcentajes, semanas y resumen de avisos desde SCRUM-296, 20261204100000_progreso_emociones_y_metricas.sql).

/** Las 5 emociones de la pantalla 09: lo único que admite ejecuciones.valoracion_emocional. */
export type EmocionGuardada = "contento" | "tranquilo" | "cansado" | "triste" | "enfadado";

/**
 * Los estados de una tarea en la base: hecha, en curso o pendiente. En la 43 una pendiente se ve
 * como «Pendiente» si se le pasó la hora (tiene pendiente_motivo o es de un día pasado) y como «Por
 * hacer» si aún no ha llegado su hora (resumen.ts, esPendiente). La base aún admite «bloqueada»
 * (esquema inicial), pero ninguna pantalla la pone: el servicio la cuenta como pendiente.
 */
export type EstadoProgreso = "hecha" | "pendiente" | "en_curso";

/** Dónde se hace la tarea: en clase («centro») o en casa («hogar»). */
export type AmbitoTarea = "centro" | "hogar";

export interface TareaProgreso {
  id: string;
  /** AAAA-MM-DD. */
  fecha: string;
  /** HH:MM, o null si la tarea no tiene hora fija. */
  hora: string | null;
  titulo: string;
  pictograma_url?: string | null;
  ambito: AmbitoTarea;
  estado: EstadoProgreso;
  /** «tiempo_agotado»: se acabó su franja sin terminarla (SCRUM-265). «profesor»: la dejó a medias el tutor. */
  pendiente_motivo: string | null;
  /** Se activó su Plan B. */
  plan_b: boolean;
  /** Cómo se sintió al terminar (ejecuciones.valoracion_emocional). */
  emocion: EmocionGuardada | null;
  inicio_real: string | null;
  fin_real: string | null;
}

export interface ResumenProgreso {
  total: number;
  hechas: number;
  /** Pendientes: las sin empezar y las sin terminar. */
  pendientes: number;
  en_curso: number;
  /** Pendientes porque se acabó su tiempo sin terminarlas. */
  sin_terminar: number;
  /** Tareas con el Plan B activado. */
  planes_b: number;
  /** % de tareas hechas, redondeado (SCRUM-296). Una base sin esa migración no lo trae. */
  porcentaje_hechas?: number;
}

export interface EmocionProgreso {
  emocion: EmocionGuardada;
  total: number;
  /** Qué parte de las emociones marcadas es esta, redondeada (SCRUM-296). */
  porcentaje?: number;
}

export interface DiaProgreso {
  /** AAAA-MM-DD. */
  fecha: string;
  total: number;
  hechas: number;
  /** % de hechas del día, redondeado (SCRUM-296). */
  porcentaje?: number;
}

/** Una semana (de lunes a domingo) con tareas, para la vista «Mes» (SCRUM-296). */
export interface SemanaProgreso {
  /** Lunes, AAAA-MM-DD. */
  desde: string;
  /** Domingo, AAAA-MM-DD (puede caer en el mes siguiente). */
  hasta: string;
  total: number;
  hechas: number;
  porcentaje: number;
}

/** Cuántos avisos de «Ayuda» (alertas SOS) hay en el periodo (SCRUM-296). */
export interface ResumenAvisos {
  total: number;
  urgentes: number;
  urgentes_sin_atender: number;
}

/** Lo que ha pedido el alumno con el botón «Ayuda» (tabla avisos_peticiones). */
export interface AvisoProgreso {
  id: string;
  necesidad: string;
  urgencia: boolean;
  atendido: boolean;
  /** Fecha y hora ISO 8601. */
  creado_en: string;
}

export interface ProgresoAlumno {
  alumno: { id: string; nombre: string } | null;
  desde: string;
  hasta: string;
  resumen: ResumenProgreso;
  /** De la más a la menos frecuente. */
  emociones: EmocionProgreso[];
  /** Solo los días que tienen tareas, en orden. */
  dias: DiaProgreso[];
  /** Solo las semanas que tienen tareas, en orden (SCRUM-296). */
  semanas?: SemanaProgreso[];
  /** En orden de día y hora. */
  tareas: TareaProgreso[];
  /** Del más reciente al más antiguo. */
  avisos: AvisoProgreso[];
  /** Totales de los avisos del periodo (SCRUM-296). */
  avisos_resumen?: ResumenAvisos;
  /**
   * Tipo de menú del comedor (alumnos.dieta_comedor: normal, turmix, sin_gluten...). No lo da
   * progreso_alumno: lo añade el servicio. null si no se ha podido leer.
   */
  dieta_comedor?: string | null;
  /**
   * Valoración docente: la última observación escrita en una ejecución del periodo
   * (ejecuciones.observaciones). La añade el servicio; null si no hay ninguna.
   */
  valoracion?: { texto: string; fecha: string } | null;
}

/**
 * Acceso a los datos del progreso. La pantalla solo conoce esta interfaz: en la app la cumple
 * src/servicios/progresoService.ts (Supabase) y en la demo y las pruebas, datosDemo.ts.
 */
export interface RepositorioProgreso {
  obtener(estudianteId: string, desde: string, hasta: string): Promise<ProgresoAlumno>;
  /**
   * Guarda la valoración docente de una tarea del periodo (`tareaId` es el id de su asignación):
   * va a `ejecuciones.observaciones`, así que la tarea tiene que estar empezada. Sin esta función
   * la pantalla no deja añadir valoraciones.
   */
  guardarValoracion?(tareaId: string, texto: string): Promise<void>;
}
