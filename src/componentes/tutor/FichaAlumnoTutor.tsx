/**
 * Pantalla 37 — Ficha del alumno limpia SIN etiquetas RGPD con enlaces a 39, 43, 16, 26d y 47b
 * (SCRUM-233 / SCRUM-254 · T-TUT.3).
 * Presenta el perfil limpio del estudiante (avatar, nombre y clase, sin píldoras RGPD) y las
 * las tarjetas de acción (más «Contraseña de dibujos», SCRUM-306):
 *   1. Agenda y tareas -> Pantalla 39
 *   2. Progreso e historial -> Pantalla 43
 *   3. Preferencias -> Pantalla 16 (/preferencias)
 *   4. Permisos del alumno -> Pantalla 26d
 *   5. Plan B del alumno -> Pantalla 47b
 */

import React, { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { MarcoPantalla } from "../../pantalla/MarcoPantalla";
import { CuadriculaAccesos, type AccesoPanel } from "../../pantalla/PanelAdulto";
import type { Paleta } from "../../temas";
import type { Estudiante } from "../../tipos/estudiante";
import { FORMA, Icono, Texto, useApariencia, useEstilos } from "../../ui";
import { obtenerAlumnoTutor, obtenerAulaTutor, type AulaTutor } from "./datosAulasTutor";

export type DestinoFichaTutor = "39" | "43" | "16" | "26d" | "contrasena";

export interface FichaAlumnoTutorProps {
  /** Identificador del alumno seleccionado en la Pantalla 36 (p. ej. `luc`, `ale`). */
  alumnoId: string;
  /** Datos del alumno si se desean sobreescribir. */
  alumno?: Estudiante;
  /** Datos del aula del alumno si se desean sobreescribir. */
  aula?: AulaTutor;
  /** Texto en lugar de la ficha mientras se carga el alumno o si no se encuentra (SCRUM-305). */
  aviso?: string | null;
  /** El alumno todavía no tiene contraseña de dibujos (SCRUM-306). */
  sinContrasena?: boolean;
  /** Nombre del tutor autenticado para la insignia superior. */
  nombreTutor?: string;
  /** Se invoca al pulsar cualquiera de las 5 tarjetas de la ficha (`39`, `43`, `16`, `26d`, `47b`). */
  alNavegarDestino: (destino: DestinoFichaTutor, alumnoId: string) => void;
  /** Acción del botón «Atrás» (vuelve a la Pantalla 36). */
  alAtras?: (() => void) | null;
  /** Acción del botón «Adelante». */
  alAdelante?: (() => void) | null;
  /** Acción para cerrar sesión. */
  alCerrarSesion?: () => void;
}

/**
 * Renderiza la Pantalla 37 del Tutor: ficha limpia del alumno sin etiquetas RGPD y con enlaces a 39, 43, 16, 26d y 47b.
 * @param props Propiedades de configuración de la ficha y callbacks de navegación
 * @returns Componente visual de la ficha individual del alumno
 */
export function FichaAlumnoTutor({
  alumnoId,
  alumno,
  aula,
  aviso = null,
  sinContrasena = false,
  nombreTutor = "María Carmen",
  alNavegarDestino,
  alAtras = null,
  alAdelante = null,
  alCerrarSesion,
}: FichaAlumnoTutorProps) {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);

  const datosAlumno = useMemo(() => alumno ?? obtenerAlumnoTutor(alumnoId), [alumno, alumnoId]);
  const datosAula = useMemo(
    () => aula ?? obtenerAulaTutor(datosAlumno.claseId),
    [aula, datosAlumno.claseId],
  );

  const opciones: (Pick<AccesoPanel, "icono" | "titulo" | "descripcion"> & {
    destino: DestinoFichaTutor;
  })[] = [
    {
      destino: "39",
      icono: "calendario",
      titulo: "Agenda y tareas",
      descripcion: `Agenda diaria y semanal de ${datosAlumno.nombre} (edición individual).`,
    },
    {
      destino: "43",
      icono: "cronometro",
      titulo: "Progreso e historial",
      descripcion: "Completadas, pendientes, emociones y filtro por días/mes.",
    },
    {
      destino: "16",
      icono: "paleta",
      titulo: "Preferencias",
      descripcion: "Colores, tipografía, botones, reloj y hasta 3 ayudas.",
    },
    {
      destino: "26d",
      icono: "candado",
      titulo: "Permisos del alumno",
      descripcion: "Formatos multimedia bajo cada paso y acceso a Preferencias y pantallas.",
    },
    {
      destino: "contrasena",
      icono: "candado",
      titulo: "Contraseña de dibujos",
      descripcion: sinContrasena
        ? "Sin contraseña: asígnala"
        : "Los 3 dibujos con los que entra el alumno.",
    },
  ];

  const accesos: AccesoPanel[] = opciones.map(({ destino, ...opcion }) => ({
    ...opcion,
    id: destino,
    testID: `enlace-ficha-${destino}`,
    etiquetaAccesible: `${opcion.titulo}. ${opcion.descripcion}`,
    alPulsar: () => alNavegarDestino(destino, datosAlumno.id),
  }));

  const derecha = (
    <View style={estilos.cabeceraDerecha}>
      <View style={estilos.insigniaRol} testID="insignia-tutor-37">
        <Texto style={estilos.textoInsigniaRol}>{`Tutor · ${nombreTutor}`}</Texto>
      </View>
      {alCerrarSesion ? (
        <Pressable
          testID="boton-salir-37"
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

  if (aviso) {
    return (
      <MarcoPantalla
        titulo="Ficha del alumno"
        derecha={derecha}
        atras={alAtras}
        adelante={alAdelante}
      >
        <View style={[estilos.contenedor, estilos.estadoAviso]} testID="aviso-37">
          <Texto style={estilos.textoAviso} accessibilityLiveRegion="polite">
            {aviso}
          </Texto>
        </View>
      </MarcoPantalla>
    );
  }

  return (
    <MarcoPantalla
      titulo={`Ficha del alumno · ${datosAlumno.nombre}`}
      derecha={derecha}
      atras={alAtras}
      adelante={alAdelante}
    >
      <View style={estilos.contenedor} testID="pantalla-37-ficha">
        {/* Cabecera limpia del alumno SIN etiquetas RGPD */}
        <View style={estilos.bannerAlumno} testID="cabecera-ficha-37">
          <View style={[estilos.avatar, { borderColor: datosAlumno.color }]}>
            <Texto style={estilos.iconoAvatar}>{datosAlumno.icono}</Texto>
          </View>
          <View style={estilos.infoAlumno}>
            <Texto accessibilityRole="header" style={estilos.nombreAlumno}>
              {datosAlumno.nombre}
            </Texto>
            <Texto style={estilos.subtituloAlumno}>
              {`${datosAula.nombre} · Ficha individual de trabajo`}
            </Texto>
          </View>
        </View>

        {/* Misma distribución de opciones que el panel del tutor (33) */}
        <CuadriculaAccesos accesos={accesos} testID="cuadricula-acciones-37" />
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
      width: "100%",
      maxWidth: 980,
      alignSelf: "center",
      padding: 20,
      gap: 14,
      backgroundColor: c.fondo,
    },
    estadoAviso: {
      alignItems: "center",
      justifyContent: "center",
    },
    textoAviso: {
      fontSize: 18,
      color: c.textoSecundario,
      textAlign: "center",
    },
    bannerAlumno: {
      flexDirection: "row",
      alignItems: "center",
      gap: 18,
      paddingVertical: 14,
      paddingHorizontal: 22,
      backgroundColor: c.superficie,
      borderWidth: FORMA.borde,
      borderColor: c.borde,
      borderRadius: FORMA.radio,
    },
    avatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      borderWidth: 3,
      backgroundColor: c.fondo,
      alignItems: "center",
      justifyContent: "center",
    },
    iconoAvatar: {
      fontSize: 36,
    },
    infoAlumno: {
      flex: 1,
      gap: 2,
    },
    nombreAlumno: {
      fontSize: 28,
      fontWeight: "700",
      color: c.texto,
    },
    subtituloAlumno: {
      fontSize: 16,
      color: c.textoSecundario,
    },
    pulsado: {
      backgroundColor: c.superficieDestacada,
      borderColor: c.primario,
    },
  });
