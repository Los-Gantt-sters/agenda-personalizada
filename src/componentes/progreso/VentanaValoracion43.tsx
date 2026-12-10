// Ventana «Añadir valoración» de la pantalla 43 (Progreso e historial): el tutor escribe un
// comentario sobre una tarea del periodo y sale en «Valoración docente» del resumen.
// Es una ventana pequeña encima de la 43 (solo para adultos: el alumno nunca la ve). Pensada para
// hacerlo rápido:
// 1. Tarea: las que el alumno ha empezado en el periodo, la más reciente ya marcada.
// 2. Frases rápidas: un toque las añade al texto.
// 3. Texto libre (hasta 280 caracteres) y «Guardar». «Cancelar» o tocar fuera la cierra.
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import type { Paleta } from "../../temas";
import { FORMA, Icono, Texto, useApariencia, useEstilos } from "../../ui";
import { Boton } from "./piezas";
import { textoDiaSinMes } from "./periodos";
import type { TareaProgreso } from "./tipos";

/** Largo máximo del comentario: lo justo para leerlo de un vistazo en el resumen. */
export const MAX_VALORACION = 280;

/** Frases que más se repiten al valorar una tarea; un toque las añade al texto. */
export const FRASES_RAPIDAS = [
  "Lo ha hecho muy bien.",
  "Lo ha hecho solo.",
  "Ha necesitado ayuda.",
  "Le ha costado concentrarse.",
  "Ha estado nervioso.",
  "Ha mejorado respecto a otros días.",
] as const;

/** Tareas que se pueden valorar: las empezadas (tienen ejecución), de la más reciente a la más antigua. */
export function tareasValorables(tareas: readonly TareaProgreso[]): TareaProgreso[] {
  return tareas
    .filter((t) => t.inicio_real)
    .sort((a, b) => (b.inicio_real ?? "").localeCompare(a.inicio_real ?? ""));
}

/** Añade una frase al texto, con un espacio si hace falta y sin pasar del máximo. */
export function anadirFrase(texto: string, frase: string): string {
  const base = texto.trimEnd();
  return (base ? `${base} ${frase}` : frase).slice(0, MAX_VALORACION);
}

