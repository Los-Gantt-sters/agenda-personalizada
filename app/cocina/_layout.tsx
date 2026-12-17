// Zona cocina: solo entra el rol «cocina» o «admin» (PROTECTED_ROUTES de sessionGuard).
import { Stack } from "expo-router";

import { ZonaProtegida } from "../../src/sesion";

export default function ZonaCocina() {
  return (
    <ZonaProtegida>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="parte" options={{ title: "Cocina · Parte del día" }} />
      </Stack>
    </ZonaProtegida>
  );
}
