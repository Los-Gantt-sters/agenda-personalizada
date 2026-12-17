import { render, screen, userEvent } from "@testing-library/react-native";
import { AgendaTresBloques } from "../AgendaTresBloques";
import { dividirEnBloques } from "../logica";
import type { EntradaAgenda } from "../tipos";

// El reloj visual y el refuerzo usan sonidos; en las pruebas no suenan.
jest.mock("../../../servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));

const e = (
  id: string,
  hora: string,
  estado: EntradaAgenda["estado"] = "pendiente",
): EntradaAgenda => ({
  id,
  estudiante_id: "al1",
  tarea_id: `t-${id}`,
  fecha: "2026-11-05",
  hora_inicio: hora,
  duracion_prevista_min: 30,
  orden: 0,
  estado,
  tarea: { id: `t-${id}`, titulo: `Tarea ${id}`, emoji: "⭐" },
});

describe("AgendaTresBloques (SCRUM-69: T-06.1 Componente de 3 bloques HECHO, AHORA y DESPUÉS)", () => {
  const dia = [e("1", "09:00", "hecha"), e("2", "10:00"), e("3", "11:00")];

  it("pinta la tarea en su bloque: Hecho, Ahora y Después", async () => {
    await render(
      <AgendaTresBloques
        bloques={dividirEnBloques(dia)}
        onConfirmarFin={() => {}}
        onAbrir={() => {}}
      />,
    );
    expect(screen.getByTestId("bloque-hecho").props.accessibilityLabel).toBe("Hecho: Tarea 1");
    expect(screen.getByTestId("bloque-ahora").props.accessibilityLabel).toBe("Ahora: Tarea 2");
    expect(screen.getByTestId("bloque-despues").props.accessibilityLabel).toBe("Después: Tarea 3");
  });

  it("cada texto va con su dibujo (RNF4.4)", async () => {
    await render(
      <AgendaTresBloques
        bloques={dividirEnBloques(dia)}
        onConfirmarFin={() => {}}
        onAbrir={() => {}}
      />,
    );
    for (const n of ["1", "2", "3"])
      expect(screen.getAllByLabelText(`Dibujo de Tarea ${n}`).length).toBeGreaterThan(0);
  });

  it("al pulsar una tarjeta pide abrir su detalle (RF4.4)", async () => {
    const onAbrir = jest.fn();
    await render(
      <AgendaTresBloques
        bloques={dividirEnBloques(dia)}
        onConfirmarFin={() => {}}
        onAbrir={onAbrir}
      />,
    );
    const usuario = userEvent.setup();
    await usuario.press(screen.getByTestId("mini-3"));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: "3" }));
  });

  it("tocar el dibujo de la tarea de «Ahora» no abre nada: los pasos van en «Mostrar pasos»", async () => {
    const onAbrir = jest.fn();
    const onMostrarPasos = jest.fn();
    const conPasos = [
      e("1", "09:00", "hecha"),
      {
        ...e("2", "10:00"),
        tarea: {
          ...e("2", "10:00").tarea,
          pasos: [{ id: "p1", orden: 1, texto: "Abre el grifo" }],
        },
      } as EntradaAgenda,
      e("3", "11:00"),
    ];
    await render(
      <AgendaTresBloques
        bloques={dividirEnBloques(conPasos)}
        onConfirmarFin={() => {}}
        onAbrir={onAbrir}
        onMostrarPasos={onMostrarPasos}
      />,
    );
    const usuario = userEvent.setup();

    const tarjeta = screen.getByTestId("ahora-2");
    expect(tarjeta.props.accessibilityRole).toBeUndefined();
    await usuario.press(tarjeta);
    expect(onAbrir).not.toHaveBeenCalled();

    await usuario.press(screen.getByTestId("btn-mostrar-pasos"));
    expect(onMostrarPasos).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
  });

  it("tampoco a los adultos ni en solo lectura: en la 39 y la 40 se abre con «Abrir tarea»", async () => {
    const onAbrir = jest.fn();
    const usuario = userEvent.setup();
    const { rerender } = await render(
      <AgendaTresBloques
        bloques={dividirEnBloques(dia)}
        onConfirmarFin={() => {}}
        onAbrir={onAbrir}
        soloMirar
      />,
    );
    await usuario.press(screen.getByTestId("ahora-2"));
    expect(onAbrir).not.toHaveBeenCalled();

    await rerender(
      <AgendaTresBloques
        bloques={dividirEnBloques(dia)}
        onConfirmarFin={() => {}}
        onAbrir={onAbrir}
        adulto={{ rol: "tutor" }}
      />,
    );
    await usuario.press(screen.getByTestId("ahora-2"));
    expect(onAbrir).not.toHaveBeenCalled();
    await usuario.press(screen.getByTestId("btn-abrir-tarea"));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
  });

  it("sin tareas pendientes muestra el fin del día", async () => {
    await render(
      <AgendaTresBloques
        bloques={dividirEnBloques([e("1", "09:00", "hecha")])}
        onConfirmarFin={() => {}}
        onAbrir={() => {}}
      />,
    );
    expect(screen.getByText("¡Has terminado todo por hoy!")).toBeTruthy();
  });
});
