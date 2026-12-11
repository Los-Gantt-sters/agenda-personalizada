import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";

import PantallaAgenda from "../agenda";
import { reproducirSonido } from "../../src/servicios/sonidos";
import {
  AgendaDelDia,
  ESTUDIANTE_DEMO,
  agendaDemo,
  agendaDemoPlanB,
  crearRepositorioMemoria,
  hoyISO,
} from "../../src/componentes/agenda";
import { TAM_RELOJ_TAREA } from "../../src/componentes/agenda/PantallaTarea";
import { PreferenciasProvider } from "../../src/preferencias";
import { TemaProvider } from "../../src/temas";
import { AVISO_POR_DEFECTO } from "../../src/componentes/aviso-anticipado";

// La primera prueba compila el reloj (SVG) y la agenda: sin caché de Jest (CI) tarda más de 5 s.
jest.setTimeout(20_000);

// El reloj visual y el refuerzo usan sonidos; en las pruebas no suenan.
jest.mock("../../src/servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));

// T-06.4 oculta la barra de estado; la de verdad deja colgadas las pruebas con temporizadores falsos.
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  // Sin ?estudiante= la pantalla abre la demo con datos de ejemplo.
  useLocalSearchParams: () => ({}),
}));

// El aviso de 5 minutos (08b) tapa la agenda si las pruebas se pasan en los 5 minutos antes de una
// tarea de la demo (9:25, 10:10, 10:40, 11:25 o 11:55). Las pruebas que no son del aviso lo quitan:
// a AgendaDelDia se le pasa apagado y la ruta se abre con «Sin aviso previo» (pantalla 25).
const SIN_AVISO = { ...AVISO_POR_DEFECTO, activado: false };
const PantallaAgendaSinAviso = () => (
  <TemaProvider>
    <PreferenciasProvider preferenciasIniciales={{ avisoPrevio: "no" }}>
      <PantallaAgenda />
    </PreferenciasProvider>
  </TemaProvider>
);

const etiqueta = (id: string) => screen.getByTestId(id).props.accessibilityLabel;
// Un botón recién aparecido no hace caso durante 0,8 s (el mismo toque no vale para dos cosas).
const pasaElBloqueo = () => act(() => new Promise<void>((r) => setTimeout(r, 850)));
const tocar = (boton: ReturnType<typeof screen.getByRole>) => fireEvent.press(boton);

/**
 * Empieza «Lavarse las manos» (la demo la pide empezar) y espera a la pantalla de la tarea. Como
 * tiene pasos, es la de paso a paso (07, HU-10).
 */
async function empezarLavarse() {
  await pasaElBloqueo();
  tocar(await screen.findByRole("button", { name: "Empezar" }));
  await screen.findByTestId("pantalla-07-pasos");
}

/**
 * Pulsa «Terminar» y espera a la felicitación (desde el 03/12 ya no se pregunta «¿Has terminado?»).
 * En una tarea con pasos (07), «Terminar tarea» está en el último paso: se avanza hasta él.
 */
async function terminarTarea() {
  await pasaElBloqueo();
  if (screen.queryByTestId("pantalla-07-pasos")) {
    for (let i = 0; i < 20 && !screen.queryByRole("button", { name: "Terminar tarea" }); i++)
      await tocar(screen.getByRole("button", { name: /^Siguiente: paso/ }));
    await tocar(screen.getByRole("button", { name: "Terminar tarea" }));
  } else {
    tocar(screen.getByRole("button", { name: "Terminar" }));
  }
  await screen.findByText("¡Muy bien!");
}

