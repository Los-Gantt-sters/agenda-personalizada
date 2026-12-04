// SCRUM-304: firmarRutaPictogramaPropio pide una URL firmada nueva para una ayuda de Mi biblioteca
// y la guarda en memoria mientras no esté a punto de caducar.
import { firmarRutaPictogramaPropio, olvidarUrlsFirmadas } from "../bibliotecaPictogramasService";

const mockCrearUrl = jest.fn();
jest.mock("../../lib/supabaseClient", () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: mockCrearUrl }) } },
  supabaseConfigurado: true,
}));

const AHORA = Date.parse("2026-12-04T10:00:00Z");

describe("firmarRutaPictogramaPropio (SCRUM-304)", () => {
  beforeEach(() => {
    mockCrearUrl.mockReset();
    olvidarUrlsFirmadas();
  });

  it("firma la ruta por una hora y la reutiliza mientras no esté a punto de caducar", async () => {
    mockCrearUrl.mockResolvedValue({ data: { signedUrl: "https://firmada/1" }, error: null });
    await expect(firmarRutaPictogramaPropio("tutora/1.png", AHORA)).resolves.toBe(
      "https://firmada/1",
    );
    expect(mockCrearUrl).toHaveBeenCalledWith("tutora/1.png", 3600);
    // 50 minutos después sigue valiendo: no se vuelve a pedir
    await firmarRutaPictogramaPropio("tutora/1.png", AHORA + 50 * 60 * 1000);
    expect(mockCrearUrl).toHaveBeenCalledTimes(1);
    // A falta de menos de 5 minutos se pide otra
    mockCrearUrl.mockResolvedValue({ data: { signedUrl: "https://firmada/2" }, error: null });
    await expect(firmarRutaPictogramaPropio("tutora/1.png", AHORA + 56 * 60 * 1000)).resolves.toBe(
      "https://firmada/2",
    );
    expect(mockCrearUrl).toHaveBeenCalledTimes(2);
  });

  it("devuelve null si el almacén no la firma (borrada o sin permiso) o falla la red", async () => {
    mockCrearUrl.mockResolvedValue({ data: null, error: { message: "Object not found" } });
    await expect(firmarRutaPictogramaPropio("tutora/borrada.png", AHORA)).resolves.toBeNull();
    mockCrearUrl.mockRejectedValue(new Error("sin red"));
    await expect(firmarRutaPictogramaPropio("tutora/borrada.png", AHORA)).resolves.toBeNull();
  });
});
