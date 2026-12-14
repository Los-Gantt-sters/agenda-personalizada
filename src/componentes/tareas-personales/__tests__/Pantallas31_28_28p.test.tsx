/**
 * Pruebas unitarias de las Pantallas 31 (Biblioteca de tareas),
 * 28 (Editor de datos generales) y 28p (Buscador general de pictogramas)
 * siguiendo los bocetos definitivos de `definitiva_v2/pantallas/`
 * (SCRUM-89 / SCRUM-90 · T-07.1).
 */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as aulasTutorService from "../../../servicios/aulasTutorService";
import * as tareasBibliotecaService from "../../../servicios/tareasBibliotecaService";
import { BibliotecaTareas31 } from "../BibliotecaTareas31";
import { BuscadorPictogramas28p } from "../BuscadorPictogramas28p";
import { EditorTarea28, acotarNumeroPasos28 } from "../EditorTarea28";
import { FlujoTareasPersonales } from "../FlujoTareasPersonales";

describe("SCRUM-90 · Pantallas 31, 28 y 28p (Biblioteca y Editor F11)", () => {
  describe("Pantalla 31 — BibliotecaTareas31", () => {
    it("muestra todas las tareas del Tutor aisladas de Familia sin filtro «Creadas por mí» y navega a Crear, Editar y Asignar", async () => {
      const alCrear = jest.fn();
      const alEditar = jest.fn();
      const alAsignar = jest.fn();

      await render(
        <BibliotecaTareas31
          rol="tutor"
          alCrearNuevaTarea={alCrear}
          alEditarTarea={alEditar}
          alAsignar={alAsignar}
        />,
      );

      expect(screen.getByTestId("pantalla-31-biblioteca-tareas")).toBeTruthy();
      expect(screen.getByText("Carmen Ruiz")).toBeTruthy();
      expect(screen.queryByTestId("etiqueta-todas-tareas-31")).toBeNull();
      expect(screen.queryByText("Todas las tareas")).toBeNull();
      expect(screen.queryByTestId("filtro-31-mine")).toBeNull();
      expect(screen.queryByText("Creadas por mí")).toBeNull();
      expect(screen.getByTestId("scroll-tareas-31")).toBeTruthy();
      expect(screen.getByText("Lavarse las manos")).toBeTruthy();
      expect(screen.getByText("Comedor: Recuento comensales")).toBeTruthy();

      // Aislamiento: Tutor NO ve tareas exclusivas de Familia
      expect(screen.queryByText("Preparar la mochila")).toBeNull();
      expect(screen.queryByText("Cuento antes de dormir")).toBeNull();

      // Buscar por texto
      await fireEvent.changeText(screen.getByTestId("input-buscar-tarea-31"), "reprografía");
      expect(screen.getByText("Encargo de reprografía")).toBeTruthy();
      expect(screen.queryByText("Asamblea matinal")).toBeNull();

      // Acciones Crear nueva tarea, Editar y botón inferior Asignar
      await fireEvent.press(screen.getByTestId("btn-31-crear-nueva-tarea"));
      expect(alCrear).toHaveBeenCalledTimes(1);

      await fireEvent.press(screen.getByTestId("btn-31-editar-t4"));
      expect(alEditar).toHaveBeenCalledWith(
        expect.objectContaining({ id: "t4", titulo: "Encargo de reprografía" }),
      );

      await fireEvent.press(screen.getByLabelText("Asignar"));
      expect(alAsignar).toHaveBeenCalledWith(
        expect.objectContaining({ id: "t4", titulo: "Encargo de reprografía" }),
      );
    });

    it("muestra la misma interfaz para Familia con sus propias tareas aisladas", async () => {
      await render(<BibliotecaTareas31 rol="familia" />);

      expect(screen.getByText("Familia García")).toBeTruthy();
      expect(screen.getByText("Preparar la mochila")).toBeTruthy();
      expect(screen.getByText("Recoger la habitación")).toBeTruthy();
      // Familia NO ve tareas escolares del Tutor
      expect(screen.queryByText("Encargo de reprografía")).toBeNull();
    });
  });

  describe("Pantalla 28 — EditorTarea28", () => {
    it("renderiza Datos generales SIN pestañas superiores y SIN bloque Tipo de tarea/Plan B, permitiendo ajustar pasos entre 1 y 5", async () => {
      const alAbrirBuscador = jest.fn();
      const alContinuarPasos = jest.fn();

      await render(
        <EditorTarea28
          rol="tutor"
          pasosCountInicial={3}
          alAbrirBuscadorPictograma={alAbrirBuscador}
          alContinuarPasos={alContinuarPasos}
        />,
      );

      expect(screen.getByTestId("pantalla-28-editor-tarea")).toBeTruthy();
      expect(screen.getByText("Perfil activo: Tutor")).toBeTruthy();
      expect(screen.getByText("3 pasos")).toBeTruthy();

      // Restricciones negativas del boceto 28.html: SIN pestañas superiores ni Plan B
      expect(screen.queryByText(/1\. Datos generales e icono/i)).toBeNull();
      expect(screen.queryByText(/2\. Pasos y multimedia/i)).toBeNull();
      expect(screen.queryByText(/Tipo de tarea/i)).toBeNull();
      expect(screen.queryByText(/Plan B/i)).toBeNull();

      // Ajustar número de pasos con + y −
      await fireEvent.press(screen.getByTestId("btn-28-incrementar-pasos"));
      expect(screen.getByText("4 pasos")).toBeTruthy();
      // Solo el número: sin lista de pasos de ejemplo debajo, que confundía al crear la tarea
      expect(screen.queryByTestId("lista-pasos-preview-28")).toBeNull();
      expect(screen.queryByText(/Abrir el grifo/)).toBeNull();

      await fireEvent.press(screen.getByTestId("btn-28-decrementar-pasos"));
      await fireEvent.press(screen.getByTestId("btn-28-decrementar-pasos"));
      await fireEvent.press(screen.getByTestId("btn-28-decrementar-pasos"));
      expect(screen.getByText("1 paso")).toBeTruthy();

      // Editar título y abrir buscador 28p
      await fireEvent.changeText(
        screen.getByTestId("input-titulo-tarea-28"),
        "Lavarse las manos despacio",
      );
      await fireEvent.press(screen.getByTestId("btn-28-abrir-buscador-picto"));
      expect(alAbrirBuscador).toHaveBeenCalledWith(
        expect.objectContaining({
          titulo: "Lavarse las manos despacio",
          pasosCount: 1,
        }),
      );

      // Continuar mediante el botón inferior «Pasos»
      await fireEvent.press(screen.getByLabelText("Pasos"));
      expect(alContinuarPasos).toHaveBeenCalledWith(
        expect.objectContaining({
          titulo: "Lavarse las manos despacio",
          pasosCount: 1,
        }),
      );

      expect(acotarNumeroPasos28(0)).toBe(1);
      expect(acotarNumeroPasos28(9)).toBe(5);
    });

    it("muestra el banner de edición individual cuando se edita para un alumno concreto desde 41/42b", async () => {
      await render(<EditorTarea28 rol="tutor" alumnoEditado="Alejandro Pérez" />);

      expect(screen.getByText("Solo alumno: Alejandro Pérez")).toBeTruthy();
      expect(screen.getByText(/Editando tarea únicamente para Alejandro Pérez/i)).toBeTruthy();
    });
  });

  describe("Pantalla 28p — BuscadorPictogramas28p", () => {
    it("busca simultáneamente en ARASAAC y Mi biblioteca SIN Paso 3, SIN panel derecho y SIN botón Adjuntar propio", async () => {
      const alSeleccionar = jest.fn();

      await render(<BuscadorPictogramas28p rol="tutor" alSeleccionarPictograma={alSeleccionar} />);

      expect(screen.getByTestId("pantalla-28p-buscador-pictogramas")).toBeTruthy();
      expect(screen.getByText("Todos (8)")).toBeTruthy();
      expect(screen.getByText("ARASAAC (5)")).toBeTruthy();
      expect(screen.getByText("Mi biblioteca (3)")).toBeTruthy();

      // Restricciones negativas del boceto 28p.html
      expect(screen.queryByText(/Paso 3/i)).toBeNull();
      expect(screen.queryByText(/Pictograma seleccionado/i)).toBeNull();
      expect(screen.queryByText(/Adjuntar propio/i)).toBeNull();

      // Filtrar solo «Mi biblioteca (3)»
      await fireEvent.press(screen.getByTestId("filtro-28p-mio"));
      expect(screen.getByText("Dispensador del aula")).toBeTruthy();
      expect(screen.queryByText("Agua / Aclarar")).toBeNull();

      // Seleccionar un pictograma propio y confirmar con «Seleccionar»
      await fireEvent.press(screen.getByTestId("tarjeta-picto-28p-p-mio-toallitas"));
      await fireEvent.press(screen.getByLabelText("Seleccionar"));
      expect(alSeleccionar).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "p-mio-toallitas",
          titulo: "Toallitas húmedas",
          fuente: "mio",
        }),
      );
    });
  });

  describe("FlujoTareasPersonales con Supabase", () => {
    it("si falla guardarTareaEnBiblioteca no añade tarea fantasma en 31 y muestra el error", async () => {
      const spyListar = jest
        .spyOn(tareasBibliotecaService, "listarTareasBiblioteca")
        .mockResolvedValue({ estado: "ok", datos: [] });
      const spyAulas = jest
        .spyOn(aulasTutorService, "obtenerAulasDelTutor")
        .mockResolvedValue({ estado: "ok", datos: [] });
      const spyGuardar = jest
        .spyOn(tareasBibliotecaService, "guardarTareaEnBiblioteca")
        .mockResolvedValue({
          estado: "error",
          mensaje: "No se pudo guardar en Supabase",
        });

      try {
        await render(
          <FlujoTareasPersonales
            rol="tutor"
            usarBaseDeDatos
            usuarioId="22222222-2222-4222-8222-222222222222"
            catalogoInicial={[]}
          />,
        );

        await fireEvent.press(screen.getByTestId("btn-31-crear-nueva-tarea"));
        await fireEvent.changeText(
          screen.getByTestId("input-titulo-tarea-28"),
          "Tarea fantasma bloqueada",
        );
        await fireEvent.press(screen.getByLabelText("Pasos"));
        await screen.findByTestId("pantalla-28s-editor-pasos");
        // Una tarea nueva llega a 28s con los pasos vacíos: se escribe un título en cada uno
        for (let i = 1; i <= 4; i++) {
          await fireEvent.press(screen.getByTestId(`fila-paso-${i}`));
          await fireEvent.changeText(screen.getByTestId("campo-titulo-paso"), `Paso ${i}`);
          // Cada paso necesita pictograma: se elige el primero del buscador (28p)
          await fireEvent.press(screen.getByTestId("btn-28s-elegir-picto"));
          await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
        }
        await fireEvent.press(screen.getByLabelText("Guardar"));

        expect(await screen.findByText("No se pudo guardar en Supabase")).toBeTruthy();
        expect(screen.getByTestId("pantalla-31-biblioteca-tareas")).toBeTruthy();
        expect(screen.queryByText("Tarea fantasma bloqueada")).toBeNull();
      } finally {
        spyListar.mockRestore();
        spyAulas.mockRestore();
        spyGuardar.mockRestore();
      }
    });
  });
});