describe("Pantalla agenda del día (SCRUM-69 y SCRUM-70)", () => {
  it("muestra los tres bloques con la tarea de ahora en el centro (T-06.1)", async () => {
    await render(<PantallaAgendaSinAviso />);

    await screen.findByTestId("bloque-ahora");
    expect(etiqueta("bloque-hecho")).toBe("Hecho: Asamblea");
    expect(etiqueta("bloque-ahora")).toBe("Ahora: Lavarse las manos");
    // Todas las tareas piden pulsar «Empezar» primero (HU-08).
    expect(screen.getByRole("button", { name: "Empezar" })).toBeTruthy();
  });

  it("al pulsar una tarjeta abre su pantalla (sin ventana) y «Atrás» vuelve a la agenda (RF4.4)", async () => {
    const user = userEvent.setup();
    await render(<PantallaAgendaSinAviso />);

    await user.press(await screen.findByTestId("mini-e3"));
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Desayuno");
    expect(screen.getByText("Tomamos el desayuno en clase.")).toBeTruthy();
    expect(screen.getByTestId("aviso-no-es-hora")).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toContain("RCTModalHostView");
    // El detalle no tiene «Terminar» ni «Empezar»: no se puede empezar hasta su hora.
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();

    await user.press(screen.getByTestId("btn-barra-atras"));
    expect(await screen.findByTestId("bloque-ahora")).toBeTruthy();
    expect(screen.queryByText("Tomamos el desayuno en clase.")).toBeNull();
  });

  it("al terminar, la tarea pasa a Hecho y la siguiente a Ahora (RF4.3, T-06.2)", async () => {
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();
    await terminarTarea();
    await userEvent.setup().press(screen.getByTestId("btn-barra-adelante"));

    await waitFor(() => expect(etiqueta("bloque-ahora")).toBe("Ahora: Desayuno"));
    expect(etiqueta("bloque-hecho")).toBe("Hecho: Asamblea, Lavarse las manos");
  });
});

