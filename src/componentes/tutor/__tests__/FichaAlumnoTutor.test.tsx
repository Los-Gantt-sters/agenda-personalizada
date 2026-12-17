/**
 * Pruebas unitarias para la Pantalla 37 (Ficha del alumno limpia sin RGPD) y flujo 35 -> 36 -> 37
 * (SCRUM-233 / SCRUM-254).
 */

import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AVATARES_ALUMNO } from "../avataresAlumno";
import { FichaAlumnoTutor } from "../FichaAlumnoTutor";
import { NavegacionTutor } from "../NavegacionTutor";

describe("FichaAlumnoTutor - Pantalla 37 y flujo completo 35 -> 36 -> 37 (SCRUM-254)", () => {
  it("renderiza la ficha limpia del alumno SIN etiquetas RGPD y con los 5 enlaces (39, 43, 16, 26d, 47b)", async () => {
    const alNavegarDestino = jest.fn();
    await render(<FichaAlumnoTutor alumnoId="luc" alNavegarDestino={alNavegarDestino} />);

    expect(screen.getByText("Ficha del alumno · Lucas")).toBeTruthy();
    expect(screen.getByText("Lucas")).toBeTruthy();
    expect(screen.getByText("Clase Cuadrado · Ficha individual de trabajo")).toBeTruthy();

    // Verifica ausencia total de etiquetas RGPD en la ficha del alumno
    expect(screen.queryByText(/RGPD/i)).toBeNull();
    expect(screen.queryByText(/Datos escolares/i)).toBeNull();
    expect(screen.queryByText(/Foto de rostro/i)).toBeNull();

    // Verifica las 5 tarjetas de acción y sus destinos (39, 43, 16, 26d y 47b)
    await fireEvent.press(screen.getByTestId("enlace-ficha-39"));
    expect(alNavegarDestino).toHaveBeenCalledWith("39", "luc");

    await fireEvent.press(screen.getByTestId("enlace-ficha-43"));
    expect(alNavegarDestino).toHaveBeenCalledWith("43", "luc");

    await fireEvent.press(screen.getByTestId("enlace-ficha-16"));
    expect(alNavegarDestino).toHaveBeenCalledWith("16", "luc");

    await fireEvent.press(screen.getByTestId("enlace-ficha-26d"));
    expect(alNavegarDestino).toHaveBeenCalledWith("26d", "luc");

    expect(screen.queryByTestId("enlace-ficha-47b")).toBeNull();
  });

  it("tiene la tarjeta de la contraseña de dibujos y avisa si no tiene (SCRUM-306)", async () => {
    const alNavegarDestino = jest.fn();
    await render(
      <FichaAlumnoTutor alumnoId="luc" sinContrasena alNavegarDestino={alNavegarDestino} />,
    );

    expect(screen.getByText("Sin contraseña: asígnala")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("enlace-ficha-contrasena"));
    expect(alNavegarDestino).toHaveBeenCalledWith("contrasena", "luc");
  });

  it("permite recorrer el flujo completo Pantalla 35 -> Pantalla 36 -> Pantalla 37 y volver atrás", async () => {
    const alAbrirDestinoFicha = jest.fn();
    const alCerrarSesion = jest.fn();

    await render(
      <NavegacionTutor alAbrirDestinoFicha={alAbrirDestinoFicha} alCerrarSesion={alCerrarSesion} />,
    );

    // Empieza en Pantalla 35 (9 clases sin paginación)
    expect(screen.getByTestId("pantalla-35-aulas")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tarjeta-aula-cua"));

    // Pasa a Pantalla 36 (Alumnos · Clase Cuadrado)
    expect(screen.getByTestId("pantalla-36-alumnos")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tarjeta-alumno-luc"));

    // Pasa a Pantalla 37 (Ficha del alumno · Lucas)
    expect(screen.getByTestId("pantalla-37-ficha")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("enlace-ficha-39"));
    // Sin base de datos no se pasa el nombre: la ficha de ejemplo lo saca de sus datos
    expect(alAbrirDestinoFicha).toHaveBeenCalledWith("39", "luc", undefined);

    // Botón salir en Pantalla 37
    await fireEvent.press(screen.getByTestId("boton-salir-37"));
    expect(alCerrarSesion).toHaveBeenCalledTimes(1);

    // Volver atrás 37 -> 36 -> 35 y avanzar con Adelante 35 -> 36 -> 37
    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-36-alumnos")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByTestId("pantalla-35-aulas")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
    expect(screen.getByTestId("pantalla-36-alumnos")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
    expect(screen.getByTestId("pantalla-37-ficha")).toBeTruthy();
  });
});

describe("Ficha 37 · cambiar el avatar con el lápiz junto al nombre", () => {
  const indice = (id: string) => AVATARES_ALUMNO.findIndex((a) => a.id === id);

  async function abrirVentana(alCambiarAvatar: (icono: string) => Promise<void>) {
    await render(
      <FichaAlumnoTutor
        alumnoId="luc"
        alNavegarDestino={jest.fn()}
        alCambiarAvatar={alCambiarAvatar}
      />,
    );
    await fireEvent.press(screen.getByLabelText("Cambiar el avatar de Lucas"));
  }

  it("el catálogo tiene 50 avatares distintos, entre ellos los que ya tienen los alumnos", () => {
    const ids = AVATARES_ALUMNO.map((a) => a.id);
    expect(ids).toHaveLength(50);
    expect(new Set(ids).size).toBe(50);
    for (const icono of ["🦖", "⚽", "🚗", "🦒", "🐝", "🐙", "🦜", "🦉", "🐳", "⭐"]) {
      expect(ids).toContain(icono);
    }
    // Sin selector de variación: se comparan tal cual con lo guardado en la base
    expect(ids.some((id) => id.includes("\uFE0F"))).toBe(false);
  });

  it("sin quien lo guarde no sale el lápiz", async () => {
    await render(<FichaAlumnoTutor alumnoId="luc" alNavegarDestino={jest.fn()} />);

    expect(screen.queryByTestId("boton-cambiar-avatar-37")).toBeNull();
  });

  it("el lápiz abre la ventana con los 50 avatares y el actual elegido", async () => {
    await abrirVentana(jest.fn());

    expect(screen.getByTestId("ventana-avatar")).toBeTruthy();
    expect(screen.getByText("Avatar de Lucas")).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(50);
    expect(screen.getByLabelText("Avatar: Dinosaurio").props.accessibilityState.checked).toBe(true);
    // Hasta elegir otro, «Guardar» está apagado
    expect(screen.getByTestId("guardar-avatar").props.accessibilityState.disabled).toBe(true);
  });

  it("elegir otro y «Guardar» lo guarda y cierra la ventana", async () => {
    const alCambiarAvatar = jest.fn().mockResolvedValue(undefined);
    await abrirVentana(alCambiarAvatar);

    await fireEvent.press(screen.getByTestId(`avatar-${indice("🐼")}`));
    expect(screen.getByTestId("avatar-elegido")).toHaveTextContent("🐼");
    await fireEvent.press(screen.getByLabelText("Guardar el avatar Panda"));

    expect(alCambiarAvatar).toHaveBeenCalledWith("🐼");
    await waitFor(() => expect(screen.queryByTestId("ventana-avatar")).toBeNull());
  });

  it("si no se puede guardar lo dice y la ventana sigue abierta", async () => {
    const alCambiarAvatar = jest
      .fn()
      .mockRejectedValue(new Error("No se ha podido guardar el avatar. Inténtalo otra vez."));
    await abrirVentana(alCambiarAvatar);

    await fireEvent.press(screen.getByLabelText("Avatar: Búho"));
    await fireEvent.press(screen.getByTestId("guardar-avatar"));

    expect(await screen.findByTestId("error-avatar")).toHaveTextContent(
      "No se ha podido guardar el avatar. Inténtalo otra vez.",
    );
    expect(screen.getByTestId("ventana-avatar")).toBeTruthy();
  });

  it("«Cancelar» cierra sin guardar", async () => {
    const alCambiarAvatar = jest.fn();
    await abrirVentana(alCambiarAvatar);

    await fireEvent.press(screen.getByLabelText("Avatar: Búho"));
    await fireEvent.press(screen.getByTestId("cancelar-avatar"));

    expect(screen.queryByTestId("ventana-avatar")).toBeNull();
    expect(alCambiarAvatar).not.toHaveBeenCalled();
  });
});
