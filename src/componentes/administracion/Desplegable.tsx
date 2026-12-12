// Lista desplegable de la ficha de usuario (50b). Se abre encima de la propia pantalla, sin ventana
// emergente. Con `multiple` se pueden marcar varias opciones.
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { ReactNode } from "react";

import type { Paleta } from "../../temas";
import { Icono, Texto, useApariencia, useEstilos } from "../../ui";

export interface OpcionDesplegable {
  id: string;
  nombre: string;
}

export interface DesplegableProps {
  etiqueta: string;
  opciones: readonly OpcionDesplegable[];
  /** Ids elegidos (uno como mucho si no es múltiple). */
  elegidos: string[];
  alCambiar: (elegidos: string[]) => void;
  /** Texto cuando no hay nada elegido. */
  vacio: string;
  multiple?: boolean;
  abierto: boolean;
  alAbrir: (abrir: boolean) => void;
  /** Para los de abajo: la lista sale por encima. */
  haciaArriba?: boolean;
  /** Algo más al final de la lista (p. ej. «Otra alergia»). */
  extra?: ReactNode;
}

export function Desplegable({
  etiqueta,
  opciones,
  elegidos,
  alCambiar,
  vacio,
  multiple = false,
  abierto,
  alAbrir,
  haciaArriba = false,
  extra,
}: DesplegableProps) {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  // Lo elegido que no está en la lista (una alergia escrita a mano) se enseña tal cual
  const resumen = elegidos.length
    ? elegidos.map((id) => opciones.find((o) => o.id === id)?.nombre ?? id).join(" · ")
    : vacio;

  function tocar(id: string) {
    if (!multiple) {
      alCambiar([id]);
      alAbrir(false);
      return;
    }
    alCambiar(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id]);
  }

  return (
    <View style={[e.columna, abierto && e.encima]}>
      <Texto style={e.etiqueta}>{etiqueta}</Texto>
      <Pressable
        style={e.campo}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${resumen}`}
        accessibilityState={{ expanded: abierto }}
        onPress={() => alAbrir(!abierto)}
      >
        <Texto style={[e.valor, !elegidos.length && e.suave]} numberOfLines={1}>
          {resumen}
        </Texto>
        <Icono nombre={abierto ? "arriba" : "abajo"} color={colores.primario} tam={18} />
      </Pressable>
      {abierto && (
        <View style={[e.lista, haciaArriba ? e.arriba : e.abajo]}>
          <ScrollView style={e.desplazable} keyboardShouldPersistTaps="handled">
            {opciones.map((o) => {
              const marcada = elegidos.includes(o.id);
              return (
                <Pressable
                  key={o.id}
                  style={[e.opcion, marcada && e.opcionMarcada]}
                  accessibilityRole={multiple ? "checkbox" : "button"}
                  accessibilityLabel={o.nombre}
                  accessibilityState={multiple ? { checked: marcada } : { selected: marcada }}
                  onPress={() => tocar(o.id)}
                >
                  <Texto style={e.valor}>{o.nombre}</Texto>
                  {marcada && <Icono nombre="check" color={colores.primario} tam={18} />}
                </Pressable>
              );
            })}
            {opciones.length === 0 && <Texto style={e.sinOpciones}>No hay ninguno todavía.</Texto>}
          </ScrollView>
          {extra}
        </View>
      )}
    </View>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    columna: { flex: 1, minWidth: 220, gap: 2 },
    encima: { zIndex: 20 },
    etiqueta: { fontSize: 14, fontWeight: "700", color: c.texto },
    campo: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    valor: { flexShrink: 1, fontSize: 16, color: c.texto },
    suave: { color: c.textoSecundario },
    lista: {
      position: "absolute",
      left: 0,
      right: 0,
      zIndex: 30,
      padding: 6,
      gap: 4,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.primario,
      backgroundColor: c.superficie,
    },
    abajo: { top: "100%" },
    arriba: { bottom: "100%" },
    desplazable: { maxHeight: 240 },
    opcion: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: 10,
      borderRadius: 8,
    },
    opcionMarcada: { backgroundColor: c.superficieDestacada },
    sinOpciones: { fontSize: 15, color: c.textoSecundario, padding: 8 },
  });
