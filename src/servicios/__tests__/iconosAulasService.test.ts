// Imagen propia como icono de un aula (48b): subida al bucket público iconos-aulas y limpieza.
import {
  BUCKET_ICONOS_AULAS,
  borrarIconosAula,
  ERROR_IMAGEN_GRANDE,
  ERROR_IMAGEN_NO_VALIDA,
  ERROR_SUBIR_ICONO,
  MAX_BYTES_ORIGINAL_ICONO,
  reducirIconoAula,
  rutaIconoAula,
  subirIconoAula,
} from "../iconosAulasService";
import { supabase } from "../../lib/supabaseClient";

const mockUpload = jest.fn();
const mockRemove = jest.fn();
const mockGetPublicUrl = jest.fn();

jest.mock("../../lib/supabaseClient", () => ({
  supabase: {
    storage: {
      from: jest.fn(() => ({
        upload: mockUpload,
        remove: mockRemove,
        getPublicUrl: mockGetPublicUrl,
      })),
    },
  },
}));

const BASE = "https://p.supabase.co/storage/v1/object/public/iconos-aulas";
const imagen = (tipo: string) => new Blob(["x".repeat(10)], { type: tipo });

beforeEach(() => {
  jest.clearAllMocks();
  mockUpload.mockResolvedValue({ data: { path: "x" }, error: null });
  mockRemove.mockResolvedValue({ data: [], error: null });
  mockGetPublicUrl.mockImplementation((ruta: string) => ({
    data: { publicUrl: `${BASE}/${ruta}` },
  }));
});

describe("subirIconoAula", () => {
  it("sube la imagen reducida al bucket público y devuelve su dirección", async () => {
    const reducida = imagen("image/webp");
    const r = await subirIconoAula(imagen("image/jpeg"), async () => reducida);

    expect(supabase.storage.from).toHaveBeenCalledWith(BUCKET_ICONOS_AULAS);
    const [ruta, cuerpo, opciones] = mockUpload.mock.calls[0];
    expect(ruta).toMatch(/^\d+-[a-z0-9]+\.webp$/);
    expect(cuerpo).toBe(reducida);
    expect(opciones).toMatchObject({ contentType: "image/webp", upsert: false });
    expect(r).toEqual({ url: `${BASE}/${ruta}` });
  });

  it("si el navegador no sabe hacer WebP la sube como PNG", async () => {
    await subirIconoAula(imagen("image/png"), async () => imagen("image/png"));

    const [ruta, , opciones] = mockUpload.mock.calls[0];
    expect(ruta).toMatch(/\.png$/);
    expect(opciones.contentType).toBe("image/png");
  });

  it("si no se puede abrir la imagen no sube nada", async () => {
    const r = await subirIconoAula(imagen("text/plain"), async () => null);

    expect(r).toEqual({ error: ERROR_IMAGEN_NO_VALIDA });
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("rechaza las imágenes demasiado grandes sin abrirlas", async () => {
    const reducir = jest.fn();
    const grande = { size: MAX_BYTES_ORIGINAL_ICONO + 1 } as Blob;

    expect(await subirIconoAula(grande, reducir)).toEqual({ error: ERROR_IMAGEN_GRANDE });
    expect(reducir).not.toHaveBeenCalled();
  });

  it("si Storage falla o no hay red lo dice", async () => {
    mockUpload.mockResolvedValueOnce({ data: null, error: { message: "403" } });
    expect(await subirIconoAula(imagen("image/png"), async () => imagen("image/png"))).toEqual({
      error: ERROR_SUBIR_ICONO,
    });

    mockUpload.mockRejectedValueOnce(new Error("sin red"));
    expect(await subirIconoAula(imagen("image/png"), async () => imagen("image/png"))).toEqual({
      error: ERROR_SUBIR_ICONO,
    });
  });
});

describe("reducirIconoAula", () => {
  it("fuera del navegador (sin lienzo) no puede redibujar", async () => {
    expect(await reducirIconoAula(imagen("image/png"))).toBeNull();
  });
});

describe("rutaIconoAula", () => {
  it("saca la ruta de las direcciones del bucket", () => {
    expect(rutaIconoAula(`${BASE}/123-abc.webp`)).toBe("123-abc.webp");
    expect(rutaIconoAula(`${BASE}/123-abc.webp?t=1`)).toBe("123-abc.webp");
  });

  it("las demás direcciones no son del bucket", () => {
    expect(rutaIconoAula("https://static.arasaac.org/pictograms/2269/2269_500.png")).toBeNull();
    expect(rutaIconoAula(null)).toBeNull();
    expect(rutaIconoAula("")).toBeNull();
  });
});

describe("borrarIconosAula", () => {
  it("borra solo las imágenes del bucket, sin repetir", async () => {
    await borrarIconosAula([
      `${BASE}/1-a.webp`,
      "https://static.arasaac.org/pictograms/7252/7252_500.png",
      `${BASE}/1-a.webp`,
      `${BASE}/2-b.png`,
      null,
    ]);

    expect(mockRemove).toHaveBeenCalledWith(["1-a.webp", "2-b.png"]);
  });

  it("sin imágenes del bucket no llama a Storage", async () => {
    await borrarIconosAula(["https://static.arasaac.org/pictograms/1/1_500.png"]);

    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("si no hay red no falla", async () => {
    mockRemove.mockRejectedValueOnce(new Error("sin red"));

    await expect(borrarIconosAula([`${BASE}/1-a.webp`])).resolves.toBeUndefined();
  });
});
