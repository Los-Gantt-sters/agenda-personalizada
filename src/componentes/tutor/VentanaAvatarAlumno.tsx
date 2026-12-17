// Ventana «Cambiar avatar» de la ficha del alumno (37): el tutor toca el lápiz junto al nombre,
// elige otro dibujo de la rejilla y pulsa «Guardar». Es una ventana encima de la 37, solo para
// adultos (el alumno nunca la ve), como la de «Añadir valoración» de la 43. «Cancelar» o tocar
// fuera la cierra sin cambiar nada.
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import type { Paleta } from "../../temas";
import { FORMA, Icono, Texto, useApariencia, useEstilos } from "../../ui";
import { Boton } from "../progreso/piezas";
import { AVATARES_ALUMNO, nombreAvatar } from "./avataresAlumno";

export function VentanaAvatarAlumno({
  nombreAlumno,
  iconoActual,
  alGuardar,
  alCerrar,
}: {
  nombreAlumno: string;
  iconoActual: string;
  /** Guarda el avatar; si falla, lanza un Error con el mensaje para el tutor. */
  alGuardar: (icono: string) => Promise<void>;
  alCerrar: () => void;
}) {
  const e = useEstilos(crearEstilos);
  const { colores } = useApariencia();
  const [elegido, setElegido] = useState(iconoActual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Si el que tiene ahora no es del catálogo, sale el primero para poder dejarlo como está
  const avatares = AVATARES_ALUMNO.some((a) => a.id === iconoActual)
    ? AVATARES_ALUMNO
    : [{ id: iconoActual, nombre: "El de ahora" }, ...AVATARES_ALUMNO];
  const puedeGuardar = elegido !== iconoActual && !guardando;

  const cerrar = () => {
    if (!guardando) alCerrar();
  };

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await alGuardar(elegido);
      alCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido guardar el avatar.");
      setGuardando(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={cerrar}>
      <Pressable
        style={e.velo}
        onPress={cerrar}
        accessibilityLabel="Cerrar sin guardar"
        testID="velo-avatar"
      >
        {/* Lo de dentro no cierra la ventana */}
        <Pressable
          style={e.ventana}
          onPress={() => {}}
          accessibilityViewIsModal
          testID="ventana-avatar"
        >
          <View style={e.cabecera}>
            <View style={e.vistaPrevia} testID="avatar-elegido">
              <Texto style={e.emojiGrande}>{elegido}</Texto>
            </View>
            <View style={e.textosCabecera}>
              <Texto style={e.titulo} accessibilityRole="header">
                {`Avatar de ${nombreAlumno}`}
              </Texto>
              <Texto style={e.ayuda}>
                Toca un dibujo y pulsa «Guardar». Lo verá al elegir su tarjeta para entrar.
              </Texto>
            </View>
          </View>

          <ScrollView style={e.zonaRejilla} contentContainerStyle={e.rejilla}>
            {avatares.map((a, i) => {
              const sel = a.id === elegido;
              return (
                <Pressable
                  key={a.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: sel }}
                  accessibilityLabel={`Avatar: ${a.nombre}`}
                  onPress={() => {
                    setError(null);
                    setElegido(a.id);
                  }}
                  style={({ pressed }) => [e.opcion, sel && e.opcionElegida, pressed && e.pulsado]}
                  testID={`avatar-${i}`}
                >
                  <Texto style={e.emoji}>{a.id}</Texto>
                </Pressable>
              );
            })}
          </ScrollView>

          {error ? (
            <View style={e.filaError}>
              <Icono nombre="alerta" color={colores.peligro} tam={20} />
              <Texto style={e.error} accessibilityRole="alert" testID="error-avatar">
                {error}
              </Texto>
            </View>
          ) : null}

          <View style={e.botones}>
            <Boton texto="Cancelar" alPulsar={guardando ? null : cerrar} testID="cancelar-avatar" />
            <Boton
              texto={guardando ? "Guardando…" : "Guardar"}
              etiqueta={guardando ? "Guardando" : `Guardar el avatar ${nombreAvatar(elegido)}`}
              icono="check"
              lleno
              alPulsar={puedeGuardar ? () => void guardar() : null}
              testID="guardar-avatar"
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    velo: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.35)",
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    ventana: {
      width: "100%",
      maxWidth: 740,
      maxHeight: "100%",
      backgroundColor: c.superficie,
      borderRadius: 16,
      borderWidth: FORMA.borde,
      borderColor: c.primario,
      padding: 20,
      gap: 12,
    },
    cabecera: { flexDirection: "row", alignItems: "center", gap: 14 },
    vistaPrevia: {
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 3,
      borderColor: c.primario,
      backgroundColor: c.fondo,
      alignItems: "center",
      justifyContent: "center",
    },
    emojiGrande: { fontSize: 34, lineHeight: 42 },
    textosCabecera: { flex: 1, gap: 2 },
    titulo: { fontSize: 22, fontWeight: "700", color: c.texto },
    ayuda: { fontSize: 15, color: c.textoSecundario },
    zonaRejilla: { flexGrow: 0 },
    rejilla: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
    opcion: {
      width: 60,
      height: 60,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
      alignItems: "center",
      justifyContent: "center",
    },
    opcionElegida: {
      borderWidth: 3,
      borderColor: c.primario,
      backgroundColor: c.superficieDestacada,
    },
    emoji: { fontSize: 30, lineHeight: 38 },
    filaError: { flexDirection: "row", alignItems: "center", gap: 8 },
    error: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: c.peligro },
    botones: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
    pulsado: { opacity: 0.8 },
  });
