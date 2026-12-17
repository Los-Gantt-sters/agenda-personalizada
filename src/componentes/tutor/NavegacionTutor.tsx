/**
 * Flujo integrado de navegación del Tutor por las Pantallas 35 -> 36 -> 37 (SCRUM-233).
 * Conecta:
 *   - Pantalla 35 (`SelectorAulasTutor`): las aulas de las que es tutor quien ha iniciado sesión
 *   - Pantalla 36 (`BuscadorAlumnosAula`): buscador de alumnos por nombre en el aula elegida
 * Si la app tiene Supabase, todo sale de la base (SCRUM-305): las aulas del tutor `tutorId`, sus
 * alumnos y la ficha; «Permisos del alumno» (26d) y «Plan B» (47b) se abren fuera de este flujo,
 * en sus rutas conectadas a la base. Solo sin Supabase (pruebas y demos) se usan los datos de
 * ejemplo y la 26d, la 07e y la 47b de este flujo.
 * Con `pasoInicial="37"` y solo `alumnoInicialId` (al volver de la agenda del alumno tras recargar),
 * el aula del alumno sale de la base para que «Atrás» lleve a la 36 de esa aula.
 *   - Pantalla 37 (`FichaAlumnoTutor`): ficha limpia sin etiquetas RGPD y enlaces a 39, 43, 16, 26d y 47b
 *     El lápiz junto al nombre cambia su avatar (emoji o foto de la galería): se guarda en la base
 *     y se ve ya en la 36 y la 37.
 */

import React, { useEffect, useState } from "react";
import { PantallaEjecucionRestringida07e, PantallaPermisosAlumno26d } from "../permisos-alumno";
import { BuscadorAlumnosAula } from "./BuscadorAlumnosAula";
import { FichaAlumnoTutor, type DestinoFichaTutor } from "./FichaAlumnoTutor";
import { SelectorAulasTutor } from "./SelectorAulasTutor";
import { hoyISO } from "../agenda/useAgendaDia";
import { cambiarAvatarAlumno } from "../../servicios/avatarAlumnoService";
import { tieneContrasenaDibujos } from "../../servicios/contrasenaDibujosService";
import { crearRepositorioPlanBDemo, PantallaPlanB } from "../plan-b";
import { obtenerAlumnoTutor, TODOS_ESTUDIANTES_TUTOR } from "./datosAulasTutor";
import type { AulaTutor } from "./datosAulasTutor";
import {
  useAlumnosAulaTutor,
  useAulaDelAlumno,
  useAulasTutor,
  usaBaseTutor,
  type CargaTutor,
} from "./useDatosTutor";
import type { Estudiante } from "../../tipos/estudiante";

/** Texto en lugar de las aulas de la 35 mientras cargan, si fallan o si el tutor no tiene ninguna. */
function avisoAulas(carga: CargaTutor<AulaTutor>): string | null {
  if (carga.estado === "cargando") return "Cargando tus aulas…";
  if (carga.estado === "error") return "No se han podido cargar tus aulas. Vuelve a intentarlo.";
  if (carga.datos.length === 0) {
    return "Todavía no eres tutor de ningún aula. Pide al administrador que te asigne una.";
  }
  return null;
}

/** Texto en lugar de la ficha (37) de la base mientras carga o si no se encuentra el alumno. */
function avisoFicha(cargas: CargaTutor<unknown>[], encontrada: boolean): string | null {
  if (encontrada) return null;
  if (cargas.some((c) => c.estado === "cargando")) return "Cargando la ficha del alumno…";
  return "No se ha podido abrir la ficha de este alumno. Vuelve a intentarlo.";
}

/** Texto en lugar de los alumnos de la 36 mientras cargan o si fallan. */
function avisoAlumnos(carga: CargaTutor<Estudiante>): string | null {
  if (carga.estado === "cargando") return "Cargando los alumnos…";
  if (carga.estado === "error") return "No se han podido cargar los alumnos. Vuelve a intentarlo.";
  return null;
}

export type PasoNavegacionTutor = "35" | "36" | "37" | "26d" | "07e" | "47b";

