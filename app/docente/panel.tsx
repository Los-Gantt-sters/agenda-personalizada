/**
 * Ruta `/docente/panel` — Pantalla 33 (Panel de control · Tutor) y lo que se abre desde ella
 * (SCRUM-228 y SCRUM-305). Arriba a la derecha, el nombre de quien ha iniciado sesión y sus
 * iniciales. Sin apartado «Menú».
 *   - Mis alumnos: sus aulas (35) -> alumnos del aula (36) -> ficha (37), con datos de la base.
 *     «Atrás» en la 35 vuelve al panel y «Progreso e historial» de la ficha abre `/progreso`.
 *   - Biblioteca de tareas: 31 -> 28 -> 28b -> 28c.
 *   - Mi biblioteca de pictogramas: `/biblioteca-pictogramas`.
 *   - Alertas SOS (Push): pantalla 47.
 *   - Plan B del día: `/docente/plan-b`.
 */

import React, { useEffect, useState } from "react";
import { Stack, useRouter } from "expo-router";
import { PantallaAlertasSos47 } from "../../src/componentes/alertas-sos";
import { PanelInicioTutor33 } from "../../src/componentes/paneles-inicio";
import { FlujoTareasPersonales } from "../../src/componentes/tareas-personales";
import { NavegacionTutor } from "../../src/componentes/tutor/NavegacionTutor";
import { inicialesDe } from "../../src/pantalla";
import {
  contarAlertasSosSinLeer,
  marcarAlertaSosAtendida,
  obtenerAlertasSosActivas,
  suscribirAlertasSosPush,
} from "../../src/servicios/alertasSosService";
import { useSesion } from "../../src/sesion";

type VistaPanelTutor = "33" | "35" | "31" | "47";

export default function PanelTutorScreen() {
  const router = useRouter();
  const { sesion, cerrarSesion } = useSesion();
  const [vista, setVista] = useState<VistaPanelTutor>("33");
  const [alertas, setAlertas] = useState(() => obtenerAlertasSosActivas());

  // La tarjeta «Alertas SOS» y la 47 se actualizan cuando llega o se atiende un aviso
  useEffect(() => suscribirAlertasSosPush(setAlertas), []);

  const usuario = sesion?.user;
  const nombreTutor = usuario?.fullName || usuario?.email || "Tutor";
  const inicialesTutor = inicialesDe(nombreTutor);
  const sinLeer = contarAlertasSosSinLeer(alertas);
  const volverAlPanel = () => setVista("33");

  const handleLogout = async () => {
    await cerrarSesion();
    router.replace("/login");
  };

  if (vista === "35") {
    return (
      <>
        <Stack.Screen options={{ title: "Mis alumnos" }} />
        <NavegacionTutor
          nombreTutor={nombreTutor}
          tutorId={usuario?.id}
          alAtras={volverAlPanel}
          alAbrirDestinoFicha={(destino, alumnoId) => {
            if (destino === "43") {
              router.push(`/progreso?estudiante=${encodeURIComponent(alumnoId)}`);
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
        alNavegar={(destino) => {
          if (destino === "35" || destino === "31" || destino === "47") {
            setVista(destino);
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
