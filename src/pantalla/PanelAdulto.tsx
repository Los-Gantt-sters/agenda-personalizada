// Panel de inicio de los adultos (tutor docente 33 y familia 34): accesos grandes en cuadrícula 2x3,
// el primero destacado en color primario, soporte de tarjeta de alerta SOS con borde rojo e insignia
// («Push · 1 sin leer»), chip de usuario con iniciales y botón «Salir» en cabecera (SCRUM-228 / SCRUM-244).
// Como en los bocetos 33 y 34, la barra de abajo no tiene «Ayuda» ni «Accesibilidad» (SCRUM-305).
import React from "react";
import { StyleSheet, TouchableOpacity, View, useWindowDimensions } from "react-native";

import type { Paleta } from "../temas";
import { useApariencia, useEstilos } from "../ui/apariencia";
import { Icono, type NombreIcono } from "../ui/Icono";
import { Texto } from "../ui/Texto";
import { Pantalla } from "./Pantalla";
import { useBotonesAdulto } from "./useBotonesAdulto";
import { UsuarioYSalir, inicialesDe } from "./UsuarioYSalir";

export interface AccesoPanel {
  id?: string;
  testID?: string;
  icono: NombreIcono;
  titulo: string;
  descripcion: string;
  etiquetaAccesible: string;
  /** Si es `true`, aplica fondo rojizo y borde rojo de 3px (ej. Alertas SOS con push sin leer en 33.html). */
  alertaActiva?: boolean;
  /** Texto opcional para píldora/insignia a la derecha del título (ej. «Push · 1 sin leer»). */
  insigniaTexto?: string;
  alPulsar: () => void;
}

export { inicialesDe };

export interface PanelAdultoProps {
  /** Nombre de la pantalla en la cabecera («Panel de control · Tutor» o «Panel de control · Familia»). */
  titulo: string;
  /** Saludo con el nombre de la persona debajo de la cabecera. */
  saludo: string;
  /** El primero es el acceso principal y va destacado en color primario. */
  accesos: AccesoPanel[];
  /** Acción al pulsar el botón «Salir» de la cabecera. */
  alCerrarSesion: () => void;
  /** Etiqueta de accesibilidad del botón de salida. */
  etiquetaCerrarSesion?: string;
  /** Texto visible en el botón de salida (`"Salir"` según 33.html y 34.html). */
  textoCerrarSesion?: string;
  /** Icono de la cabecera (`"persona"` en Tutor 33, `"casa"` en Familia 34). */
  iconoCabecera?: NombreIcono;
  /** Nombre del usuario autenticado para mostrar en la píldora de cabecera (`"Carmen Ruiz"`, `"Familia García"`). */
  nombreUsuario?: string;
  /** Iniciales del avatar en la píldora de cabecera (`"CR"`, `"FG"`). */
  inicialesUsuario?: string;
  /** Identificador de prueba del contenedor principal (`pantalla-33-panel-tutor` o `pantalla-34-panel-familia`). */
  testID?: string;
  /** Con ella sale «Preferencias» abajo a la derecha, para cambiar su propia interfaz. */
  alAbrirPreferencias?: () => void;
}

export interface CuadriculaAccesosProps {
  /** El primero es el acceso principal y va destacado en color primario. */
  accesos: AccesoPanel[];
  /** Identificador de prueba de la cuadrícula. */
  testID?: string;
}

/**
 * Cuadrícula de accesos de los adultos: dos columnas (una en pantallas estrechas), con el icono a la
 * izquierda y el primer acceso en color primario. La usan los paneles 33 y 34 y la ficha del alumno 37.
 * @param props Accesos que se muestran, en orden
 * @returns Cuadrícula de accesos
 */
