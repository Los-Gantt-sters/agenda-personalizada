/**
 * Imagen propia como icono de un aula (pantalla 48b · «Cambiar icono»). El administrador elige una
 * imagen de su ordenador; se redibuja más pequeña (así pierde también los datos de la cámara, como
 * la ubicación) y se sube al bucket `iconos-aulas`. Ese bucket es PÚBLICO porque la pantalla 01
 * (el alumno elige su clase) enseña los iconos sin sesión; solo administración puede subir y borrar
 * (migración 20261217200000_storage_iconos_aulas.sql). En aulas.icono_url se guarda la dirección
 * pública de la imagen.
 */
import { Platform } from "react-native";

import { supabase } from "../lib/supabaseClient";
import { medidasReducidas } from "./compresionMultimedia";

export const BUCKET_ICONOS_AULAS = "iconos-aulas";

/** Lado largo máximo del icono subido: de sobra para la tarjeta más grande de la 01. */
export const LADO_MAX_ICONO_AULA = 512;

/** Imágenes más grandes que esto ni se intentan abrir. */
export const MAX_BYTES_ORIGINAL_ICONO = 25 * 1024 * 1024;

export const ERROR_IMAGEN_NO_VALIDA =
  "No se ha podido abrir esa imagen. Elige una foto o un dibujo en JPG, PNG o WebP.";
export const ERROR_IMAGEN_GRANDE = "La imagen es demasiado grande. Elige una de 25 MB como máximo.";
export const ERROR_SUBIR_ICONO = "No se ha podido subir la imagen. Inténtalo otra vez.";

/**
 * Redibuja la imagen con el lado largo de 512 px como mucho (solo en web). Sale en WebP si el
 * navegador sabe hacerlo y si no en PNG; los dos conservan la transparencia. null si no se puede
 * abrir (no es una imagen, formato raro o app nativa).
 */
export async function reducirIconoAula(original: Blob): Promise<Blob | null> {
  if (
    Platform.OS !== "web" ||
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return null;
  }
  try {
    const imagen = await createImageBitmap(original);
    const { ancho, alto } = medidasReducidas(imagen.width, imagen.height, LADO_MAX_ICONO_AULA);
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(imagen, 0, 0, ancho, alto);
    imagen.close?.();
    return await new Promise<Blob | null>((resolver) =>
      lienzo.toBlob(resolver, "image/webp", 0.85),
    );
  } catch {
    return null;
  }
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
  const webp = reducida.type === "image/webp";
  const ruta = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${webp ? "webp" : "png"}`;
  try {
    const cubo = supabase.storage.from(BUCKET_ICONOS_AULAS);
    const { error } = await cubo.upload(ruta, reducida, {
      contentType: webp ? "image/webp" : "image/png",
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

const MARCA_BUCKET = `/storage/v1/object/public/${BUCKET_ICONOS_AULAS}/`;

/** Ruta dentro del bucket si la dirección es de una imagen subida aquí; null si es de otro sitio. */
export function rutaIconoAula(url: string | null | undefined): string | null {
  if (!url) return null;
  const i = url.indexOf(MARCA_BUCKET);
  if (i < 0) return null;
  const ruta = decodeURIComponent(url.slice(i + MARCA_BUCKET.length).split(/[?#]/)[0]);
  return ruta || null;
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
