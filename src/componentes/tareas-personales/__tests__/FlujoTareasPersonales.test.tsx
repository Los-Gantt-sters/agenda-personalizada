/**
 * Pruebas de integración del flujo completo `FlujoTareasPersonales`
 * (31 <-> 28 <-> 28p -> 28ok y 31 -> 28b -> 28c) y edición individual por alumno
 * (SCRUM-89 / SCRUM-92 · T-07.3).
 */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { FlujoTareasPersonales } from "../FlujoTareasPersonales";
import { crearRepositorioPasosMemoria } from "../../pasos/repositorioPasosMemoria";
import * as tareasBibliotecaService from "../../../servicios/tareasBibliotecaService";

/** En 28s, escribe un título en cada uno de los `n` pasos (vacíos en una tarea nueva). */
async function titularPasos28s(n: number) {
  for (let i = 1; i <= n; i++) {
    await fireEvent.press(screen.getByTestId(`fila-paso-${i}`));
    await fireEvent.changeText(screen.getByTestId("campo-titulo-paso"), `Mi paso ${i}`);
    // Cada paso necesita pictograma: se elige el primero del buscador (28p)
    await fireEvent.press(screen.getByTestId("btn-28s-elegir-picto"));
    await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
  }
}

describe("SCRUM-92 · FlujoTareasPersonales (Flujo integrado HU-07)", () => {
  it("completa el flujo 31 -> 28 -> 28p -> 28 -> 28ok -> 31 guardando una nueva tarea en la Biblioteca", async () => {
    await render(<FlujoTareasPersonales rol="tutor" />);

    // 1. Pantalla 31 (Biblioteca de tareas)
    expect(screen.getByTestId("pantalla-31-biblioteca-tareas")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("btn-31-crear-nueva-tarea"));

    // 2. Pantalla 28 (Editor Datos generales)
    expect(screen.getByTestId("pantalla-28-editor-tarea")).toBeTruthy();
    await fireEvent.changeText(
      screen.getByTestId("input-titulo-tarea-28"),
      "Higiene con toallitas",
    );
    await fireEvent.press(screen.getByTestId("btn-28-abrir-buscador-picto"));

    // 3. Pantalla 28p (Buscador unificado ARASAAC + Mi biblioteca)
    expect(screen.getByTestId("pantalla-28p-buscador-pictogramas")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tarjeta-picto-28p-p-mio-toallitas"));
    await fireEvent.press(screen.getByLabelText("Seleccionar"));

    // 4. Regreso a Pantalla 28 con el pictograma aplicado y avance con «Pasos»
    expect(screen.getByTestId("pantalla-28-editor-tarea")).toBeTruthy();
    expect(screen.getByText("Pictograma actual: Toallitas húmedas")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Pasos"));

    // 4b. HU-10: Pantalla 28s (pasos y multimedia), con los pasos vacíos -> «Guardar»
    expect(await screen.findByTestId("pantalla-28s-editor-pasos")).toBeTruthy();
    expect(screen.getByText("Pasos de la tarea (4)")).toBeTruthy();
    expect(screen.getByText("Paso 1: (sin título)")).toBeTruthy();
    expect(screen.queryByText(/Abrir el grifo/)).toBeNull();
    await titularPasos28s(4);
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));

    // 5. Pantalla 28ok (Confirmación) -> «Aceptar» vuelve a 31
    expect(await screen.findByTestId("pantalla-28ok-confirmacion")).toBeTruthy();
    expect(screen.getByText("Higiene con toallitas")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Aceptar"));

    // 6. De vuelta en 31 con la nueva tarea creada en la biblioteca del Tutor
    expect(screen.getByTestId("pantalla-31-biblioteca-tareas")).toBeTruthy();
    expect(screen.getByText("Higiene con toallitas")).toBeTruthy();
  });

  it("completa el flujo de asignación 31 -> 28b (alumnos marcados por defecto) -> 28c (horario por rol) -> 31", async () => {
    const alHorarioGuardado = jest.fn();

    await render(<FlujoTareasPersonales rol="familia" alHorarioGuardado={alHorarioGuardado} />);

    // En 31 (Familia), pulsar «Asignar» navega a 28b
    expect(screen.getByTestId("pantalla-31-biblioteca-tareas")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Asignar"));

    // En 28b, todos los alumnos están marcados por defecto; pulsar «Horario» navega a 28c
    expect(screen.getByTestId("pantalla-28b-asignar-alumnos")).toBeTruthy();
    expect(screen.getByText("1 clase · 6 alumnos (Todos)")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Horario"));

    // En 28c (Familia), muestra la franja 15:00 a 08:00 y al pulsar «Guardar» vuelve a 31
    expect(screen.getByTestId("pantalla-28c-horario")).toBeTruthy();
    expect(screen.getByText("Franja Familia: 15:00 a 08:00")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Guardar"));

    expect(alHorarioGuardado).toHaveBeenCalledWith(
      expect.objectContaining({
        rol: "familia",
        horaInicio: "17:30",
      }),
    );
    expect(screen.getByTestId("pantalla-31-biblioteca-tareas")).toBeTruthy();
  });

  it("ejecuta la edición exclusiva para un alumno concreto (28 -> 28ok -> retorno a 39) sin modificar la biblioteca general", async () => {
    const alVolverAgendaAlumno = jest.fn();

    await render(
      <FlujoTareasPersonales
        rol="tutor"
        pantallaInicial="28"
        alumnoEditadoInicial="Alejandro Pérez"
        tareaInicialId="t1"
        alVolverAgendaAlumno={alVolverAgendaAlumno}
      />,
    );

    expect(screen.getByTestId("pantalla-28-editor-tarea")).toBeTruthy();
    expect(screen.getByText("Solo alumno: Alejandro Pérez")).toBeTruthy();

    await fireEvent.changeText(
      screen.getByTestId("input-titulo-tarea-28"),
      "Lavarse las manos (Alejandro)",
    );
    await fireEvent.press(screen.getByLabelText("Pasos"));
    // HU-10: los pasos se configuran en 28s antes de la confirmación.
    await screen.findByTestId("pantalla-28s-editor-pasos");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByTestId("pantalla-28ok-confirmacion")).toBeTruthy();
    expect(
      screen.getByText(
        "Los cambios de la tarea se han guardado únicamente para el alumno Alejandro Pérez.",
      ),
    ).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Aceptar"));
    expect(alVolverAgendaAlumno).toHaveBeenCalledWith(
      "39",
      expect.objectContaining({
        alumno: "Alejandro Pérez",
        tarea: expect.objectContaining({
          titulo: "Lavarse las manos (Alejandro)",
        }),
      }),
    );
  });
});

describe("HU-10 (SCRUM-95): editor de pasos 28s dentro del flujo 28 -> 28s -> 28ok", () => {
  it("abre 28s con tantos pasos como se eligieron en 28, «Atrás» vuelve a 28 y «Guardar» a 28ok", async () => {
    await render(<FlujoTareasPersonales rol="tutor" pantallaInicial="28" />);
    expect(screen.getByTestId("texto-contador-pasos-28")).toHaveTextContent("5 pasos");
    await fireEvent.press(screen.getByLabelText("Disminuir número de pasos"));
    await fireEvent.press(screen.getByLabelText("Pasos"));

    expect(await screen.findByTestId("pantalla-28s-editor-pasos")).toBeTruthy();
    expect(screen.getByText("Pasos de la tarea (4)")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-28-editor-tarea")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Pasos"));
    await screen.findByTestId("pantalla-28s-editor-pasos");
    await fireEvent.press(screen.getByTestId("btn-28s-anadir"));
    await fireEvent.changeText(screen.getByTestId("campo-titulo-paso"), "Cierra el grifo");
    // Cada paso necesita pictograma: se elige el primero del buscador (28p)
    await fireEvent.press(screen.getByTestId("btn-28s-elegir-picto"));
    await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByTestId("pantalla-28ok-confirmacion")).toBeTruthy();
  });

  it("una tarea nueva abre 28s con los pasos vacíos aunque antes se haya creado otra", async () => {
    await render(<FlujoTareasPersonales rol="tutor" />);

    await fireEvent.press(screen.getByTestId("btn-31-crear-nueva-tarea"));
    await fireEvent.press(screen.getByLabelText("Pasos"));
    await screen.findByTestId("pantalla-28s-editor-pasos");
    await titularPasos28s(4);
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
    await screen.findByTestId("pantalla-28ok-confirmacion");
    await fireEvent.press(screen.getByLabelText("Aceptar"));

    await fireEvent.press(screen.getByTestId("btn-31-crear-nueva-tarea"));
    await fireEvent.press(screen.getByLabelText("Disminuir número de pasos"));
    await fireEvent.press(screen.getByLabelText("Pasos"));
    await screen.findByTestId("pantalla-28s-editor-pasos");

    expect(screen.getByText("Pasos de la tarea (3)")).toBeTruthy();
    expect(screen.getByText("Paso 1: (sin título)")).toBeTruthy();
    expect(screen.queryByText(/Mi paso/)).toBeNull();
  });

  it("«Elegir pictograma» en 28s abre el buscador 28p de la HU-07 (ARASAAC + Mi biblioteca)", async () => {
    await render(<FlujoTareasPersonales rol="tutor" pantallaInicial="28" />);
    await fireEvent.press(screen.getByLabelText("Pasos"));
    await screen.findByTestId("pantalla-28s-editor-pasos");

    await fireEvent.press(screen.getByTestId("btn-28s-elegir-picto"));
    expect(screen.getByTestId("pantalla-28p-buscador-pictogramas")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tarjeta-picto-28p-p-mio-toallitas"));
    await fireEvent.press(screen.getByLabelText("Seleccionar"));

    expect(screen.getByTestId("pantalla-28s-editor-pasos")).toBeTruthy();
  });
});

describe("Editar una tarea guardada y subir el «Número de pasos»", () => {
  it("28s ya trae los pasos nuevos en blanco, sin tener que pulsar «Añadir paso»", async () => {
    const ID = "00000000-0000-0000-0000-0000000000a1";
    jest.spyOn(tareasBibliotecaService, "listarTareasBiblioteca").mockResolvedValue({
      estado: "ok",
      datos: [
        {
          id: ID,
          owner: "tutor",
          mine: true,
          titulo: "Ir al baño",
          descripcion: "",
          pictogramaId: 6929,
          pictogramaUrl: "https://static.arasaac.org/pictograms/6929/6929_500.png",
          pasosCount: 2,
          subtitulo: "2 pasos",
        },
      ],
    });
    const repo = crearRepositorioPasosMemoria({
      [ID]: [
        { id: "a", orden: 1, titulo: "Entra", texto: "", pictograma_url: "https://picto/1.png" },
        { id: "b", orden: 2, titulo: "Sal", texto: "", pictograma_url: "https://picto/2.png" },
      ],
    });
    await render(
      <FlujoTareasPersonales rol="tutor" usarBaseDeDatos usuarioId={null} repoPasos={repo} />,
    );

    await fireEvent.press(await screen.findByTestId(`btn-31-editar-${ID}`));
    expect(screen.getByTestId("texto-contador-pasos-28")).toHaveTextContent("2 pasos");
    await fireEvent.press(screen.getByLabelText("Aumentar número de pasos"));
    await fireEvent.press(screen.getByLabelText("Pasos"));

    expect(await screen.findByText("Pasos de la tarea (3)")).toBeTruthy();
    expect(screen.getByText("Paso 1: Entra")).toBeTruthy();
    expect(screen.getByText("Paso 3: (sin título)")).toBeTruthy();
  });
});

describe("Buscador de pictogramas de un paso (28s → 28p)", () => {
  it("no se reinicia cuando el panel se repinta (p. ej. al comprobar las alertas SOS)", async () => {
    const { rerender } = await render(
      <FlujoTareasPersonales rol="tutor" pantallaInicial="28" alCerrarSesion={() => {}} />,
    );
    await fireEvent.press(screen.getByLabelText("Pasos"));
    await screen.findByTestId("pantalla-28s-editor-pasos");
    await fireEvent.press(screen.getByTestId("btn-28s-elegir-picto"));
    await fireEvent.changeText(screen.getByTestId("input-buscar-picto-28p"), "jabón");

    // El panel se repinta y pasa funciones nuevas (como hace cada 5 s con las alertas SOS)
    await rerender(
      <FlujoTareasPersonales rol="tutor" pantallaInicial="28" alCerrarSesion={() => {}} />,
    );

    expect(screen.getByTestId("input-buscar-picto-28p").props.value).toBe("jabón");
  });
});
