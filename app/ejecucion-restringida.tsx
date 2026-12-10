/**
 * Ruta `/ejecucion-restringida` — Pantalla 07e (Ejecución paso a paso restringida
 * según los permisos guardados en `permisos_alumno_26d`) (HU-23 / SCRUM-141 / SCRUM-143).
 */

import React, { useEffect, useState } from "react";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { supabaseConfigurado } from "../src/lib/supabaseClient";
import { PantallaEjecucionRestringida07e } from "../src/componentes/permisos-alumno";
import {
  crearPermisosRestringidosDemo07e,
  obtenerPermisosAlumno26d,
} from "../src/servicios/permisosAlumnoService";
import type { PermisosAlumno26d } from "../src/tipos/permisosAlumno";

/**
 * Pantalla de ruta Expo Router para la ejecución paso a paso restringida del alumno (07e).
 * @returns Vista de la Pantalla 07e con formatos multimedia y Preferencias (16) filtrados desde Supabase
 */
export default function EjecucionRestringidaScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ alumnoId?: string; nombre?: string }>();

  const alumnoId =
    typeof params.alumnoId === "string" && params.alumnoId.trim().length > 0
      ? params.alumnoId.trim()
      : "ale";
  const nombreParam =
    typeof params.nombre === "string" && params.nombre.trim().length > 0
      ? params.nombre.trim()
      : "Alejandro";

  const [permisos, setPermisos] = useState<PermisosAlumno26d>(() =>
    crearPermisosRestringidosDemo07e(alumnoId, nombreParam),
  );

  useEffect(() => {
    let activo = true;
    obtenerPermisosAlumno26d(alumnoId, nombreParam, { forzarRemoto: true })
      .then((res) => {
        if (activo) setPermisos(res);
      })
      .catch(() => {
        // Conserva el perfil restringido de demostración si no hay conexión
      });
    return () => {
      activo = false;
    };
  }, [alumnoId, nombreParam]);

  // Sus pasos («Lavarse las manos») están escritos en el código, no en la base: con Supabase no se
  // abre. Los permisos de cada alumno se aplican en su agenda real.
  if (supabaseConfigurado) return <Redirect href="/" />;

  return (
    <>
      <Stack.Screen options={{ title: "Ejecución de tarea" }} />
      <PantallaEjecucionRestringida07e
        nombreAlumno={permisos.nombreAlumno}
        formatosPermitidos={permisos.formatosPermitidos}
        mostrarBotonPreferencias16={permisos.mostrarBotonPreferencias16}
        alAtras={() => router.back()}
        alTerminarTarea={() => router.back()}
        alAbrirPreferencias={() => router.push("/preferencias")}
      />
    </>
  );
}