describe("Pantalla agenda del día (SCRUM-74 y mejoras de la profesora: un toque y Atrás)", () => {
  afterEach(() => jest.useRealTimers());

  it("BDD: con un toque en Empezar solo se ve la tarea, con la hora, los pasos y un reloj pequeño", async () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 5, 9, 32) });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await render(<PantallaAgendaSinAviso />);
    const empezar = await screen.findByRole("button", { name: "Empezar" });
    await act(() => jest.advanceTimersByTime(1000));

    await user.press(empezar);

    // HU-10: con pasos, sale directamente el Paso 1 (07).
    expect(await screen.findByTestId("pantalla-07-pasos")).toBeTruthy();
    // Arriba el nombre de la tarea; sin «Hecho» ni «Después».
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Lavarse las manos");
    expect(screen.queryByTestId("bloque-hecho")).toBeNull();
    expect(screen.queryByTestId("bloque-despues")).toBeNull();
    expect(screen.getByText("Empezaste a las 9:32")).toBeTruthy();
    expect(screen.getByLabelText("Paso 1 de 4: Abre el grifo")).toBeTruthy();
    expect(screen.getByLabelText(/^Reloj visual:/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Siguiente: paso 2" })).toBeTruthy();
  });

  it("«Atrás» en la tarea empezada la deshace: vuelve a la agenda sin empezar", async () => {
    const user = userEvent.setup();
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();

    await user.press(screen.getByTestId("btn-barra-atras"));

    await waitFor(() => expect(etiqueta("bloque-ahora")).toBe("Ahora: Lavarse las manos"));
    expect(screen.getByRole("button", { name: "Empezar" })).toBeTruthy();
  });

  it("BDD: al pulsar Terminar sale el refuerzo con sonido y Seguir vuelve a la agenda", async () => {
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();
    await terminarTarea();

    expect(screen.getByText("Has terminado: Lavarse las manos")).toBeTruthy();
    expect(reproducirSonido).toHaveBeenCalledWith("refuerzo", expect.any(Number));

    await userEvent.setup().press(screen.getByRole("button", { name: "Seguir" }));
    await waitFor(() => expect(screen.queryByText("¡Muy bien!")).toBeNull());
    expect(etiqueta("bloque-ahora")).toBe("Ahora: Desayuno");
  });

  it("«Atrás» en la felicitación deshace Terminar: la tarea vuelve a estar en curso", async () => {
    const user = userEvent.setup();
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();
    await terminarTarea();

    await user.press(screen.getByTestId("btn-barra-atras"));

    expect(await screen.findByTestId("pantalla-07-pasos")).toBeTruthy();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Lavarse las manos");
    expect(screen.queryByText("¡Muy bien!")).toBeNull();
  });

  it("error de la profesora: tras terminar una tarea, la siguiente también pide «Empezar»", async () => {
    const user = userEvent.setup();
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();
    await terminarTarea();
    await user.press(screen.getByRole("button", { name: "Seguir" }));

    await waitFor(() => expect(etiqueta("bloque-ahora")).toBe("Ahora: Desayuno"));
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
    await pasaElBloqueo();
    tocar(screen.getByRole("button", { name: "Empezar" }));
    await screen.findByTestId("pantalla-tarea-en-curso");
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Desayuno");
  });

  it("con Supabase (sin el dato requiere_inicio_fin) la tarea también pide «Empezar»", async () => {
    const sinDato = agendaDemo(hoyISO()).map((e) => ({ ...e, requiere_inicio_fin: undefined }));
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={crearRepositorioMemoria(sinDato).repo}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    expect(await screen.findByRole("button", { name: "Empezar" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
  });

  it("si el tutor quita «Empezar» (RF6.8), sale directamente Terminar; Atrás lo deshace", async () => {
    const user = userEvent.setup();
    const sinEmpezar = agendaDemo(hoyISO()).map((e) => ({ ...e, requiere_inicio_fin: false }));
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={crearRepositorioMemoria(sinEmpezar).repo}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    await screen.findByTestId("bloque-ahora");
    // Sin pasar por la pantalla de la tarea: «Terminar» en la agenda.
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
    await terminarTarea();
    await screen.findByText("Has terminado: Lavarse las manos");

    await user.press(screen.getByTestId("btn-barra-atras"));
    await waitFor(() => expect(etiqueta("bloque-ahora")).toBe("Ahora: Lavarse las manos"));
    expect(screen.getByRole("button", { name: "Terminar" })).toBeTruthy();
  });

  it("no hay ningún campo de texto para el estudiante (RNF6.4)", async () => {
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();
    expect(JSON.stringify(screen.toJSON())).not.toContain('"type":"TextInput"');
  });
});

describe("Pantalla 08c: Plan B activo (HU-22 · SCRUM-140)", () => {
  const conPlanB = () => crearRepositorioMemoria(agendaDemoPlanB(hoyISO())).repo;

  it("enseña el cambio de actividad, con «Atrás» desactivado y un solo «Siguiente»", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={conPlanB()}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );

    expect(await screen.findByTestId("pantalla-plan-b-activo")).toBeTruthy();
    expect(screen.getByText("Hoy cambiamos de actividad")).toBeTruthy();
    expect(screen.getByText("Plan B: Juegos en clase")).toBeTruthy();
    expect(screen.getByTestId("btn-barra-atras").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getAllByText("Siguiente")).toHaveLength(1);
  });

  it("«Siguiente» lleva a los pasos de la tarea nueva y no vuelve a salir", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={conPlanB()}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    await screen.findByTestId("pantalla-plan-b-activo");

    await userEvent.setup().press(screen.getByTestId("btn-barra-adelante"));

    expect(await screen.findByTestId("pantalla-tarea-en-curso")).toBeTruthy();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Juegos en clase");
    expect(screen.queryByTestId("pantalla-plan-b-activo")).toBeNull();
  });

  it("SCRUM-293: si el tutor activa el Plan B con la agenda abierta, el 08c sale sin recargar", async () => {
    const { repo, tutor } = crearRepositorioMemoria(agendaDemo(hoyISO()));
    await render(
      <AgendaDelDia preferenciasAviso={SIN_AVISO} repo={repo} estudianteId={ESTUDIANTE_DEMO} />,
    );
    await screen.findByTestId("bloque-ahora");
    expect(screen.queryByTestId("pantalla-plan-b-activo")).toBeNull();

    // El tutor activa el Plan B en la 47c: llega el cambio en tiempo real
    const conPlanB = agendaDemoPlanB(hoyISO()).find((e) => e.id === "e2")!;
    await act(async () =>
      tutor.modificar("e2", { tarea: conPlanB.tarea, plan_b: conPlanB.plan_b }),
    );

    expect(await screen.findByTestId("pantalla-plan-b-activo")).toBeTruthy();
    expect(screen.getByText("Plan B: Juegos en clase")).toBeTruthy();
  });

  it("SCRUM-293: si el tutor lo quita y lo vuelve a activar, el 08c vuelve a salir", async () => {
    const original = agendaDemo(hoyISO()).find((e) => e.id === "e2")!;
    const conPlanB = agendaDemoPlanB(hoyISO()).find((e) => e.id === "e2")!;
    const { repo, tutor } = crearRepositorioMemoria(agendaDemoPlanB(hoyISO()));
    await render(
      <AgendaDelDia preferenciasAviso={SIN_AVISO} repo={repo} estudianteId={ESTUDIANTE_DEMO} />,
    );
    await screen.findByTestId("pantalla-plan-b-activo");
    await userEvent.setup().press(screen.getByTestId("btn-barra-adelante"));
    await screen.findByTestId("pantalla-tarea-en-curso");

    // El tutor desactiva el Plan B: vuelve la tarea de antes, sin aviso
    await act(async () => tutor.modificar("e2", { tarea: original.tarea, plan_b: undefined }));
    await waitFor(() =>
      expect(screen.getByTestId("titulo-pantalla")).not.toHaveTextContent("Juegos en clase"),
    );

    // ...y lo vuelve a activar: el alumno ve otra vez el cambio de actividad
    await act(async () =>
      tutor.modificar("e2", { tarea: conPlanB.tarea, plan_b: conPlanB.plan_b }),
    );
    expect(await screen.findByTestId("pantalla-plan-b-activo")).toBeTruthy();
  });

  it("un adulto que mira la agenda no ve la transición", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={conPlanB()}
        estudianteId={ESTUDIANTE_DEMO}
        abrirTareaEnCurso={false}
      />,
    );
    await screen.findByTestId("bloque-ahora");
    expect(screen.queryByTestId("pantalla-plan-b-activo")).toBeNull();
  });
});

