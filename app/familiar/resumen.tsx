/**
 * Ruta `/familiar/resumen` — Pantalla 34 (Panel de control · Familia)
 * y navegación hacia Agenda de Alejandro (40), Mi biblioteca de tareas (31), Preferencias (16) y
 * Permisos del alumno (26d)
 * siguiendo exactamente `BOCETOS_NUEVOS/definitiva_v2/pantallas/34.html`
 * (SCRUM-228 / SCRUM-244 · T-02.5).
 *
 * SCRUM-305: la 40 es la misma agenda que la del alumno con las opciones de la familia. «Agenda de
 * <alumno>» abre la del alumno vinculado a la familia (/agenda?estudiante=<id>) y «Progreso e
 * historial», su progreso. Con ?vista=31 se abre directamente la biblioteca de tareas (es adonde
 * lleva «Nueva tarea» en la 40). El chip lleva las iniciales de la familia que ha entrado.
 */

import React, { useEffect, useState } from "react";
import { Stack, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { PanelInicioFamilia34 } from "../../src/componentes/paneles-inicio";
import { FlujoTareasPersonales } from "../../src/componentes/tareas-personales";
import { inicialesDe } from "../../src/pantalla";
import { supabaseConfigurado } from "../../src/lib/supabaseClient";
import { obtenerAlumnosDeFamilia } from "../../src/servicios/agendaAdultoService";
import { useSesion } from "../../src/sesion";
import type { Estudiante } from "../../src/tipos/estudiante";

/** Alumno de la demo (sin base de datos), el de los bocetos. */
const ALUMNO_DEMO = "Alejandro";

export default function FamiliarResumenScreen() {
  const router = useRouter();
  const { vista } = useLocalSearchParams<{ vista?: string }>();
  const { sesion, cerrarSesion } = useSesion();
  const [vistaActiva, setVistaActiva] = useState<"34" | "31">(vista === "31" ? "31" : "34");

  const nombreFamilia = sesion?.user?.fullName ?? "Familia García";

  // Alumno vinculado a la familia en la base (el primero por nombre, si tiene varios).
  const [alumno, setAlumno] = useState<Estudiante | null>(null);
  const [sinBase, setSinBase] = useState(false);
  const familiarId = sesion?.user?.id;
  useEffect(() => {
    if (!familiarId) return;
    let vigente = true;
    void obtenerAlumnosDeFamilia(familiarId).then((r) => {
      if (!vigente) return;
      setSinBase(r.estado === "sin-supabase");
      setAlumno(r.estado === "ok" ? (r.datos[0] ?? null) : null);
    });
    return () => {
      vigente = false;
    };
  }, [familiarId]);

  const handleLogout = async () => {
    await cerrarSesion();
    router.replace("/login");
  };

  if (vistaActiva === "31") {
    return (
      <>
        <Stack.Screen options={{ title: "Biblioteca de tareas" }} />
        <FlujoTareasPersonales
          rol="familia"
          nombreUsuario={nombreFamilia}
          usarBaseDeDatos={!sinBase && supabaseConfigurado && Boolean(familiarId)}
          usuarioId={familiarId ?? null}
          alVolverPanel={() => setVistaActiva("34")}
          alCerrarSesion={handleLogout}
        />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Panel de control · Familia" }} />
      <PanelInicioFamilia34
        nombreFamilia={nombreFamilia}
        inicialesFamilia={inicialesDe(nombreFamilia)}
        // Con la base, nunca el alumno de ejemplo: si aún no se sabe, se dice sin nombre.
        nombreAlumnoVinculado={alumno?.nombre ?? (sinBase || !familiarId ? ALUMNO_DEMO : "su hijo")}
        alCerrarSesion={handleLogout}
        alNavegar={(destino) => {
          if (destino === "40") {
            // Sin base de datos, la agenda de ejemplo; con ella, solo la de su alumno.
            if (alumno) router.push(`/agenda?estudiante=${encodeURIComponent(alumno.id)}` as Href);
            else if (sinBase) router.push("/agenda");
          } else if (destino === "31") {
            setVistaActiva(destino);
          } else if (destino === "16") {
            if (alumno) {
              router.push({
                pathname: "/preferencias",
                params: { alumnoId: alumno.id, nombre: alumno.nombre },
              });
            } else {
              router.push("/preferencias");
            }
          } else if (destino === "26d") {
            // Permisos del alumno (26d), los mismos que pone el tutor.
            if (alumno) {
              router.push({
                pathname: "/familiar/permisos-alumno",
                params: { alumnoId: alumno.id, nombre: alumno.nombre },
              });
            }
          } else if (destino === "51") {
            router.push("/biblioteca-pictogramas");
          } else if (destino === "43") {
            router.push(
              alumno
                ? (`/progreso?estudiante=${encodeURIComponent(alumno.id)}` as Href)
                : "/progreso",
            );
          }
        }}
      />
    </>
  );
}
