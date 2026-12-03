// Guardado de las preferencias de un adulto en su cuenta (user_metadata) y en el dispositivo.
import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  aparienciaAdultoDe,
  cargarPreferenciasUsuario,
  clavePreferenciasUsuario,
  guardarPreferenciasUsuario,
} from "../../servicios/preferenciasUsuarioService";
import { PREFERENCIAS_POR_DEFECTO } from "../opciones";

const mockGetUser = jest.fn();
const mockGetSession = jest.fn();
const mockUpdateUser = jest.fn();
jest.mock("../../lib/supabaseClient", () => ({
  supabaseConfigurado: true,
  supabase: {
    auth: {
      getUser: () => mockGetUser(),
      getSession: () => mockGetSession(),
      updateUser: (datos: unknown) => mockUpdateUser(datos),
    },
  },
}));

const sesionDe = (id: string) => ({ data: { session: { user: { id } } }, error: null });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockGetSession.mockResolvedValue(sesionDe("tutor-1"));
  mockUpdateUser.mockResolvedValue({ data: {}, error: null });
});

describe("preferenciasUsuarioService", () => {
  it("solo se queda con la apariencia (colores, letra y botones)", () => {
    expect(
      aparienciaAdultoDe({ tema: "pastel", tamanoBoton: "XL", vistaAgenda: "semanal", raro: 1 }),
    ).toEqual({
      tema: "pastel",
      fuente: "lexend",
      tamanoLetra: "normal",
      caja: "normal",
      tamanoBoton: "XL",
      forma: "round",
    });
  });

  it("guarda en su cuenta y en el dispositivo, sin nada del alumnado", async () => {
    const r = await guardarPreferenciasUsuario(
      { ...PREFERENCIAS_POR_DEFECTO, tema: "oscuro", forma: "pill", vistaAgenda: "semanal" },
      "tutor-1",
    );
    expect(r).toEqual({ local: true, remoto: true });
    const esperado = { ...aparienciaAdultoDe({ tema: "oscuro", forma: "pill" }) };
    expect(mockUpdateUser).toHaveBeenCalledWith({ data: { preferencias_apariencia: esperado } });
    expect(JSON.parse((await AsyncStorage.getItem(clavePreferenciasUsuario("tutor-1")))!)).toEqual(
      esperado,
    );
  });

  it("no las guarda en otra cuenta si ya ha entrado otra persona", async () => {
    mockGetSession.mockResolvedValue(sesionDe("otra-persona"));
    const r = await guardarPreferenciasUsuario(PREFERENCIAS_POR_DEFECTO, "tutor-1");
    expect(r.remoto).toBe(false);
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it("carga las de su cuenta (y deja copia en el dispositivo)", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "tutor-1", user_metadata: { preferencias_apariencia: { tema: "pastel" } } },
      },
      error: null,
    });
    const cargadas = await cargarPreferenciasUsuario("tutor-1");
    expect(cargadas).toMatchObject({ tema: "pastel", vistaAgenda: "diaria" });
    expect(await AsyncStorage.getItem(clavePreferenciasUsuario("tutor-1"))).toContain("pastel");
  });

  it("sin conexión usa la copia del dispositivo; sin nada guardado, null", async () => {
    mockGetUser.mockRejectedValue(new Error("sin conexión"));
    expect(await cargarPreferenciasUsuario("tutor-1")).toBeNull();

    await AsyncStorage.setItem(
      clavePreferenciasUsuario("tutor-1"),
      JSON.stringify({ tema: "oscuro" }),
    );
    expect(await cargarPreferenciasUsuario("tutor-1")).toMatchObject({ tema: "oscuro" });
  });
});
