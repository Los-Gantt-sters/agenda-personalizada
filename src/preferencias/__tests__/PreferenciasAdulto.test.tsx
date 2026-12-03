// Preferencias de un adulto para su propia interfaz (reunión del 03/12/2026): el tutor cambia sus
// colores, su letra y sus botones; se guardan aparte, para él, y no pasan a ningún alumno.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import React from "react";
import { StyleSheet, Text } from "react-native";

import { BotonBarra } from "../../pantalla/MarcoPantalla";
import { clavePreferenciasLocales } from "../../servicios/preferenciasAlumnoService";
import { clavePreferenciasUsuario } from "../../servicios/preferenciasUsuarioService";
import { TemaProvider } from "../../temas";
import { PanelPreferencias } from "../PanelPreferencias";
import { PreferenciasProvider, usePreferencias } from "../PreferenciasProvider";

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockPuedeVolver = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: mockReplace,
    back: mockBack,
    canGoBack: () => mockPuedeVolver,
  }),
}));
// Sin Supabase: solo la copia del dispositivo.
jest.mock("../../lib/supabaseClient", () => ({ supabase: {}, supabaseConfigurado: false }));

type Rol = "tutor_docente" | "estudiante";
let mockUsuario: { id: string; role: Rol; fullName: string; email: string } | null = null;
jest.mock("../../sesion/SesionProvider", () => ({
  useSesionOpcional: () =>
    mockUsuario
      ? { sesion: { user: mockUsuario }, cargando: false, cerrarSesion: jest.fn() }
      : null,
}));

const TUTOR = { id: "tutor-1", role: "tutor_docente" as Rol, fullName: "Carmen Ruiz", email: "" };
const ALUMNO = { id: "alumno-1", role: "estudiante" as Rol, fullName: "Elena", email: "" };

function Sonda() {
  const { preferencias } = usePreferencias();
  return (
    <Text testID="sonda">
      {preferencias.tema}|{preferencias.tamanoBoton}|{preferencias.forma}
    </Text>
  );
}

const conProveedores = (hijos: React.ReactNode) => (
  <TemaProvider>
    <PreferenciasProvider persistir>
      <Sonda />
      {hijos}
    </PreferenciasProvider>
  </TemaProvider>
);

const sonda = () => String(screen.getByTestId("sonda").props.children.join(""));
const estiloBoton = () => StyleSheet.flatten(screen.getByTestId("boton-prueba").props.style);
const boton = (
  <BotonBarra
    icono="flechaAtras"
    texto="Atrás"
    etiqueta="Atrás"
    canal="ambos"
    alPulsar={() => {}}
    testID="boton-prueba"
  />
);

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockUsuario = TUTOR;
  mockPuedeVolver = true;
});

describe("«Mis preferencias» del tutor", () => {
  it("solo salen colores, letra y botones; las del alumnado no", async () => {
    await render(conProveedores(<PanelPreferencias />));

    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Mis preferencias");
    expect(screen.getByTestId("apartado-fondoColores18")).toBeTruthy();
    expect(screen.getByTestId("apartado-textoTipografia19")).toBeTruthy();
    expect(screen.getByTestId("apartado-botones22")).toBeTruthy();
    for (const otro of ["queSeVe17", "agenda24", "reloj25", "ayuda26", "barridoPulsadores"])
      expect(screen.queryByTestId(`apartado-${otro}`)).toBeNull();
  });

  it("«Atrás» vuelve a su panel (y, si se ha recargado la página, lo abre)", async () => {
    await render(conProveedores(<PanelPreferencias />));
    const atras = screen.getByTestId("btn-barra-atras");
    expect(atras.props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(atras);
    expect(mockBack).toHaveBeenCalledTimes(1);

    mockPuedeVolver = false;
    await fireEvent.press(atras);
    expect(mockReplace).toHaveBeenCalledWith("/docente/panel");
  });

  it("lo que guarda se aplica y queda en su cuenta, no en las del dispositivo", async () => {
    const user = userEvent.setup();
    await render(conProveedores(<PanelPreferencias />));

    await user.press(screen.getByTestId("apartado-fondoColores18"));
    await user.press(screen.getByTestId("opcion-tema-oscuro"));
    await user.press(screen.getByTestId("btn-barra-adelante"));
    await user.press(screen.getByTestId("apartado-botones22"));
    await user.press(screen.getByTestId("opcion-tamanoBoton-XL"));
    await user.press(screen.getByTestId("opcion-forma-square"));
    await user.press(screen.getByTestId("btn-barra-adelante"));

    expect(sonda()).toBe("oscuro|XL|square");
    await waitFor(async () => {
      const guardado = JSON.parse(
        (await AsyncStorage.getItem(clavePreferenciasUsuario("tutor-1"))) ?? "{}",
      );
      expect(guardado).toEqual({
        tema: "oscuro",
        fuente: "lexend",
        tamanoLetra: "normal",
        caja: "normal",
        tamanoBoton: "XL",
        forma: "square",
      });
    });
    expect(await AsyncStorage.getItem(clavePreferenciasLocales(null))).toBeNull();
  });

  it("al entrar se cargan las suyas", async () => {
    await AsyncStorage.setItem(
      clavePreferenciasUsuario("tutor-1"),
      JSON.stringify({ tema: "pastel", tamanoBoton: "M", forma: "pill" }),
    );
    await render(conProveedores(null));
    await waitFor(() => expect(sonda()).toBe("pastel|M|pill"));
  });

  it("no pasan al alumno que entra después en el mismo dispositivo", async () => {
    await AsyncStorage.setItem(
      clavePreferenciasUsuario("tutor-1"),
      JSON.stringify({ tema: "oscuro", tamanoBoton: "XL" }),
    );
    await render(conProveedores(null));
    await waitFor(() => expect(sonda()).toBe("oscuro|XL|round"));

    // Sale el tutor y entra un alumno que nunca ha cambiado las suyas: las de siempre
    mockUsuario = ALUMNO;
    await screen.rerender(conProveedores(null));
    await waitFor(() => expect(sonda()).toBe("claro|L|round"));
  });
});

describe("Botones del adulto (barra de abajo)", () => {
  it("con las de siempre, la barra queda igual que en los bocetos", async () => {
    await render(conProveedores(boton));
    expect(estiloBoton()).toMatchObject({ minHeight: 72, borderRadius: 16 });
  });

  it("el tutor los ve del tamaño y la forma que ha elegido", async () => {
    await AsyncStorage.setItem(
      clavePreferenciasUsuario("tutor-1"),
      JSON.stringify({ tamanoBoton: "XL", forma: "square" }),
    );
    await render(conProveedores(boton));
    await waitFor(() => expect(estiloBoton()).toMatchObject({ minHeight: 83, borderRadius: 4 }));
  });

  it("al alumno no le cambian: sus pantallas no tienen scroll", async () => {
    mockUsuario = ALUMNO;
    await render(
      <TemaProvider>
        <PreferenciasProvider preferenciasIniciales={{ tamanoBoton: "XL", forma: "square" }}>
          {boton}
        </PreferenciasProvider>
      </TemaProvider>,
    );
    expect(estiloBoton()).toMatchObject({ minHeight: 72, borderRadius: 16 });
  });
});
