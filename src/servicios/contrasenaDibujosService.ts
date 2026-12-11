/**
 * Contraseña de dibujos que el tutor pone a su alumno (SCRUM-306). Solo su tutor o un admin pueden
 * cambiarla (política de actualización de public.alumnos). Al guardarla, el disparador de la base
 * crea o actualiza la cuenta con la que entra el alumno.
 */

import { supabase } from "../lib/supabaseClient";
import type { AlumnosResult } from "../tipos/alumnos";
import { DIBUJOS_CREDENCIAL_VISUAL } from "../tipos/estudiante";

export const ERROR_NO_ES_SU_ALUMNO = "No puedes cambiar la contraseña de este alumno.";
export const ERROR_GUARDAR_DIBUJOS = "No se ha podido guardar. Inténtalo otra vez.";

/** true o false según tenga dibujos; null si no se ha podido saber. No descarga los dibujos. */
export async function tieneContrasenaDibujos(alumnoId: string): Promise<boolean | null> {
  try {
    const { data, error } = await supabase
      .from("alumnos")
      .select("id")
      .eq("id", alumnoId)
      .not("secuencia_acceso", "is", null)
      .maybeSingle();
    return error ? null : Boolean(data);
  } catch {
    return null;
  }
}

export async function guardarContrasenaDibujos(
  alumnoId: string,
  slugs: string[],
): Promise<AlumnosResult<null>> {
  const emojis = slugs.map((s) => DIBUJOS_CREDENCIAL_VISUAL.find((d) => d.slug === s)?.icono);
  try {
    const { data, error } = await supabase
      .from("alumnos")
      .update({ secuencia_acceso: emojis })
      .eq("id", alumnoId)
      .select("id");
    if (error) return { success: false, error: ERROR_GUARDAR_DIBUJOS };
    // Sin permiso, la base no da error: simplemente no cambia ninguna fila
    if (!data?.length) return { success: false, error: ERROR_NO_ES_SU_ALUMNO };
    return { success: true, data: null };
  } catch {
    return { success: false, error: ERROR_GUARDAR_DIBUJOS };
  }
}
