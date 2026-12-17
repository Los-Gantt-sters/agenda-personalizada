// Zona docente: solo entra el rol «tutor_docente» o «admin» (PROTECTED_ROUTES de sessionGuard).
import { Stack } from "expo-router";

import { ZonaProtegida } from "../../src/sesion";

export default function ZonaDocente() {
  return (
    <ZonaProtegida>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="panel" options={{ title: "Panel del tutor" }} />
        <Stack.Screen name="permisos-alumno" options={{ title: "Permisos del alumno" }} />
        <Stack.Screen name="plan-b" options={{ title: "Plan B" }} />
        <Stack.Screen name="contrasena" options={{ title: "Contraseña de dibujos" }} />
      </Stack>
    </ZonaProtegida>
  );
}
