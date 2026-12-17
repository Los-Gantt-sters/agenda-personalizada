/**
 * Imagen propia como icono de un aula (pantalla 48b · «Cambiar icono»). El administrador elige una
 * imagen de su ordenador; se redibuja más pequeña (así pierde también los datos de la cámara, como
 * la ubicación) y se sube al bucket `iconos-aulas`. Ese bucket es PÚBLICO porque la pantalla 01
 * (el alumno elige su clase) enseña los iconos sin sesión; solo administración puede subir y borrar
 * (migración 20261217200000_storage_iconos_aulas.sql). En aulas.icono_url se guarda la dirección
 * pública de la imagen.
 */
import { supabase } from "../lib/supabaseClient";
import {
  formatoDeSubida,
  MAX_BYTES_IMAGEN_ORIGINAL,
  nombreArchivoNuevo,
  reducirImagen,
  rutaEnBucketPublico,
} from "./imagenesPublicas";

export const BUCKET_ICONOS_AULAS = "iconos-aulas";

/** Lado largo máximo del icono subido: de sobra para la tarjeta más grande de la 01. */
export const LADO_MAX_ICONO_AULA = 512;

/** Imágenes más grandes que esto ni se intentan abrir. */
export const MAX_BYTES_ORIGINAL_ICONO = MAX_BYTES_IMAGEN_ORIGINAL;

export const ERROR_IMAGEN_NO_VALIDA =
  "No se ha podido abrir esa imagen. Elige una foto o un dibujo en JPG, PNG o WebP.";
export const ERROR_IMAGEN_GRANDE = "La imagen es demasiado grande. Elige una de 25 MB como máximo.";
export const ERROR_SUBIR_ICONO = "No se ha podido subir la imagen. Inténtalo otra vez.";

/** Redibuja la imagen con el lado largo de 512 px como mucho (ver reducirImagen). */
export function reducirIconoAula(original: Blob): Promise<Blob | null> {
  return reducirImagen(original, LADO_MAX_ICONO_AULA);
}

/**
 * Prepara y sube la imagen elegida. Devuelve su dirección pública, o el motivo en lectura fácil
 * si no se ha podido. `reducir` solo se cambia en las pruebas.
 */
export async function subirIconoAula(
  archivo: Blob,
  reducir: (original: Blob) => Promise<Blob | null> = reducirIconoAula,
): Promise<{ url: string } | { error: string }> {
  if (archivo.size > MAX_BYTES_ORIGINAL_ICONO) return { error: ERROR_IMAGEN_GRANDE };
  const reducida = await reducir(archivo);
  if (!reducida || reducida.size <= 0) return { error: ERROR_IMAGEN_NO_VALIDA };
  const { contentType, extension } = formatoDeSubida(reducida);
  const ruta = nombreArchivoNuevo(extension);
  try {
    const cubo = supabase.storage.from(BUCKET_ICONOS_AULAS);
    const { error } = await cubo.upload(ruta, reducida, {
      contentType,
      // Cada imagen tiene un nombre nuevo y nunca se cambia: se puede guardar en caché
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) return { error: ERROR_SUBIR_ICONO };
    const url = cubo.getPublicUrl(ruta).data?.publicUrl;
    return url ? { url } : { error: ERROR_SUBIR_ICONO };
  } catch {
    return { error: ERROR_SUBIR_ICONO };
  }
}

/** Ruta dentro del bucket si la dirección es de una imagen subida aquí; null si es de otro sitio. */
export function rutaIconoAula(url: string | null | undefined): string | null {
  return rutaEnBucketPublico(url, BUCKET_ICONOS_AULAS);
}

/**
 * Borra del bucket las imágenes que ya no usa ningún aula (se cambió el icono o se borró el aula).
 * Las direcciones que no son del bucket (ARASAAC) se ignoran. Si falla no pasa nada: la imagen
 * solo ocupa sitio.
 */
export async function borrarIconosAula(
  urls: readonly (string | null | undefined)[],
): Promise<void> {
  const rutas = [...new Set(urls.map(rutaIconoAula).filter((r): r is string => Boolean(r)))];
  if (!rutas.length) return;
  try {
    await supabase.storage.from(BUCKET_ICONOS_AULAS).remove(rutas);
  } catch {
    // Sin red: se quedan en el bucket
  }
}
