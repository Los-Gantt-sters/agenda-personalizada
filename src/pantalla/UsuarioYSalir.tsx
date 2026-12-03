// Parte derecha de la cabecera de los adultos: el chip con las iniciales y el nombre de quien ha
// iniciado sesión y el botón «Salir», como en los bocetos 33, 34 y 39 (SCRUM-228 y SCRUM-305).
import React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";

import type { Paleta } from "../temas";
import { useApariencia, useEstilos } from "../ui/apariencia";
import { Icono } from "../ui/Icono";
import { Texto } from "../ui/Texto";
import { useBotonesAdulto } from "./useBotonesAdulto";

/** Iniciales del nombre y el primer apellido: «Pablo Ruiz Alarcón» → «PR»; «Ana» → «A». */
export function inicialesDe(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export interface UsuarioYSalirProps {
  /** Nombre de quien ha iniciado sesión. Sin él no se pinta el chip. */
  nombreUsuario?: string;
  /** Iniciales del chip (por defecto, las de `nombreUsuario`). */
  inicialesUsuario?: string;
  /** Acción del botón «Salir». Sin ella no se pinta el botón. */
  alCerrarSesion?: () => void;
  /** Etiqueta de accesibilidad del botón de salida. */
  etiquetaCerrarSesion?: string;
  /** Texto visible en el botón de salida. */
  textoCerrarSesion?: string;
  /** Identificadores de prueba del chip y del botón. */
  idChip?: string;
  idSalir?: string;
  /**
   * Solo las iniciales, para cabeceras estrechas (la agenda del alumno vista por un adulto en una
   * tableta). El nombre sigue en la etiqueta de accesibilidad del chip.
   */
  compacto?: boolean;
}

/** Chip del usuario (iniciales y nombre) y botón «Salir», uno al lado del otro. */
export function UsuarioYSalir({
  nombreUsuario,
  inicialesUsuario,
  alCerrarSesion,
  etiquetaCerrarSesion = "Salir",
  textoCerrarSesion = "Salir",
  idChip = "chip-usuario",
  idSalir = "boton-salir",
  compacto = false,
}: UsuarioYSalirProps) {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  // Del tamaño y la forma de los botones de las Preferencias del adulto
  const { escala, radioBoton } = useBotonesAdulto();

  return (
    <View style={e.fila}>
      {nombreUsuario ? (
        <View
          style={[e.chipUsuario, compacto && e.chipCompacto]}
          testID={idChip}
          accessible={compacto}
          accessibilityLabel={compacto ? nombreUsuario : undefined}
        >
          <View style={e.avatarUsuario}>
            <Texto style={e.avatarTexto}>{inicialesUsuario ?? inicialesDe(nombreUsuario)}</Texto>
          </View>
          {compacto ? null : <Texto style={e.nombreUsuarioTexto}>{nombreUsuario}</Texto>}
        </View>
      ) : null}
      {alCerrarSesion ? (
        <TouchableOpacity
          testID={idSalir}
          style={[
            e.salir,
            escala !== 1 || radioBoton(12) !== 12
              ? {
                  minHeight: Math.round(44 * escala),
                  paddingHorizontal: Math.round(12 * escala),
                  borderRadius: radioBoton(12),
                }
              : null,
          ]}
          onPress={alCerrarSesion}
          accessibilityRole="button"
          accessibilityLabel={etiquetaCerrarSesion}
        >
          <Icono nombre="salir" color={colores.texto} tam={Math.round(18 * escala)} />
          <Texto style={[e.salirTexto, escala !== 1 && { fontSize: Math.round(15 * escala) }]}>
            {textoCerrarSesion}
          </Texto>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    chipUsuario: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      height: 46,
      paddingLeft: 5,
      paddingRight: 14,
      borderRadius: 23,
      borderWidth: 1,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    chipCompacto: {
      paddingRight: 5,
    },
    avatarUsuario: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: c.superficieDestacada,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarTexto: {
      fontSize: 13,
      fontWeight: "700",
      color: c.primario,
    },
    nombreUsuarioTexto: {
      fontSize: 15,
      fontWeight: "700",
      color: c.texto,
    },
    salir: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    salirTexto: {
      fontSize: 15,
      fontWeight: "700",
      color: c.texto,
    },
  });