export function CuadriculaAccesos({ accesos, testID }: CuadriculaAccesosProps) {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  const { width } = useWindowDimensions();
  const dosColumnas = width >= 700 || width === 0;
  // Tamaño y forma de los botones de las Preferencias del adulto
  const { escala, radioTarjeta } = useBotonesAdulto();
  const medidas =
    escala !== 1 || radioTarjeta(12) !== 12
      ? {
          minHeight: Math.round(96 * escala),
          paddingVertical: Math.round(16 * escala),
          borderRadius: radioTarjeta(12),
        }
      : null;

  return (
    <View style={e.lista} testID={testID}>
      {accesos.map((a, i) => {
        const principal = i === 0;
        const enAlerta = Boolean(a.alertaActiva);
        const colorIcono = principal
          ? colores.textoSobrePrimario
          : enAlerta
            ? colores.peligro
            : colores.primario;
        return (
          <TouchableOpacity
            key={a.id ?? a.titulo}
            testID={a.testID}
            style={[
              e.acceso,
              medidas,
              dosColumnas ? e.accesoMitad : null,
              principal && e.accesoPrincipal,
              enAlerta && e.accesoAlerta,
            ]}
            onPress={a.alPulsar}
            accessibilityRole="button"
            accessibilityLabel={a.etiquetaAccesible}
          >
            <Icono nombre={a.icono} color={colorIcono} tam={Math.round(32 * escala)} />
            <View style={e.textos}>
              <View style={e.filaTitulo}>
                <Texto style={[e.accesoTitulo, principal && e.textoPrincipal]}>{a.titulo}</Texto>
                {a.insigniaTexto ? (
                  <View
                    style={[e.pildoraInsignia, enAlerta && e.pildoraInsigniaAlerta]}
                    testID={a.testID ? `${a.testID}-badge` : undefined}
                  >
                    <Texto
                      style={[e.textoPildoraInsignia, enAlerta && e.textoPildoraInsigniaAlerta]}
                    >
                      {a.insigniaTexto}
                    </Texto>
                  </View>
                ) : null}
              </View>
              <Texto style={[e.accesoDescripcion, principal && e.textoPrincipal]} numberOfLines={2}>
                {a.descripcion}
              </Texto>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function PanelAdulto({
  titulo,
  saludo,
  accesos,
  alCerrarSesion,
  etiquetaCerrarSesion = "Salir",
  textoCerrarSesion = "Salir",
  iconoCabecera = "persona",
  nombreUsuario,
  inicialesUsuario,
  testID,
  alAbrirPreferencias,
}: PanelAdultoProps) {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);

  const derecha = (
    <UsuarioYSalir
      nombreUsuario={nombreUsuario}
      inicialesUsuario={inicialesUsuario}
      alCerrarSesion={alCerrarSesion}
      etiquetaCerrarSesion={etiquetaCerrarSesion}
      textoCerrarSesion={textoCerrarSesion}
      idChip="chip-usuario-panel-adulto"
      idSalir="boton-salir-panel-adulto"
    />
  );

  return (
    <Pantalla
      titulo={titulo}
      simbolo={<Icono nombre={iconoCabecera} color={colores.primario} tam={30} />}
      derecha={derecha}
      // Es la pantalla de inicio del adulto: no hay nada antes. Se fija aquí porque, al cambiar sus
      // colores desde Preferencias, el panel se vuelve a pintar debajo y creería que sí lo hay.
      alAtras={null}
      sinAyuda
      sinAccesibilidad
      alAbrirPreferencias={alAbrirPreferencias}
    >
      <View style={e.columna} testID={testID}>
        <Texto style={e.saludo}>{saludo}</Texto>
        <CuadriculaAccesos accesos={accesos} />
      </View>
    </Pantalla>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    columna: {
      flex: 1,
      width: "100%",
      maxWidth: 980,
      alignSelf: "center",
      padding: 20,
      gap: 14,
    },
    saludo: {
      fontSize: 23,
      fontWeight: "700",
      color: c.texto,
    },
    lista: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
    },
    acceso: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      minHeight: 96,
      paddingVertical: 16,
      paddingHorizontal: 20,
      backgroundColor: c.superficie,
      borderWidth: 2,
      borderColor: c.borde,
      borderRadius: 12,
    },
    accesoMitad: {
      width: "48.9%",
    },
    accesoPrincipal: {
      backgroundColor: c.primario,
      borderColor: c.primario,
    },
    accesoAlerta: {
      backgroundColor: "#FDECEC",
      borderWidth: 3,
      borderColor: c.peligro,
    },
    textos: {
      flex: 1,
      gap: 2,
    },
    filaTitulo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
    },
    accesoTitulo: {
      fontSize: 21,
      fontWeight: "700",
      color: c.texto,
    },
    accesoDescripcion: {
      fontSize: 14,
      color: c.textoSecundario,
    },
    textoPrincipal: {
      color: c.textoSobrePrimario,
    },
    pildoraInsignia: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    pildoraInsigniaAlerta: {
      backgroundColor: "#FDECEC",
      borderColor: c.peligro,
    },
    textoPildoraInsignia: {
      fontSize: 12,
      fontWeight: "700",
      color: c.textoSecundario,
    },
    textoPildoraInsigniaAlerta: {
      color: c.peligro,
    },
  });
