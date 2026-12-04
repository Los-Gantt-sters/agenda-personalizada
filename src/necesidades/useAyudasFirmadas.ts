// Imagen de las ayudas de Mi biblioteca en la 14 y en la 26 (SCRUM-304, historia SCRUM-302).
// La ayuda guarda una URL firmada que caduca y la ruta del archivo (rutaStorage). Al pintar, se pide
// una URL nueva desde la ruta. Si no se puede (el adulto borró el pictograma o no hay permiso), la
// ayuda se queda sin imagen (imagenUrl vacía) y la pantalla enseña solo su texto.
// Las de ARASAAC no se tocan. Sin Supabase configurado (demo y pruebas) tampoco se firma nada.
import { useEffect, useMemo, useState } from "react";

import { supabaseConfigurado } from "../lib/supabaseClient";
import { firmarRutaPictogramaPropio } from "../servicios/bibliotecaPictogramasService";
import type { AyudaElegida } from "./tipos";

type Firmar = (ruta: string) => Promise<string | null>;

/** true si la ayuda es de Mi biblioteca y trae la ruta de su archivo. */
export function hayQueFirmar(ayuda: AyudaElegida): boolean {
  return ayuda.origen === "biblioteca" && Boolean(ayuda.rutaStorage);
}

/**
 * Las mismas ayudas, con la URL de las de Mi biblioteca recién firmada. Mientras llega la firma se
 * usa la URL guardada. `firmar` y `activo` se pueden cambiar en las pruebas.
 */
export function useAyudasFirmadas(
  ayudas: readonly AyudaElegida[],
  firmar: Firmar = firmarRutaPictogramaPropio,
  activo: boolean = supabaseConfigurado,
): readonly AyudaElegida[] {
  // ruta → URL nueva, o null si no se ha podido firmar.
  const [firmadas, setFirmadas] = useState<Readonly<Record<string, string | null>>>({});
  const rutas = useMemo(
    () => [...new Set(ayudas.filter(hayQueFirmar).map((a) => a.rutaStorage as string))],
    [ayudas],
  );
  const clave = rutas.join("|");

  useEffect(() => {
    if (!activo || rutas.length === 0) return;
    let vigente = true;
    Promise.all(rutas.map(async (ruta) => [ruta, await firmar(ruta)] as const)).then(
      (resultado) => {
        if (vigente) setFirmadas((antes) => ({ ...antes, ...Object.fromEntries(resultado) }));
      },
    );
    return () => {
      vigente = false;
    };
    // Solo cuando cambian las rutas (no cada vez que llega un array nuevo con las mismas).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, activo, firmar]);

  return useMemo(
    () =>
      ayudas.map((ayuda) => {
        if (!hayQueFirmar(ayuda)) return ayuda;
        const ruta = ayuda.rutaStorage as string;
        if (!(ruta in firmadas)) return ayuda;
        return { ...ayuda, imagenUrl: firmadas[ruta] ?? "" };
      }),
    [ayudas, firmadas],
  );
}
