// Zona especialista: solo entra el rol «especialista» o «admin» (PROTECTED_ROUTES de sessionGuard).
import { Stack } from "expo-router";

import { ZonaProtegida } from "../../src/sesion";

export default function ZonaEspecialista() {
  return (
    <ZonaProtegida>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="terapias" options={{ title: "Panel del especialista" }} />
      </Stack>
    </ZonaProtegida>
  );
}
