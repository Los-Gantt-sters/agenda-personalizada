/**
 * Carga de las aulas del tutor (35), de los alumnos del aula elegida (36 y 37) y del aula de un
 * alumno (para abrir su ficha directamente) — SCRUM-305.
 * Si la app tiene Supabase, los datos salen siempre de la base (sin sesión de tutor, la 35 avisa
 * de que no se han podido cargar). Solo sin Supabase (pruebas y demos) salen los datos de ejemplo
 * de `datosAulasTutor`.
 * Lo leído se guarda junto a lo que se pidió (tutor o aula): si se pide otra cosa, vuelve a
 * «cargando» hasta que llega la respuesta nueva.
 */

import { useEffect, useState } from "react";
import {
  obtenerAlumnosDelAula,
  obtenerAulaDelAlumno,
  obtenerAulasDelTutor,
  usaBaseDatosTutor,
  type ResultadoTutor,
} from "../../servicios/aulasTutorService";
import type { Estudiante } from "../../tipos/estudiante";
import { AULAS_TUTOR, obtenerAlumnosDeAula, type AulaTutor } from "./datosAulasTutor";

export type CargaTutor<T> =
  { estado: "cargando" } | { estado: "error" } | { estado: "ok"; datos: T[] };

const CARGANDO = { estado: "cargando" } as const;
const ERROR = { estado: "error" } as const;
const AULAS_EJEMPLO: CargaTutor<AulaTutor> = { estado: "ok", datos: AULAS_TUTOR };
const SIN_ALUMNOS: CargaTutor<Estudiante> = { estado: "ok", datos: [] };
const SIN_AULA: CargaTutor<string> = { estado: "ok", datos: [] };

/** true si el flujo del tutor usa la base de datos (siempre que la app tiene Supabase). */
export function usaBaseTutor(): boolean {
  return usaBaseDatosTutor();
}

/** Pasa la respuesta del servicio a lo que pinta la pantalla («sin-supabase»: datos de ejemplo). */
function aCarga<T>(res: ResultadoTutor<T>, ejemplo: () => T[]): CargaTutor<T> {
  if (res.estado === "ok") return res;
  if (res.estado === "error") return { estado: "error" };
  return { estado: "ok", datos: ejemplo() };
}

/** Aulas de las que es tutor titular `tutorId` (o las 9 de ejemplo sin base de datos). */
export function useAulasTutor(tutorId?: string | null): CargaTutor<AulaTutor> {
  const conBase = usaBaseTutor();
  const [leido, setLeido] = useState<{ tutorId: string; carga: CargaTutor<AulaTutor> } | null>(
    null,
  );

  useEffect(() => {
    if (!conBase || !tutorId) return;
    let vigente = true;
    obtenerAulasDelTutor(tutorId).then((res) => {
      if (vigente) setLeido({ tutorId, carga: aCarga(res, () => AULAS_TUTOR) });
    });
    return () => {
      vigente = false;
    };
  }, [conBase, tutorId]);

  if (!conBase) return AULAS_EJEMPLO;
  // Sin sesión de tutor no se sabe de qué aulas es titular
  if (!tutorId) return ERROR;
  if (!leido || leido.tutorId !== tutorId) return CARGANDO;
  return leido.carga;
}

/** Alumnos activos del aula `aulaId` (o los de ejemplo sin base de datos). Sin aula, ninguno. */
export function useAlumnosAulaTutor(aulaId: string, conBase: boolean): CargaTutor<Estudiante> {
  const [leido, setLeido] = useState<{ aulaId: string; carga: CargaTutor<Estudiante> } | null>(
    null,
  );

  useEffect(() => {
    if (!conBase || !aulaId) return;
    let vigente = true;
    obtenerAlumnosDelAula(aulaId).then((res) => {
      if (vigente) setLeido({ aulaId, carga: aCarga(res, () => obtenerAlumnosDeAula(aulaId)) });
    });
    return () => {
      vigente = false;
    };
  }, [conBase, aulaId]);

  if (!conBase) return { estado: "ok", datos: obtenerAlumnosDeAula(aulaId) };
  if (!aulaId) return SIN_ALUMNOS;
  if (!leido || leido.aulaId !== aulaId) return CARGANDO;
  return leido.carga;
}

/**
 * Aula del alumno `alumnoId` en la base (`datos` con su id, o vacío si no se encuentra). Sirve para
 * abrir su ficha sin pasar por la 35 y la 36. Sin alumno, no pide nada.
 */
export function useAulaDelAlumno(alumnoId: string): CargaTutor<string> {
  const [leido, setLeido] = useState<{ alumnoId: string; carga: CargaTutor<string> } | null>(null);

  useEffect(() => {
    if (!alumnoId) return;
    let vigente = true;
    obtenerAulaDelAlumno(alumnoId).then((res) => {
      if (vigente) setLeido({ alumnoId, carga: aCarga(res, () => []) });
    });
    return () => {
      vigente = false;
    };
  }, [alumnoId]);

  if (!alumnoId) return SIN_AULA;
  if (!leido || leido.alumnoId !== alumnoId) return CARGANDO;
  return leido.carga;
}
