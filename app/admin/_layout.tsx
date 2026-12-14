// Zona de administración: solo entra el rol «admin» (PROTECTED_ROUTES de sessionGuard).
import { Stack } from "expo-router";

import { ZonaProtegida } from "../../src/sesion";

export default function ZonaAdministracion() {
  return (
    <ZonaProtegida>
      {/* Cada pantalla pinta su propia cabecera (src/pantalla): sin la barra de navegación. */}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" options={{ title: "Panel de administración" }} />
        <Stack.Screen name="vinculos" options={{ title: "Tutores y familias" }} />
        <Stack.Screen name="aulas" options={{ title: "Aulas y clases" }} />
        <Stack.Screen name="menus" options={{ title: "Menús y alergias" }} />
        <Stack.Screen name="usuario" options={{ title: "Ficha de usuario" }} />
        <Stack.Screen name="dashboard" options={{ title: "Panel de administración" }} />
      </Stack>
    </ZonaProtegida>
  );
}
