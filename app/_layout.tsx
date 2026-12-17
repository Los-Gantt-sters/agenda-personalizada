import { Stack } from "expo-router";
import { VigilanteAlertasSosTutor } from "../src/componentes/alertas-sos";
import { MotorBarridoProvider } from "../src/componentes/barrido-pulsadores";
import { ProveedorNecesidades } from "../src/necesidades";
import { PreferenciasProvider, useFuentesPreferencias } from "../src/preferencias";
import { ExigirContrasenaPropia, SesionProvider } from "../src/sesion";
import { TemaProvider } from "../src/temas";

export default function RootLayout() {
  // Las fuentes de Lectura Fácil se cargan al arrancar; si tardan, se ve la fuente del sistema
  useFuentesPreferencias();

  return (
    <TemaProvider>
      <MotorBarridoProvider configuracionInicial={{ modo: "desactivado", intervaloMs: 1600 }}>
        <SesionProvider>
          <PreferenciasProvider persistir>
            {/* El botón «Ayuda» ya no flota: va en la barra inferior de cada pantalla (src/pantalla). */}
            <ProveedorNecesidades inicialmenteVisible={false}>
              {/*
              Sin la barra de navegación del sistema: cada pantalla pinta su cabecera y su barra
              inferior (Ayuda, Atrás, Adelante y Accesibilidad) con el componente Pantalla.
              La pestaña del navegador la nombra Pantalla con el título de cada pantalla; estos
              títulos quedan como nombre de cada ruta para la navegación.
            */}
              <ExigirContrasenaPropia />
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" options={{ title: "Agensible" }} />
                <Stack.Screen name="login-estudiantes" options={{ title: "Entrar" }} />
                <Stack.Screen name="login" options={{ title: "Acceso para adultos" }} />
                <Stack.Screen
                  name="cambiar-contrasena"
                  options={{ title: "Elige tu contraseña" }}
                />
                <Stack.Screen name="agenda" options={{ title: "Mi agenda" }} />
                <Stack.Screen name="preferencias" options={{ title: "Preferencias" }} />
                <Stack.Screen name="demo-pictogramas" options={{ title: "Pictogramas" }} />
                <Stack.Screen name="demo-reloj" options={{ title: "Reloj visual" }} />
                {/* Paneles de los adultos: sin título se vería el nombre de la ruta en la pestaña. */}
                <Stack.Screen name="docente" options={{ title: "Panel del tutor" }} />
                <Stack.Screen name="familiar" options={{ title: "Espacio de la familia" }} />
                <Stack.Screen name="cocina" options={{ title: "Cocina · Parte del día" }} />
                <Stack.Screen name="especialista" options={{ title: "Panel del especialista" }} />
                <Stack.Screen name="admin" options={{ title: "Tutores y familias" }} />
                <Stack.Screen
                  name="biblioteca-pictogramas"
                  options={{ title: "Mi biblioteca de pictogramas" }}
                />
                <Stack.Screen name="progreso" options={{ title: "Progreso e historial" }} />
                <Stack.Screen name="reprografia" options={{ title: "Reprografía" }} />
                <Stack.Screen
                  name="ejecucion-restringida"
                  options={{ title: "Ejecución accesible" }}
                />
              </Stack>
              {/* Al tutor le salta una ventana con cada aviso SOS nuevo, esté en la pantalla que esté */}
              <VigilanteAlertasSosTutor />
            </ProveedorNecesidades>
          </PreferenciasProvider>
        </SesionProvider>
      </MotorBarridoProvider>
    </TemaProvider>
  );
}
