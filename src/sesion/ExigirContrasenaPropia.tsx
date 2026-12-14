// Quien entra con una contraseña temporal no usa la app hasta elegir la suya (SCRUM-278). Va en la
// raíz y no en cada zona porque las rutas de tutor y familia no usan ZonaProtegida.
import { useEffect } from "react";
import { usePathname, useRouter, type Href } from "expo-router";

import { useSesion } from "./SesionProvider";

const RUTA_CAMBIO = "/cambiar-contrasena";

export function ExigirContrasenaPropia() {
  const { sesion } = useSesion();
  const ruta = usePathname();
  const router = useRouter();
  const pendiente = Boolean(sesion?.user.debeCambiarContrasena) && ruta !== RUTA_CAMBIO;

  useEffect(() => {
    if (pendiente) router.replace(RUTA_CAMBIO as Href);
  }, [pendiente, ruta, router]);

  return null;
}
