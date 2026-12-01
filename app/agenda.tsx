// Pantalla «Mi agenda» del estudiante (HU-06).
// T-06.1: vista de tres bloques. T-06.2: la agenda se carga de Supabase, avanza al pulsar
// «He terminado» y se actualiza sola con los cambios del tutor (Supabase Realtime).
// Con /agenda?estudiante=<id> usa Supabase; sin ese parámetro abre la demo con datos de ejemplo
// (hasta que el inicio de sesión del estudiante, HU-01, dé el id).
// T-06.4: sin barras de scroll, barra de estado ni gestos del navegador que distraigan.
// Mejoras de la profesora (noviembre de 2026):
// - Como todas las pantallas, lleva cabecera («Mi agenda» y la fecha) y la barra de abajo.
// - Es la misma agenda para el alumno y para los adultos; cambia lo que puede hacer cada uno:
//   el alumno, el tutor y administración pueden empezar y terminar tareas; la familia solo mira.
// - Cuántas tareas se ven en «Hecho» y «Después» sale de las preferencias (1, hasta 3 o todas), y
//   también si se ve el reloj dentro de la tarea.
// - La cabecera y la barra las pinta AgendaDelDia, porque la tarea en curso, su detalle y la
//   felicitación son pantallas propias (ya no hay ventanas emergentes).
// HU-16: con ?aviso=prueba la demo mueve las horas para que el aviso de «Reprografía» salga en menos
// de un minuto; con ?aviso=visual el aviso es solo visual, sin sonido ni vibración (RNF4.3). Se
// pueden juntar: ?aviso=prueba,visual.
// HU-22: con ?planb=prueba la demo trae el Plan B activo (pantalla 08c).
// T-08.6: con ?pendiente=tiempo o ?pendiente=profesor la demo trae una tarea a medias (pantalla 10b).
// SCRUM-230: con ?alumnoDemo=1 hace como si hubiera un alumno con sesión (Ayuda y Preferencias),
// solo en desarrollo (__DEV__).
// MOD HU-17 (SCRUM-125): con ?vista=semanal (lo pone el inicio de sesión si el alumno tiene
// «Semana» en Preferencias 24 / Permisos 26d) o con esa preferencia, primero se ve la semana (06b).
// «Ver hoy», «Adelante» o tocar un día abren la agenda de ese día (06), y en la 06 un único botón
// «Ver semana» vuelve a la 06b. Con «Hoy» no hay semana ni «Ver semana».
// Pantallas 39 (tutor) y 40 (familia), SCRUM-305: con ?estudiante=<id>, el tutor o la familia ven la
// misma agenda con sus opciones, como en los bocetos: «Agenda de <alumno>», «Ver semana» siempre,
// su chip y «Salir»; el lugar de cada tarea, «Progreso e historial» y, la familia, «Nueva tarea».
import { useEffect, useMemo, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AgendaDelDia,
  agendaDemoAviso,
  agendaDemoPendiente,
  agendaDemoPlanB,
  ESTUDIANTE_DEMO,
  crearRepositorioMemoria,
  hoyISO,
  useModoSinDistracciones,
} from "../src/componentes/agenda";
import { AVISO_POR_DEFECTO, type PreferenciasAviso } from "../src/componentes/aviso-anticipado";
import {
  AgendaSemanal06b,
  BotonVerSemana,
  aFecha,
  agendaDemoSemana,
} from "../src/componentes/agenda-semanal";
import { useFormatosPermitidos } from "../src/componentes/permisos-alumno";
import { repositorioAgendaSupabase } from "../src/servicios/agendaService";
import { obtenerAlumno, repositorioAgendaAdulto } from "../src/servicios/agendaAdultoService";
import { UsuarioYSalir } from "../src/pantalla/UsuarioYSalir";
import { TAREAS_VISIBLES, usePreferenciasOpcional } from "../src/preferencias";
import { useSesionOpcional } from "../src/sesion";
import { activarAlumnoDemo } from "../src/pantalla/useBotonesAlumno";
import { ChipAlumno, PictogramaInterfaz, Texto, fechaDeHoy, useApariencia } from "../src/ui";
import type { UserRole } from "../src/tipos/auth";

/** Alumno de la demo (sin ?estudiante=), el mismo de los bocetos. */
const NOMBRE_ALUMNO_DEMO = "Alejandro";

/** Panel al que vuelve cada adulto con «Atrás» si no hay pantalla anterior (p. ej. tras recargar). */
const PANEL_DE: Partial<Record<UserRole, Href>> = {
  tutor_docente: "/docente/panel",
  especialista: "/docente/panel",
  familiar: "/familiar/resumen",
  admin: "/admin",
};

/** Pantallas 39 y 40: qué opciones de la agenda ve cada adulto. */
const VISTA_ADULTO: Partial<Record<UserRole, "tutor" | "familia">> = {
  tutor_docente: "tutor",
  especialista: "tutor",
  familiar: "familia",
};

