import { supabase } from "../../lib/supabaseClient";
import {
  BUCKET_PICTOGRAMAS_PROPIOS,
  MAX_BYTES_PICTOGRAMA_51,
  eliminarPictogramaPropioEnBD51,
  subirArchivoPictogramaPropio51,
  validarArchivoPictogramaPropio51,
} from "../bibliotecaPictogramasService";

const mockUpload = jest.fn();
const mockCreateSignedUrl = jest.fn();
const mockRemove = jest.fn();
const mockInsertSingle = jest.fn();
const mockDeleteSecondEq = jest.fn();

jest.mock("../../lib/supabaseClient", () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
    },
    storage: {
      from: jest.fn(() => ({
        upload: mockUpload,
        createSignedUrl: mockCreateSignedUrl,
        remove: mockRemove,
      })),
    },
    from: jest.fn(() => ({
      insert: () => ({
        select: () => ({
          single: mockInsertSingle,
        }),
      }),
      delete: () => ({
        eq: () => ({
          eq: mockDeleteSecondEq,
        }),
      }),
    })),
  },
}));

const blobDe = (tamano: number, tipo: string): Blob =>
  ({ size: tamano, type: tipo }) as unknown as Blob;

describe("SCRUM-282 · bibliotecaPictogramasService (validación, subida y borrado)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({
      data: { user: { id: "user-tutor-1" } },
      error: null,
    });
    mockRemove.mockResolvedValue({ data: [], error: null });
  });

  it("rechaza tipos MIME no permitidos sin intentar subir al bucket", async () => {
    expect(
      validarArchivoPictogramaPropio51(blobDe(1024, "application/pdf"), "application/pdf"),
    ).toBe("Formato no permitido. Sube una imagen JPG, PNG o WebP.");

    await expect(
      subirArchivoPictogramaPropio51({
        owner: "tutor",
        archivo: blobDe(1024, "application/pdf"),
        nombreArchivo: "documento.pdf",
        tipoMime: "application/pdf",
      }),
    ).rejects.toThrow(/Formato no permitido/i);

    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("rechaza archivos mayores de 5 MB y archivos vacíos sin subirlos", async () => {
    await expect(
      subirArchivoPictogramaPropio51({
        owner: "familia",
        archivo: blobDe(MAX_BYTES_PICTOGRAMA_51 + 1, "image/png"),
        nombreArchivo: "gigante.png",
        tipoMime: "image/png",
      }),
    ).rejects.toThrow(/tamaño máximo/i);

    await expect(
      subirArchivoPictogramaPropio51({
        owner: "tutor",
        archivo: blobDe(0, "image/jpeg"),
        nombreArchivo: "vacio.jpg",
        tipoMime: "image/jpeg",
      }),
    ).rejects.toThrow(/vacío/i);

    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("sube imagen válida y limpia el archivo en Storage si falla el insert en BD", async () => {
    mockUpload.mockResolvedValueOnce({ error: null });
    mockCreateSignedUrl.mockResolvedValueOnce({
      data: { signedUrl: "https://signed.example/pic.webp" },
      error: null,
    });
    mockInsertSingle.mockResolvedValueOnce({
      data: null,
      error: { message: "RLS violated" },
    });

    await expect(
      subirArchivoPictogramaPropio51({
        owner: "tutor",
        archivo: blobDe(2048, "image/webp"),
        nombreArchivo: "Botella.webp",
        tipoMime: "image/webp",
        palabraClave: "Agua",
      }),
    ).rejects.toThrow(/RLS violated/);

    expect(supabase.storage.from).toHaveBeenCalledWith(BUCKET_PICTOGRAMAS_PROPIOS);
    expect(mockUpload).toHaveBeenCalledTimes(1);
    const rutaSubida = mockUpload.mock.calls[0][0] as string;
    expect(rutaSubida.startsWith("user-tutor-1/")).toBe(true);
    expect(mockRemove).toHaveBeenCalledWith([rutaSubida]);
  });

  it("elimina la fila en BD y el archivo en Storage con eliminarPictogramaPropioEnBD51", async () => {
    mockDeleteSecondEq.mockResolvedValueOnce({ error: null });

    await eliminarPictogramaPropioEnBD51("pic-1", "tutor", "user-tutor-1/123-botella.png");

    expect(supabase.from).toHaveBeenCalledWith("pictogramas_propios");
    expect(mockRemove).toHaveBeenCalledWith(["user-tutor-1/123-botella.png"]);
  });
});
