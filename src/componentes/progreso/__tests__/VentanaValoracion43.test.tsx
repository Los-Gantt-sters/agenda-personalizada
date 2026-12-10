// «Añadir valoración» en la pantalla 43: el tutor comenta una tarea del periodo en una ventana.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProgresoHistorial43 } from "../ProgresoHistorial43";
import { anadirFrase, MAX_VALORACION, tareasValorables } from "../VentanaValoracion43";
import type { ProgresoAlumno, RepositorioProgreso, TareaProgreso } from "../tipos";

const HOY = new Date(2026, 10, 26, 17, 0);

function tarea(id: string, cambios: Partial<TareaProgreso> = {}): TareaProgreso {
  return {
    id,
    fecha: "2026-11-24",
    hora: "09:00",
    titulo: `Tarea ${id}`,
    ambito: "centro",
    estado: "hecha",
    pendiente_motivo: null,
    plan_b: false,
    emocion: null,
    inicio_real: null,
    fin_real: null,
    ...cambios,
  };
}

const TAREAS = [
  tarea("t1", { titulo: "Asamblea", inicio_real: "2026-11-23T09:00:00Z", fecha: "2026-11-23" }),
  tarea("t2", { titulo: "Huerto", inicio_real: "2026-11-25T11:00:00Z", fecha: "2026-11-25" }),
  tarea("t3", { titulo: "Taller", estado: "pendiente" }),
];

function crearRepo(tareas = TAREAS) {
  let valoracion: ProgresoAlumno["valoracion"] = null;
  const guardarValoracion = jest.fn(async (_id: string, texto: string) => {
    valoracion = { texto, fecha: "2026-11-25" };
  });
  const repo: RepositorioProgreso = {
    obtener: jest.fn(async (_e: string, desde: string, hasta: string) => ({
      alumno: { id: "al", nombre: "Elena" },
      desde,
      hasta,
      resumen: { total: 3, hechas: 2, pendientes: 1, en_curso: 0, sin_terminar: 0, planes_b: 0 },
      emociones: [],
      dias: [],
      tareas,
      avisos: [],
      dieta_comedor: "normal",
      valoracion,
    })),
    guardarValoracion,
  };
  return { repo, guardarValoracion };
}

async function abrir(repo: RepositorioProgreso, puedeValorar = true) {
  await render(
    <ProgresoHistorial43
      repo={repo}
      estudianteId="al"
      alAtras={null}
      hoy={HOY}
      puedeValorar={puedeValorar}
    />,
  );
  await screen.findByText("Huerto");
}

describe("Ventana «Añadir valoración» (43)", () => {
  it("solo sale el botón si quien mira puede valorar", async () => {
    await abrir(crearRepo().repo, false);
    expect(screen.queryByTestId("boton-anadir-valoracion")).toBeNull();
  });

  it("guarda la valoración de la tarea elegida y el resumen la enseña", async () => {
    const { repo, guardarValoracion } = crearRepo();
    await abrir(repo);
    expect(screen.getByText(/no hay ninguna en este periodo/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("boton-anadir-valoracion"));
    expect(screen.getByText("Valoración de Elena")).toBeTruthy();
    // Solo las tareas empezadas, la más reciente marcada; «Guardar» apagado sin texto
    expect(screen.getByTestId("valorar-tarea-t2").props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.queryByTestId("valorar-tarea-t3")).toBeNull();
    expect(screen.getByTestId("guardar-valoracion").props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Otra tarea, una frase rápida y un poco de texto
    await fireEvent.press(screen.getByTestId("valorar-tarea-t1"));
    await fireEvent.press(screen.getByTestId("frase-0"));
    expect(screen.getByTestId("campo-valoracion").props.value).toBe("Lo ha hecho muy bien.");
    await fireEvent.changeText(
      screen.getByTestId("campo-valoracion"),
      "Lo ha hecho muy bien. Ha saludado a todos.",
    );
    await fireEvent.press(screen.getByTestId("guardar-valoracion"));

    expect(guardarValoracion).toHaveBeenCalledWith(
      "t1",
      "Lo ha hecho muy bien. Ha saludado a todos.",
    );
    await waitFor(() => expect(screen.queryByTestId("ventana-valoracion")).toBeNull());
    expect(await screen.findByText(/Lo ha hecho muy bien\. Ha saludado a todos\./)).toBeTruthy();
  });

  it("si no se puede guardar, lo dice y no cierra la ventana", async () => {
    const { repo, guardarValoracion } = crearRepo();
    guardarValoracion.mockRejectedValueOnce(new Error("Sin conexión."));
    await abrir(repo);
    await fireEvent.press(screen.getByTestId("boton-anadir-valoracion"));
    await fireEvent.press(screen.getByTestId("frase-2"));
    await fireEvent.press(screen.getByTestId("guardar-valoracion"));

    expect(await screen.findByTestId("error-valoracion")).toHaveTextContent("Sin conexión.");
    expect(screen.getByTestId("ventana-valoracion")).toBeTruthy();
  });

  it("sin tareas empezadas en el periodo, lo explica y no deja guardar", async () => {
    const { repo } = crearRepo([tarea("t3", { titulo: "Huerto", estado: "pendiente" })]);
    await abrir(repo);
    await fireEvent.press(screen.getByTestId("boton-anadir-valoracion"));
    expect(screen.getByTestId("sin-tareas-valorables")).toBeTruthy();
    expect(screen.getByTestId("guardar-valoracion").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId("cancelar-valoracion"));
    await waitFor(() => expect(screen.queryByTestId("ventana-valoracion")).toBeNull());
  });
});

describe("Piezas de la ventana de valoración", () => {
  it("tareasValorables: solo las empezadas, de la más reciente a la más antigua", () => {
    expect(tareasValorables(TAREAS).map((t) => t.id)).toEqual(["t2", "t1"]);
  });

  it("anadirFrase: separa con un espacio y no pasa del máximo", () => {
    expect(anadirFrase("", "Hola.")).toBe("Hola.");
    expect(anadirFrase("Bien. ", "Hola.")).toBe("Bien. Hola.");
    expect(anadirFrase("x".repeat(MAX_VALORACION), "Hola.")).toHaveLength(MAX_VALORACION);
  });
});
