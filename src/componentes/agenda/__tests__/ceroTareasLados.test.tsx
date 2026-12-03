// SCRUM-303: con 0 tareas a cada lado («Tareas que se ven» = 0) no se ven «Hecho» ni «Después»
// y «Ahora» ocupa toda la pantalla. La vista de los adultos (39 y 40) no cambia.
import { render, screen } from "@testing-library/react-native";

import { AgendaTresBloques, calcularMedidas } from "../AgendaTresBloques";
import { dividirEnBloques } from "../logica";
import type { EntradaAgenda } from "../tipos";

const e = (id: string, hora: string, estado: EntradaAgenda["estado"]): EntradaAgenda => ({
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

const DIA = [
  e("1", "09:00", "hecha"),
  e("2", "10:00", "hecha"),
  e("3", "11:00", "pendiente"),
  e("4", "12:00", "pendiente"),
  e("5", "13:00", "pendiente"),
];

describe("SCRUM-303 · 0 tareas a cada lado", () => {
  it("con 0 no reparte ninguna tarea en «Hecho» ni en «Después» (slice(-0) devolvía todas)", () => {
    const bloques = dividirEnBloques(DIA, { maxHecho: 0, maxDespues: 0 });
    expect(bloques.hecho).toEqual([]);
    expect(bloques.despues).toEqual([]);
    expect(bloques.ahora?.id).toBe("3");
  });

  it.each([
    [1024, 768],
    [768, 1024],
  ])("en %ix%i «Ahora» ocupa todo el espacio útil", (w, h) => {
    const m = calcularMedidas(w, h, 0);
    expect(m.soloAhora).toBe(true);
    expect(m.maxLado).toBe(0);
    expect(m.ahora).toEqual({ width: w - 32, height: h - 32 });
  });

  it("con 1 o más sigue habiendo tres bloques", () => {
    expect(calcularMedidas(1024, 768, 1).soloAhora).toBe(false);
  });

  it("el alumno solo ve «Ahora»", async () => {
    await render(
      <AgendaTresBloques
        bloques={dividirEnBloques(DIA, { maxHecho: 0, maxDespues: 0 })}
        maxTareas={0}
        onConfirmarFin={() => {}}
        onAbrir={() => {}}
      />,
    );
    expect(screen.getByTestId("bloque-ahora")).toBeTruthy();
    expect(screen.queryByTestId("bloque-hecho")).toBeNull();
    expect(screen.queryByTestId("bloque-despues")).toBeNull();
  });

  it("el tutor sigue viendo los tres bloques aunque el alumno tenga 0", async () => {
    await render(
      <AgendaTresBloques
        bloques={dividirEnBloques(DIA, { maxHecho: 99, maxDespues: 99 })}
        maxTareas={0}
        adulto={{ rol: "tutor" }}
        onConfirmarFin={() => {}}
        onAbrir={() => {}}
      />,
    );
    expect(screen.getByTestId("bloque-hecho")).toBeTruthy();
    expect(screen.getByTestId("bloque-ahora")).toBeTruthy();
    expect(screen.getByTestId("bloque-despues")).toBeTruthy();
  });
});
