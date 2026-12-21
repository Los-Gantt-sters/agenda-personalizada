// Envoltorio común de todas las pantallas (mejoras de la profesora, noviembre de 2026):
// - Cabecera arriba con el nombre de la pantalla: el alumno sabe siempre dónde está.
// - Barra abajo, siempre igual y en el mismo sitio: «Ayuda» a la izquierda, «Atrás» y «Adelante»
//   en el centro y «Preferencias» a la derecha. Así no hay que buscar los botones en cada pantalla
//   y quien tiene dificultades motoras los encuentra siempre a la misma distancia.
// - En medio, el contenido: cabe en una sola pantalla, sin scroll.
// - SCRUM-230: «Ayuda» y «Preferencias» SOLO salen con un alumno con sesión iniciada (nunca en
//   01-05 ni con tutor, familia, administración o cocina; ver useBotonesAlumno). «Preferencias»
//   lleva siempre al menú 16 (/preferencias), si su tutor se lo permite en 26d. «Ayuda» la pinta
//   ProveedorNecesidades como pantalla completa encima de todo.
// - sinAyuda y sinAccesibilidad quitan además esos botones en pantallas concretas (las de entrar y
//   el propio menú 16). Los huecos se quedan vacíos.
// - En las pantallas de entrar (clase, foto y contraseña) no hay «Ayuda» (sinAyuda): el hueco se
//   queda vacío para que las flechas sigan en el centro.
// - En el navegador, la pestaña lleva el nombre de la pantalla («Mi agenda · Agensible»), no el de
//   la ruta («index»).
import { useCallback, useEffect, type ReactNode } from "react";
import { Platform, View, type LayoutChangeEvent } from "react-native";
import { useRouter } from "expo-router";

import { BotonNecesidades } from "../necesidades/BotonNecesidades";
import { useNecesidadesOpcional } from "../necesidades/ProveedorNecesidades";
import { usePreferenciasOpcional } from "../preferencias/PreferenciasProvider";
import { ALTO_BOTON_BARRA, ANCHO_BOTON_LADO, BotonBarra, MarcoPantalla } from "./MarcoPantalla";
import { useBotonesAlumno } from "./useBotonesAlumno";

/** Menú de Preferencias (16). */
export const RUTA_PREFERENCIAS = "/preferencias";

export { ALTO_BOTON_BARRA, BotonBarra } from "./MarcoPantalla";

export interface PantallaProps {
  /** Nombre de la pantalla, en pocas palabras («¿Cuál es tu clase?», «Mi agenda»...). */
  titulo: string;
  /** Dibujo que acompaña al título (pictograma, forma de la clase, foto del alumno...). */
  simbolo?: ReactNode;
  /** Algo a la derecha de la cabecera: la fecha, el logo del colegio... */
  derecha?: ReactNode;
  /**
   * Qué hace «Atrás». Si no se indica, vuelve a la pantalla anterior cuando la hay; con null, el
   * botón se ve pero está desactivado (p. ej. en la primera pantalla).
   */
  alAtras?: (() => void) | null;
  /** Qué hace «Adelante». Sin indicar o con null está desactivado. */
  alAdelante?: (() => void) | null;
  /** Nombre que lee la ayuda de voz para «Atrás» (p. ej. «Atrás, no soy yo»). */
  etiquetaAtras?: string;
  etiquetaAdelante?: string;
  /** Texto visible de «Adelante» cuando avanzar es una acción concreta («Entrar»). */
  textoAdelante?: string;
  /** HU-10: «Adelante» en verde («Terminar tarea» en el último paso). */
  adelanteVerde?: boolean;
  /** Sonido suave al pulsar Atrás y Adelante (pantallas del alumno, T-01.3). */
  conSonido?: boolean;
  /** Sin botón «Ayuda» (pantallas de entrar). El hueco se queda para no mover las flechas. */
  sinAyuda?: boolean;
  /** Sin botón «Preferencias» (p. ej. en el propio menú 16). El hueco se queda para no mover las flechas. */
  sinAccesibilidad?: boolean;
  /**
   * Botón «Preferencias» abajo a la derecha para un adulto, que cambia así su propia interfaz
   * (colores, letra y botones): p. ej. el tutor en su panel. Sale aunque haya `sinAccesibilidad`.
   */
  alAbrirPreferencias?: () => void;
  /** Botón adicional junto a «Atrás» y «Adelante» en la barra inferior. */
  centroExtra?: ReactNode;
  /**
   * Si el contenido se puede desplazar cuando no cabe (ver MarcoPantalla). Sin indicar: sí para los
   * adultos. Con false, el contenido tiene justo el hueco de la pantalla, p. ej. la agenda.
   */
  desplazable?: boolean;
  children: ReactNode;
  testID?: string;
}

