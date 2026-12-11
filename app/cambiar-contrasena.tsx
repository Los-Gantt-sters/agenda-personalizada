// «Elige tu contraseña» (SCRUM-278): quien entra con la contraseña temporal que le puso
// administración tiene que elegir la suya antes de usar la app. No tiene boceto.
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Redirect, type Href } from "expo-router";

import { Pantalla } from "../src/pantalla";
import { cambiarContrasenaTemporal, getRoleHomeRoute } from "../src/servicios/authService";
import { useSesion } from "../src/sesion";
import type { Paleta } from "../src/temas";
import { Icono, Texto, useApariencia, useEstilos } from "../src/ui";

export default function CambiarContrasena() {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  const { sesion, cargando, cerrarSesion } = useSesion();
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  if (cargando) return <Texto style={e.ayuda}>Comprobando…</Texto>;
  if (!sesion) return <Redirect href={"/login" as Href} />;
  // Ya la ha cambiado (o no tenía que hacerlo): a su pantalla de inicio
  if (!sesion.user.debeCambiarContrasena) {
    return <Redirect href={getRoleHomeRoute(sesion.user.role) as Href} />;
  }
  const { email } = sesion.user;

  async function guardar() {
    if (guardando) return;
    if (nueva.length < 6) {
      return setError("La contraseña tiene que tener 6 caracteres como mínimo.");
    }
    if (nueva !== repetida) return setError("Las dos contraseñas no son iguales.");
    setError(null);
    setGuardando(true);
    const r = await cambiarContrasenaTemporal(email, nueva);
    if (!r.success) {
      setGuardando(false);
      setError(r.error ?? null);
    }
  }

  const campo = (etiqueta: string, valor: string, alCambiar: (v: string) => void) => (
    <View style={e.campo}>
      <Texto style={e.etiqueta}>{etiqueta}</Texto>
      <TextInput
        style={e.entrada}
        accessibilityLabel={etiqueta}
        value={valor}
        onChangeText={alCambiar}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
    </View>
  );

  return (
    <Pantalla
      sinAyuda
      sinAccesibilidad
      titulo="Elige tu contraseña"
      simbolo={<Icono nombre="candado" color={colores.primario} tam={36} />}
      alAtras={() => void cerrarSesion()}
      etiquetaAtras="Atrás: salir"
      alAdelante={guardando ? null : () => void guardar()}
      textoAdelante="Guardar"
      etiquetaAdelante="Guardar mi contraseña"
    >
      <View style={e.pantalla}>
        <Texto style={e.ayuda}>Has entrado con una contraseña temporal. Pon la tuya.</Texto>
        {campo("Contraseña nueva", nueva, setNueva)}
        {campo("Repite la contraseña", repetida, setRepetida)}
        {error && (
          <View style={e.filaError}>
            <Icono nombre="alerta" color={colores.peligro} tam={22} />
            <Texto style={e.error} accessibilityRole="alert">
              {error}
            </Texto>
          </View>
        )}
      </View>
    </Pantalla>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    pantalla: {
      flex: 1,
      alignSelf: "center",
      width: "100%",
      maxWidth: 520,
      justifyContent: "center",
      padding: 16,
      gap: 14,
    },
    ayuda: { fontSize: 20, color: c.texto },
    campo: { gap: 4 },
    etiqueta: { fontSize: 16, fontWeight: "700", color: c.texto },
    entrada: {
      minHeight: 56,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
      fontSize: 20,
      color: c.texto,
    },
    filaError: { flexDirection: "row", alignItems: "center", gap: 8 },
    error: { flexShrink: 1, fontSize: 18, fontWeight: "700", color: c.peligro },
  });
