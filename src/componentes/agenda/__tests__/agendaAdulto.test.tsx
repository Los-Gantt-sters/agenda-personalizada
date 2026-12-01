// Pantallas 39 (tutor) y 40 (familia), SCRUM-305: la agenda del alumno vista por un adulto es la
// misma (AgendaView), con las opciones de cada uno según los bocetos.
import { fireEvent, render, screen, within } from "@testing-library/react-native";

import {
  AgendaDelDia,
  ESTUDIANTE_DEMO,
  agendaDemo,
  crearRepositorioMemoria,
  hoyISO,
  lugarDeTarea,
  quienGestiona,
  type EntradaAgenda,
  type LugarTarea,
  type OpcionesAdultoAgenda,
} from "..";
import { AVISO_POR_DEFECTO } from "../../aviso-anticipado";

jest.setTimeout(20_000);
jest.mock("../../../servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));

// Sin aviso de 5 minutos: si no, las pruebas fallarían justo antes de las tareas de la demo.
const SIN_AVISO = { ...AVISO_POR_DEFECTO, activado: false };

/** Lugar de las tareas de la demo: la reprografía es tarea del centro; el resto, de clase. */
const LUGARES: Record<string, LugarTarea> = { t4: "centro" };

function entradasConLugar(entradas: EntradaAgenda[]): EntradaAgenda[] {
  return entradas.map((e) => ({
    ...e,
    tarea: { ...e.tarea, lugar: LUGARES[e.tarea.id] ?? "clase" },
  }));
}

async function pintar(
  adulto?: OpcionesAdultoAgenda,
  entradas = entradasConLugar(agendaDemo(hoyISO())),
) {
  return render(
    <AgendaDelDia
      preferenciasAviso={SIN_AVISO}
      repo={crearRepositorioMemoria(entradas).repo}
      estudianteId={ESTUDIANTE_DEMO}
      tareasVisibles={Number.POSITIVE_INFINITY}
      abrirTareaEnCurso={false}
      soloMirar={adulto?.rol === "familia"}
      adulto={adulto}
    />,
  );
}

describe("lugar de la tarea y quién la gestiona", () => {
  it("las de casa son de casa; los encargos del centro, «Tarea centro»; el resto, de clase", () => {
    expect(lugarDeTarea({ ambito: "hogar", tipo: "rutina", subtipo: "general" })).toBe("casa");
    expect(lugarDeTarea({ ambito: "centro", tipo: "encargo", subtipo: "general" })).toBe("centro");
    expect(lugarDeTarea({ ambito: "centro", tipo: "rutina", subtipo: "reprografia" })).toBe(
      "centro",
    );
    expect(lugarDeTarea({ ambito: "centro", tipo: "rutina", subtipo: "general" })).toBe("clase");
    expect(lugarDeTarea({})).toBe("clase");
  });

  it("de 8:00 a 15:00 la gestiona el tutor y de 15:00 a 8:00 la familia (SCRUM-144)", () => {
    const [base] = agendaDemo(hoyISO());
    const a = (hora_inicio: string, lugar: LugarTarea | null = null) =>
      quienGestiona({ ...base, hora_inicio, tarea: { ...base.tarea, lugar } });
    expect(a("08:00")).toBe("tutor");
    expect(a("14:59")).toBe("tutor");
    expect(a("15:00")).toBe("familia");
    expect(a("07:30")).toBe("familia");
    // Sin hora, manda el lugar.
    expect(a("", "casa")).toBe("familia");
    expect(a("", "clase")).toBe("tutor");
  });
});

describe("Pantalla 39: agenda del alumno vista por el tutor", () => {
  it("en «Ahora» dice que puede personalizar la tarea y tiene «Abrir tarea», sin «Empezar»", async () => {
    await pintar({ rol: "tutor" });
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("pildora-permiso-ahora")).toHaveTextContent(
      "Personalizar tarea del alumno",
    );
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
    expect(screen.queryByTestId("aviso-solo-mirar")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Abrir tarea Lavarse las manos" }));
    expect(await screen.findByTestId("pantalla-tarea")).toBeTruthy();
  });

  it("cada tarjeta dice dónde se hace la tarea", async () => {
    await pintar({ rol: "tutor" });
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("mini-e1")).toHaveTextContent("Asamblea9:00 · Clase");
    expect(screen.getByTestId("mini-e4")).toHaveTextContent("Reprografía10:45 · Tarea centro");
    expect(screen.getByTestId("mini-e4").props.accessibilityLabel).toContain(", Tarea centro");
  });

  it("ve todas las tareas con scroll, «Progreso e historial» y la asignación general", async () => {
    const alProgreso = jest.fn();
    await pintar({ rol: "tutor", alProgreso });
    await screen.findByTestId("bloque-ahora");

    const despues = within(screen.getByTestId("scroll-despues"));
    expect(despues.getByText("Taller de cocina")).toBeTruthy();
    expect(screen.queryByTestId("mas-despues")).toBeNull();
    expect(screen.getByTestId("texto-asignacion-panel")).toHaveTextContent(
      "Asignación general desde el panel",
    );
    expect(screen.queryByTestId("btn-nueva-tarea-agenda")).toBeNull();

    await fireEvent.press(screen.getByTestId("btn-progreso-agenda"));
    expect(alProgreso).toHaveBeenCalledTimes(1);
  });

  it("una tarea de la tarde es de la familia: el tutor solo la mira", async () => {
    const tarde = agendaDemo(hoyISO()).map((e) => ({
      ...e,
      estado: "pendiente" as const,
      hora_inicio: `${17 + Number(e.id.slice(1))}:00`.padStart(5, "0"),
    }));
    await pintar({ rol: "tutor" }, entradasConLugar(tarde));
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("pildora-permiso-ahora")).toHaveTextContent(
      "En casa · Solo lectura (gestiona familia)",
    );
  });
});

