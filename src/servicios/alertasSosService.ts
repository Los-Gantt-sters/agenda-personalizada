/**
 * Servicio de notificaciones Push SOS en tiempo real (canal pub-sub / WebSockets)
 * con alarma acústica persistente para el Tutor (Pantallas 33 y 47)
 * (SCRUM-126 / SCRUM-128 · T-19.2).
 */

import {
  ALERTAS_SOS_INICIALES_47,
  PICTO_POR_NECESIDAD,
  crearAlertaSosDesdeNecesidad,
  type AlertaSosTutor,
} from "../componentes/alertas-sos/datosAlertasSos";
import { urlImagenPictograma } from "../arasaac/urls";
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";
import type { ClaveNecesidad } from "../necesidades/tipos";
import { reproducirSonido } from "./sonidos";

const ES_UUID_SOS = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuidSos(valor: string | null | undefined): valor is string {
  return typeof valor === "string" && ES_UUID_SOS.test(valor.trim());
}

export type ListenerAlertasSos = (alertas: AlertaSosTutor[]) => void;
/** Recibe solo las alertas sin leer que acaban de llegar (no las que ya había al conectarse). */
export type ListenerAlertasSosNuevas = (nuevas: AlertaSosTutor[]) => void;

export interface ContextoActivoAlumnoSos {
  alumnoId: string;
  nombreAlumno: string;
  salaActual: string;
  tareaActiva: string;
  actualizadoEnIso?: string;
}

const CONTEXTOS_POR_DEFECTO: Record<string, ContextoActivoAlumnoSos> = {
  ale: {
    alumnoId: "ale",
    nombreAlumno: "Alejandro",
    salaActual: "Clase Triángulo",
    tareaActiva: "Lavarse las manos",
  },
  mar: {
    alumnoId: "mar",
    nombreAlumno: "Marcos",
    salaActual: "Clase Triángulo",
    tareaActiva: "Asamblea",
  },
  luc: {
    alumnoId: "luc",
    nombreAlumno: "Lucas",
    salaActual: "Clase Cuadrado",
    tareaActiva: "Lavarse las manos",
  },
};

let contextosAlumnos = new Map<string, ContextoActivoAlumnoSos>(
  Object.entries(CONTEXTOS_POR_DEFECTO),
);
// Con la base de datos, el tutor solo ve los avisos reales de sus alumnos: sin los de ejemplo
/**
 * Avisos SOS que tiene el panel del tutor: solo los últimos (de la base se piden solo estos, para
 * no cargar todo el historial cada 5 s).
 */
export const MAX_ALERTAS_SOS_PANEL = 20;

let alertasEnMemoria: AlertaSosTutor[] = supabaseConfigurado ? [] : [...ALERTAS_SOS_INICIALES_47];
const suscriptores = new Set<ListenerAlertasSos>();
const suscriptoresNuevas = new Set<ListenerAlertasSosNuevas>();
let temporizadorAlarma: ReturnType<typeof setInterval> | null = null;
/** Tutor conectado a `avisos_peticiones` (quien atiende los avisos). */
let tutorConectadoId: string | null = null;
/** Tutor cuyos avisos ya se han leído de la base al menos una vez. */
let tutorConAvisosCargados: string | null = null;
/** Avisos marcados como atendidos que la base todavía no devuelve como tales. */
const atendidasSinConfirmar = new Set<string>();

/**
 * Registra la última sala/aula y la tarea activa que está realizando un alumno,
 * para adjuntarlas automáticamente si pulsa el botón de Ayuda o Urgencia (SCRUM-129 · T-19.3).
 * @param contexto Datos de sala actual y tarea activa del alumno
 */
export function registrarContextoActivoAlumno(contexto: ContextoActivoAlumnoSos): void {
  contextosAlumnos.set(contexto.alumnoId, {
    ...contexto,
    actualizadoEnIso: contexto.actualizadoEnIso ?? new Date().toISOString(),
  });
}

/**
 * Obtiene el último contexto registrado (sala actual y tarea activa) de un alumno.
 * @param alumnoId Identificador del alumno
 * @returns Contexto activo del alumno con sala y tarea en curso
 */
export function obtenerContextoActivoAlumno(alumnoId: string): ContextoActivoAlumnoSos {
  return (
    contextosAlumnos.get(alumnoId) ?? {
      alumnoId,
      nombreAlumno: "Alejandro",
      salaActual: "Clase Triángulo",
      tareaActiva: "Lavarse las manos",
    }
  );
}

