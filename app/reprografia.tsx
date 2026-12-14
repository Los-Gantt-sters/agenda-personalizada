/**
 * Ruta `/reprografia` — Pantalla 12 (Encargo de Reprografía paso a paso para Alumno PTVAL)
 * (HU-14 / SCRUM-108 · Revisión integral interfaz Alumno).
 */

import React from "react";
import { Redirect, Stack, useRouter } from "expo-router";
import { supabaseConfigurado } from "../src/lib/supabaseClient";
import { PantallaReprografia12 } from "../src/componentes/reprografia";
import { useNecesidadesOpcional } from "../src/necesidades";

/**
 * Pantalla de ruta Expo Router para la ejecución paso a paso de un encargo de Reprografía (12).
 * @returns Vista de la Pantalla 12 conectada con navegación, Ayuda (14) y Preferencias (16)
 */
export default function ReprografiaScreen() {
  const router = useRouter();
  const necesidades = useNecesidadesOpcional();

  // Sus pasos están escritos en el código, no en la base: con Supabase no se abre.
  if (supabaseConfigurado) return <Redirect href="/" />;

  return (
    <>
      <Stack.Screen options={{ title: "Reprografía" }} />
      <PantallaReprografia12
        alVolverAgenda={() => (router.canGoBack?.() ? router.back() : router.replace("/agenda"))}
        alTerminarTarea={() => (router.canGoBack?.() ? router.back() : router.replace("/agenda"))}
        alPedirAyuda={() => necesidades?.abrirModalNecesidades()}
        alAbrirPreferencias={() => router.push("/preferencias")}
      />
    </>
  );
}
