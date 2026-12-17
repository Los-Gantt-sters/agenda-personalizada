// Avatar del alumno desde la ficha 37: emoji del catálogo o foto de la galería (bucket público).
import {
  BUCKET_AVATARES_ALUMNOS,
  cambiarAvatarAlumno,
  ERROR_FOTO_GRANDE,
  ERROR_FOTO_NO_VALIDA,
  ERROR_GUARDAR_AVATAR,
} from "../avatarAlumnoService";
import { MAX_BYTES_IMAGEN_ORIGINAL } from "../imagenesPublicas";
import { supabase } from "../../lib/supabaseClient";

type Respuesta = { data: unknown; error: unknown };

const mockConfigurado = { valor: true };
const mockFila: { valor: Respuesta | Error } = { valor: { data: [{ id: "alu-1" }], error: null } };
const mockLlamadas: [string, unknown[]][] = [];
const mockUpload = jest.fn();
const mockRemove = jest.fn();

function mockConsulta() {
  const consulta: Record<string, unknown> = {};
  for (const metodo of ["update", "eq", "select"]) {
    consulta[metodo] = (...args: unknown[]) => {
      mockLlamadas.push([metodo, args]);
      return consulta;
    };
  }
  consulta.then = (ok: (r: Respuesta) => unknown, ko: (e: unknown) => unknown) =>
    (mockFila.valor instanceof Error
      ? Promise.reject(mockFila.valor)
      : Promise.resolve(mockFila.valor)
    ).then(ok, ko);
  return consulta;
}

jest.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: jest.fn(() => mockConsulta()),
    storage: {
      from: jest.fn(() => ({
        upload: mockUpload,
        remove: mockRemove,
        getPublicUrl: (ruta: string) => ({
          data: {
            publicUrl: `https://p.supabase.co/storage/v1/object/public/avatares-alumnos/${ruta}`,
          },
        }),
      })),
    },
  },
  get supabaseConfigurado() {
    return mockConfigurado.valor;
  },
}));

const BASE = "https://p.supabase.co/storage/v1/object/public/avatares-alumnos";
const imagen = (tipo = "image/webp") => new Blob(["x".repeat(10)], { type: tipo });
const reducirA = (b: Blob | null) => async () => b;

beforeEach(() => {
  jest.clearAllMocks();
  mockConfigurado.valor = true;
  mockFila.valor = { data: [{ id: "alu-1" }], error: null };
  mockLlamadas.length = 0;
  mockUpload.mockResolvedValue({ data: { path: "x" }, error: null });
  mockRemove.mockResolvedValue({ data: [], error: null });
});

describe("cambiarAvatarAlumno · emoji", () => {
  it("guarda el emoji en icono_personal y quita la foto", async () => {
    expect(await cambiarAvatarAlumno("alu-1", { icono: "🐼" })).toEqual({ fotoUrl: null });

    expect(supabase.from).toHaveBeenCalledWith("alumnos");
    expect(mockLlamadas).toContainEqual(["update", [{ icono_personal: "🐼", avatar_url: null }]]);
    expect(mockLlamadas).toContainEqual(["eq", ["id", "alu-1"]]);
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("si tenía una foto del bucket la borra", async () => {
    await cambiarAvatarAlumno("alu-1", { icono: "🐼" }, `${BASE}/alu-1/1-vieja.webp`);

    expect(supabase.storage.from).toHaveBeenCalledWith(BUCKET_AVATARES_ALUMNOS);
    expect(mockRemove).toHaveBeenCalledWith(["alu-1/1-vieja.webp"]);
  });

  it("si la base no cambia ninguna fila (sin permiso), da error y no borra nada", async () => {
    mockFila.valor = { data: [], error: null };

    expect(await cambiarAvatarAlumno("alu-1", { icono: "🐼" }, `${BASE}/alu-1/1.webp`)).toEqual({
      error: ERROR_GUARDAR_AVATAR,
    });
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("si la base da error o no hay red, da error", async () => {
    mockFila.valor = { data: null, error: { message: "permiso" } };
    expect(await cambiarAvatarAlumno("alu-1", { icono: "🐼" })).toEqual({
      error: ERROR_GUARDAR_AVATAR,
    });

    mockFila.valor = new Error("sin red");
    expect(await cambiarAvatarAlumno("alu-1", { icono: "🐼" })).toEqual({
      error: ERROR_GUARDAR_AVATAR,
    });
  });

  it("sin Supabase no llama a la base", async () => {
    mockConfigurado.valor = false;

    expect(await cambiarAvatarAlumno("alu-1", { icono: "🐼" })).toEqual({ fotoUrl: null });
    expect(supabase.from).not.toHaveBeenCalled();
  });
});

describe("cambiarAvatarAlumno · foto de la galería", () => {
  it("sube la foto reducida a la carpeta del alumno y guarda su dirección en avatar_url", async () => {
    const reducida = imagen("image/webp");
    const r = await cambiarAvatarAlumno(
      "alu-1",
      { foto: imagen("image/jpeg") },
      null,
      reducirA(reducida),
    );

    const [ruta, cuerpo, opciones] = mockUpload.mock.calls[0];
    expect(ruta).toMatch(/^alu-1\/\d+-[a-z0-9]+\.webp$/);
    expect(cuerpo).toBe(reducida);
    expect(opciones).toMatchObject({ contentType: "image/webp", upsert: false });
    expect(mockLlamadas).toContainEqual(["update", [{ avatar_url: `${BASE}/${ruta}` }]]);
    expect(r).toEqual({ fotoUrl: `${BASE}/${ruta}` });
  });

  it("después borra la foto anterior", async () => {
    await cambiarAvatarAlumno(
      "alu-1",
      { foto: imagen() },
      `${BASE}/alu-1/1-vieja.webp`,
      reducirA(imagen()),
    );

    expect(mockRemove).toHaveBeenCalledWith(["alu-1/1-vieja.webp"]);
  });

  it("si no se puede abrir la imagen no sube nada", async () => {
    expect(
      await cambiarAvatarAlumno("alu-1", { foto: imagen("text/plain") }, null, reducirA(null)),
    ).toEqual({ error: ERROR_FOTO_NO_VALIDA });
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("rechaza las imágenes demasiado grandes sin abrirlas", async () => {
    const reducir = jest.fn();
    const grande = { size: MAX_BYTES_IMAGEN_ORIGINAL + 1 } as Blob;

    expect(await cambiarAvatarAlumno("alu-1", { foto: grande }, null, reducir)).toEqual({
      error: ERROR_FOTO_GRANDE,
    });
    expect(reducir).not.toHaveBeenCalled();
  });

  it("si Storage no deja subir (no es su tutor), da error y no toca la ficha", async () => {
    mockUpload.mockResolvedValue({ data: null, error: { message: "403" } });

    expect(
      await cambiarAvatarAlumno("alu-1", { foto: imagen() }, null, reducirA(imagen())),
    ).toEqual({ error: ERROR_GUARDAR_AVATAR });
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("si la ficha no se puede guardar, borra la foto recién subida y no la anterior", async () => {
    mockFila.valor = { data: [], error: null };

    const r = await cambiarAvatarAlumno(
      "alu-1",
      { foto: imagen() },
      `${BASE}/alu-1/1-vieja.webp`,
      reducirA(imagen()),
    );

    expect(r).toEqual({ error: ERROR_GUARDAR_AVATAR });
    const [ruta] = mockUpload.mock.calls[0];
    expect(mockRemove).toHaveBeenCalledTimes(1);
    expect(mockRemove).toHaveBeenCalledWith([ruta]);
  });
});