/** Nombre de la app detrás del de cada pantalla en la pestaña del navegador. */
const NOMBRE_APP = "Agensible";

/**
 * Pone el nombre de la pantalla en la pestaña del navegador al aparecer y al cambiar de título.
 * Devuelve el manejador de onLayout: al volver con «Atrás», la pantalla anterior sigue montada y
 * solo se vuelve a ver (pasa de medir 0 a medir algo), así que también se pone ahí.
 */
function useTituloPestana(titulo: string) {
  const poner = useCallback(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.title = `${titulo} · ${NOMBRE_APP}`;
    }
  }, [titulo]);
  useEffect(() => poner(), [poner]);
  return useCallback(
    (e: LayoutChangeEvent) => {
      if (e.nativeEvent.layout.width > 0) poner();
    },
    [poner],
  );
}

export function Pantalla({
  titulo,
  simbolo,
  derecha,
  alAtras,
  alAdelante,
  etiquetaAtras = "Atrás",
  etiquetaAdelante,
  textoAdelante = "Adelante",
  adelanteVerde = false,
  conSonido = false,
  sinAyuda = false,
  sinAccesibilidad = false,
  alAbrirPreferencias,
  centroExtra,
  desplazable,
  children,
  testID,
}: PantallaProps) {
  const router = useRouter();
  const necesidades = useNecesidadesOpcional();
  const prefs = usePreferenciasOpcional();
  const { conAyuda, conPreferencias } = useBotonesAlumno();
  const canal = prefs?.preferencias.canal ?? "ambos";
  const alMedir = useTituloPestana(titulo);

  // Atrás por defecto: la pantalla anterior, si la hay (al entrar con «replace» no la hay).
  const puedeVolver = typeof router?.canGoBack === "function" ? router.canGoBack() : false;
  const atras = alAtras === null ? null : (alAtras ?? (puedeVolver ? () => router.back() : null));

  return (
    <View style={{ flex: 1 }} onLayout={alMedir}>
      <View style={{ flex: 1 }}>
        <MarcoPantalla
          titulo={titulo}
          simbolo={simbolo}
          derecha={derecha}
          atras={atras}
          adelante={alAdelante}
          etiquetaAtras={etiquetaAtras}
          etiquetaAdelante={etiquetaAdelante}
          textoAdelante={textoAdelante}
          adelanteVerde={adelanteVerde}
          conSonido={conSonido}
          centroExtra={centroExtra}
          desplazable={desplazable}
          testID={testID}
          barraIzquierda={
            necesidades && conAyuda && !sinAyuda ? (
              <BotonNecesidades
                onPress={necesidades.abrirModalNecesidades}
                variante={necesidades.varianteBoton}
                canal={canal}
                tamanio={ALTO_BOTON_BARRA}
                enBarra={{ ancho: ANCHO_BOTON_LADO, alto: ALTO_BOTON_BARRA }}
                testID="btn-necesidades"
              />
            ) : null
          }
          barraDerecha={
            alAbrirPreferencias ? (
              <BotonBarra
                icono="accesibilidad"
                texto="Preferencias"
                etiqueta="Mis preferencias: colores, letra y botones"
                canal={canal}
                alPulsar={alAbrirPreferencias}
                ancho={ANCHO_BOTON_LADO}
                textoPequeno
                testID="btn-barra-preferencias"
              />
            ) : // Hacen falta las preferencias (si no, no hay nada que configurar) y, por SCRUM-230,
            // un alumno con sesión al que el tutor le deje cambiarlas.
            prefs && conPreferencias && !sinAccesibilidad ? (
              <BotonBarra
                icono="accesibilidad"
                texto="Preferencias"
                etiqueta="Preferencias: cómo se ve la app"
                canal={canal}
                alPulsar={() => router.push(RUTA_PREFERENCIAS)}
                ancho={ANCHO_BOTON_LADO}
                textoPequeno
                testID="btn-barra-preferencias"
              />
            ) : null
          }
        >
          {children}
        </MarcoPantalla>
      </View>
    </View>
  );
}
