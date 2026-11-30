/**
 * Flujo integrado de navegación del Tutor por las Pantallas 35 -> 36 -> 37 (SCRUM-233).
 * Conecta:
 *   - Pantalla 35 (`SelectorAulasTutor`): las aulas de las que es tutor quien ha iniciado sesión
 *   - Pantalla 36 (`BuscadorAlumnosAula`): buscador de alumnos por nombre en el aula elegida
 * Con `tutorId` (y Supabase), aulas y alumnos salen de la base (SCRUM-305); sin él, los de ejemplo.
 *   - Pantalla 37 (`FichaAlumnoTutor`): ficha limpia sin etiquetas RGPD y enlaces a 39, 43, 16, 26d y 47b
 *   - Pantalla 47b (`PantallaPlanB`): Plan B del alumno, con los datos de ejemplo de este flujo
 */

import React, { useState } from "react";
import { PantallaEjecucionRestringida07e, PantallaPermisosAlumno26d } from "../permisos-alumno";
import { BuscadorAlumnosAula } from "./BuscadorAlumnosAula";
import { FichaAlumnoTutor, type DestinoFichaTutor } from "./FichaAlumnoTutor";
import { SelectorAulasTutor } from "./SelectorAulasTutor";
import { hoyISO } from "../agenda/useAgendaDia";
import { crearRepositorioPlanBDemo, PantallaPlanB } from "../plan-b";
import { TODOS_ESTUDIANTES_TUTOR } from "./datosAulasTutor";
import type { AulaTutor } from "./datosAulasTutor";
import {
  useAlumnosAulaTutor,
  useAulasTutor,
  usaBaseConTutor,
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
  /** Aula seleccionada inicialmente (`cua` por defecto). */
  aulaInicialId?: string;
  /** Alumno seleccionado inicialmente (`luc` por defecto). */
  alumnoInicialId?: string;
  /** Nombre del tutor autenticado. */
  nombreTutor?: string;
  /** Id del tutor con sesión: con él (y Supabase), aulas y alumnos salen de la base. */
  tutorId?: string;
  /** «Atrás» de la 35: vuelve al panel del tutor (33). */
  alAtras?: (() => void) | null;
  /** Se invoca con los destinos de la ficha que no se abren dentro de este flujo (`39`, `43`, `16`). */
  alAbrirDestinoFicha?: (destino: DestinoFichaTutor, alumnoId: string) => void;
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
  aulaInicialId = "cua",
  alumnoInicialId = "luc",
  nombreTutor = "María Carmen",
  tutorId,
  alAtras = null,
  alAbrirDestinoFicha,
  alCerrarSesion,
}: NavegacionTutorProps) {
  const conBase = usaBaseConTutor(tutorId);
  const [paso, setPaso] = useState<PasoNavegacionTutor>(pasoInicial);
  const [aulaId, setAulaId] = useState<string>(conBase ? "" : aulaInicialId);
  const [alumnoId, setAlumnoId] = useState<string>(conBase ? "" : alumnoInicialId);
  const [repoPlanB] = useState(() => crearRepositorioPlanBDemo());
  const aulas = useAulasTutor(tutorId);
  const alumnos = useAlumnosAulaTutor(aulaId, conBase);
  // Con la base, el aula y el alumno elegidos salen de lo cargado; sin ella, de los datos de ejemplo
  const aulaActual =
    conBase && aulas.estado === "ok" ? aulas.datos.find((a) => a.id === aulaId) : undefined;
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
        aulaId={aulaId}
        aula={aulaActual}
        alumnos={conBase ? (alumnos.estado === "ok" ? alumnos.datos : []) : undefined}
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
      alumno={alumnoActual}
      aula={aulaActual}
      nombreTutor={nombreTutor}
      alNavegarDestino={(destino, id) => {
        // Permisos (26d) y Plan B (47b) se abren dentro de este flujo; el resto, fuera
        if (destino === "26d" || destino === "47b") {
          setAlumnoId(id);
          setPaso(destino);
          return;
        }
        alAbrirDestinoFicha?.(destino, id);
      }}
      alAtras={() => setPaso("36")}
      alCerrarSesion={alCerrarSesion}
    />
  );
}
