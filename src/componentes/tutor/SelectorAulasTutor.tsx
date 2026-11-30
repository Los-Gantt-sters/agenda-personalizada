/**
 * Pantalla 35 — Mis alumnos · Elegir clase (SCRUM-233 / SCRUM-252 · T-TUT.1).
 * Muestra a la vez, en una cuadrícula de 3 x 3, las aulas de las que es tutor quien ha iniciado
 * sesión (SCRUM-305); si tiene más de 9, pasan de página como en la pantalla 01, sin scroll.
 * En la barra inferior solo aparecen los botones centrales «Atrás» y «Adelante» (MarcoPantalla),
 * sin botones de Ayuda ni Preferencias de alumno.
 */

import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { MarcoPantalla } from "../../pantalla/MarcoPantalla";
import type { Paleta } from "../../temas";
import { FORMA, Icono, Texto, useApariencia, useEstilos } from "../../ui";
import { CuadriculaPaginada } from "../autenticacion/CuadriculaPaginada";
import { AULAS_TUTOR, type AulaTutor } from "./datosAulasTutor";
import { IconoAulaTutor } from "./IconoAulaTutor";

export interface SelectorAulasTutorProps {
  /** Nombre del tutor autenticado para la insignia superior. */
  nombreTutor?: string;
  /** Lista de aulas a mostrar (por defecto las 9 clases de ejemplo). */
  aulas?: AulaTutor[];
  /** Mensaje en lugar de las aulas: cargando, error o el tutor no tiene aulas. */
  aviso?: string | null;
  /** Se invoca al tocar una de las 9 clases para abrir la Pantalla 36. */
  alElegirAula: (aulaId: string) => void;
  /** Acción del botón «Atrás» de la barra inferior. */
  alAtras?: (() => void) | null;
  /** Acción del botón «Adelante» de la barra inferior. */
  alAdelante?: (() => void) | null;
  /** Acción para cerrar sesión y volver al inicio. */
  alCerrarSesion?: () => void;
}

/**
 * Renderiza la Pantalla 35 del Tutor con las 9 clases simultáneas sin paginación.
 * @param props Propiedades de configuración y navegación de la Pantalla 35
 * @returns Componente visual de selección de clase
 */
export function SelectorAulasTutor({
  nombreTutor = "María Carmen",
  aulas = AULAS_TUTOR,
  aviso = null,
  alElegirAula,
  alAtras = null,
  alAdelante = null,
  alCerrarSesion,
}: SelectorAulasTutorProps) {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);

  const derecha = (
    <View style={estilos.cabeceraDerecha}>
      <View style={estilos.insigniaRol} testID="insignia-tutor-35">
        <Texto style={estilos.textoInsigniaRol}>{`Tutor · ${nombreTutor}`}</Texto>
      </View>
      {alCerrarSesion ? (
        <Pressable
          testID="boton-salir-35"
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión y salir"
          onPress={alCerrarSesion}
          style={({ pressed }) => [estilos.botonSalir, pressed && estilos.pulsado]}
        >
          <Icono nombre="salir" tam={20} color={colores.texto} />
          <Texto style={estilos.textoSalir}>Salir</Texto>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <MarcoPantalla
      titulo="Mis alumnos · Elegir clase"
      derecha={derecha}
      atras={alAtras}
      adelante={alAdelante}
    >
      <View style={estilos.contenedor} testID="pantalla-35-aulas">
        <View style={estilos.encabezado}>
          <Texto accessibilityRole="header" style={estilos.tituloSeccion}>
            Elige una clase
          </Texto>
          <Texto style={estilos.subtituloSeccion}>
            Tus aulas como tutor · toca una clase para ver sus alumnos
          </Texto>
        </View>

        {aviso ? (
          <View style={estilos.cajaAviso} testID="aviso-35">
            <Texto style={estilos.textoAviso} accessibilityLiveRegion="polite">
              {aviso}
            </Texto>
          </View>
        ) : (
          <View style={estilos.zonaCuadricula}>
            <CuadriculaPaginada
              testID="cuadricula-9-clases"
              elementos={aulas}
              clave={(aula) => aula.id}
              queHayMas="aulas"
              pintar={(aula) => (
                <Pressable
                  testID={`tarjeta-aula-${aula.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${aula.nombre}, ${aula.totalAlumnos} alumnos`}
                  accessibilityHint="Toca para ver los alumnos de esta clase"
                  onPress={() => alElegirAula(aula.id)}
                  style={({ pressed }) => [estilos.tarjetaAula, pressed && estilos.pulsado]}
                >
                  <IconoAulaTutor aula={aula} tam={56} />
                  <Texto style={estilos.nombreAula} numberOfLines={1}>
                    {aula.nombre}
                  </Texto>
                  <Texto style={estilos.contadorAlumnos}>
                    {aula.totalAlumnos === 1 ? "1 alumno" : `${aula.totalAlumnos} alumnos`}
                  </Texto>
                </Pressable>
              )}
            />
          </View>
        )}
      </View>
    </MarcoPantalla>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    cabeceraDerecha: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    insigniaRol: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: c.superficieDestacada,
      borderWidth: 1,
      borderColor: c.borde,
    },
    textoInsigniaRol: {
      fontSize: 15,
      fontWeight: "700",
      color: c.primario,
    },
    botonSalir: {
      minHeight: 42,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: FORMA.radioPequeno,
      backgroundColor: c.fondo,
      borderWidth: FORMA.borde,
      borderColor: c.borde,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    textoSalir: {
      fontSize: 15,
      fontWeight: "700",
      color: c.texto,
    },
    contenedor: {
      flex: 1,
      paddingHorizontal: 24,
      paddingVertical: 14,
      gap: 12,
      backgroundColor: c.fondo,
    },
    encabezado: {
      gap: 2,
    },
    tituloSeccion: {
      fontSize: 24,
      fontWeight: "700",
      color: c.texto,
    },
    subtituloSeccion: {
      fontSize: 16,
      color: c.textoSecundario,
    },
    zonaCuadricula: {
      flex: 1,
      justifyContent: "center",
    },
    cajaAviso: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    textoAviso: {
      fontSize: 20,
      fontWeight: "700",
      color: c.texto,
      textAlign: "center",
      maxWidth: 640,
    },
    tarjetaAula: {
      width: "100%",
      minHeight: 120,
      backgroundColor: c.superficie,
      borderWidth: FORMA.borde,
      borderColor: c.borde,
      borderRadius: FORMA.radio,
      paddingVertical: 10,
      paddingHorizontal: 12,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
    },
    nombreAula: {
      fontSize: 19,
      fontWeight: "700",
      color: c.texto,
      textAlign: "center",
    },
    contadorAlumnos: {
      fontSize: 15,
      color: c.textoSecundario,
      textAlign: "center",
    },
    pulsado: {
      backgroundColor: c.superficieDestacada,
      borderColor: c.primario,
    },
  });
