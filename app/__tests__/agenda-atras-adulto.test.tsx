// SCRUM-305: si no hay pantalla anterior (p. ej. tras recargar la página), «Atrás» en la agenda de
// un alumno lleva al tutor a la ficha de ese alumno (37); al resto de adultos, a su panel.
import { fireEvent, render, screen } from "@testing-library/react-native";
import PantallaAgenda from "../agenda";
import type { UserRole } from "../../src/tipos/auth";

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockPuedeVolver = false;
let mockParams: { estudiante?: string } = {};
let mockRol: UserRole = "tutor_docente";

jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: mockReplace,
    back: mockBack,
    canGoBack: () => mockPuedeVolver,
  }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("../../src/sesion", () => ({
  useSesionOpcional: () => ({
    sesion: { user: { id: "adulto-1", fullName: "Pablo Ruiz", role: mockRol, email: "" } },
  }),
}));
// Solo importa el «Atrás» de la cabecera: la agenda se sustituye por un botón que lo pulsa
jest.mock("../../src/componentes/agenda", () => {
  const real = jest.requireActual("../../src/componentes/agenda");
  return {
    ...real,
    AgendaDelDia: ({ marco }: { marco: { alAtras: (() => void) | null } }) => {
      const { Pressable: Boton } = jest.requireActual("react-native");
      return <Boton testID="atras-agenda" onPress={() => marco.alAtras?.()} />;
    },
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPuedeVolver = false;
  mockParams = { estudiante: "al-1" };
  mockRol = "tutor_docente";
});

describe("«Atrás» en la agenda de un alumno vista por un adulto", () => {
  it("con pantalla anterior, vuelve a ella", async () => {
    mockPuedeVolver = true;
    await render(<PantallaAgenda />);

    await fireEvent.press(screen.getByTestId("atras-agenda"));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("tras recargar, el tutor vuelve a la ficha de ese alumno", async () => {
    await render(<PantallaAgenda />);

    await fireEvent.press(screen.getByTestId("atras-agenda"));
    expect(mockReplace).toHaveBeenCalledWith("/docente/panel?alumno=al-1");
  });

  it("tras recargar, la familia vuelve a su panel", async () => {
    mockRol = "familiar";
    await render(<PantallaAgenda />);

    await fireEvent.press(screen.getByTestId("atras-agenda"));
    expect(mockReplace).toHaveBeenCalledWith("/familiar/resumen");
  });
});