describe("Cómo se ha sentido al terminar (HU-21: SCRUM-135 y SCRUM-136)", () => {
  const terminarLavarse = async () => {
    const demo = crearRepositorioMemoria(agendaDemo(hoyISO()));
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={demo.repo}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    await empezarLavarse();
    await terminarTarea();
    return demo;
  };

  it("al tocar una emoción la guarda con esa tarea y vuelve a la agenda, sin pulsar «Seguir» (09c)", async () => {
    const demo = await terminarLavarse();
    fireEvent.press(screen.getByTestId("emocion-tranquilo"));

    await screen.findByTestId("bloque-ahora");
    expect(screen.queryByText("¡Muy bien!")).toBeNull();
    await waitFor(() => expect(demo.emociones.get("e2")).toBe("tranquilo"));
  });

  it("se puede seguir sin contestar y no se guarda nada", async () => {
    const demo = await terminarLavarse();
    await userEvent.setup().press(screen.getByRole("button", { name: "Seguir" }));

    await screen.findByTestId("bloque-ahora");
    expect(demo.emociones.size).toBe(0);
  });
});

describe("Sin el nombre del alumno en la cabecera (03/12/2026; antes bocetos 08, 08b, 10 y 10b)", () => {
  it("ni en la felicitación ni al abrir la tarea ya hecha", async () => {
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();
    await terminarTarea();
    expect(screen.queryByTestId("chip-alumno")).toBeNull();

    await userEvent.setup().press(screen.getByRole("button", { name: "Seguir" }));
    await screen.findByTestId("bloque-ahora");
    await pasaElBloqueo();
    await fireEvent.press(within(screen.getByTestId("bloque-hecho")).getAllByRole("button")[0]);
    await screen.findByText("Tarea hecha");
    expect(screen.queryByTestId("chip-alumno")).toBeNull();
    expect(screen.queryByText("Alejandro")).toBeNull();
  });
});

