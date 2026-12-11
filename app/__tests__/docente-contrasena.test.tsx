import { fireEvent, render, screen } from "@testing-library/react-native";

import ContrasenaDeDibujos from "../docente/contrasena";
import { supabase } from "../../src/lib/supabaseClient";
import { tieneContrasenaDibujos } from "../../src/servicios/contrasenaDibujosService";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ estudiante: "al1", nombre: "Lucía" }),
}));
jest.mock("../../src/sesion", () => ({
  ZonaProtegida: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("../../src/lib/supabaseClient", () => ({ supabase: { from: jest.fn() } }));

const mockFrom = supabase.from as jest.Mock;

/** update(...).eq(...).select("id") devuelve las filas dadas. */
function actualizacion(filas: unknown[]) {
  const select = jest.fn().mockResolvedValue({ data: filas, error: null });
  const eq = jest.fn(() => ({ select }));
  const update = jest.fn(() => ({ eq }));
  mockFrom.mockReturnValue({ update });
  return { update, eq };
}

async function ponerDibujos() {
  for (const slug of ["gato", "casa", "sol"]) {
    await fireEvent.press(screen.getByTestId(`dibujo-credencial-${slug}`));
  }
  await fireEvent.press(screen.getByLabelText("Guardar"));
}

describe("Contraseña de dibujos desde el tutor (SCRUM-306)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("guarda los 3 dibujos en orden y lo dice", async () => {
    const { update, eq } = actualizacion([{ id: "al1" }]);
    await render(<ContrasenaDeDibujos />);

    await ponerDibujos();

    expect(update).toHaveBeenCalledWith({ secuencia_acceso: ["🐱", "🏠", "🌞"] });
    expect(eq).toHaveBeenCalledWith("id", "al1");
    expect(await screen.findByText(/Lucía ya puede entrar/)).toBeTruthy();
  });

  it("si no se cambia ninguna fila, no es su alumno y lo dice", async () => {
    actualizacion([]);
    await render(<ContrasenaDeDibujos />);

    await ponerDibujos();

    expect(await screen.findByText("No puedes cambiar la contraseña de este alumno.")).toBeTruthy();
  });

  it("pregunta si tiene dibujos sin descargarlos", async () => {
    const maybeSingle = jest.fn().mockResolvedValue({ data: null, error: null });
    const not = jest.fn(() => ({ maybeSingle }));
    const eq = jest.fn(() => ({ not }));
    const select = jest.fn(() => ({ eq }));
    mockFrom.mockReturnValue({ select });

    expect(await tieneContrasenaDibujos("al1")).toBe(false);
    expect(select).toHaveBeenCalledWith("id");
    expect(not).toHaveBeenCalledWith("secuencia_acceso", "is", null);

    maybeSingle.mockResolvedValue({ data: null, error: { message: "sin red" } });
    expect(await tieneContrasenaDibujos("al1")).toBeNull();
  });
});
