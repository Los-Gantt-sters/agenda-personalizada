/**
 * Utilidades para las imágenes que se suben a un bucket PÚBLICO de Storage: los iconos de aula
 * (iconos-aulas) y los avatares de los alumnos (avatares-alumnos). Las dos se ven en la pantalla
 * de entrar, antes de iniciar sesión.
 */
import { Platform } from "react-native";

import { medidasReducidas } from "./compresionMultimedia";

/** Imágenes más grandes que esto ni se intentan abrir. */
export const MAX_BYTES_IMAGEN_ORIGINAL = 25 * 1024 * 1024;

/**
 * Redibuja la imagen con el lado largo de `ladoMax` px como mucho (solo en web). Al redibujarla
 * pierde los datos de la cámara, como la ubicación. Sale en WebP si el navegador sabe hacerlo y si
 * no en PNG; los dos conservan la transparencia. null si no se puede abrir (no es una imagen,
 * formato raro o app nativa).
 */
export async function reducirImagen(original: Blob, ladoMax: number): Promise<Blob | null> {
  if (
    Platform.OS !== "web" ||
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return null;
  }
  try {
    const imagen = await createImageBitmap(original);
    const { ancho, alto } = medidasReducidas(imagen.width, imagen.height, ladoMax);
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

/** Tipo y extensión con los que se sube una imagen reducida (WebP o, si no, PNG). */
export function formatoDeSubida(imagen: Blob): { contentType: string; extension: string } {
  return imagen.type === "image/webp"
    ? { contentType: "image/webp", extension: "webp" }
    : { contentType: "image/png", extension: "png" };
}

/** Nombre de archivo nuevo y difícil de adivinar («1765970000000-k3j9x2a1.webp»). */
export function nombreArchivoNuevo(extension: string): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`;
}

/**
 * Ruta dentro de `bucket` si la dirección es de una imagen pública de ese bucket; null si es de
 * otro sitio (ARASAAC, otro bucket…).
 */
export function rutaEnBucketPublico(url: string | null | undefined, bucket: string): string | null {
  if (!url) return null;
  const marca = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marca);
  if (i < 0) return null;
  const ruta = decodeURIComponent(url.slice(i + marca.length).split(/[?#]/)[0]);
  return ruta || null;
}

/**
 * Dirección local («blob:…») para enseñar una imagen elegida antes de subirla. "" si no se puede
 * (app nativa o pruebas).
 */
export function urlLocalDeImagen(imagen: Blob): string {
  try {
    return typeof URL.createObjectURL === "function" ? URL.createObjectURL(imagen) : "";
  } catch {
    return "";
  }
}

/** Suelta una dirección local de urlLocalDeImagen. */
export function soltarUrlLocal(url: string | null | undefined): void {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Nada que soltar
  }
}
