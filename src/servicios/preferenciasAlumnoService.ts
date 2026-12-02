/**
 * Carga y guardado persistente de preferencias del alumno (pantallas 16-26):
 * - En local mediante AsyncStorage (funciona también en alumnos demo o sin conexión).
 * - En Supabase mediante `public.preferencias_alumnos` y la función
 *   `public.guardar_preferencias_alumno` (con respaldo en columnas tipadas y `guardar_vista_agenda`).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ModoBarridoPulsador } from "../componentes/barrido-pulsadores/tiposBarrido";
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";
import {
  normalizarPreferencias,
  type FormaBoton,
  type PreferenciasApariencia,
  type TamanoBoton,
  type TamanoLetra,
} from "../preferencias/opciones";
import type { NombreTema } from "../temas";
import { esIdDeAlumnoReal, guardarVistaAgenda } from "./destinoAgendaAlumno";

const PREFIJO_CLAVE_LOCAL = "agensible:preferencias:v1";

interface FilaPreferenciasBd {
  tema_color?: string | null;
  paleta?: string | null;
  tamano_letra?: string | null;
  letra?: string | null;
  tamano_botones?: string | null;
  botones?: string | null;
  forma_botones?: string | null;
  vista_agenda?: string | null;
  tipo_representacion?: string | null;
  reloj_visual_activo?: boolean | null;
  avisos?: string | null;
  avisos_solo_visuales?: boolean | null;
  modo_pulsacion?: string | null;
  configuracion_apariencia?: Record<string, unknown> | null;
}

export function clavePreferenciasLocales(alumnoId?: string | null): string {
  const id = alumnoId?.trim();
  return id ? `${PREFIJO_CLAVE_LOCAL}:${id}` : `${PREFIJO_CLAVE_LOCAL}:general`;
}

function temaDesdeBd(temaColor?: string | null, paleta?: string | null): NombreTema | undefined {
  const raw = (temaColor ?? paleta ?? "").toLowerCase();
  if (raw === "oscuro") return "oscuro";
  if (raw === "alto_contraste" || raw === "altocontrasteoscuro") return "altoContrasteOscuro";
  if (raw === "altocontrasteclaro") return "altoContrasteClaro";
  if (raw === "pastel") return "pastel";
  if (raw === "claro") return "claro";
  return undefined;
}

function temaABd(tema: NombreTema): "claro" | "oscuro" | "pastel" | "alto_contraste" {
  if (tema === "oscuro") return "oscuro";
  if (tema === "altoContrasteClaro" || tema === "altoContrasteOscuro") return "alto_contraste";
  if (tema === "pastel") return "pastel";
  return "claro";
}

function tamanoLetraDesdeBd(valor?: string | null): TamanoLetra | undefined {
  if (valor === "normal" || valor === "grande") return valor;
  if (valor === "gigante") return "extra";
  return undefined;
}

function tamanoLetraABd(valor: TamanoLetra): "normal" | "grande" | "gigante" {
  return valor === "extra" ? "gigante" : valor;
}

function tamanoBotonDesdeBd(valor?: string | null): TamanoBoton | undefined {
  if (valor === "normal") return "M";
  if (valor === "grande") return "L";
  if (valor === "gigante") return "XL";
  return undefined;
}

function tamanoBotonABd(valor: TamanoBoton): "normal" | "grande" | "gigante" {
  if (valor === "M") return "normal";
  if (valor === "XL") return "gigante";
  return "grande";
}

function formaBotonDesdeBd(valor?: string | null): FormaBoton | undefined {
  if (valor === "cuadrado") return "square";
  if (valor === "redondeado") return "round";
  if (valor === "circular") return "pill";
  return undefined;
}

function formaBotonABd(valor: FormaBoton): "cuadrado" | "redondeado" | "circular" {
  if (valor === "square") return "cuadrado";
  if (valor === "pill") return "circular";
  return "redondeado";
}

function modoPulsacionABd(modo: ModoBarridoPulsador): "simple" | "mantener" | "sostenida" {
  if (modo === "desactivado") return "simple";
  if (modo === "automatico") return "sostenida";
  return "mantener";
}

/** Convierte una fila de `preferencias_alumnos` en `PreferenciasApariencia` normalizada. */
export function preferenciasDesdeFilaBd(fila: FilaPreferenciasBd): PreferenciasApariencia {
  const extra =
    fila.configuracion_apariencia && typeof fila.configuracion_apariencia === "object"
      ? fila.configuracion_apariencia
      : {};

  const combinado: Record<string, unknown> = {
    tema: temaDesdeBd(fila.tema_color, fila.paleta),
    tamanoLetra: tamanoLetraDesdeBd(fila.tamano_letra ?? fila.letra),
    tamanoBoton: tamanoBotonDesdeBd(fila.tamano_botones ?? fila.botones),
    forma: formaBotonDesdeBd(fila.forma_botones),
    vistaAgenda:
      fila.vista_agenda === "semanal"
        ? "semanal"
        : fila.vista_agenda === "diaria"
          ? "diaria"
          : undefined,
    reloj:
      typeof fila.reloj_visual_activo === "boolean"
        ? fila.reloj_visual_activo
          ? "si"
          : "no"
        : undefined,
    avisoPrevio:
      typeof fila.avisos === "string" ? (fila.avisos === "ninguno" ? "no" : "si") : undefined,
    ...extra,
  };

  return normalizarPreferencias(combinado);
}