export function VentanaValoracion43({
  visible,
  nombreAlumno,
  tareas,
  alGuardar,
  alCerrar,
}: {
  visible: boolean;
  nombreAlumno?: string;
  /** Tareas del periodo (se filtran las que se pueden valorar). */
  tareas: readonly TareaProgreso[];
  /** Guarda la valoración de la tarea; si falla, lanza un Error con el mensaje para el tutor. */
  alGuardar: (tareaId: string, texto: string) => Promise<void>;
  alCerrar: () => void;
}) {
  const e = useEstilos(crearEstilos);
  const { colores } = useApariencia();
  const valorables = tareasValorables(tareas).slice(0, 6);
  const [tareaId, setTareaId] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // La elegida, o la más reciente si aún no se ha tocado ninguna.
  const elegida = valorables.find((t) => t.id === tareaId) ?? valorables[0] ?? null;
  const puedeGuardar = Boolean(elegida && texto.trim()) && !guardando;

  const cerrar = () => {
    if (guardando) return;
    setTexto("");
    setTareaId(null);
    setError(null);
    alCerrar();
  };

  const guardar = async () => {
    if (!elegida) return;
    setGuardando(true);
    setError(null);
    try {
      await alGuardar(elegida.id, texto.trim());
      setTexto("");
      setTareaId(null);
      alCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido guardar la valoración.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={cerrar}>
      <Pressable
        style={e.velo}
        onPress={cerrar}
        accessibilityLabel="Cerrar sin guardar"
        testID="velo-valoracion"
      >
        {/* Lo de dentro no cierra la ventana */}
        <Pressable
          style={e.ventana}
          onPress={() => {}}
          accessibilityViewIsModal
          testID="ventana-valoracion"
        >
          <View style={e.cabecera}>
            <Icono nombre="lapiz" tam={26} color={colores.primario} />
            <Texto style={e.titulo} accessibilityRole="header">
              {nombreAlumno ? `Valoración de ${nombreAlumno}` : "Añadir valoración"}
            </Texto>
          </View>

          {valorables.length === 0 ? (
            <Texto style={e.ayuda} testID="sin-tareas-valorables">
              En este periodo no hay tareas empezadas. La valoración se guarda en una tarea que el
              alumno haya hecho: elige otro periodo.
            </Texto>
          ) : (
            <>
              <Texto style={e.paso}>1. ¿Sobre qué tarea?</Texto>
              <ScrollView
                horizontal
                contentContainerStyle={e.fichas}
                showsHorizontalScrollIndicator={false}
              >
                {valorables.map((t) => {
                  const sel = t.id === elegida?.id;
                  return (
                    <Pressable
                      key={t.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: sel }}
                      accessibilityLabel={`${t.titulo}, ${textoDiaSinMes(t.fecha)}`}
                      onPress={() => setTareaId(t.id)}
                      style={({ pressed }) => [
                        e.ficha,
                        sel && e.fichaElegida,
                        pressed && e.pulsado,
                      ]}
                      testID={`valorar-tarea-${t.id}`}
                    >
                      <Texto style={[e.textoFicha, sel && e.textoFichaElegida]} numberOfLines={1}>
                        {t.titulo}
                      </Texto>
                      <Texto style={[e.diaFicha, sel && e.textoFichaElegida]}>
                        {textoDiaSinMes(t.fecha)}
                      </Texto>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Texto style={e.paso}>2. Frases rápidas (un toque las añade)</Texto>
              <View style={e.frases}>
                {FRASES_RAPIDAS.map((f) => (
                  <Pressable
                    key={f}
                    accessibilityRole="button"
                    accessibilityLabel={`Añadir: ${f}`}
                    onPress={() => setTexto((t) => anadirFrase(t, f))}
                    style={({ pressed }) => [e.frase, pressed && e.pulsado]}
                    testID={`frase-${FRASES_RAPIDAS.indexOf(f)}`}
                  >
                    <Icono nombre="mas" tam={14} color={colores.primario} />
                    <Texto style={e.textoFrase}>{f}</Texto>
                  </Pressable>
                ))}
              </View>

              <Texto style={e.paso} nativeID="lbl-valoracion">
                3. Comentario
              </Texto>
              <TextInput
                value={texto}
                onChangeText={(t) => setTexto(t.slice(0, MAX_VALORACION))}
                multiline
                maxLength={MAX_VALORACION}
                placeholder="Escribe cómo ha ido o toca una frase rápida"
                placeholderTextColor={colores.textoSecundario}
                accessibilityLabel="Comentario de la valoración"
                accessibilityLabelledBy="lbl-valoracion"
                style={e.campo}
                testID="campo-valoracion"
              />
              <Texto style={e.contador}>{`${texto.length} / ${MAX_VALORACION}`}</Texto>
            </>
          )}

          {error ? (
            <Texto style={e.error} accessibilityRole="alert" testID="error-valoracion">
              {error}
            </Texto>
          ) : null}

          <View style={e.botones}>
            <Boton
              texto="Cancelar"
              alPulsar={guardando ? null : cerrar}
              testID="cancelar-valoracion"
            />
            <Boton
              texto={guardando ? "Guardando…" : "Guardar"}
              icono="check"
              lleno
              alPulsar={puedeGuardar ? () => void guardar() : null}
              testID="guardar-valoracion"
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
      maxWidth: 560,
      backgroundColor: c.superficie,
      borderRadius: 16,
      borderWidth: FORMA.borde,
      borderColor: c.primario,
      padding: 20,
      gap: 10,
    },
    cabecera: { flexDirection: "row", alignItems: "center", gap: 10 },
    titulo: { fontSize: 22, fontWeight: "700", color: c.texto, flexShrink: 1 },
    paso: { fontSize: 15, fontWeight: "700", color: c.primario, marginTop: 4 },
    ayuda: { fontSize: 16, color: c.textoSecundario },
    fichas: { gap: 8, paddingVertical: 2 },
    ficha: {
      minHeight: 48,
      maxWidth: 200,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
      justifyContent: "center",
    },
    fichaElegida: { borderColor: c.primario, backgroundColor: c.primario },
    textoFicha: { fontSize: 15, fontWeight: "700", color: c.texto },
    diaFicha: { fontSize: 13, color: c.textoSecundario },
    textoFichaElegida: { color: c.textoSobrePrimario },
    frases: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    frase: {
      minHeight: 40,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: c.borde,
      backgroundColor: c.superficieDestacada,
    },
    textoFrase: { fontSize: 14, color: c.texto },
    campo: {
      minHeight: 90,
      borderWidth: FORMA.borde,
      borderColor: c.borde,
      borderRadius: 12,
      padding: 10,
      fontSize: 16,
      color: c.texto,
      backgroundColor: c.superficie,
      textAlignVertical: "top",
    },
    contador: { alignSelf: "flex-end", fontSize: 13, color: c.textoSecundario },
    error: { fontSize: 15, fontWeight: "700", color: c.peligro },
    botones: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 6 },
    pulsado: { opacity: 0.8 },
  });
