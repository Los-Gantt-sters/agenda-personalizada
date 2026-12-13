/**
 * Pruebas unitarias de las Pantallas 28b (Asignar clase y alumnos marcados por defecto),
 * 28c (Horario único adaptado por rol Tutor 08-15h vs Familia 15-08h) y
 * 28ok (Confirmación de edición con retorno dinámico)
 * siguiendo los bocetos definitivos de `definitiva_v2/pantallas/`
 * (SCRUM-89 / SCRUM-91 · T-07.2).
 */

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  esHoraPermitidaParaRol28c,
  resolverDestinoConfirmacion28ok,
  validarProgramacionHorario28c,
} from "../../../servicios/tareasPersonalesService";
import { AsignarClaseAlumnos28b } from "../AsignarClaseAlumnos28b";
import { ConfirmacionTarea28ok } from "../ConfirmacionTarea28ok";
import { ProgramarHorario28c } from "../ProgramarHorario28c";

describe("SCRUM-91 · Pantallas 28b, 28c y 28ok", () => {
  describe("Pantalla 28b — AsignarClaseAlumnos28b", () => {
    it("marca a todos los alumnos por defecto, vuelve a marcarlos al cambiar de clase y navega con «Horario»", async () => {
      const alContinuarHorario = jest.fn();

      await render(<AsignarClaseAlumnos28b alContinuarHorario={alContinuarHorario} />);

      expect(screen.getByTestId("pantalla-28b-asignar-alumnos")).toBeTruthy();
      expect(screen.getByText("1 clase · 6 alumnos (Todos)")).toBeTruthy();

      // Restricción negativa del boceto 28b.html: SIN botón «Cambiar clases / alumnos»
      expect(screen.queryByText(/Cambiar clases \/ alumnos/i)).toBeNull();

      // Desmarcar a un alumno (Fernando) actualiza el contador a 5 alumnos
      await fireEvent.press(screen.getByTestId("tarjeta-alumno-28b-fer"));
      expect(screen.getByText("1 clase · 5 alumnos")).toBeTruthy();

      // Al seleccionar otra clase (Clase Círculo) se vuelven a marcar TODOS los alumnos por defecto
      await fireEvent.press(screen.getByTestId("tarjeta-clase-28b-cir"));
      expect(screen.getByText("1 clase · 6 alumnos (Todos)")).toBeTruthy();

      // Botón «Todas las clases» marca las 6 clases y todos los alumnos
      await fireEvent.press(screen.getByTestId("btn-28b-todas-clases"));
      expect(screen.getByText("6 clases · 6 alumnos (Todos)")).toBeTruthy();

      // Continuar a 28c con el botón inferior «Horario»
      await fireEvent.press(screen.getByLabelText("Horario"));
      expect(alContinuarHorario).toHaveBeenCalledWith(
        expect.objectContaining({
          todasLasClases: true,
          alumnosSeleccionadosIds: ["ale", "mir", "mar", "ser", "ele", "fer"],
        }),
      );
    });
  });

  describe("Pantalla 28c — ProgramarHorario28c", () => {
    it("restringe el horario del Tutor a 08:00–15:00 y permite elegir días, hora y duración", async () => {
      const alGuardar = jest.fn();

      await render(<ProgramarHorario28c rol="tutor" alGuardarHorario={alGuardar} />);

      expect(screen.getByTestId("pantalla-28c-horario")).toBeTruthy();
      expect(screen.getByText("Franja Tutor: 08:00 a 15:00")).toBeTruthy();
      expect(screen.getByText("Permitido: 08:00 – 15:00")).toBeTruthy();
      // Hora por defecto del Tutor: 11:00
      expect(screen.getByTestId("texto-hora-inicio-28c")).toHaveTextContent("11:00");

      // Seleccionar Sábado, hora 10:35 (hora −1, minutos +7 de 5 en 5) y duración 25 min (45 − 4×5)
      await fireEvent.press(screen.getByTestId("btn-dia-28c-Sábado"));
      await fireEvent.press(screen.getByTestId("selector-hora-28c-bajar"));
      for (let i = 0; i < 7; i++) {
        await fireEvent.press(screen.getByTestId("selector-minutos-28c-subir"));
      }
      for (let i = 0; i < 4; i++) {
        await fireEvent.press(screen.getByTestId("selector-duracion-28c-bajar"));
      }
      expect(screen.getByTestId("texto-hora-inicio-28c")).toHaveTextContent("10:35");
      expect(screen.getByTestId("selector-duracion-28c-valor")).toHaveTextContent("25 min");

      await fireEvent.press(screen.getByLabelText("Guardar"));
      expect(alGuardar).toHaveBeenCalledWith({
        rol: "tutor",
        diasSeleccionados: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
        horaInicio: "10:35",
        duracionMinutos: 25,
      });
    });

    it("no deja bajar la hora del Tutor de las 08 ni subirla de las 14", async () => {
      await render(<ProgramarHorario28c rol="tutor" horaInicial="08:00" />);
      expect(screen.getByTestId("selector-hora-28c-bajar")).toBeDisabled();

      for (let i = 0; i < 10; i++) {
        await fireEvent.press(screen.getByTestId("selector-hora-28c-subir"));
      }
      expect(screen.getByTestId("texto-hora-inicio-28c")).toHaveTextContent("14:00");
      expect(screen.getByTestId("selector-hora-28c-subir")).toBeDisabled();
    });

    it("mantiene los atajos de duración de 15, 30, 45 y 60 min", async () => {
      const alGuardar = jest.fn();
      await render(<ProgramarHorario28c rol="tutor" alGuardarHorario={alGuardar} />);

      await fireEvent.press(screen.getByTestId("btn-duracion-28c-30"));
      expect(screen.getByTestId("selector-duracion-28c-valor")).toHaveTextContent("30 min");

      await fireEvent.press(screen.getByLabelText("Guardar"));
      expect(alGuardar).toHaveBeenCalledWith(expect.objectContaining({ duracionMinutos: 30 }));
    });

    it("utiliza exactamente la misma interfaz para Familia adaptando las horas a 15:00–08:00", async () => {
      const alGuardar = jest.fn();

      await render(<ProgramarHorario28c rol="familia" alGuardarHorario={alGuardar} />);

      expect(screen.getByText("Franja Familia: 15:00 a 08:00")).toBeTruthy();
      expect(screen.getByText("Permitido: 15:00 – 08:00")).toBeTruthy();
      // Hora por defecto de Familia: 17:30
      expect(screen.getByTestId("texto-hora-inicio-28c")).toHaveTextContent("17:30");

      await fireEvent.press(screen.getByTestId("selector-hora-28c-subir"));
      await fireEvent.press(screen.getByTestId("selector-hora-28c-subir"));
      await fireEvent.press(screen.getByLabelText("Guardar"));
      expect(alGuardar).toHaveBeenCalledWith(
        expect.objectContaining({
          rol: "familia",
          horaInicio: "19:30",
        }),
      );
    });

    it("valida correctamente las franjas horarias por rol en el servicio", () => {
      expect(esHoraPermitidaParaRol28c("tutor", "08:00")).toBe(true);
      expect(esHoraPermitidaParaRol28c("tutor", "14:30")).toBe(true);
      expect(esHoraPermitidaParaRol28c("tutor", "15:00")).toBe(false);
      expect(esHoraPermitidaParaRol28c("tutor", "18:00")).toBe(false);

      expect(esHoraPermitidaParaRol28c("familia", "15:00")).toBe(true);
      expect(esHoraPermitidaParaRol28c("familia", "20:30")).toBe(true);
      expect(esHoraPermitidaParaRol28c("familia", "07:30")).toBe(true);
      expect(esHoraPermitidaParaRol28c("familia", "11:00")).toBe(false);

      expect(
        validarProgramacionHorario28c({
          rol: "tutor",
          diasSemana: ["Lunes"],
          horaInicio: "17:00",
          duracionMinutos: 30,
          alumnosIds: ["ale"],
        }).valido,
      ).toBe(false);
    });

    it("muestra aviso y no guarda si la duración invade la franja contraria (p. ej. 14:30 + 45 min)", async () => {
      const alGuardar = jest.fn();
      await render(
        <ProgramarHorario28c
          rol="tutor"
          horaInicial="14:30"
          duracionInicial={45}
          alGuardarHorario={alGuardar}
        />,
      );

      await fireEvent.press(screen.getByLabelText("Guardar"));

      expect(alGuardar).not.toHaveBeenCalled();
      expect(screen.getByTestId("aviso-horario-28c")).toHaveTextContent(
        "El perfil Tutor solo puede programar tareas entre las 08:00 y las 15:00.",
      );
    });
  });

  describe("Pantalla 28ok — ConfirmacionTarea28ok", () => {
    it("confirma guardado en Biblioteca (retorno a 31) o edición exclusiva para un alumno (retorno a 39/40)", async () => {
      const alAceptar = jest.fn();

      const { rerender } = await render(
        <ConfirmacionTarea28ok rol="tutor" alAceptar={alAceptar} />,
      );

      expect(screen.getByTestId("pantalla-28ok-confirmacion")).toBeTruthy();
      expect(screen.getByText("¡Tarea editada correctamente!")).toBeTruthy();
      expect(
        screen.getByText("La tarea se ha guardado correctamente en tu Biblioteca de tareas."),
      ).toBeTruthy();

      await fireEvent.press(screen.getByLabelText("Aceptar"));
      expect(alAceptar).toHaveBeenLastCalledWith("31");

      // Edición individual para Alejandro Pérez desde Tutor (41 -> 28 -> 28ok -> 39)
      await rerender(
        <ConfirmacionTarea28ok rol="tutor" alumnoEditado="Alejandro Pérez" alAceptar={alAceptar} />,
      );
      expect(
        screen.getByText(
          "Los cambios de la tarea se han guardado únicamente para el alumno Alejandro Pérez.",
        ),
      ).toBeTruthy();
      await fireEvent.press(screen.getByLabelText("Aceptar"));
      expect(alAceptar).toHaveBeenLastCalledWith("39");

      // Edición individual para Alejandro Pérez desde Familia (42b -> 28 -> 28ok -> 40)
      expect(resolverDestinoConfirmacion28ok("familia", "Alejandro Pérez")).toBe("40");
    });
  });
});