describe("Terminar sin preguntar «¿Has terminado?» (reunión con el tutor, 03/12; antes SCRUM-262)", () => {
  const abrirAgenda = async () => {
    const demo = crearRepositorioMemoria(agendaDemo(hoyISO()));
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={demo.repo}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    await empezarLavarse();
    return demo;
  };
  const estadoLavarse = async (repo: ReturnType<typeof crearRepositorioMemoria>["repo"]) =>
    (await repo.obtenerSecuenciaDia(ESTUDIANTE_DEMO, hoyISO())).find((e) => e.id === "e2")?.estado;
  /**
   * HU-10: «Terminar tarea» está en el último paso (07). Avanza hasta el paso 4 y deja elegido el
   * formato Texto (07b).
   */
  const irAlUltimoPasoEnTexto = async () => {
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Siguiente: paso 2" }));
    await user.press(screen.getByRole("button", { name: "Siguiente: paso 3" }));
    await user.press(screen.getByRole("button", { name: "Siguiente: paso 4" }));
    await user.press(screen.getByTestId("btn-formato-texto"));
    expect(screen.getByLabelText("Paso 4 de 4: Aclara y sécate")).toBeTruthy();
  };
  const sigueEnUltimoPasoEnTexto = async () => {
    expect(await screen.findByTestId("pantalla-07-pasos")).toBeTruthy();
    expect(screen.getByLabelText("Paso 4 de 4: Aclara y sécate")).toBeTruthy();
    expect(screen.getByTestId("btn-formato-texto").props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByTestId("texto-paso")).toHaveTextContent(/Quita la espuma con agua/);
  };

  it("«Terminar» pasa directamente a la felicitación con un solo toque y da la tarea por hecha", async () => {
    const { repo } = await abrirAgenda();
    await terminarTarea();

    expect(screen.queryByText("¿Has terminado?")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sí, he terminado" })).toBeNull();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("¡Tarea terminada!");
    expect(JSON.stringify(screen.toJSON())).not.toContain("RCTModalHostView");
    await waitFor(async () => expect(await estadoLavarse(repo)).toBe("hecha"));
  });

  it("si se equivoca, «Atrás» en la felicitación la deja en curso y «Terminar» sigue funcionando", async () => {
    const { repo } = await abrirAgenda();
    await irAlUltimoPasoEnTexto();
    await terminarTarea();

    await userEvent.setup().press(screen.getByTestId("btn-barra-atras"));
    await sigueEnUltimoPasoEnTexto();
    await waitFor(async () => expect(await estadoLavarse(repo)).toBe("en_curso"));

    await terminarTarea();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("¡Tarea terminada!");
  });

  it("«Atrás» en la felicitación también vuelve al último paso", async () => {
    await abrirAgenda();
    await irAlUltimoPasoEnTexto();
    await terminarTarea();

    await userEvent.setup().press(screen.getByTestId("btn-barra-atras"));

    await sigueEnUltimoPasoEnTexto();
  });

  it("si deshace «Empezar», al volver a empezar la tarea arranca en el paso 1", async () => {
    const user = userEvent.setup();
    await abrirAgenda();
    await user.press(screen.getByRole("button", { name: "Siguiente: paso 2" }));

    // HU-10: «Atrás» vuelve al paso anterior; en el Paso 1, deshace «Empezar».
    await user.press(screen.getByTestId("btn-barra-atras"));
    expect(screen.getByLabelText("Paso 1 de 4: Abre el grifo")).toBeTruthy();
    await user.press(screen.getByTestId("btn-barra-atras"));
    await screen.findByRole("button", { name: "Empezar" });
    await empezarLavarse();

    expect(screen.getByLabelText("Paso 1 de 4: Abre el grifo")).toBeTruthy();
  });
});

describe("Pantalla 10 «Tarea hecha» (SCRUM-263: T-08.5)", () => {
  it("enseña solo el tick, el dibujo, «Tarea hecha» y el nombre", async () => {
    const user = userEvent.setup();
    await render(<PantallaAgendaSinAviso />);

    await user.press(await screen.findByTestId("mini-e1"));

    expect(screen.getByTestId("pantalla-tarea-hecha")).toBeTruthy();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Asamblea");
    expect(screen.getByTestId("tick-tarea-hecha")).toBeTruthy();
    expect(screen.getByText("Tarea hecha")).toBeTruthy();
    expect(screen.getAllByText("Asamblea")).toHaveLength(2);
    // Nada más: ni descripción, ni hora, ni formatos, ni voz, ni valoración.
    expect(screen.queryByText("Nos sentamos en círculo. Decimos qué día es hoy.")).toBeNull();
    expect(screen.queryByText("9:00 a 9:30")).toBeNull();
    expect(screen.queryByTestId("selector-formato")).toBeNull();
    expect(screen.queryByRole("button", { name: "Escuchar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
    expect(screen.queryByText("¿Cómo te has sentido?")).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toContain("RCTModalHostView");
  });

  it("«Atrás» vuelve a la agenda", async () => {
    const user = userEvent.setup();
    await render(<PantallaAgendaSinAviso />);
    await user.press(await screen.findByTestId("mini-e1"));

    await user.press(screen.getByTestId("btn-barra-atras"));

    expect(await screen.findByTestId("bloque-ahora")).toBeTruthy();
    expect(screen.queryByTestId("pantalla-tarea-hecha")).toBeNull();
  });

  it("una tarea recién terminada también se abre así desde «Hecho»", async () => {
    const user = userEvent.setup();
    await render(<PantallaAgendaSinAviso />);
    await empezarLavarse();
    await terminarTarea();
    await user.press(screen.getByRole("button", { name: "Seguir" }));

    await user.press(await screen.findByTestId("mini-e2"));

    expect(screen.getByTestId("pantalla-tarea-hecha")).toBeTruthy();
    expect(screen.queryByText("Antes del desayuno nos lavamos las manos.")).toBeNull();
  });
});

describe("Pantalla de la tarea (mejoras de la profesora: formato y reloj)", () => {
  // Sin pasos: estas pruebas son de la pantalla de la tarea (HU-06/HU-08). Con pasos sale la 07.
  const repoEnCurso = () =>
    crearRepositorioMemoria(
      agendaDemo(hoyISO()).map((e) =>
        e.id === "e2"
          ? {
              ...e,
              estado: "en_curso" as const,
              inicio_real: new Date().toISOString(),
              tarea: { ...e.tarea, pasos: [] },
            }
          : e,
      ),
    ).repo;

  it("una tarea en curso se ve sola al abrir la agenda (también tras recargar)", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={repoEnCurso()}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    expect(await screen.findByTestId("pantalla-tarea-en-curso")).toBeTruthy();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Lavarse las manos");
  });

  it("un adulto que abre la agenda con una tarea empezada ve la agenda; su Atrás no la deshace", async () => {
    const repo = repoEnCurso();
    const desmarcar = jest.spyOn(repo, "desmarcarEnCurso");
    const volverAlPanel = jest.fn();
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={repo}
        estudianteId={ESTUDIANTE_DEMO}
        abrirTareaEnCurso={false}
        marco={{ titulo: "Agenda del alumno", alAtras: volverAlPanel }}
      />,
    );
    await screen.findByTestId("bloque-ahora");
    expect(screen.queryByTestId("pantalla-tarea-en-curso")).toBeNull();
    expect(etiqueta("bloque-ahora")).toBe("Ahora: Lavarse las manos, en curso");

    fireEvent.press(screen.getByTestId("btn-barra-atras"));
    expect(volverAlPanel).toHaveBeenCalledTimes(1);
    expect(desmarcar).not.toHaveBeenCalled();
  });

  it("si el adulto pulsa él «Empezar», también pasa a la pantalla de la tarea", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={crearRepositorioMemoria(agendaDemo(hoyISO())).repo}
        estudianteId={ESTUDIANTE_DEMO}
        abrirTareaEnCurso={false}
      />,
    );
    await empezarLavarse();
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Lavarse las manos");
  });

  it("con la preferencia «Sin reloj» la tarea en curso no enseña reloj", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={repoEnCurso()}
        estudianteId={ESTUDIANTE_DEMO}
        verReloj={false}
      />,
    );
    await screen.findByTestId("pantalla-tarea-en-curso");
    expect(screen.queryByTestId("reloj-tarea")).toBeNull();
    expect(screen.queryByLabelText(/^Reloj visual:/)).toBeNull();
  });

  it("el reloj es pequeño: mucho más que el dibujo de la tarea", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={repoEnCurso()}
        estudianteId={ESTUDIANTE_DEMO}
      />,
    );
    await screen.findByTestId("reloj-tarea");
    expect(TAM_RELOJ_TAREA).toBeLessThanOrEqual(120);
  });

  it("el formato sale de las preferencias y se puede cambiar dentro de la tarea", async () => {
    const user = userEvent.setup();
    await render(
      <TemaProvider>
        <PreferenciasProvider preferenciasIniciales={{ canal: "soloPictograma" }}>
          <AgendaDelDia
            preferenciasAviso={SIN_AVISO}
            repo={repoEnCurso()}
            estudianteId={ESTUDIANTE_DEMO}
          />
        </PreferenciasProvider>
      </TemaProvider>,
    );
    await screen.findByTestId("pantalla-tarea-en-curso");
    expect(screen.getByTestId("formato-soloPictograma").props.accessibilityState).toMatchObject({
      checked: true,
    });
    // Todo pictograma incluye siempre su título corto (sin descripción larga).
    expect(screen.getByTestId("tarea-titulo-grande")).toHaveTextContent("Lavarse las manos");
    expect(screen.queryByTestId("tarea-descripcion")).toBeNull();

    await user.press(screen.getByTestId("formato-soloTexto"));
    expect(screen.getByTestId("tarea-titulo-grande")).toHaveTextContent("Lavarse las manos");
    expect(screen.queryByLabelText("Dibujo de Lavarse las manos")).toBeNull();
  });
});

