import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { AgendaSemanal06b } from "../AgendaSemanal06b";
import { agendaDemoSemana } from "../datosDemoSemana";
import { PreferenciasProvider, type PreferenciasApariencia } from "../../../preferencias";
import { TemaProvider } from "../../../temas";

jest.mock("../../../servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));

// Jueves 12 de noviembre de 2026, como en el boceto 06b (semana del 9 al 15).
const HOY = "2026-11-12";

async function abrir(preferencias: Partial<PreferenciasApariencia> = {}) {
  const alAbrirDia = jest.fn();
  const alVerHoy = jest.fn();
  await render(
    <TemaProvider>
      <PreferenciasProvider preferenciasIniciales={preferencias}>
        <AgendaSemanal06b hoy={HOY} alAbrirDia={alAbrirDia} alVerHoy={alVerHoy} />
      </PreferenciasProvider>
    </TemaProvider>,
  );
  await screen.findByTestId("dias-semana");
  return { alAbrirDia, alVerHoy };
}

describe("Pantalla 06b: agenda semanal (SCRUM-124: T-17.1)", () => {
  it("enseña la semana entera, de lunes a domingo, con hoy marcado", async () => {
    await abrir();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Agenda semanal");
    expect(screen.getByText("Toca un día de la semana para abrir la agenda")).toBeTruthy();
    for (const [i, nombre] of [
      "Lunes",
      "Martes",
      "Miércoles",
      "Jueves · Hoy",
      "Viernes",
      "Sábado",
      "Domingo",
    ].entries())
      expect(screen.getByTestId(`nombre-dia-${i}`)).toHaveTextContent(nombre);

    const hoy = screen.getByTestId(`tarjeta-dia-${HOY}`);
    expect(hoy.props.accessibilityState).toMatchObject({ selected: true });
    expect(hoy.props.accessibilityLabel).toBe("Jueves 12 de noviembre, hoy");
    expect(screen.getByTestId("tarjeta-dia-2026-11-15").props.accessibilityLabel).toBe(
      "Domingo 15 de noviembre",
    );
  });

  it("cada día lleva su letra, cada una de un color distinto", async () => {
    await abrir();
    const colores = ["L", "M", "X", "J", "V", "S", "D"].map((letra, i) => {
      const texto = screen.getByTestId(`letra-dia-${i}`);
      expect(texto).toHaveTextContent(letra);
      return StyleSheet.flatten(texto.parent?.props.style).backgroundColor;
    });
    expect(colores).not.toContain(undefined);
    expect(new Set(colores).size).toBe(7);
  });

  it("reunión con el tutor (03/12): cada día lleva solo su nombre, su número y su letra, sin sus tareas", async () => {
    await abrir();
    for (const [i, numero] of ["9", "10", "11", "12", "13", "14", "15"].entries()) {
      const fecha = `2026-11-${numero.padStart(2, "0")}`;
      expect(screen.getByTestId(`tarjeta-dia-${fecha}`)).toHaveTextContent(numero, {
        exact: false,
      });
      expect(screen.queryByTestId(`dibujo-dia-${i}`)).toBeNull();
    }
    // Ni el dibujo de las tareas ni cuántas hay (el jueves de la demo tiene 6).
    expect(screen.queryByLabelText(/^Dibujo de/)).toBeNull();
    expect(screen.queryByText(/tareas?$/)).toBeNull();
    expect(screen.queryByText("Sin tareas")).toBeNull();
    for (const tarea of agendaDemoSemana(HOY))
      expect(screen.queryByText(tarea.tarea.titulo)).toBeNull();
  });

  it("con «solo texto» se ven igual las letras", async () => {
    await abrir({ canal: "soloTexto" });
    expect(screen.getByTestId("letra-dia-0")).toHaveTextContent("L");
  });

  it("tocar un día abre su agenda; «Adelante» abre la de hoy y «Ver hoy» también", async () => {
    const { alAbrirDia, alVerHoy } = await abrir();
    await fireEvent.press(screen.getByTestId("tarjeta-dia-2026-11-14"));
    expect(alAbrirDia).toHaveBeenLastCalledWith("2026-11-14");

    await fireEvent.press(screen.getByTestId("btn-barra-adelante"));
    expect(alAbrirDia).toHaveBeenLastCalledWith(HOY);

    await fireEvent.press(screen.getByRole("button", { name: "Ver hoy" }));
    expect(alVerHoy).toHaveBeenCalledTimes(1);
    // El alumno no sale de su agenda por error.
    expect(screen.getByTestId("btn-barra-atras").props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it("el calendario de la cabecera cambia de semana", async () => {
    await abrir();
    expect(screen.getByTestId("btn-selector-semana")).toHaveTextContent(/Del 9 al 15 de noviembre/);

    await fireEvent.press(screen.getByTestId("btn-selector-semana"));
    expect(screen.getByTestId("mes-calendario")).toHaveTextContent("Noviembre 2026");
    // La semana elegida está marcada.
    expect(screen.getByTestId("dia-calendario-2026-11-10").props.accessibilityState).toMatchObject({
      selected: true,
    });

    await fireEvent.press(screen.getByTestId("btn-mes-siguiente"));
    expect(screen.getByTestId("mes-calendario")).toHaveTextContent("Diciembre 2026");
    await fireEvent.press(screen.getByTestId("dia-calendario-2026-12-02"));

    expect(screen.queryByTestId("calendario-semana")).toBeNull();
    expect(screen.getByTestId("btn-selector-semana")).toHaveTextContent(
      /Del 30 de noviembre al 6 de diciembre/,
    );
    await screen.findByTestId("tarjeta-dia-2026-12-06");
    // En otra semana no hay «Hoy» y se elige su lunes.
    expect(screen.queryByText("Jueves · Hoy")).toBeNull();
    expect(screen.getByTestId("tarjeta-dia-2026-11-30").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it("«Cerrar» cierra el calendario sin cambiar de semana", async () => {
    await abrir();
    await fireEvent.press(screen.getByTestId("btn-selector-semana"));
    await fireEvent.press(screen.getByTestId("btn-cerrar-calendario"));
    expect(screen.queryByTestId("calendario-semana")).toBeNull();
    expect(screen.getByTestId("btn-selector-semana")).toHaveTextContent(/Del 9 al 15 de noviembre/);
  });
});
