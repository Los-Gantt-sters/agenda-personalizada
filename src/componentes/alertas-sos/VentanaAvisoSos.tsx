/**
 * Ventana pequeña que le salta al tutor, además del sonido, cuando un alumno pide ayuda o una
 * urgencia. Va arriba a la derecha, debajo de la cabecera, encima de la pantalla en la que esté.
 * - Pictograma, «<Alumno>» (con «URGENCIA» si lo es), qué ha pulsado y desde dónde.
 * - «y N avisos más sin leer» si hay más pendientes.
 * - «Marcar atendida», «Ver alertas» (-> 47) y la equis para cerrarla.
 */

import React from "react";
import { Image, Platform, Pressable, StyleSheet, View } from "react-native";
import type { Paleta } from "../../temas";
import { FORMA, Icono, Texto, useApariencia, useEstilos } from "../../ui";
import type { AlertaSosTutor } from "./datosAlertasSos";

export interface VentanaAvisoSosProps {
  /** Aviso que se enseña (el último que ha llegado). */
  alerta: AlertaSosTutor;
  /** Cuántas alertas más siguen sin leer, además de esta. */
  otrasSinLeer?: number;
  /** «Marcar atendida»: la guarda como atendida y cierra la ventana. */
  alMarcarAtendida: (alerta: AlertaSosTutor) => void;
  /** «Ver alertas»: abre la pantalla 47. */
  alVerAlertas: () => void;
  /** La equis: cierra la ventana sin atender el aviso. */
  alCerrar: () => void;
}

/**
 * Pinta la ventana del aviso SOS nuevo.
 * @param props Aviso y acciones de la ventana
 * @returns La ventana flotante con el aviso
 */
export function VentanaAvisoSos({
  alerta,
  otrasSinLeer = 0,
  alMarcarAtendida,
  alVerAlertas,
  alCerrar,
}: VentanaAvisoSosProps) {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);
  const dondeEstaba = alerta.salaActual ? ` · ${alerta.salaActual}` : "";

  return (
    <View
      style={estilos.ventana}
      testID="ventana-aviso-sos"
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <View style={estilos.cabecera}>
        <Icono nombre="alerta" tam={20} color={colores.peligro} />
        <Texto style={estilos.tituloCabecera}>Nuevo aviso</Texto>
        <Pressable
          testID="btn-cerrar-ventana-aviso-sos"
          accessibilityRole="button"
          accessibilityLabel="Cerrar el aviso"
          onPress={alCerrar}
          hitSlop={8}
          style={({ pressed }) => [estilos.botonCerrar, pressed && estilos.pulsado]}
        >
          <Icono nombre="cerrar" tam={18} color={colores.texto} />
        </Pressable>
      </View>

      <View style={estilos.cuerpo}>
        <Image
          source={{ uri: alerta.pictogramaUrl }}
          style={estilos.pictograma}
          accessibilityIgnoresInvertColors
        />
        <View style={estilos.info}>
          <View style={estilos.filaNombre}>
            <Texto style={estilos.nombre}>{alerta.nombreAlumno}</Texto>
            {alerta.esUrgencia ? (
              <View style={estilos.pildoraUrgencia} testID="ventana-aviso-sos-urgencia">
                <Texto style={estilos.textoPildoraUrgencia}>URGENCIA</Texto>
              </View>
            ) : null}
          </View>
          <Texto
            style={estilos.detalle}
          >{`Ha pulsado: ${alerta.textoNecesidad}${dondeEstaba}`}</Texto>
          {otrasSinLeer > 0 ? (
            <Texto style={estilos.otras}>
              {otrasSinLeer === 1
                ? "y 1 aviso más sin leer"
                : `y ${otrasSinLeer} avisos más sin leer`}
            </Texto>
          ) : null}
        </View>
      </View>

      <View style={estilos.acciones}>
        <Pressable
          testID="btn-ventana-aviso-sos-atendida"
          accessibilityRole="button"
          accessibilityLabel={`Marcar atendida alerta de ${alerta.nombreAlumno}`}
          onPress={() => alMarcarAtendida(alerta)}
          style={({ pressed }) => [estilos.botonNeutro, pressed && estilos.pulsado]}
        >
          <Texto style={estilos.textoBotonNeutro}>Marcar atendida</Texto>
        </Pressable>
        <Pressable
          testID="btn-ventana-aviso-sos-ver"
          accessibilityRole="button"
          accessibilityLabel="Ver alertas"
          onPress={alVerAlertas}
          style={({ pressed }) => [estilos.botonPeligro, pressed && estilos.pulsadoPeligro]}
        >
          <Texto style={estilos.textoBotonPeligro}>Ver alertas</Texto>
        </Pressable>
      </View>
    </View>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    ventana: {
      position: "absolute",
      top: 76,
      right: 16,
      zIndex: 10000,
      width: 380,
      maxWidth: "92%",
      gap: 10,
      padding: 14,
      borderRadius: 14,
      borderWidth: 3,
      borderColor: c.peligro,
      backgroundColor: "#FDECEC",
      ...Platform.select({
        web: { boxShadow: "0 10px 25px rgba(0, 0, 0, 0.22)" },
        default: {
          elevation: 10,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.25,
          shadowRadius: 10,
        },
      }),
    },
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    tituloCabecera: {
      flex: 1,
      fontSize: 15,
      fontWeight: "700",
      color: c.peligro,
    },
    botonCerrar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: c.superficie,
      borderWidth: 1,
      borderColor: c.borde,
    },
    cuerpo: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    pictograma: {
      width: 56,
      height: 56,
      borderRadius: 10,
      backgroundColor: "#FFFFFF",
    },
    info: {
      flex: 1,
      gap: 2,
    },
    filaNombre: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexWrap: "wrap",
    },
    nombre: {
      fontSize: 19,
      fontWeight: "700",
      color: c.peligro,
    },
    pildoraUrgencia: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.peligro,
      backgroundColor: c.superficie,
    },
    textoPildoraUrgencia: {
      fontSize: 12,
      fontWeight: "700",
      color: c.peligro,
    },
    detalle: {
      fontSize: 15,
      color: c.texto,
    },
    otras: {
      fontSize: 13,
      color: c.textoSecundario,
    },
    acciones: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 8,
    },
    botonNeutro: {
      minHeight: 40,
      paddingHorizontal: 12,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: FORMA.radio,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    textoBotonNeutro: {
      fontSize: 14,
      fontWeight: "700",
      color: c.texto,
    },
    botonPeligro: {
      minHeight: 40,
      paddingHorizontal: 14,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: FORMA.radio,
      borderWidth: 2,
      borderColor: c.peligro,
      backgroundColor: c.peligro,
    },
    textoBotonPeligro: {
      fontSize: 14,
      fontWeight: "700",
      color: "#FFFFFF",
    },
    pulsado: {
      backgroundColor: c.superficieDestacada,
      borderColor: c.primario,
    },
    pulsadoPeligro: {
      opacity: 0.88,
    },
  });
