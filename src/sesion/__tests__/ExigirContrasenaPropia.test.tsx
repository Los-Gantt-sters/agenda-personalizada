import { render } from "@testing-library/react-native";

import { ExigirContrasenaPropia } from "../ExigirContrasenaPropia";
import { useSesion } from "../SesionProvider";

let mockRuta = "/docente/panel";
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  usePathname: () => mockRuta,
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock("../SesionProvider", () => ({ useSesion: jest.fn() }));

const conSesion = (debeCambiarContrasena: boolean) =>
  (useSesion as jest.Mock).mockReturnValue({
    sesion: { user: { debeCambiarContrasena } },
    cargando: false,
  });

describe("ExigirContrasenaPropia (SCRUM-278)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRuta = "/docente/panel";
  });

  it("con una contraseña temporal lleva a cambiarla desde cualquier ruta", async () => {
    conSesion(true);
    await render(<ExigirContrasenaPropia />);

    expect(mockReplace).toHaveBeenCalledWith("/cambiar-contrasena");
  });

  it("no hace nada sin la marca ni en la propia pantalla del cambio", async () => {
    conSesion(false);
    await render(<ExigirContrasenaPropia />);
    mockRuta = "/cambiar-contrasena";
    conSesion(true);
    await render(<ExigirContrasenaPropia />);

    expect(mockReplace).not.toHaveBeenCalled();
  });
});
