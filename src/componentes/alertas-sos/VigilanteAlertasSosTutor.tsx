/**
 * Escucha los avisos SOS del tutor con sesión en cualquier pantalla de la app (no solo en su
 * panel) y, cuando llega uno nuevo, además de la alarma le enseña la ventana pequeña del aviso
 * (`VentanaAvisoSos`). Va en `app/_layout.tsx`, encima de todas las pantallas.
 * - Solo con sesión de tutor (`tutor_docente`): a nadie más le salta la ventana.
 * - Los avisos que ya había al entrar no la abren; los que llegan después, sí.
 * - Se cierra sola si el aviso se atiende (aquí o en la 47).
 */

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "expo-router";
import {
  conectarAlertasSosSupabase,
  contarAlertasSosSinLeer,
  marcarAlertaSosAtendida,
  obtenerAlertasSosActivas,
  suscribirAlertasSosNuevas,
  suscribirAlertasSosPush,
} from "../../servicios/alertasSosService";
import { useSesionOpcional } from "../../sesion";
import type { AlertaSosTutor } from "./datosAlertasSos";
import { VentanaAvisoSos } from "./VentanaAvisoSos";

/** Ruta del panel del tutor y valor de `?vista=` que abre la 47. */
const RUTA_PANEL_TUTOR = "/docente/panel";
const VISTA_ALERTAS = "alertas";

/**
 * Conecta los avisos SOS del tutor con sesión y enseña la ventana cuando llega uno nuevo.
 * @returns La ventana del último aviso nuevo, o nada
 */
export function VigilanteAlertasSosTutor() {
  const sesionCtx = useSesionOpcional();
  const router = useRouter();
  const pathname = usePathname();
  const usuario = sesionCtx && !sesionCtx.cargando ? sesionCtx.sesion?.user : undefined;
  const tutorId = usuario?.role === "tutor_docente" ? usuario.id : "";

  const [alertas, setAlertas] = useState<AlertaSosTutor[]>(() => obtenerAlertasSosActivas());
  // Con el tutor al que le llegó: si entra otro en este dispositivo, no ve la ventana del anterior
  const [avisoNuevo, setAvisoNuevo] = useState<{ tutorId: string; id: string } | null>(null);

  // Los avisos del tutor llegan en cualquier pantalla, no solo en su panel
  useEffect(() => {
    if (!tutorId) return;
    return conectarAlertasSosSupabase(tutorId);
  }, [tutorId]);

  useEffect(() => suscribirAlertasSosPush(setAlertas), []);

  useEffect(() => {
    if (!tutorId) return;
    return suscribirAlertasSosNuevas((nuevas) => setAvisoNuevo({ tutorId, id: nuevas[0].id }));
  }, [tutorId]);

  const aviso =
    avisoNuevo && avisoNuevo.tutorId === tutorId
      ? alertas.find((a) => a.id === avisoNuevo.id)
      : undefined;
  // Si ya se ha atendido (aquí o en la 47) o ya no está en la lista, no hay ventana
  if (!tutorId || !aviso || aviso.atendida) return null;

  const verAlertas = () => {
    setAvisoNuevo(null);
    // En el panel basta con cambiar la vista; desde otra pantalla se abre el panel en la 47
    if (pathname === RUTA_PANEL_TUTOR) router.setParams({ vista: VISTA_ALERTAS });
    else router.push(`${RUTA_PANEL_TUTOR}?vista=${VISTA_ALERTAS}`);
  };

  return (
    <VentanaAvisoSos
      alerta={aviso}
      otrasSinLeer={Math.max(0, contarAlertasSosSinLeer(alertas) - 1)}
      alMarcarAtendida={(alerta) => {
        setAvisoNuevo(null);
        marcarAlertaSosAtendida(alerta.id);
      }}
      alVerAlertas={verAlertas}
      alCerrar={() => setAvisoNuevo(null)}
    />
  );
}
