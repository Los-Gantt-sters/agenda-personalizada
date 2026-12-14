/**
 * Ruta `/docente/panel` — Pantalla 33 (Panel de control · Tutor) y lo que se abre desde ella
 * (SCRUM-228 y SCRUM-305). Arriba a la derecha, el nombre de quien ha iniciado sesión y sus
 * iniciales. Sin apartado «Menú».
 *   - Mis alumnos: sus aulas (35) -> alumnos del aula (36) -> ficha (37), con datos de la base.
 *     «Atrás» en la 35 vuelve al panel. En la ficha, «Agenda y tareas» abre la agenda de ese
 *     alumno (`/agenda?estudiante=<id>`); «Progreso e historial», `/progreso`; «Permisos del
 *     alumno», `/docente/permisos-alumno`, y «Plan B», `/docente/plan-b`, todo con sus datos de
 *     la base. Desde cualquiera de ellas, «Atrás» vuelve a la ficha.
 *     Con `?alumno=<id>` se abre directamente la ficha de ese alumno: es adonde lleva «Atrás» en
 *     su agenda si se ha recargado la página (y ya no hay pantalla anterior).
 *   - Mi biblioteca de tareas: 31 -> 28 -> 28b -> 28c.
 *   - Mi biblioteca de pictogramas: `/biblioteca-pictogramas`.
 *   - Alertas SOS (Push): pantalla 47, solo con los avisos de los alumnos de sus aulas. Lleva
 *     `?vista=alertas` en la dirección para seguir en ella si se recarga la página.
 *   - Plan B del día: `/docente/plan-b`.
 *   - «Preferencias» (abajo a la derecha): `/preferencias`, con las de su propia interfaz.
 */