describe("Pantalla 40: agenda del alumno vista por la familia", () => {
  it("en horario de clase, solo lectura; al pie de «Después», «Nueva tarea»", async () => {
    const alNuevaTarea = jest.fn();
    await pintar({ rol: "familia", alNuevaTarea });
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("pildora-permiso-ahora")).toHaveTextContent(
      "En clase · Solo lectura (gestiona tutor)",
    );
    expect(screen.getByRole("button", { name: "Abrir tarea Lavarse las manos" })).toBeTruthy();
    expect(screen.queryByTestId("texto-asignacion-panel")).toBeNull();

    await fireEvent.press(screen.getByTestId("btn-nueva-tarea-agenda"));
    expect(alNuevaTarea).toHaveBeenCalledTimes(1);
  });

  it("sin tareas pendientes le habla del alumno, no de tú", async () => {
    const hechas = agendaDemo(hoyISO()).map((e) => ({ ...e, estado: "hecha" as const }));
    await pintar({ rol: "familia" }, entradasConLugar(hechas));
    await screen.findByTestId("bloque-ahora");

    expect(screen.getByTestId("bloque-ahora").props.accessibilityLabel).toBe(
      "Ha terminado todo por hoy",
    );
  });
});

describe("La agenda del alumno (06) no cambia", () => {
  it("sin opciones de adulto no hay píldora, ni pies, ni lugar en las tarjetas", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={crearRepositorioMemoria(agendaDemo(hoyISO())).repo}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    await screen.findByTestId("bloque-ahora");

    expect(screen.queryByTestId("pildora-permiso-ahora")).toBeNull();
    expect(screen.queryByTestId("btn-progreso-agenda")).toBeNull();
    expect(screen.queryByTestId("scroll-hecho")).toBeNull();
    expect(screen.getByRole("button", { name: "Empezar" })).toBeTruthy();
    expect(screen.getByTestId("mini-e1")).not.toHaveTextContent("Clase");
  });
});
