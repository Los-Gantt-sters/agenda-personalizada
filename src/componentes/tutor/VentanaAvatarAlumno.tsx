// Ventana «Cambiar avatar» de la ficha del alumno (37): el tutor toca el lápiz junto al nombre,
// elige otro dibujo de la rejilla o sube una foto o un dibujo de su galería, y pulsa «Guardar». Es
// una ventana encima de la 37, solo para adultos (el alumno nunca la ve), como la de «Añadir
// valoración» de la 43. «Cancelar» o tocar fuera la cierra sin cambiar nada.
// La foto se ve en la pantalla de entrar, que no pide contraseña: por eso se avisa de no subir
// fotos de la cara del alumno.
import { useEffect, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import type { EleccionAvatar } from "../../servicios/avatarAlumnoService";
import { seleccionarArchivoImagenPropio } from "../../servicios/bibliotecaPictogramasService";
import { soltarUrlLocal, urlLocalDeImagen } from "../../servicios/imagenesPublicas";
import type { Paleta } from "../../temas";
import { FORMA, Icono, Texto, useApariencia, useEstilos } from "../../ui";
import { Boton } from "../progreso/piezas";
import { AVATARES_ALUMNO, nombreAvatar } from "./avataresAlumno";

/** Valor de «elegido» cuando lo marcado es la foto (la de ahora o una nueva de la galería). */
const FOTO = "foto";

export const AVISO_FOTO_AVATAR =
  "No subas fotos de la cara del alumno: el avatar se ve en la pantalla de entrar, sin contraseña.";

export function VentanaAvatarAlumno({
  nombreAlumno,
  iconoActual,
  fotoActual = null,
  alGuardar,
  alCerrar,
}: {
  nombreAlumno: string;
  iconoActual: string;
  /** Foto o dibujo que tiene ahora de avatar, si tiene. */
  fotoActual?: string | null;
  /** Guarda el avatar; si falla, lanza un Error con el mensaje para el tutor. */
  alGuardar: (eleccion: EleccionAvatar) => Promise<void>;
  alCerrar: () => void;
}) {
  const e = useEstilos(crearEstilos);
  const { colores } = useApariencia();
  // La foto que sale en su recuadro: la de ahora o la nueva elegida de la galería (archivo)
  const [foto, setFoto] = useState<{ archivo: Blob | null; url: string } | null>(
    fotoActual ? { archivo: null, url: fotoActual } : null,
  );
  const [elegido, setElegido] = useState(fotoActual ? FOTO : iconoActual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dirección local de la foto nueva, para soltarla al cambiarla o al cerrar la ventana
  const urlLocal = useRef<string | null>(null);
  useEffect(() => () => soltarUrlLocal(urlLocal.current), []);

  // Si el que tiene ahora no es del catálogo, sale el primero para poder dejarlo como está
  const avatares = AVATARES_ALUMNO.some((a) => a.id === iconoActual)
    ? AVATARES_ALUMNO
    : [{ id: iconoActual, nombre: "El de ahora" }, ...AVATARES_ALUMNO];
  // Con foto nueva, o con un emoji distinto del que se ve ahora (con foto, cualquier emoji la quita)
  const cambia =
    elegido === FOTO ? Boolean(foto?.archivo) : elegido !== iconoActual || !!fotoActual;
  const puedeGuardar = cambia && !guardando;

  const elegir = (valor: string) => {
    setError(null);
    setElegido(valor);
  };

  const cerrar = () => {
    if (!guardando) alCerrar();
  };

  const subirDeGaleria = async () => {
    setError(null);
    const elegida = await seleccionarArchivoImagenPropio();
    if (!elegida) return;
    if (!elegida.archivo.type.startsWith("image/")) {
      setError("Ese archivo no es una imagen. Elige una foto o un dibujo.");
      return;
    }
    soltarUrlLocal(urlLocal.current);
    const url = urlLocalDeImagen(elegida.archivo);
    urlLocal.current = url || null;
    setFoto({ archivo: elegida.archivo, url });
    setElegido(FOTO);
  };

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await alGuardar(
        elegido === FOTO && foto?.archivo ? { foto: foto.archivo } : { icono: elegido },
      );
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
              {elegido !== FOTO ? (
                <Texto style={e.emojiGrande}>{elegido}</Texto>
              ) : foto?.url ? (
                <Image
                  source={{ uri: foto.url }}
                  style={e.fotoGrande}
                  testID="avatar-elegido-foto"
                />
              ) : (
                <Icono nombre="imagen" color={colores.primario} tam={30} />
              )}
            </View>
            <View style={e.textosCabecera}>
              <Texto style={e.titulo} accessibilityRole="header">
                {`Avatar de ${nombreAlumno}`}
              </Texto>
              <Texto style={e.ayuda}>
                Toca un dibujo o sube una foto y pulsa «Guardar». Lo verá al elegir su tarjeta para
                entrar.
              </Texto>
            </View>
          </View>

          <View style={e.filaFoto}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Subir una foto o un dibujo de la galería"
              disabled={guardando}
              onPress={() => void subirDeGaleria()}
              style={({ pressed }) => [e.recuadroMas, pressed && e.recuadroPulsado]}
              testID="subir-foto-avatar"
            >
              <Texto style={e.simboloMas}>+</Texto>
              <Texto style={e.textoSubir}>Subir foto</Texto>
            </Pressable>
            {foto ? (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: elegido === FOTO }}
                accessibilityLabel={
                  foto.archivo ? "Avatar: la foto de la galería" : "Avatar: la foto de ahora"
                }
                onPress={() => elegir(FOTO)}
                style={({ pressed }) => [
                  e.opcion,
                  e.opcionFoto,
                  elegido === FOTO && e.opcionElegida,
                  pressed && e.pulsado,
                ]}
                testID="avatar-foto"
              >
                {foto.url ? (
                  <Image source={{ uri: foto.url }} style={e.miniatura} />
                ) : (
                  <Icono nombre="imagen" color={colores.primario} tam={26} />
                )}
              </Pressable>
            ) : null}
            <View style={e.aviso}>
              <Icono nombre="alerta" color={colores.textoSecundario} tam={18} />
              <Texto style={e.textoAviso} testID="aviso-foto-avatar">
                {AVISO_FOTO_AVATAR}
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
                  onPress={() => elegir(a.id)}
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
              etiqueta={
                guardando
                  ? "Guardando"
                  : elegido === FOTO
                    ? "Guardar la foto como avatar"
                    : `Guardar el avatar ${nombreAvatar(elegido)}`
              }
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
    fotoGrande: { width: 58, height: 58, borderRadius: 29 },
    filaFoto: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 },
    recuadroMas: {
      width: 60,
      height: 60,
      borderRadius: 12,
      borderWidth: 3,
      borderStyle: "dashed",
      borderColor: c.primario,
      backgroundColor: c.superficie,
      alignItems: "center",
      justifyContent: "center",
    },
    recuadroPulsado: { backgroundColor: c.superficieDestacada },
    simboloMas: { fontSize: 22, lineHeight: 24, fontWeight: "700", color: c.primario },
    textoSubir: { fontSize: 11, fontWeight: "700", color: c.primario },
    opcionFoto: { overflow: "hidden", padding: 0 },
    miniatura: { width: "100%", height: "100%" },
    aviso: { flex: 1, minWidth: 240, flexDirection: "row", alignItems: "center", gap: 6 },
    textoAviso: { flexShrink: 1, fontSize: 14, color: c.textoSecundario },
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