export interface NavegacionTutorProps {
  /** Pantalla inicial del flujo (`35` por defecto). */
  pasoInicial?: PasoNavegacionTutor;
  /** Aula seleccionada inicialmente (sin base de datos, `cua` o la del alumno inicial). */
  aulaInicialId?: string;
  /** Alumno seleccionado inicialmente (sin base de datos, `luc` por defecto). */
  alumnoInicialId?: string;
  /** Nombre del tutor autenticado. */
  nombreTutor?: string;
  /** Id del tutor con sesión: con Supabase, sus aulas y alumnos salen de la base. */
  tutorId?: string;
  /** «Atrás» de la 35: vuelve al panel del tutor (33). */
  alAtras?: (() => void) | null;
  /**
   * Se invoca con los destinos de la ficha que no se abren dentro de este flujo: `39`, `43` y `16`,
   * y con la base de datos también `26d` y `47b`. Lleva el nombre del alumno si se conoce.
   */
  alAbrirDestinoFicha?: (destino: DestinoFichaTutor, alumnoId: string, nombre?: string) => void;
  /** Acción para cerrar sesión. */
  alCerrarSesion?: () => void;
}

/**
 * Orquesta la navegación completa del Tutor entre las pantallas 35, 36 y 37.
 * @param props Configuración inicial y callbacks de navegación externa
 * @returns Pantalla activa del flujo del tutor
 */
