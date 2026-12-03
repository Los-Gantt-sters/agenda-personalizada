import { act, render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { AREA_TACTIL_MINIMA, BotonAccionTarea } from "../BotonAccionTarea";
import { RefuerzoPositivo } from "../RefuerzoPositivo";
import { ProveedorNecesidades } from "../../../necesidades";
import { msDesde } from "../useTranscurrido";
import { reproducirSonido } from "../../../servicios/sonidos";

// La primera prueba compila el reloj (SVG) y la agenda: sin caché de Jest (CI) tarda más de 5 s.
jest.setTimeout(20_000);

jest.mock("../../../servicios/sonidos", () => ({ reproducirSonido: jest.fn() }));
// El refuerzo es una pantalla con barra de abajo (Atrás / Adelante): necesita el router.
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));

describe("Ejecución de tarea (SCRUM-74: T-08.1 Botones EMPEZAR / TERMINAR)", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("«Terminar» es texto grande, sin pictograma y sin «Mantén pulsado» (basta un toque)", async () => {
    await render(<BotonAccionTarea accion="terminar" onConfirmar={() => {}} />);
    const texto = screen.getByText("Terminar");
    // Mayúsculas o minúsculas las elige el centro en las preferencias («Tipografía escolar»).
    expect(StyleSheet.flatten(texto.props.style).textTransform).toBeUndefined();
    expect(StyleSheet.flatten(texto.props.style).fontSize).toBeGreaterThanOrEqual(36);
    expect(screen.queryByText("Mantén pulsado")).toBeNull();
    expect(screen.queryByRole("image")).toBeNull();
    expect(screen.queryByLabelText("Dibujo de Terminar")).toBeNull();
  });

  it("«Empezar» lleva su pictograma de ARASAAC junto al texto", async () => {
    await render(<BotonAccionTarea accion="empezar" onConfirmar={() => {}} />);
    expect(screen.getByText("Empezar")).toBeTruthy();
    expect(screen.getByLabelText("Dibujo de Empezar").props.source.uri).toContain("/5431/");
  });

  it("el área táctil es de al menos 48 × 48 px (RNF6.3)", async () => {
    await render(<BotonAccionTarea accion="empezar" onConfirmar={() => {}} />);
    const estilo = StyleSheet.flatten(
      screen.getByRole("button", { name: "Empezar" }).props.style,
    ) as { minHeight: number; minWidth: number };
    expect(estilo.minHeight).toBeGreaterThanOrEqual(AREA_TACTIL_MINIMA);
    expect(estilo.minWidth).toBeGreaterThanOrEqual(AREA_TACTIL_MINIMA);
  });

  it("profesora: confirma con un toque (pasado el momento de aparecer)", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const onConfirmar = jest.fn();
    await render(<BotonAccionTarea accion="terminar" onConfirmar={onConfirmar} />);
    await act(() => jest.advanceTimersByTime(1000));

    await user.press(screen.getByRole("button", { name: "Terminar" }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
  });

  it("el refuerzo enseña el nombre, la tarea y suena si el perfil lo pide (RF6.4)", async () => {
    await render(
      <RefuerzoPositivo
        tarea="Lavarse las manos"
        nombre="Marcos"
        preferencias={{ animacion: "estrellas", sonido: true }}
        onSeguir={() => {}}
      />,
    );
    expect(screen.getByText("¡Muy bien, Marcos!")).toBeTruthy();
    expect(screen.getByText("Has terminado: Lavarse las manos")).toBeTruthy();
    expect(reproducirSonido).toHaveBeenCalledWith("refuerzo", expect.any(Number));
  });

  it("sin sonido en el perfil, no suena; sin tarea, no se enseña", async () => {
    const { rerender } = await render(
      <RefuerzoPositivo
        tarea="Recreo"
        preferencias={{ animacion: "ninguna", sonido: false }}
        onSeguir={() => {}}
      />,
    );
    expect(screen.getByText("¡Muy bien!")).toBeTruthy();
    expect(reproducirSonido).not.toHaveBeenCalled();

    await rerender(
      <RefuerzoPositivo
        tarea={null}
        preferencias={{ animacion: "check", sonido: true }}
        onSeguir={() => {}}
      />,
    );
    expect(screen.queryByText("¡Muy bien!")).toBeNull();
  });

  it("pregunta «¿Cómo te has sentido?»; al tocar una cara la entrega y sigue, sin pulsar Seguir (reunión con el tutor, 03/12)", async () => {
    const user = userEvent.setup();
    const onSeguir = jest.fn();
    const onEmocion = jest.fn();
    await render(
      <RefuerzoPositivo
        tarea="Recreo"
        preferencias={{ animacion: "ninguna", sonido: false }}
        onSeguir={onSeguir}
        onEmocion={onEmocion}
      />,
    );
    expect(screen.getByText("¿Cómo te has sentido?")).toBeTruthy();
    await user.press(screen.getByRole("button", { name: "Contento" }));
    expect(onEmocion).toHaveBeenCalledTimes(1);
    expect(onEmocion).toHaveBeenCalledWith("contento");
    expect(onSeguir).toHaveBeenCalledTimes(1);

    // Un segundo toque (otra cara o «Seguir») ya no hace nada más.
    await user.press(screen.getByRole("button", { name: "Triste" }));
    await user.press(screen.getByRole("button", { name: "Seguir" }));
    expect(onEmocion).toHaveBeenCalledTimes(1);
    expect(onSeguir).toHaveBeenCalledTimes(1);
  });

  it("contestar no es obligatorio: Seguir (o Adelante en la barra) funciona sin elegir", async () => {
    const user = userEvent.setup();
    const onSeguir = jest.fn();
    const onEmocion = jest.fn();
    await render(
      <RefuerzoPositivo
        tarea="Recreo"
        preferencias={{ animacion: "ninguna", sonido: false }}
        onSeguir={onSeguir}
        onEmocion={onEmocion}
      />,
    );
    await user.press(screen.getByTestId("btn-barra-adelante"));
    expect(onSeguir).toHaveBeenCalledTimes(1);
    expect(onEmocion).not.toHaveBeenCalled();
  });

  it("profesora: la felicitación es una pantalla (sin ventana) y «Atrás» deshace Terminar", async () => {
    const user = userEvent.setup();
    const onSeguir = jest.fn();
    const onDeshacer = jest.fn();
    await render(
      <RefuerzoPositivo
        tarea="Recreo"
        preferencias={{ animacion: "ninguna", sonido: false }}
        onSeguir={onSeguir}
        onDeshacer={onDeshacer}
      />,
    );
    expect(JSON.stringify(screen.toJSON())).not.toContain("RCTModalHostView");
    expect(screen.getByTestId("titulo-pantalla")).toHaveTextContent("¡Tarea terminada!");
    await user.press(screen.getByTestId("btn-barra-atras"));
    expect(onDeshacer).toHaveBeenCalledTimes(1);
    expect(onSeguir).not.toHaveBeenCalled();
  });

  it("«Ayuda» desde la felicitación tapa la pantalla y al volver la felicitación sigue igual", async () => {
    const user = userEvent.setup();
    await render(
      <ProveedorNecesidades inicialmenteVisible={false}>
        <RefuerzoPositivo
          tarea="Recreo"
          preferencias={{ animacion: "ninguna", sonido: true }}
          onSeguir={() => {}}
        />
      </ProveedorNecesidades>,
    );
    expect(reproducirSonido).toHaveBeenCalledTimes(1);
    await user.press(screen.getByTestId("btn-necesidades"));
    expect(screen.getAllByTestId("btn-cerrar-necesidades")).toHaveLength(1);
    await user.press(screen.getByTestId("btn-cerrar-necesidades"));
    expect(screen.queryByTestId("btn-cerrar-necesidades")).toBeNull();
    // No se ha vuelto a montar: no suena otra vez el refuerzo.
    expect(screen.getByText("¡Muy bien!")).toBeTruthy();
    expect(reproducirSonido).toHaveBeenCalledTimes(1);
  });

  it("sin sonido en el perfil, elegir emoción y Seguir tampoco suenan (RF6.4)", async () => {
    const user = userEvent.setup();
    await render(
      <RefuerzoPositivo
        tarea="Recreo"
        preferencias={{ animacion: "ninguna", sonido: false }}
        onSeguir={() => {}}
      />,
    );
    await user.press(screen.getByRole("button", { name: "Triste" }));
    expect(reproducirSonido).not.toHaveBeenCalled();
  });

  it("sin sonido, «Seguir» tampoco suena (RF6.4)", async () => {
    const user = userEvent.setup();
    await render(
      <RefuerzoPositivo
        tarea="Recreo"
        preferencias={{ animacion: "ninguna", sonido: false }}
        onSeguir={() => {}}
      />,
    );
    await user.press(screen.getByTestId("btn-barra-adelante"));
    expect(reproducirSonido).not.toHaveBeenCalled();
  });

  it("cuenta el tiempo desde la hora de inicio guardada", () => {
    const inicio = "2026-11-05T09:00:00.000Z";
    expect(msDesde(inicio, Date.parse("2026-11-05T09:15:00.000Z"))).toBe(15 * 60_000);
    expect(msDesde(null)).toBe(0);
    expect(msDesde("no es fecha")).toBe(0);
  });
});