/**
 * Emite una alerta SOS push adjuntando automáticamente la última sala registrada
 * y la tarea activa del alumno en ese instante (SCRUM-129 · T-19.3).
 * @param alumnoId Identificador del alumno que solicita auxilio
 * @param claveNecesidad Necesidad o urgencia pulsada
 * @param opciones Opciones adicionales (`id`, `tiempoTexto`, `intervaloAlarmaMs`)
 * @returns La alerta SOS generada con la sala y tarea activa del alumno
 */
export function emitirAlertaSosConContextoActivo(
  alumnoId: string,
  claveNecesidad: ClaveNecesidad,
  opciones?: {
    id?: string;
    tiempoTexto?: string;
    intervaloAlarmaMs?: number;
  },
): AlertaSosTutor {
  const ctx = obtenerContextoActivoAlumno(alumnoId);
  return emitirAlertaSosPush(
    {
      id: opciones?.id,
      alumnoId: ctx.alumnoId,
      nombreAlumno: ctx.nombreAlumno,
      claveNecesidad,
      tareaActiva: ctx.tareaActiva,
      salaActual: ctx.salaActual,
      tiempoTexto: opciones?.tiempoTexto,
    },
    opciones?.intervaloAlarmaMs,
  );
}

function notificarSuscriptores(): void {
  const copia = [...alertasEnMemoria];
  suscriptores.forEach((fn) => fn(copia));
}

function avisarAlertasNuevas(nuevas: AlertaSosTutor[]): void {
  if (nuevas.length === 0) return;
  suscriptoresNuevas.forEach((fn) => fn([...nuevas]));
}

/**
 * Suscribe a las alertas SOS nuevas (las que llegan mientras se escucha, no las que ya había):
 * con ellas se abre la ventana del aviso al tutor.
 * @param listener Función que recibe las alertas nuevas sin leer, de más reciente a más antigua
 * @returns Función para cancelar la suscripción
 */
export function suscribirAlertasSosNuevas(listener: ListenerAlertasSosNuevas): () => void {
  suscriptoresNuevas.add(listener);
  return () => {
    suscriptoresNuevas.delete(listener);
  };
}

/**
 * Devuelve la lista actual de alertas SOS del tutor.
 * @returns Copia de las alertas SOS ordenadas de más reciente a más antigua
 */
export function obtenerAlertasSosActivas(): AlertaSosTutor[] {
  return [...alertasEnMemoria];
}

/**
 * Cuenta cuántas alertas SOS push siguen sin leer (`atendida === false`).
 * Este contador alimenta tanto el borde rojo e insignia «Push · N sin leer»
 * de la tarjeta en el Panel del Tutor (33) como el contador de la Pantalla 47.
 * @param lista Lista opcional de alertas (por defecto usa las activas en memoria)
 * @returns Número de alertas sin leer
 */
export function contarAlertasSosSinLeer(lista: AlertaSosTutor[] = alertasEnMemoria): number {
  return lista.filter((a) => !a.atendida).length;
}

/**
 * Indica si la alarma acústica persistente de SOS está sonando actualmente.
 * @returns `true` si el intervalo de alarma está activo
 */
export function estaAlarmaAcusticaSosActiva(): boolean {
  return temporizadorAlarma !== null;
}

/**
 * Detiene inmediatamente la alarma acústica persistente de SOS.
 */
export function detenerAlarmaAcusticaSos(): void {
  if (temporizadorAlarma !== null) {
    clearInterval(temporizadorAlarma);
    temporizadorAlarma = null;
  }
}

/**
 * Inicia la alarma acústica persistente cuando llega una notificación push SOS prioritaria,
 * reproduciendo el tono de aviso de inmediato y repitiéndolo periódicamente mientras
 * existan alertas sin atender.
 * @param esUrgencia Si es `true`, reproduce con volumen máximo (`1.0`)
 * @param intervaloMs Intervalo de repetición en milisegundos (`4000` por defecto)
 */
export function iniciarAlarmaAcusticaSos(
  esUrgencia: boolean = true,
  intervaloMs: number = 4000,
): void {
  const volumen = esUrgencia ? 1.0 : 0.8;
  reproducirSonido("aviso", volumen);

  detenerAlarmaAcusticaSos();
  temporizadorAlarma = setInterval(() => {
    if (contarAlertasSosSinLeer() <= 0) {
      detenerAlarmaAcusticaSos();
      return;
    }
    reproducirSonido("aviso", volumen);
  }, intervaloMs);
}