async function leerPreferenciasLocales(
  alumnoId?: string | null,
): Promise<PreferenciasApariencia | null> {
  try {
    const crudo = await AsyncStorage.getItem(clavePreferenciasLocales(alumnoId));
    if (!crudo) return null;
    return normalizarPreferencias(JSON.parse(crudo));
  } catch {
    return null;
  }
}

async function escribirPreferenciasLocales(
  preferencias: PreferenciasApariencia,
  alumnoId?: string | null,
): Promise<boolean> {
  try {
    await AsyncStorage.setItem(clavePreferenciasLocales(alumnoId), JSON.stringify(preferencias));
    return true;
  } catch {
    return false;
  }
}

/**
 * Carga las preferencias del alumno desde Supabase (si tiene UUID real y sesión)
 * o desde el almacenamiento local del dispositivo.
 */
export async function cargarPreferenciasPersistidas(
  alumnoId?: string | null,
): Promise<PreferenciasApariencia | null> {
  if (alumnoId && esIdDeAlumnoReal(alumnoId) && supabaseConfigurado) {
    try {
      const { data, error } = await supabase
        .from("preferencias_alumnos")
        .select("*")
        .eq("alumno_id", alumnoId)
        .maybeSingle();

      if (!error && data) {
        const normalizadas = preferenciasDesdeFilaBd(data as FilaPreferenciasBd);
        await escribirPreferenciasLocales(normalizadas, alumnoId);
        return normalizadas;
      }
    } catch {
      // Si falla la consulta remota se usa la copia local si existe.
    }
  }

  return leerPreferenciasLocales(alumnoId);
}

/**
 * Guarda las preferencias en local (AsyncStorage) y, si el alumno tiene UUID real y
 * Supabase está configurado, también en `public.preferencias_alumnos`.
 */
export async function guardarPreferenciasPersistidas(
  preferencias: PreferenciasApariencia,
  alumnoId?: string | null,
): Promise<{ local: boolean; remoto: boolean }> {
  const local = await escribirPreferenciasLocales(preferencias, alumnoId);
  let remoto = false;

  if (alumnoId && esIdDeAlumnoReal(alumnoId) && supabaseConfigurado) {
    try {
      const { data, error } = await supabase.rpc("guardar_preferencias_alumno", {
        p_alumno: alumnoId,
        p_datos: preferencias as unknown as Record<string, unknown>,
      });

      if (!error && data === true) {
        remoto = true;
      } else {
        // Respaldo compatible si la migración RPC aún no estuviera aplicada en remoto.
        const temaBd = temaABd(preferencias.tema);
        const letraBd = tamanoLetraABd(preferencias.tamanoLetra);
        const botonBd = tamanoBotonABd(preferencias.tamanoBoton);
        const formaBd = formaBotonABd(preferencias.forma);
        const tipoReprBd =
          preferencias.formatoTarea === "fotoReal"
            ? "foto"
            : preferencias.formatoTarea === "video"
              ? "video"
              : "pictograma";

        const { error: errorUpsert } = await supabase.from("preferencias_alumnos").upsert(
          {
            alumno_id: alumnoId,
            tema_color: temaBd,
            paleta: temaBd,
            tamano_letra: letraBd,
            letra: letraBd,
            tamano_botones: botonBd,
            botones: botonBd,
            forma_botones: formaBd,
            vista_agenda: preferencias.vistaAgenda,
            tipo_representacion: tipoReprBd,
            reloj_visual_activo: preferencias.reloj === "si",
            avisos: preferencias.avisoPrevio === "si" ? "combinado" : "ninguno",
            avisos_solo_visuales: preferencias.avisoPrevio === "no",
            modo_pulsacion: modoPulsacionABd(preferencias.modoBarrido),
          },
          { onConflict: "alumno_id" },
        );

        if (!errorUpsert) {
          remoto = true;
        } else {
          remoto = await guardarVistaAgenda(alumnoId, preferencias.vistaAgenda);
        }
      }
    } catch {
      remoto = false;
    }
  }

  return { local, remoto };
}
