// Ruta `/docente/contrasena?estudiante=<id>` (SCRUM-306): el tutor pone la contraseña de 3 dibujos de
// su alumno, con la misma cuadrícula con la que el alumno entra. Se abre desde su ficha (37).
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter, type Href } from "expo-router";

import { CredencialDibujos } from "../../src/componentes/autenticacion/CredencialDibujos";
import { Pantalla } from "../../src/pantalla";
import { guardarContrasenaDibujos } from "../../src/servicios/contrasenaDibujosService";
import { ZonaProtegida } from "../../src/sesion";
import type { Paleta } from "../../src/temas";
import { Icono, Texto, useApariencia, useEstilos } from "../../src/ui";

function PonerDibujos() {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  const router = useRouter();
  const { estudiante = "", nombre = "" } = useLocalSearchParams<{
    estudiante?: string;
    nombre?: string;
  }>();
  const [secuencia, setSecuencia] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);
  const quien = nombre || "Tu alumno";

  async function guardar() {
    if (guardando) return;
    setGuardando(true);
    const r = await guardarContrasenaDibujos(estudiante, secuencia);
    setGuardando(false);
    setAviso(
      r.success
        ? { texto: `Guardada. ${quien} ya puede entrar con estos dibujos.`, error: false }
        : { texto: r.error ?? "", error: true },
    );
  }

  return (
    <Pantalla
      sinAyuda
      sinAccesibilidad
      titulo={`Contraseña de dibujos · ${quien}`}
      simbolo={<Icono nombre="candado" color={colores.primario} tam={36} />}
      // Se vuelve a abrir la ficha para que el aviso «Sin contraseña» se actualice
      alAtras={() =>
        router.replace(`/docente/panel?alumno=${encodeURIComponent(estudiante)}` as Href)
      }
      etiquetaAtras="Atrás: volver a la ficha"
    >
      <View style={e.pantalla}>
        {aviso && (
          <Texto
            style={[e.aviso, aviso.error && e.error]}
            accessibilityRole={aviso.error ? "alert" : undefined}
            accessibilityLiveRegion="polite"
          >
            {aviso.texto}
          </Texto>
        )}
        <CredencialDibujos
          estudiante={{
            id: estudiante,
            nombre: quien,
            nombreCompleto: quien,
            claseId: "",
            icono: "",
            color: colores.borde,
          }}
          secuencia={secuencia}
          alCambiarSecuencia={(nueva) => {
            setAviso(null);
            setSecuencia(nueva);
          }}
          alEntrar={() => void guardar()}
          comprobando={guardando}
          instruccion={`Toca 3 dibujos en orden para ${quien}`}
          textoBoton="Guardar"
          textoComprobando="Guardando…"
        />
      </View>
    </Pantalla>
  );
}

export default function ContrasenaDeDibujos() {
  return (
    <ZonaProtegida>
      <Stack.Screen options={{ title: "Contraseña de dibujos" }} />
      <PonerDibujos />
    </ZonaProtegida>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: c.fondo },
    aviso: { fontSize: 20, fontWeight: "700", color: c.texto, textAlign: "center", padding: 8 },
    error: { color: c.peligro },
  });