/**
 * Suscribe al panel del Tutor (33 / 47) a los eventos push en tiempo real de alertas SOS.
 * @param listener Función que recibe la lista actualizada de alertas
 * @returns Función para cancelar la suscripción
 */
export function suscribirAlertasSosPush(listener: ListenerAlertasSos): () => void {
  suscriptores.add(listener);
  listener([...alertasEnMemoria]);
  return () => {
    suscriptores.delete(listener);
  };
}

/**
 * Emite una notificación push SOS prioritaria hacia el Tutor, activa la alarma
 * acústica persistente y notifica en tiempo real a todos los clientes suscritos.
 * @param params Datos del alumno, necesidad/urgencia y contexto activo
 * @param intervaloAlarmaMs Intervalo de repetición de la alarma acústica
 * @returns La nueva alerta SOS creada
 */
export function emitirAlertaSosPush(
  params: {
    id?: string;
    alumnoId: string;
    nombreAlumno: string;
    claveNecesidad: ClaveNecesidad;
    tareaActiva?: string;
    salaActual?: string;
    tiempoTexto?: string;
  },
  intervaloAlarmaMs: number = 4000,
): AlertaSosTutor {
  const nueva = crearAlertaSosDesdeNecesidad(params);
  alertasEnMemoria = [nueva, ...alertasEnMemoria].slice(0, MAX_ALERTAS_SOS_PANEL);
  iniciarAlarmaAcusticaSos(nueva.esUrgencia, intervaloAlarmaMs);
  notificarSuscriptores();
  avisarAlertasNuevas([nueva]);
  return nueva;
}

/**
 * Marca una alerta SOS como atendida (`atendida: true`), notifica a los suscriptores
 * en tiempo real y silencia automáticamente la alarma acústica persistente si ya no
 * quedan alertas sin leer. Si el aviso es de la base, lo guarda como atendido (con quién y
 * cuándo); si no se puede guardar, vuelve a salir sin leer.
 * @param alertaId Identificador de la alerta atendida
 * @returns Lista actualizada de alertas SOS
 */
export function marcarAlertaSosAtendida(alertaId: string): AlertaSosTutor[] {
  cambiarAtendida(alertaId, true);
  if (contarAlertasSosSinLeer() === 0) {
    detenerAlarmaAcusticaSos();
  }

  if (supabaseConfigurado && esUuidSos(alertaId)) {
    atendidasSinConfirmar.add(alertaId);
    void guardarAtendidaEnBase(alertaId);
  }

  return [...alertasEnMemoria];
}

function cambiarAtendida(alertaId: string, atendida: boolean): void {
  alertasEnMemoria = alertasEnMemoria.map((a) => (a.id === alertaId ? { ...a, atendida } : a));
  notificarSuscriptores();
}

async function guardarAtendidaEnBase(alertaId: string): Promise<void> {
  let guardada = false;
  try {
    // `select` devuelve la fila cambiada: sin ella, la base no ha dejado guardarla
    const { data, error } = await supabase
      .from("avisos_peticiones")
      .update({
        atendido: true,
        atendido_en: new Date().toISOString(),
        ...(tutorConectadoId ? { atendido_por_id: tutorConectadoId } : {}),
      })
      .eq("id", alertaId)
      .select("id");
    guardada = !error && Array.isArray(data) && data.length > 0;
  } catch {
    guardada = false;
  }
  if (!guardada) {
    atendidasSinConfirmar.delete(alertaId);
    cambiarAtendida(alertaId, false);
  }
}

interface FilaAvisoBd {
  id: string;
  estudiante_id: string;
  necesidad: string;
  urgencia: boolean;
  sala_actual: string | null;
  atendido: boolean;
  creado_en: string;
  alumnos?: FilaAlumnoAviso | FilaAlumnoAviso[] | null;
}

interface FilaAlumnoAviso {
  id: string;
  nombre: string | null;
  apellidos: string | null;
  aulas?: { nombre: string | null } | { nombre: string | null }[] | null;
}

function tiempoRelativoAviso(iso: string, atendido: boolean): string {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  const prefijo = atendido ? "hace " : "Push hace ";
  if (diffMin <= 1) return atendido ? "hace 1 minuto" : "Push ahora mismo";
  return `${prefijo}${diffMin} minutos`;
}