describe("Pantalla agenda del día (mejoras de la profesora: permisos y tareas que se ven)", () => {
  const repoDemo = () => crearRepositorioMemoria(agendaDemo(hoyISO())).repo;

  it("lleva cabecera «Mi agenda» y barra de abajo; el alumno no puede ir Atrás", async () => {
    await render(<PantallaAgendaSinAviso />);
    await screen.findByTestId("bloque-ahora");
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("Mi agenda");
    expect(screen.getByTestId("btn-barra-atras").props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it("la familia ve la misma agenda pero sin Empezar ni Terminar (solo mirar)", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={repoDemo()}
        estudianteId={ESTUDIANTE_DEMO}
        soloMirar
      />,
    );
    await screen.findByTestId("bloque-ahora");
    expect(etiqueta("bloque-ahora")).toBe("Ahora: Lavarse las manos");
    expect(screen.getByTestId("aviso-solo-mirar")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
  });

  it("con «Solo 1», en Después se ve solo la tarea siguiente", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={repoDemo()}
        estudianteId={ESTUDIANTE_DEMO}
        tareasVisibles={1}
      />,
    );
    await screen.findByTestId("bloque-ahora");
    expect(etiqueta("bloque-despues")).toBe("Después: Desayuno");
  });

  it("SCRUM-251: con «Hasta 2» (contador del boceto 24) en Después salen 2", async () => {
    await render(
      <AgendaDelDia
        repo={repoDemo()}
        estudianteId={ESTUDIANTE_DEMO}
        tareasVisibles={2}
        preferenciasAviso={SIN_AVISO}
      />,
    );
    await screen.findByTestId("bloque-ahora");
    expect(etiqueta("bloque-despues")).toMatch(/^Después: Desayuno, Reprografía( y \d+ más)?$/);
  });

  it("SCRUM-251: la barra de abajo no lleva botones fijos de Comedor ni de Visita QR", async () => {
    await render(<PantallaAgendaSinAviso />);
    await screen.findByTestId("bloque-ahora");
    const botones = screen.getAllByRole("button").map((b) => String(b.props.accessibilityLabel));
    expect(botones.some((n) => /comedor|visita|qr/i.test(n))).toBe(false);
  });

  it("con «Todas», Después enseña más de 3 tareas o dice «y N más»", async () => {
    await render(
      <AgendaDelDia
        preferenciasAviso={SIN_AVISO}
        repo={repoDemo()}
        estudianteId={ESTUDIANTE_DEMO}
        tareasVisibles={99}
      />,
    );
    await screen.findByTestId("bloque-ahora");
    const despues = etiqueta("bloque-despues") as string;
    const vistas = despues
      .replace(/ y \d+ más$/, "")
      .replace("Después: ", "")
      .split(", ");
    const ocultas = Number(/ y (\d+) más$/.exec(despues)?.[1] ?? 0);
    expect(vistas.length + ocultas).toBeGreaterThan(3);
  });
});
