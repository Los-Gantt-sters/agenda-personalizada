// Zona familiar: solo entra el rol «familiar» o «admin» (PROTECTED_ROUTES de sessionGuard).
import { Stack } from "expo-router";

import { ZonaProtegida } from "../../src/sesion";

export default function ZonaFamiliar() {
  return (
    <ZonaProtegida>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="resumen" options={{ title: "Espacio de la familia" }} />
        <Stack.Screen name="permisos-alumno" options={{ title: "Permisos del alumno" }} />
      </Stack>
    </ZonaProtegida>
  );
}
