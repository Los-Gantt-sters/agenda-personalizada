import { fireEvent, render, screen } from "@testing-library/react-native";

import CambiarContrasena from "../cambiar-contrasena";
import { cambiarContrasenaTemporal } from "../../src/servicios/authService";
import { useSesion } from "../../src/sesion";

jest.mock("expo-router", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    Redirect: ({ href }: { href: string }) => <Text>{`redirige a ${href}`}</Text>,
  };
});
jest.mock("../../src/lib/supabaseClient", () => ({ supabase: {} }));
jest.mock("../../src/servicios/authService", () => ({
  cambiarContrasenaTemporal: jest.fn(),
  getRoleHomeRoute: () => "/docente/panel",
}));
jest.mock("../../src/sesion", () => ({ useSesion: jest.fn() }));

const mockSesion = useSesion as jest.Mock;
const mockCambiar = cambiarContrasenaTemporal as jest.Mock;

const sesion = (debeCambiarContrasena: boolean) => ({
  cargando: false,
  cerrarSesion: jest.fn(),
  sesion: {
    accessToken: "t",
    user: {
      id: "u1",
      email: "ana@x.es",
      fullName: "Ana",
      role: "tutor_docente",
      debeCambiarContrasena,
    },
  },
});

async function rellenar(nueva: string, repetida: string) {
  await fireEvent.changeText(screen.getByLabelText("Contraseña nueva"), nueva);
  await fireEvent.changeText(screen.getByLabelText("Repite la contraseña"), repetida);
  await fireEvent.press(screen.getByLabelText("Guardar mi contraseña"));
}

describe("Elegir la contraseña propia (SCRUM-278)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSesion.mockReturnValue(sesion(true));
    mockCambiar.mockResolvedValue({ success: true });
  });

  it("sin sesión manda al acceso", async () => {
    mockSesion.mockReturnValue({ sesion: null, cargando: false });
    await render(<CambiarContrasena />);

    expect(screen.getByText("redirige a /login")).toBeTruthy();
  });

  it("sin contraseña temporal pendiente lleva a su inicio", async () => {
    mockSesion.mockReturnValue(sesion(false));
    await render(<CambiarContrasena />);

    expect(screen.getByText("redirige a /docente/panel")).toBeTruthy();
  });

  it("no guarda si las dos no son iguales o es corta", async () => {
    await render(<CambiarContrasena />);

    await rellenar("secreta1", "secreta2");
    expect(screen.getByRole("alert")).toHaveTextContent("Las dos contraseñas no son iguales.");

    await rellenar("123", "123");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "La contraseña tiene que tener 6 caracteres como mínimo.",
    );
    expect(mockCambiar).not.toHaveBeenCalled();
  });

  it("guarda la contraseña nueva", async () => {
    await render(<CambiarContrasena />);

    await rellenar("secreta1", "secreta1");

    expect(mockCambiar).toHaveBeenCalledWith("ana@x.es", "secreta1");
  });

  it("enseña el error del servidor", async () => {
    mockCambiar.mockResolvedValue({
      success: false,
      error: "Elige una contraseña distinta de la temporal.",
    });
    await render(<CambiarContrasena />);

    await rellenar("secreta1", "secreta1");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Elige una contraseña distinta de la temporal.",
    );
  });
});
