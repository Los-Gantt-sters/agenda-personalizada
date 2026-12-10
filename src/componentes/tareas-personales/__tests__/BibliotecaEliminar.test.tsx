import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

import { MotorBarridoProvider } from "../../barrido-pulsadores";
import { PreferenciasProvider } from "../../../preferencias";
import { ProveedorNecesidades } from "../../../necesidades";
import { TemaProvider } from "../../../temas";
import { FlujoTareasPersonales } from "../FlujoTareasPersonales";

function Envoltura({ children }: { children: React.ReactNode }) {
  return (
    <TemaProvider>
      <MotorBarridoProvider>
        <PreferenciasProvider>
          <ProveedorNecesidades>{children}</ProveedorNecesidades>
        </PreferenciasProvider>
      </MotorBarridoProvider>
    </TemaProvider>
  );
}

describe("Biblioteca de tareas: crear y eliminar tareas", () => {
  it("permite crear una tarea nueva y eliminar tanto tareas existentes como recién creadas", async () => {
    await render(
      <Envoltura>
        <FlujoTareasPersonales rol="tutor" />
      </Envoltura>,
    );

    // 1. Elimina una tarea existente de la biblioteca («t1»)
    expect(screen.getByTestId("tarjeta-tarea-31-t1")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("btn-31-eliminar-t1"));
    expect(screen.queryByTestId("tarjeta-tarea-31-t1")).toBeNull();

    // 2. Crea una tarea nueva desde 31 -> 28 -> 28s -> 28ok -> 31
    await fireEvent.press(screen.getByTestId("btn-31-crear-nueva-tarea"));
    await fireEvent.changeText(screen.getByTestId("input-titulo-tarea-28"), "Ordenar estantería");
    await fireEvent.press(screen.getByLabelText("Pasos"));
    expect(await screen.findByTestId("pantalla-28s-editor-pasos")).toBeTruthy();
    // Una tarea nueva llega a 28s con los pasos vacíos: se escribe un título en cada uno
    for (let i = 1; i <= 4; i++) {
      await fireEvent.press(screen.getByTestId(`fila-paso-${i}`));
      await fireEvent.changeText(screen.getByTestId("campo-titulo-paso"), `Paso ${i}`);
      // Cada paso necesita pictograma: se elige el primero del buscador (28p)
      await fireEvent.press(screen.getByTestId("btn-28s-elegir-picto"));
      await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
    }
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByTestId("pantalla-28ok-confirmacion")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Aceptar"));

    expect(screen.getByText("Ordenar estantería")).toBeTruthy();

    // 3. Elimina la tarea recién creada buscando su botón de eliminar por etiqueta accesible
    await fireEvent.press(screen.getByLabelText("Eliminar Ordenar estantería"));
    expect(screen.queryByText("Ordenar estantería")).toBeNull();
  });
});
