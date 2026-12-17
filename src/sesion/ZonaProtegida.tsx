// Protección de las zonas privadas (HUT-03, T-T03.1): solo entra quien tiene sesión vigente y un
// rol autorizado para esa ruta, según checkRouteAccess (sessionGuard, SCRUM-57). Se usa en el
// _layout.tsx de cada zona (app/admin, app/docente…), no en toda la app, porque checkRouteAccess
// deniega por defecto las rutas que no conoce (y bloquearía, p. ej., el acceso del alumnado).
//
// Solo se comprueba mientras la zona es la pantalla que se ve. Si el adulto abre una pantalla de
// fuera de la zona (p. ej. el tutor, desde la ficha del alumno, `/preferencias` o `/agenda`), la
// zona sigue montada detrás y no se toca: antes comprobaba esa otra ruta, la daba por prohibida y
// desmontaba su contenido, y al volver con «Atrás» el panel empezaba de cero en su primera
// pantalla en vez de volver a la ficha (17/12).
import { Redirect, useIsFocused, usePathname, type Href } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { checkRouteAccess } from "../servicios/sessionGuard";
import type { Paleta } from "../temas";
import { Texto, useEstilos } from "../ui";
import { useSesion } from "./SesionProvider";

export function ZonaProtegida({ children }: { children: ReactNode }) {
  const { sesion, cargando } = useSesion();
  const ruta = usePathname();
  const enfocada = useIsFocused();
  const estilos = useEstilos(crearEstilos);

  // Con otra pantalla delante, lo de esta zona se queda como estaba (ya se comprobó al entrar)
  if (!enfocada && !cargando) return <>{children}</>;

  if (cargando) {
    return (
      <View style={estilos.centro}>
        <Texto style={estilos.texto} accessibilityLiveRegion="polite">
          Comprobando…
        </Texto>
      </View>
    );
  }

  const decision = checkRouteAccess(sesion, ruta);
  if (!decision.allowed) {
    return <Redirect href={decision.redirectTo as Href} />;
  }
  // Con una contraseña temporal no se entra en ninguna zona hasta elegir la propia (SCRUM-278)
  if (sesion?.user.debeCambiarContrasena) {
    return <Redirect href={"/cambiar-contrasena" as Href} />;
  }
  return <>{children}</>;
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    centro: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
      backgroundColor: c.fondo,
    },
    texto: { fontSize: 20, color: c.texto },
  });