function filaBdAAlertaSos(fila: FilaAvisoBd): AlertaSosTutor {
  const alumnoRel = Array.isArray(fila.alumnos) ? fila.alumnos[0] : fila.alumnos;
  const aulaRel = Array.isArray(alumnoRel?.aulas) ? alumnoRel.aulas[0] : alumnoRel?.aulas;
  const nombreAlumno = alumnoRel?.nombre?.trim() || "Alumno";
  const clave: ClaveNecesidad =
    fila.necesidad === "bano" ||
    fila.necesidad === "agua" ||
    fila.necesidad === "descanso" ||
    fila.necesidad === "urgencia"
      ? fila.necesidad
      : fila.urgencia
        ? "urgencia"
        : "agua";
  const meta =
    fila.necesidad === "ayuda"
      ? { etiqueta: "Necesita ayuda", pictogramaId: 12252 }
      : (PICTO_POR_NECESIDAD[clave] ?? PICTO_POR_NECESIDAD.urgencia);
  const esUrgencia = Boolean(fila.urgencia) || clave === "urgencia";

  return {
    id: fila.id,
    alumnoId: fila.estudiante_id,
    nombreAlumno,
    claveNecesidad: clave,
    textoNecesidad: meta.etiqueta,
    pictogramaId: meta.pictogramaId,
    pictogramaUrl: urlImagenPictograma(meta.pictogramaId),
    tareaActiva: "En su agenda",
    salaActual: fila.sala_actual?.trim() || aulaRel?.nombre?.trim() || "Aula",
    tiempoTexto: tiempoRelativoAviso(fila.creado_en, fila.atendido),
    atendida: Boolean(fila.atendido),
    esUrgencia,
    creadaEnIso: fila.creado_en,
  };
}

/**
 * Envía el aviso del alumno a su tutor:
 * - Con sesión real en Supabase, solo lo guarda en `public.avisos_peticiones`: al tutor le llega
 *   por Realtime y es SU panel el que pita. No se emite en la tablet del alumno, porque allí nadie
 *   lo marca como atendido y la alarma no pararía nunca (SCRUM-302).
 * - Sin base de datos (modo demostración, alumno y tutor en el mismo dispositivo), lo emite en
 *   memoria para que el panel del tutor lo vea y suene.
 */
