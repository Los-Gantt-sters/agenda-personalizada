import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Text } from "react-native";

import { clavePreferenciasLocales } from "../../servicios/preferenciasAlumnoService";
import { TemaProvider } from "../../temas";
import { PreferenciasProvider, usePreferencias } from "../PreferenciasProvider";

jest.mock("../../sesion/SesionProvider", () => ({
  useSesionOpcional: () => null,
}));

function SondaPreferencias() {
  const { preferencias, cambiar, restablecer } = usePreferencias();
  return (
    <>
      <Text testID="estado-tema">{preferencias.tema}</Text>
      <Text testID="estado-fuente">{preferencias.fuente}</Text>
      <Text testID="btn-cambiar" onPress={() => cambiar({ tema: "oscuro", fuente: "atkinson" })}>
        Cambiar
      </Text>
      <Text testID="btn-reset" onPress={restablecer}>
        Reset
      </Text>
    </>
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("PreferenciasProvider con persistir={true}", () => {
  it("carga las preferencias previamente guardadas al volver a montar el proveedor", async () => {
    await AsyncStorage.setItem(
      clavePreferenciasLocales(null),
      JSON.stringify({ tema: "pastel", fuente: "andika" }),
    );

    await render(
      <TemaProvider>
        <PreferenciasProvider persistir>
          <SondaPreferencias />
        </PreferenciasProvider>
      </TemaProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("estado-tema").props.children).toBe("pastel");
      expect(screen.getByTestId("estado-fuente").props.children).toBe("andika");
    });
  });

  it("persiste cambios y restablecimiento en AsyncStorage", async () => {
    await render(
      <TemaProvider>
        <PreferenciasProvider persistir>
          <SondaPreferencias />
        </PreferenciasProvider>
      </TemaProvider>,
    );

    await fireEvent.press(screen.getByTestId("btn-cambiar"));
    await waitFor(async () => {
      const guardado = await AsyncStorage.getItem(clavePreferenciasLocales(null));
      expect(guardado).toBeTruthy();
      expect(JSON.parse(guardado as string).tema).toBe("oscuro");
      expect(JSON.parse(guardado as string).fuente).toBe("atkinson");
    });

    await fireEvent.press(screen.getByTestId("btn-reset"));
    await waitFor(async () => {
      const guardado = await AsyncStorage.getItem(clavePreferenciasLocales(null));
      expect(JSON.parse(guardado as string).tema).toBe("claro");
      expect(JSON.parse(guardado as string).fuente).toBe("lexend");
    });
  });
});
