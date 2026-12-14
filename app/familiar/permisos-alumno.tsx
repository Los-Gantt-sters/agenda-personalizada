/**
 * Ruta `/familiar/permisos-alumno` — Pantalla 26d (Permisos del alumno) para la familia.
 * Es la misma pantalla que usa el tutor (`/docente/permisos-alumno`): la familia también decide qué
 * formatos ve su hijo en cada paso, cómo entra a la agenda y si le sale «Preferencias». Se guardan
 * en `public.preferencias_alumnos`, que la familia puede escribir para sus alumnos.
 *
 * - Con `?alumnoId=<uuid>` (desde el panel 34) abre los de ese alumno, si es de esta familia.
 * - Sin él, abre los de su primer alumno vinculado.
 */

import React, { useEffect, useState } from "react";
import { Stack, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { PantallaPermisosAlumno26d } from "../../src/componentes/permisos-alumno";
import { obtenerAlumnosDeFamilia } from "../../src/servicios/agendaAdultoService";
import {
  crearPermisosAlumnoPorDefecto,
  obtenerPermisosAlumno26d,
} from "../../src/servicios/permisosAlumnoService";
import { useSesion } from "../../src/sesion";
import { Texto } from "../../src/ui";
import { MarcoPantalla } from "../../src/pantalla/MarcoPantalla";
import type { Estudiante } from "../../src/tipos/estudiante";
import type { PermisosAlumno26d } from "../../src/tipos/permisosAlumno";

export default function FamiliarPermisosAlumnoScreen() {
  const router = useRouter();
  const { sesion, cerrarSesion } = useSesion();
  const { alumnoId } = useLocalSearchParams<{ alumnoId?: string }>();
  const familiarId = sesion?.user?.id;

  // Alumno de la familia cuyos permisos se ven (undefined = cargando; null = ninguno).
  const [alumno, setAlumno] = useState<Estudiante | null | undefined>(undefined);
  const [leidos, setLeidos] = useState<PermisosAlumno26d | null>(null);

  useEffect(() => {
    if (!familiarId) return;
    let vigente = true;
    void obtenerAlumnosDeFamilia(familiarId).then((r) => {
      if (!vigente) return;
      const suyos = r.estado === "ok" ? r.datos : [];
      // Solo uno de sus alumnos: nunca el de otra familia aunque venga en la ruta.
      setAlumno(suyos.find((a) => a.id === alumnoId) ?? suyos[0] ?? null);
    });
    return () => {
      vigente = false;
    };
  }, [familiarId, alumnoId]);

  useEffect(() => {
    if (!alumno) return;
    let vigente = true;
    obtenerPermisosAlumno26d(alumno.id, alumno.nombre, { forzarRemoto: true })
      .then((res) => {
        if (vigente) setLeidos(res);
      })
      .catch(() => {
        if (vigente) setLeidos(crearPermisosAlumnoPorDefecto(alumno.id, alumno.nombre));
      });
    return () => {
      vigente = false;
    };
  }, [alumno]);

  const volverAlPanel = () => {
    if (router.canGoBack?.()) router.back();
    else router.replace("/familiar/resumen");
  };
  const salir = async () => {
    await cerrarSesion();
    router.replace("/login");
  };

  if (!alumno) {
    return (
      <MarcoPantalla titulo="Permisos del alumno" atras={volverAlPanel}>
        <Texto style={{ fontSize: 18, padding: 24 }} accessibilityLiveRegion="polite">
          {alumno === null ? "No tienes ningún alumno vinculado." : "Cargando…"}
        </Texto>
      </MarcoPantalla>
    );
  }

  const permisos = leidos?.alumnoId === alumno.id ? leidos : null;
  const datos = permisos ?? crearPermisosAlumnoPorDefecto(alumno.id, alumno.nombre);

  return (
    <>
      <Stack.Screen options={{ title: `Permisos · ${alumno.nombre}` }} />
      <PantallaPermisosAlumno26d
        // Se vuelve a montar una vez, al llegar los datos guardados, para que salgan marcados. Al
        // guardar no: si no, se perdería el aviso «Permisos guardados» y parecería que no hace nada.
        key={`${datos.alumnoId}-${permisos ? "cargados" : "cargando"}`}
        alumnoId={datos.alumnoId}
        nombreAlumno={alumno.nombre}
        nombreTutor={sesion?.user?.fullName ?? "Familia"}
        formatosIniciales={datos.formatosPermitidos}
        entradaInicial={datos.entradaTrasLogin}
        mostrarPreferenciasInicial={datos.mostrarBotonPreferencias16}
        alGuardar={(guardados) => setLeidos(guardados)}
        // Vista previa: su agenda real, que ya enseña solo los formatos que tiene permitidos.
        alAbrirVistaPrevia07e={() =>
          router.push(`/agenda?estudiante=${encodeURIComponent(alumno.id)}` as Href)
        }
        alAtras={volverAlPanel}
        alCerrarSesion={salir}
      />
    </>
  );
}