export async function enviarAvisoAyudaSupabase(params: {
  alumnoId?: string | null;
  nombreAlumno?: string;
  claveNecesidad: ClaveNecesidad | "ayuda";
  urgencia?: boolean;
  salaActual?: string;
  tareaActiva?: string;
}): Promise<boolean> {
  const esUrgencia = Boolean(params.urgencia || params.claveNecesidad === "urgencia");
  const claveLocal: ClaveNecesidad =
    params.claveNecesidad === "ayuda" ? "agua" : params.claveNecesidad;
  const nombre = params.nombreAlumno?.trim() || "Alumno";

  if (!supabaseConfigurado || !esUuidSos(params.alumnoId)) {
    emitirAlertaSosPush({
      alumnoId: params.alumnoId ?? "alu",
      nombreAlumno: nombre,
      claveNecesidad: claveLocal,
      tareaActiva: params.tareaActiva,
      salaActual: params.salaActual,
    });
    return false;
  }

  let salaFinal = params.salaActual?.trim();
  if (!salaFinal) {
    try {
      const { data: alu } = await supabase
        .from("alumnos")
        .select("nombre, aulas(nombre)")
        .eq("id", params.alumnoId)
        .maybeSingle();
      const aulasRel = (
        alu as { aulas?: { nombre?: string } | { nombre?: string }[] | null } | null
      )?.aulas;
      const aulaObj = Array.isArray(aulasRel) ? aulasRel[0] : aulasRel;
      if (aulaObj?.nombre) salaFinal = aulaObj.nombre;
    } catch {
      // Si falla la consulta de sala seguimos con valor por defecto.
    }
  }

  try {
    const { error } = await supabase.from("avisos_peticiones").insert({
      estudiante_id: params.alumnoId,
      necesidad: params.claveNecesidad,
      urgencia: esUrgencia,
      sala_actual: salaFinal || "Aula",
      atendido: false,
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Indica si ya se han leído de la base los avisos de `tutorId` (hasta entonces, la 47 dice
 * «Cargando avisos…» en lugar de enseñar una lista vacía).
 * @param tutorId Identificador del tutor con sesión
 * @returns `true` tras la primera lectura de sus avisos
 */
export function alertasSosCargadasDe(tutorId: string): boolean {
  return tutorConAvisosCargados === tutorId;
}

/**
 * Conecta el panel del tutor con `public.avisos_peticiones` (carga inicial + Realtime, que vuelve
 * a leer al reconectarse + respaldo cada 5 s) para recibir los avisos reales de sus alumnos: los de las aulas de las
 * que es tutor titular, los mismos que ve en «Mis alumnos».
 */
export function conectarAlertasSosSupabase(tutorId: string): () => void {
  if (!supabaseConfigurado || !esUuidSos(tutorId)) {
    return () => {};
  }

  // Nada de lo que hubiera antes (avisos de ejemplo u otra sesión) es de este tutor
  tutorConectadoId = tutorId;
  tutorConAvisosCargados = null;
  alertasEnMemoria = [];
  notificarSuscriptores();

  let vigente = true;
  let cargaInicial = true;
  const idsVistos = new Set<string>();

  const sincronizar = async (avisarNuevas: boolean) => {
    try {
      const { data, error } = await supabase
        .from("avisos_peticiones")
        .select(
          "id, estudiante_id, necesidad, urgencia, sala_actual, atendido, creado_en, alumnos!inner(id, nombre, apellidos, aulas!inner(nombre, tutor_titular_id))",
        )
        .eq("alumnos.aulas.tutor_titular_id", tutorId)
        .order("creado_en", { ascending: false })
        .limit(MAX_ALERTAS_SOS_PANEL);

      if (!vigente || error || !Array.isArray(data)) return;

      // Lo que el tutor acaba de atender sigue atendido aunque esta lectura empezara antes
      const remotas = (data as unknown as FilaAvisoBd[]).map(filaBdAAlertaSos).map((alerta) => {
        if (!atendidasSinConfirmar.has(alerta.id)) return alerta;
        if (alerta.atendida) {
          atendidasSinConfirmar.delete(alerta.id);
          return alerta;
        }
        return { ...alerta, atendida: true };
      });
      const nuevasSinLeer: AlertaSosTutor[] = [];
      let algunaEsUrgencia = false;

      for (const alerta of remotas) {
        if (!idsVistos.has(alerta.id)) {
          idsVistos.add(alerta.id);
          if (avisarNuevas && !alerta.atendida) {
            nuevasSinLeer.push(alerta);
            if (alerta.esUrgencia) algunaEsUrgencia = true;
          }
        }
      }
      const hayNuevaSinLeer = nuevasSinLeer.length > 0;

      alertasEnMemoria = remotas;
      tutorConAvisosCargados = tutorId;
      notificarSuscriptores();
      avisarAlertasNuevas(nuevasSinLeer);

      if (hayNuevaSinLeer || (cargaInicial && remotas.some((a) => !a.atendida))) {
        iniciarAlarmaAcusticaSos(algunaEsUrgencia);
      }
      cargaInicial = false;
    } catch {
      // Reintento automático en el siguiente evento o intervalo.
    }
  };

  void sincronizar(false);

  // La primera conexión ya tiene su lectura en marcha (la de arriba). Si el canal se corta y
  // vuelve, se leen los avisos que llegaron mientras tanto y suena la alarma si alguno sigue sin
  // atender (SCRUM-292, CA-6): no hace falta esperar a la lectura de respaldo de cada 5 s.
  let primeraConexion = true;
  const canal = supabase
    .channel(`avisos-sos-${tutorId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "avisos_peticiones" }, () => {
      void sincronizar(true);
    })
    .subscribe((estado: string) => {
      if (estado !== "SUBSCRIBED") return;
      if (primeraConexion) {
        primeraConexion = false;
        return;
      }
      void sincronizar(true);
    });

  const intervalo = setInterval(() => {
    void sincronizar(true);
  }, 5000);

  return () => {
    vigente = false;
    clearInterval(intervalo);
    detenerAlarmaAcusticaSos();
    void supabase.removeChannel(canal);
    // Si después entra otro tutor en esta pestaña, no ve los avisos de este
    tutorConectadoId = null;
    tutorConAvisosCargados = null;
    alertasEnMemoria = [];
  };
}

/**
 * Restaura las alertas iniciales de demostración (`47.html`) y detiene cualquier alarma activa.
 * @param iniciales Lista inicial opcional
 */
export function reiniciarAlertasSosDemo(
  iniciales: AlertaSosTutor[] = ALERTAS_SOS_INICIALES_47,
): void {
  detenerAlarmaAcusticaSos();
  contextosAlumnos = new Map<string, ContextoActivoAlumnoSos>(
    Object.entries(CONTEXTOS_POR_DEFECTO),
  );
  atendidasSinConfirmar.clear();
  alertasEnMemoria = [...iniciales];
  notificarSuscriptores();
}