import React, { useEffect, useState } from "react";
import { Stack, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { PantallaAlertasSos47 } from "../../src/componentes/alertas-sos";
import { PanelInicioTutor33 } from "../../src/componentes/paneles-inicio";
import { FlujoTareasPersonales } from "../../src/componentes/tareas-personales";
import { FichaAlumnoTutor } from "../../src/componentes/tutor/FichaAlumnoTutor";
import { NavegacionTutor } from "../../src/componentes/tutor/NavegacionTutor";
import { inicialesDe } from "../../src/pantalla";
import {
  alertasSosCargadasDe,
  contarAlertasSosSinLeer,
  marcarAlertaSosAtendida,
  obtenerAlertasSosActivas,
  suscribirAlertasSosPush,
} from "../../src/servicios/alertasSosService";
import { useSesion } from "../../src/sesion";
import { usaBaseDatosTutor } from "../../src/servicios/aulasTutorService";

type VistaPanelTutor = "33" | "35" | "31" | "47";

/** Valor de `?vista=` con el que se abre (o se recarga) directamente la 47. */
const VISTA_ALERTAS = "alertas";

export default function PanelTutorScreen() {
  const router = useRouter();
  const { sesion, cargando, cerrarSesion } = useSesion();
  const { alumno: alumnoParam, vista: vistaParam } = useLocalSearchParams<{
    alumno?: string;
    vista?: string;
  }>();
  // Alumno cuya ficha (37) se abre al entrar, al volver de su agenda tras recargar
  const [fichaInicial, setFichaInicial] = useState(() => alumnoParam || null);
  const [vista, setVista] = useState<VistaPanelTutor>(() => {
    if (fichaInicial) return "35";
    return vistaParam === VISTA_ALERTAS ? "47" : "33";
  });
  const [alertas, setAlertas] = useState(() => obtenerAlertasSosActivas());

  // La tarjeta «Alertas SOS» y la 47 se actualizan cuando llega o se atiende un aviso
  useEffect(() => suscribirAlertasSosPush(setAlertas), []);

  // Los avisos de `public.avisos_peticiones` los conecta VigilanteAlertasSosTutor (app/_layout),
  // para que lleguen en cualquier pantalla. Su ventana «Ver alertas» abre la 47 con ?vista=alertas.
  const tutorIdSesion = sesion?.user?.id ?? "";
  const [vistaParamPrevio, setVistaParamPrevio] = useState(vistaParam);
  if (vistaParam !== vistaParamPrevio) {
    setVistaParamPrevio(vistaParam);
    if (vistaParam === VISTA_ALERTAS) {
      setFichaInicial(null);
      setVista("47");
    }
  }

  // Se quita «?alumno=» de la dirección para que, si se recarga más tarde, se vuelva al panel.
  // Con la navegación de esta pantalla: `router.setParams` da error si aún no está montada.
  const navigation = useNavigation();
  useEffect(() => {
    if (alumnoParam) navigation.setParams({ alumno: undefined } as never);
  }, [alumnoParam, navigation]);

  const usuario = sesion?.user;
  const nombreTutor = usuario?.fullName || usuario?.email || "Tutor";
  const inicialesTutor = inicialesDe(nombreTutor);
  const sinLeer = contarAlertasSosSinLeer(alertas);
  // Con la base, la 47 espera a la sesión y a la primera lectura de los avisos
  const cargandoAlertas =
    usaBaseDatosTutor() &&
    (cargando || (Boolean(tutorIdSesion) && !alertasSosCargadasDe(tutorIdSesion)));

  // La 47 se apunta en la dirección para seguir en ella al recargar; las demás vistas, no
  const abrirVista = (destino: VistaPanelTutor) => {
    setVista(destino);
    navigation.setParams({ vista: destino === "47" ? VISTA_ALERTAS : undefined } as never);
  };
  const volverAlPanel = () => {
    setFichaInicial(null);
    abrirVista("33");
  };

  const handleLogout = async () => {
    await cerrarSesion();
    router.replace("/login");
  };

  // La ficha que se abre al entrar espera a la sesión: sin ella no se sabe qué tutor es
  if (vista === "35" && fichaInicial && cargando) {
    return (
      <>
        <Stack.Screen options={{ title: "Ficha del alumno" }} />
        <FichaAlumnoTutor
          alumnoId={fichaInicial}
          aviso="Cargando la ficha del alumno…"
          nombreTutor={nombreTutor}
          alNavegarDestino={() => undefined}
          alCerrarSesion={handleLogout}
        />
      </>
    );
  }

  if (vista === "35") {
    return (
      <>
        <Stack.Screen options={{ title: "Mis alumnos" }} />
        <NavegacionTutor
          nombreTutor={nombreTutor}
          tutorId={usuario?.id}
          pasoInicial={fichaInicial ? "37" : "35"}
          alumnoInicialId={fichaInicial ?? undefined}
          alAtras={volverAlPanel}
          alAbrirDestinoFicha={(destino, alumnoId, nombre) => {
            const estudiante = encodeURIComponent(alumnoId);
            const delAlumno = nombre ? { alumnoId, nombre } : { alumnoId };
            // 39: la agenda real del alumno (la misma ruta que la suya, en modo adulto). 43: su
            // progreso. 26d y 47b: sus permisos y su Plan B. «Preferencias» (16) espera a SCRUM-284.
            if (destino === "39") router.push(`/agenda?estudiante=${estudiante}`);
            else if (destino === "43") router.push(`/progreso?estudiante=${estudiante}`);
            else if (destino === "contrasena") {
              router.push(
                `/docente/contrasena?estudiante=${estudiante}&nombre=${encodeURIComponent(nombre ?? "")}`,
              );
            } else if (destino === "16") {
              router.push({ pathname: "/preferencias", params: delAlumno });
            } else if (destino === "26d") {
              router.push({ pathname: "/docente/permisos-alumno", params: delAlumno });
            } else if (destino === "47b") {
              router.push({ pathname: "/docente/plan-b", params: delAlumno });
            }
          }}
          alCerrarSesion={handleLogout}
        />
      </>
    );
  }

  if (vista === "31") {
    return (
      <>
        <Stack.Screen options={{ title: "Biblioteca de tareas" }} />
        <FlujoTareasPersonales
          rol="tutor"
          nombreUsuario={nombreTutor}
          usarBaseDeDatos={!cargando && usaBaseDatosTutor() && Boolean(sesion?.user?.id)}
          usuarioId={sesion?.user?.id ?? null}
          alVolverPanel={volverAlPanel}
          alCerrarSesion={handleLogout}
        />
      </>
    );
  }

  if (vista === "47") {
    return (
      <>
        <Stack.Screen options={{ title: "Alertas SOS" }} />
        <PantallaAlertasSos47
          key={`sos-47-${alertas.length}-${sinLeer}`}
          nombreTutor={nombreTutor}
          inicialesTutor={inicialesTutor}
          alertasIniciales={alertas}
          cargando={cargandoAlertas}
          alMarcarAtendida={(alertaId) => {
            marcarAlertaSosAtendida(alertaId);
          }}
          alAtras={volverAlPanel}
          alCerrarSesion={handleLogout}
        />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Panel de control · Tutor" }} />
      <PanelInicioTutor33
        nombreTutor={nombreTutor}
        inicialesTutor={inicialesTutor}
        alertasSosSinLeer={sinLeer}
        alCerrarSesion={handleLogout}
        alAbrirPreferencias={() => router.push("/preferencias")}
        alNavegar={(destino) => {
          if (destino === "35" || destino === "31" || destino === "47") {
            abrirVista(destino);
          } else if (destino === "51") {
            router.push("/biblioteca-pictogramas");
          } else if (destino === "47c") {
            router.push("/docente/plan-b");
          }
        }}
      />
    </>
  );
}
