/**
 * Pantalla 36 — Alumnos del aula y acceso a su ficha (SCRUM-233 / SCRUM-253 · T-TUT.2).
 * El tutor toca la tarjeta de un alumno de la clase elegida para abrir su ficha (Pantalla 37).
 * Sin buscador por nombre (lo pidió el usuario el 17/12): en un aula hay pocos alumnos.
 * Con datos reales (SCRUM-305) son los alumnos del aula guardados en la base; si hay más de 9,
 * pasan de página como en la pantalla 02, sin scroll.
 */

import React, { useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { MarcoPantalla } from "../../pantalla/MarcoPantalla";
import type { Paleta } from "../../temas";
import type { Estudiante } from "../../tipos/estudiante";
import { FORMA, Icono, Texto, useApariencia, useEstilos } from "../../ui";
import { CuadriculaPaginada } from "../autenticacion/CuadriculaPaginada";
import { obtenerAlumnosDeAula, obtenerAulaTutor, type AulaTutor } from "./datosAulasTutor";
import { IconoAulaTutor } from "./IconoAulaTutor";

export interface BuscadorAlumnosAulaProps {
  /** Identificador de la clase seleccionada en la Pantalla 35 (p. ej. `cua`, `tri`). */
  aulaId: string;
  /** Datos del aula si se desean sobreescribir. */
  aula?: AulaTutor;
  /** Lista de estudiantes del aula (por defecto los matriculados en `aulaId`). */
  alumnos?: Estudiante[];
  /** Mensaje en lugar de los alumnos: cargando o error al leerlos. */
  aviso?: string | null;
  /** Nombre del tutor autenticado para la insignia superior. */
  nombreTutor?: string;
  /** Se invoca al tocar la tarjeta de un alumno para abrir su ficha (Pantalla 37). */
  alElegirAlumno: (alumnoId: string) => void;
  /** Acción del botón «Atrás» (vuelve a la Pantalla 35). */
  alAtras?: (() => void) | null;
  /** Acción del botón «Adelante». */
  alAdelante?: (() => void) | null;
  /** Acción para cerrar sesión. */
  alCerrarSesion?: () => void;
}

/**
 * Renderiza la Pantalla 36 del Tutor: las tarjetas de los alumnos del aula, que abren su ficha.
 * @param props Propiedades de configuración y callbacks de navegación
 * @returns Componente visual con los alumnos del aula
 */
export function BuscadorAlumnosAula({
  aulaId,
  aula,
  alumnos,
  aviso = null,
  nombreTutor = "María Carmen",
  alElegirAlumno,
  alAtras = null,
  alAdelante = null,
  alCerrarSesion,
}: BuscadorAlumnosAulaProps) {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);

  const datosAula = useMemo(() => aula ?? obtenerAulaTutor(aulaId), [aula, aulaId]);
  const lista = useMemo(() => alumnos ?? obtenerAlumnosDeAula(aulaId), [alumnos, aulaId]);

  const derecha = (
    <View style={estilos.cabeceraDerecha}>
      <View style={estilos.insigniaRol} testID="insignia-tutor-36">
        <Texto style={estilos.textoInsigniaRol}>{`Tutor · ${nombreTutor}`}</Texto>
      </View>
      {alCerrarSesion ? (
        <Pressable
          testID="boton-salir-36"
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
      titulo={`Alumnos · ${datosAula.nombre}`}
      derecha={derecha}
      atras={alAtras}
      adelante={alAdelante}
    >
      <View style={estilos.contenedor} testID="pantalla-36-alumnos">
        <View style={estilos.barraSuperior}>
          <View style={estilos.infoAula}>
            <IconoAulaTutor aula={datosAula} tam={48} />
            <View>
              <Texto accessibilityRole="header" style={estilos.tituloAula}>
                {datosAula.nombre}
              </Texto>
              <Texto style={estilos.subtituloAula} testID="contador-alumnos-36">
                {`${lista.length} alumnos en el aula · toca para abrir su ficha`}
              </Texto>
            </View>
          </View>
        </View>

        {aviso ? (
          <View style={estilos.estadoVacio} testID="aviso-36">
            <Texto style={estilos.textoVacio} accessibilityLiveRegion="polite">
              {aviso}
            </Texto>
          </View>
        ) : lista.length === 0 ? (
          <View style={estilos.estadoVacio} testID="aula-vacia-36">
            <Texto style={estilos.textoVacio}>Esta aula todavía no tiene alumnos</Texto>
          </View>
        ) : (
          <View style={estilos.zonaCuadricula}>
            <CuadriculaPaginada
              testID="cuadricula-alumnos-36"
              elementos={lista}
              clave={(alumno) => alumno.id}
              queHayMas="alumnos"
              pintar={(alumno) => (
                <Pressable
                  testID={`tarjeta-alumno-${alumno.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${alumno.nombre}, Ver ficha y agenda`}
                  accessibilityHint="Toca para abrir la ficha del alumno"
                  onPress={() => alElegirAlumno(alumno.id)}
                  style={({ pressed }) => [estilos.tarjetaAlumno, pressed && estilos.pulsado]}
                >
                  <View style={[estilos.avatar, { borderColor: alumno.color }]}>
                    {alumno.fotoUrl ? (
                      <Image source={{ uri: alumno.fotoUrl }} style={estilos.fotoAvatar} />
                    ) : (
                      <Texto style={estilos.iconoAvatar}>{alumno.icono}</Texto>
                    )}
                  </View>
                  <Texto style={estilos.nombreAlumno} numberOfLines={1}>
                    {alumno.nombre}
                  </Texto>
                  <Texto style={estilos.accionFicha}>Ver ficha y agenda</Texto>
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
      paddingVertical: 16,
      gap: 16,
      backgroundColor: c.fondo,
    },
    barraSuperior: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 12,
    },
    infoAula: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    tituloAula: {
      fontSize: 22,
      fontWeight: "700",
      color: c.texto,
    },
    subtituloAula: {
      fontSize: 15,
      color: c.textoSecundario,
    },
    zonaCuadricula: {
      flex: 1,
      justifyContent: "center",
    },
    tarjetaAlumno: {
      width: "100%",
      minHeight: 132,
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
    avatar: {
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 3,
      backgroundColor: c.fondo,
      alignItems: "center",
      justifyContent: "center",
    },
    fotoAvatar: {
      width: 58,
      height: 58,
      borderRadius: 29,
    },
    iconoAvatar: {
      fontSize: 30,
    },
    nombreAlumno: {
      fontSize: 20,
      fontWeight: "700",
      color: c.texto,
      textAlign: "center",
    },
    accionFicha: {
      fontSize: 15,
      fontWeight: "700",
      color: c.primario,
      textAlign: "center",
    },
    estadoVacio: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    textoVacio: {
      fontSize: 18,
      color: c.textoSecundario,
      textAlign: "center",
    },
    pulsado: {
      backgroundColor: c.superficieDestacada,
      borderColor: c.primario,
    },
  });