/** Desde este ancho, el chip de los adultos lleva también el nombre (en la tableta, solo iniciales). */
const ANCHO_CHIP_COMPLETO = 1200;

/**
 * Adónde lleva «Atrás» a un adulto si no hay pantalla anterior. El tutor que mira la agenda de un
 * alumno vuelve a la ficha de ese alumno (37), que es desde donde la abrió (SCRUM-305).
 */
function destinoAtrasAdulto(rol: UserRole, estudiante?: string): Href {
  if (estudiante && PANEL_DE[rol] === "/docente/panel") {
    return `/docente/panel?alumno=${encodeURIComponent(estudiante)}` as Href;
  }
  return PANEL_DE[rol] ?? "/";
}

export default function PantallaAgenda() {
  const { estudiante, aviso, pendiente, alumnoDemo, vista, planb } = useLocalSearchParams<{
    estudiante?: string;
    aviso?: string;
    pendiente?: string;
    alumnoDemo?: string;
    vista?: string;
    planb?: string;
  }>();
  // SCRUM-230: ?alumnoDemo=1 hace como si hubiera un alumno con sesión (salen Ayuda y Preferencias).
  // Solo en desarrollo: en la app publicada nadie puede saltarse así el inicio de sesión.
  useEffect(() => {
    if (__DEV__ && alumnoDemo === "1") activarAlumnoDemo();
  }, [alumnoDemo]);
  const opcionesAviso = (aviso ?? "").split(",");
  const avisoPrueba = opcionesAviso.includes("prueba");
  const avisoVisual = opcionesAviso.includes("visual");
  const preferenciasAviso = useMemo<PreferenciasAviso>(
    () =>
      avisoVisual ? { ...AVISO_POR_DEFECTO, tipo: "visual", vibracion: false } : AVISO_POR_DEFECTO,
    [avisoVisual],
  );
  // T-06.4: sin barras de scroll ni elementos de distracción mientras la agenda está abierta.
  useModoSinDistracciones();

  // Permisos según quién mira la agenda (sin sesión de adulto, es el alumno).
  const valorSesion = useSesionOpcional();
  const sesion = valorSesion?.sesion;
  const rol = sesion?.user.role ?? "estudiante";
  const esAlumno = rol === "estudiante";
  const soloMirar = rol === "familiar";
  // Pantallas 39 y 40: el tutor o la familia mirando la agenda de un alumno de la base.
  const rolAdulto = estudiante ? VISTA_ADULTO[rol] : undefined;
  const { width: anchoVentana } = useWindowDimensions();

  const { repo, estudianteId, tutorDemo } = useMemo(() => {
    if (estudiante) {
      return {
        // Los adultos ven además dónde se hace cada tarea («9:00 · Clase»).
        repo: rolAdulto ? repositorioAgendaAdulto : repositorioAgendaSupabase,
        estudianteId: estudiante,
        tutorDemo: null,
      };
    }
    const datos = avisoPrueba
      ? agendaDemoAviso(hoyISO())
      : pendiente === "tiempo"
        ? agendaDemoPendiente(hoyISO(), "tiempo_agotado")
        : pendiente === "profesor"
          ? agendaDemoPendiente(hoyISO(), "profesor")
          : planb === "prueba"
            ? agendaDemoPlanB(hoyISO())
            : agendaDemoSemana(hoyISO());
    const demo = crearRepositorioMemoria(datos);
    return { repo: demo.repo, estudianteId: ESTUDIANTE_DEMO, tutorDemo: demo.tutor };
  }, [estudiante, rolAdulto, avisoPrueba, pendiente, planb]);

  // Demo: desde la consola del navegador se puede hacer de tutor, p. ej. __tutorDemo.bloquear("e3").
  useEffect(() => {
    if (tutorDemo) Object.assign(globalThis, { __tutorDemo: tutorDemo });
  }, [tutorDemo]);

  const { colores } = useApariencia();
  const router = useRouter();
  const prefs = usePreferenciasOpcional();
  // Los adultos ven todas las tareas (con scroll); el alumno, las de sus preferencias.
  const tareasVisibles = rolAdulto
    ? Number.POSITIVE_INFINITY
    : TAREAS_VISIBLES[prefs?.preferencias.tareasVisibles ?? "tres"].maximo;
  const verReloj = (prefs?.preferencias.reloj ?? "si") === "si";
  const avisoPrevioHabilitado = (prefs?.preferencias.avisoPrevio ?? "si") === "si";
  const preferenciasAvisoEfectivas = useMemo<PreferenciasAviso>(
    () => (!avisoPrevioHabilitado ? { ...preferenciasAviso, activado: false } : preferenciasAviso),
    [avisoPrevioHabilitado, preferenciasAviso],
  );

  // Lo que el tutor deja ver al alumno en sus tareas (pantalla 26d). A los adultos, todo.
  const formatosPermitidos = useFormatosPermitidos(esAlumno ? estudiante : null);
  // Arriba a la derecha en 08, 08b, 10 y 10b: de quién es la agenda (solo en la del alumno).
  const nombreAlumno = !esAlumno
    ? ""
    : sesion
      ? sesion.user.fullName.trim().split(/\s+/)[0]
      : estudiante
        ? ""
        : NOMBRE_ALUMNO_DEMO;

  // Pantallas 39 y 40: nombre del alumno para «Agenda de Alejandro».
  const [nombreAgenda, setNombreAgenda] = useState<string | null>(null);
  useEffect(() => {
    if (!rolAdulto || !estudiante) return;
    let vigente = true;
    void obtenerAlumno(estudiante).then((r) => {
      if (vigente && r.estado === "ok" && r.datos[0]) setNombreAgenda(r.datos[0].nombre);
    });
    return () => {
      vigente = false;
    };
  }, [rolAdulto, estudiante]);

  // MOD HU-17: semana (06b) si llega ?vista=semanal o si así está en las Preferencias del alumno.
  const conSemana =
    vista === "semanal" || (!rolAdulto && prefs?.preferencias.vistaAgenda === "semanal");
  // Los adultos tienen siempre «Ver semana» (bocetos 39 y 40).
  const semanaDisponible = conSemana || Boolean(rolAdulto);
  const hoy = hoyISO();
  // Día abierto en la 06; null = se está viendo la semana (06b).
  const [diaAbierto, setDiaAbierto] = useState<string | null>(() => (conSemana ? null : hoy));
  const dia = semanaDisponible ? diaAbierto : hoy;

  if (dia === null) {
    return (
      <>
        <StatusBar hidden />
        <AgendaSemanal06b
          repo={repo}
          estudianteId={estudianteId}
          hoy={hoy}
          alAbrirDia={setDiaAbierto}
          alVerHoy={() => setDiaAbierto(hoy)}
        />
      </>
    );
  }

  const esHoy = dia === hoy;
  return (
    <>
      {/* T-06.4: tampoco se ve la barra de estado (hora, batería, notificaciones) en la tableta. */}
      <StatusBar hidden />
      <AgendaDelDia
        // Otro día es otra agenda: se carga de cero.
        key={dia}
        repo={repo}
        estudianteId={estudianteId}
        fecha={dia}
        preferenciasAviso={preferenciasAvisoEfectivas}
        tareasVisibles={tareasVisibles}
        // Las tareas de otro día se miran, pero solo se empiezan las de hoy.
        soloMirar={soloMirar || !esHoy}
        verReloj={verReloj}
        // El alumno entra directo a su tarea empezada; los adultos ven la agenda entera.
        abrirTareaEnCurso={esAlumno && esHoy}
        formatosPermitidos={formatosPermitidos}
        adulto={
          rolAdulto && estudiante
            ? {
                rol: rolAdulto,
                alProgreso: () =>
                  router.push(`/progreso?estudiante=${encodeURIComponent(estudiante)}` as Href),
                // La familia pone sus tareas desde su biblioteca (31 en su panel).
                alNuevaTarea:
                  rolAdulto === "familia"
                    ? () => router.push("/familiar/resumen?vista=31" as Href)
                    : undefined,
              }
            : undefined
        }
        marco={{
          titulo: rolAdulto
            ? nombreAgenda
              ? `Agenda de ${nombreAgenda}`
              : "Agenda del alumno"
            : esAlumno
              ? "Mi agenda"
              : "Agenda del alumno",
          simbolo: <PictogramaInterfaz nombre="agenda" etiqueta="agenda" tam={44} />,
          derecha: (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Texto
                style={{
                  fontSize: rolAdulto ? 16 : 20,
                  fontWeight: "700",
                  color: colores.textoSecundario,
                }}
              >
                {fechaDeHoy(aFecha(dia))}
              </Texto>
              {semanaDisponible ? <BotonVerSemana onPress={() => setDiaAbierto(null)} /> : null}
              {rolAdulto && sesion ? (
                <UsuarioYSalir
                  nombreUsuario={sesion.user.fullName}
                  alCerrarSesion={() => {
                    void (async () => {
                      await valorSesion?.cerrarSesion();
                      router.replace("/login");
                    })();
                  }}
                  idChip="chip-usuario-agenda"
                  idSalir="boton-salir-agenda"
                  // En la tableta (1024) no cabrían el título, la fecha, «Ver semana», el nombre y
                  // «Salir»: el chip se queda con las iniciales.
                  compacto={anchoVentana < ANCHO_CHIP_COMPLETO}
                />
              ) : null}
            </View>
          ),
          // Sin «Preferencias» abajo para los adultos, como en los bocetos 39 y 40.
          sinAccesibilidad: Boolean(rolAdulto),
          // El alumno no sale de su agenda por error; los adultos vuelven a su panel.
          alAtras: esAlumno
            ? null
            : () => {
                if (router.canGoBack?.()) router.back();
                else router.replace(destinoAtrasAdulto(rol, estudiante));
              },
          conSonido: esAlumno,
          alumno: nombreAlumno ? <ChipAlumno nombre={nombreAlumno} /> : undefined,
        }}
      />
    </>
  );
}
