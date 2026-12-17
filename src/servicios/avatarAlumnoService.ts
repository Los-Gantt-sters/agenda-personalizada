/**
 * Avatar del alumno, que cambia su tutor desde la ficha (37, lápiz junto al nombre): uno de los
 * emojis del catálogo (alumnos.icono_personal) o una foto o dibujo de su galería (alumnos.avatar_url,
 * que tapa el emoji donde se puede pintar una imagen).
 *
 * La imagen se redibuja a 320 px (sin los datos de la cámara) y se sube al bucket PÚBLICO
 * `avatares-alumnos`, porque la pantalla 02 (el alumno elige su tarjeta para entrar) se ve sin
 * sesión. Por eso la ventana pide no subir fotos de la cara. Cada alumno tiene su carpeta
 * (<id del alumno>/...) y solo su tutor o administración pueden subir y borrar en ella (migración
 * 20261217210000_avatar_alumno_imagen.sql). Al cambiar de avatar se borra la imagen anterior.
 *
 * Se guarda con la sesión del tutor: la política RLS de UPDATE de alumnos solo deja a su tutor (o a
 * administración). Si la fila no cambia (sin permiso) también es un fallo.
 */
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";
import {
  formatoDeSubida,
  MAX_BYTES_IMAGEN_ORIGINAL,
  nombreArchivoNuevo,
  reducirImagen,
  rutaEnBucketPublico,
  urlLocalDeImagen,
} from "./imagenesPublicas";

export const BUCKET_AVATARES_ALUMNOS = "avatares-alumnos";

/** Lado largo máximo de la foto del avatar: de sobra para la tarjeta de la 02 y la ficha. */
export const LADO_MAX_AVATAR = 320;

export const ERROR_GUARDAR_AVATAR = "No se ha podido guardar el avatar. Inténtalo otra vez.";
export const ERROR_FOTO_NO_VALIDA =
  "No se ha podido abrir esa imagen. Elige una foto o un dibujo en JPG, PNG o WebP.";
export const ERROR_FOTO_GRANDE = "La imagen es demasiado grande. Elige una de 25 MB como máximo.";

/** Lo que elige el tutor en la ventana: un emoji del catálogo o una imagen de la galería. */
export type EleccionAvatar = { icono: string } | { foto: Blob };

/** Avatar guardado: la foto que se ve ahora (null si es un emoji). */
export type ResultadoAvatar = { fotoUrl: string | null } | { error: string };

async function guardarFila(
  alumnoId: string,
  cambios: { icono_personal?: string; avatar_url: string | null },
): Promise<boolean> {
  const { data, error } = await supabase
    .from("alumnos")
    .update(cambios)
    .eq("id", alumnoId)
    .select("id");
  return !error && Boolean(data?.length);
}

/** Borra del bucket la imagen de avatar anterior (si era del bucket). Si falla solo ocupa sitio. */
async function borrarFoto(url: string | null | undefined): Promise<void> {
  const ruta = rutaEnBucketPublico(url, BUCKET_AVATARES_ALUMNOS);
  if (!ruta) return;
  try {
    await supabase.storage.from(BUCKET_AVATARES_ALUMNOS).remove([ruta]);
  } catch {
    // Sin red: se queda en el bucket
  }
}

/**
 * Guarda el avatar elegido. `fotoAnterior` es la imagen que tenía, para borrarla del bucket.
 * `reducir` solo se cambia en las pruebas. Sin Supabase (pruebas, demos) no hay nada que guardar:
 * con una foto devuelve su dirección local para pintarla.
 */
export async function cambiarAvatarAlumno(
  alumnoId: string,
  eleccion: EleccionAvatar,
  fotoAnterior: string | null = null,
  reducir: (original: Blob) => Promise<Blob | null> = (o) => reducirImagen(o, LADO_MAX_AVATAR),
): Promise<ResultadoAvatar> {
  if (!alumnoId) return { error: ERROR_GUARDAR_AVATAR };

  if ("icono" in eleccion) {
    if (!eleccion.icono) return { error: ERROR_GUARDAR_AVATAR };
    if (!supabaseConfigurado) return { fotoUrl: null };
    try {
      // El emoji sustituye a la foto, si tenía
      const ok = await guardarFila(alumnoId, { icono_personal: eleccion.icono, avatar_url: null });
      if (!ok) return { error: ERROR_GUARDAR_AVATAR };
    } catch {
      return { error: ERROR_GUARDAR_AVATAR };
    }
    await borrarFoto(fotoAnterior);
    return { fotoUrl: null };
  }

  if (eleccion.foto.size > MAX_BYTES_IMAGEN_ORIGINAL) return { error: ERROR_FOTO_GRANDE };
  const reducida = await reducir(eleccion.foto);
  if (!reducida || reducida.size <= 0) return { error: ERROR_FOTO_NO_VALIDA };
  if (!supabaseConfigurado) return { fotoUrl: urlLocalDeImagen(reducida) || null };

  const { contentType, extension } = formatoDeSubida(reducida);
  const ruta = `${alumnoId}/${nombreArchivoNuevo(extension)}`;
  try {
    const cubo = supabase.storage.from(BUCKET_AVATARES_ALUMNOS);
    const { error } = await cubo.upload(ruta, reducida, {
      contentType,
      // Cada imagen tiene un nombre nuevo y nunca se cambia: se puede guardar en caché
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) return { error: ERROR_GUARDAR_AVATAR };
    const url = cubo.getPublicUrl(ruta).data?.publicUrl;
    if (!url || !(await guardarFila(alumnoId, { avatar_url: url }))) {
      await cubo.remove([ruta]).catch(() => undefined);
      return { error: ERROR_GUARDAR_AVATAR };
    }
    await borrarFoto(fotoAnterior);
    return { fotoUrl: url };
  } catch {
    return { error: ERROR_GUARDAR_AVATAR };
  }
}
