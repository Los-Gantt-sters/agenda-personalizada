/**
 * Preferencias de un adulto (tutor, familia...) para su propia interfaz: colores, letra y botones.
 * Son de esa persona, no del alumnado ni del dispositivo:
 * - Se guardan en su cuenta de Supabase Auth (`user_metadata.preferencias_apariencia`), para que las
 *   tenga igual en la tableta y en el ordenador. El rol no sale de ahí (sale de `perfiles`,
 *   SCRUM-280), así que cambiarlas no da ningún permiso.
 * - Con una copia en el dispositivo (AsyncStorage, una clave por usuario) por si no hay conexión.
 * Lo demás de las Preferencias (qué se ve en las tareas, agenda, reloj, ayudas...) es del alumnado y
 * no se guarda aquí.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";
import {
  PREFERENCIAS_POR_DEFECTO,
  normalizarPreferencias,
  type PreferenciasApariencia,
} from "../preferencias/opciones";

const PREFIJO_CLAVE_LOCAL = "agensible:preferencias-usuario:v1";
const CLAVE_METADATOS = "preferencias_apariencia";

/** Lo que un adulto puede cambiar de su interfaz. */
export type AparienciaAdulto = Pick<
  PreferenciasApariencia,
  "tema" | "fuente" | "tamanoLetra" | "caja" | "tamanoBoton" | "forma"
>;

export function clavePreferenciasUsuario(usuarioId: string): string {
  return `${PREFIJO_CLAVE_LOCAL}:${usuarioId}`;
}

/** Saca la apariencia de unas preferencias (sin lo que es del alumnado). */
export function aparienciaAdultoDe(crudo: unknown): AparienciaAdulto {
  const p = normalizarPreferencias(crudo);
  return {
    tema: p.tema,
    fuente: p.fuente,
    tamanoLetra: p.tamanoLetra,
    caja: p.caja,
    tamanoBoton: p.tamanoBoton,
    forma: p.forma,
  };
}

/** Preferencias completas de un adulto: su apariencia y, en lo demás, las de siempre. */
export function preferenciasDeAdulto(crudo: unknown): PreferenciasApariencia {
  return normalizarPreferencias({ ...PREFERENCIAS_POR_DEFECTO, ...aparienciaAdultoDe(crudo) });
}

async function leerLocal(usuarioId: string): Promise<PreferenciasApariencia | null> {
  try {
    const crudo = await AsyncStorage.getItem(clavePreferenciasUsuario(usuarioId));
    return crudo ? preferenciasDeAdulto(JSON.parse(crudo)) : null;
  } catch {
    return null;
  }
}

async function escribirLocal(usuarioId: string, apariencia: AparienciaAdulto): Promise<boolean> {
  try {
    await AsyncStorage.setItem(clavePreferenciasUsuario(usuarioId), JSON.stringify(apariencia));
    return true;
  } catch {
    return false;
  }
}

/**
 * Carga las preferencias del adulto con sesión: las de su cuenta y, si no se puede, la copia del
 * dispositivo. Devuelve null si nunca las ha cambiado.
 */
export async function cargarPreferenciasUsuario(
  usuarioId: string,
): Promise<PreferenciasApariencia | null> {
  if (supabaseConfigurado) {
    try {
      const { data, error } = await supabase.auth.getUser();
      const usuario = data?.user;
      const guardadas =
        !error && usuario?.id === usuarioId ? usuario.user_metadata?.[CLAVE_METADATOS] : undefined;
      if (guardadas && typeof guardadas === "object") {
        const apariencia = aparienciaAdultoDe(guardadas);
        await escribirLocal(usuarioId, apariencia);
        return preferenciasDeAdulto(apariencia);
      }
    } catch {
      // Sin conexión se usa la copia del dispositivo.
    }
  }
  return leerLocal(usuarioId);
}

/** Guarda la apariencia del adulto con sesión en el dispositivo y en su cuenta. */
export async function guardarPreferenciasUsuario(
  preferencias: PreferenciasApariencia,
  usuarioId: string,
): Promise<{ local: boolean; remoto: boolean }> {
  const apariencia = aparienciaAdultoDe(preferencias);
  const local = await escribirLocal(usuarioId, apariencia);
  let remoto = false;
  if (supabaseConfigurado) {
    try {
      // Solo si la cuenta abierta es la suya (no se guardan en la de otro que haya entrado después)
      const { data } = await supabase.auth.getSession();
      if (data?.session?.user.id === usuarioId) {
        const { error } = await supabase.auth.updateUser({
          data: { [CLAVE_METADATOS]: apariencia },
        });
        remoto = !error;
      }
    } catch {
      remoto = false;
    }
  }
  return { local, remoto };
}
