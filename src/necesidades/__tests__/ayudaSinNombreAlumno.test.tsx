// La pantalla de Ayuda no enseña el nombre del alumno arriba a la derecha, como el resto de sus
// pantallas (03/12/2026).
import React from "react";
import { Text } from "react-native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { ProveedorNecesidades } from "../ProveedorNecesidades";

jest.mock("../../sesion/SesionProvider", () => ({
  useSesionOpcional: () => ({
    sesion: { user: { id: "alu-1", fullName: "Elena Ruiz", role: "estudiante", email: "" } },
    cargando: false,
    cerrarSesion: jest.fn(),
  }),
}));

it("con la sesión de un alumno, «¿Qué necesitas?» no lleva su nombre en la cabecera", async () => {
  await render(
    <ProveedorNecesidades>
      <Text>Pantalla Principal</Text>
    </ProveedorNecesidades>,
  );
  await userEvent.setup().press(screen.getByRole("button", { name: /necesito ayuda/i }));

  expect(screen.getByText("¿Qué necesitas?")).toBeTruthy();
  expect(screen.queryByTestId("chip-alumno")).toBeNull();
  expect(screen.queryByText("Elena")).toBeNull();
});