export function NavegacionTutor({
  pasoInicial = "35",
  aulaInicialId,
  alumnoInicialId,
  nombreTutor = "María Carmen",
  tutorId,
  alAtras = null,
  alAbrirDestinoFicha,
  alCerrarSesion,
}: NavegacionTutorProps) {
  const conBase = usaBaseTutor();
  const [paso, setPaso] = useState<PasoNavegacionTutor>(pasoInicial);
  const [alumnoId, setAlumnoId] = useState<string>(alumnoInicialId ?? (conBase ? "" : "luc"));
  // Id del alumno que se sabe que no tiene dibujos, para avisarlo en su ficha (SCRUM-306)
  const [sinDibujos, setSinDibujos] = useState<string | null>(null);
  useEffect(() => {
    if (!conBase || paso !== "37" || !alumnoId) return;
    let montado = true;
    void tieneContrasenaDibujos(alumnoId).then((tiene) => {
      if (montado) setSinDibujos(tiene === false ? alumnoId : null);
    });
    return () => {
      montado = false;
    };
  }, [conBase, paso, alumnoId]);
  const [aulaId, setAulaId] = useState<string>(
    () =>
      aulaInicialId ??
      (conBase
        ? ""
        : (TODOS_ESTUDIANTES_TUTOR.find((a) => a.id === alumnoInicialId)?.claseId ?? "cua")),
  );
  const [repoPlanB] = useState(() => crearRepositorioPlanBDemo());
  // Avatares cambiados desde la ficha (37): se ven ya en la 36 y la 37 sin volver a leer la base
  const [avatares, setAvatares] = useState<
    Record<string, { icono: string; fotoUrl: string | null }>
  >({});
  const conAvatar = (a: Estudiante): Estudiante => {
    const nuevo = avatares[a.id];
    if (!nuevo) return a;
    const { fotoUrl: _foto, ...sinFoto } = a;
    return nuevo.fotoUrl
      ? { ...sinFoto, icono: nuevo.icono, fotoUrl: nuevo.fotoUrl }
      : { ...sinFoto, icono: nuevo.icono };
  };
  // Si se llega a la ficha sabiendo solo el alumno, su aula se pide a la base
  const aulaDelAlumno = useAulaDelAlumno(conBase && !aulaId ? alumnoId : "");
  const aulaElegida =
    aulaId || (aulaDelAlumno.estado === "ok" ? (aulaDelAlumno.datos[0] ?? "") : "");
  const aulas = useAulasTutor(tutorId);
  const alumnos = useAlumnosAulaTutor(aulaElegida, conBase);
  // Con la base, el aula y el alumno elegidos salen de lo cargado; sin ella, de los datos de ejemplo
  const aulaActual =
    conBase && aulas.estado === "ok" ? aulas.datos.find((a) => a.id === aulaElegida) : undefined;
  const alumnoActual =
    conBase && alumnos.estado === "ok" ? alumnos.datos.find((a) => a.id === alumnoId) : undefined;

  if (paso === "35") {
    return (
      <SelectorAulasTutor
        nombreTutor={nombreTutor}
        aulas={aulas.estado === "ok" ? aulas.datos : []}
        aviso={avisoAulas(aulas)}
        alElegirAula={(id) => {
          setAulaId(id);
          setPaso("36");
        }}
        alAtras={alAtras}
        // Con datos reales, «Adelante» solo tiene sentido después de elegir un aula (boceto 35)
        alAdelante={conBase ? null : () => setPaso("36")}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (paso === "36") {
    return (
      <BuscadorAlumnosAula
        aulaId={aulaElegida}
        aula={aulaActual}
        alumnos={
          conBase ? (alumnos.estado === "ok" ? alumnos.datos.map(conAvatar) : []) : undefined
        }
        aviso={conBase ? avisoAlumnos(alumnos) : null}
        nombreTutor={nombreTutor}
        alElegirAlumno={(id) => {
          setAlumnoId(id);
          setPaso("37");
        }}
        alAtras={() => setPaso("35")}
        alAdelante={conBase ? null : () => setPaso("37")}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (paso === "26d") {
    return (
      <PantallaPermisosAlumno26d
        alumnoId={alumnoId}
        nombreTutor={nombreTutor}
        alAbrirVistaPrevia07e={() => setPaso("07e")}
        alGuardar={() => setPaso("37")}
        alAtras={() => setPaso("37")}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (paso === "47b") {
    return (
      <PantallaPlanB
        repo={repoPlanB}
        estudianteIds={[alumnoId]}
        fecha={hoyISO()}
        nombreAlumno={
          alumnoActual?.nombre ??
          TODOS_ESTUDIANTES_TUTOR.find((a) => a.id === alumnoId)?.nombre ??
          "alumno"
        }
        nombreTutor={nombreTutor}
        alAtras={() => setPaso("37")}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (paso === "07e") {
    return (
      <PantallaEjecucionRestringida07e
        alAtras={() => setPaso("26d")}
        alTerminarTarea={() => setPaso("26d")}
      />
    );
  }

  return (
    <FichaAlumnoTutor
      alumnoId={alumnoId}
      alumno={
        alumnoActual
          ? conAvatar(alumnoActual)
          : // Sin base, el de ejemplo, con el avatar que se le haya cambiado
            !conBase && avatares[alumnoId]
            ? conAvatar(obtenerAlumnoTutor(alumnoId))
            : undefined
      }
      aula={aulaActual}
      sinContrasena={sinDibujos === alumnoId}
      aviso={
        conBase
          ? avisoFicha([aulaDelAlumno, aulas, alumnos], Boolean(alumnoActual && aulaActual))
          : null
      }
      nombreTutor={nombreTutor}
      alNavegarDestino={(destino, id) => {
        // Sin base de datos, Permisos (26d) de ejemplo se abre en este flujo; con ella, como el
        // resto, fuera (en sus rutas conectadas a la base)
        if (!conBase && destino === "26d") {
          setAlumnoId(id);
          setPaso(destino);
          return;
        }
        alAbrirDestinoFicha?.(destino, id, alumnoActual?.nombre);
      }}
      // Sin aula del tutor conocida (el alumno no se ha encontrado), vuelve a la lista de aulas
      alAtras={() => setPaso(aulaElegida && (!conBase || aulaActual) ? "36" : "35")}
      alCerrarSesion={alCerrarSesion}
      alCambiarAvatar={async (eleccion) => {
        const id = alumnoId;
        const ahora = alumnoActual ? conAvatar(alumnoActual) : conAvatar(obtenerAlumnoTutor(id));
        const r = await cambiarAvatarAlumno(id, eleccion, ahora.fotoUrl ?? null);
        if ("error" in r) throw new Error(r.error);
        // Con foto, el emoji sigue guardado debajo (lo usan las pantallas que no pintan fotos)
        const icono = "icono" in eleccion ? eleccion.icono : ahora.icono;
        setAvatares((actuales) => ({ ...actuales, [id]: { icono, fotoUrl: r.fotoUrl } }));
      }}
    />
  );
}
