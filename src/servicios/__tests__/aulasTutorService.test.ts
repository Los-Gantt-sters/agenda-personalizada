// SCRUM-305: aulas del tutor (35) y alumnos del aula (36 y 37) desde la base de datos.
import {
  cambiarAvatarAlumno,
  ERROR_GUARDAR_AVATAR,
  obtenerAlumnosDelAula,
  obtenerAulasDelTutor,
  usaBaseDatosTutor,
} from "../aulasTutorService";
import { supabase } from "../../lib/supabaseClient";

type Respuesta = { data: unknown; error: unknown };

const mockConfigurado = { valor: true };
const mockRespuesta: { valor: Respuesta | Error } = { valor: { data: [], error: null } };
const mockLlamadas: [string, unknown[]][] = [];

/** Consulta encadenable (select, eq, order, update) que al esperarla devuelve `mockRespuesta`. */
function mockConsulta() {
  const consulta: Record<string, unknown> = {};
  for (const metodo of ["select", "eq", "order", "update"]) {
    consulta[metodo] = (...args: unknown[]) => {
      mockLlamadas.push([metodo, args]);
      return consulta;
    };
  }
  consulta.then = (ok: (r: Respuesta) => unknown, ko: (e: unknown) => unknown) =>
    (mockRespuesta.valor instanceof Error
      ? Promise.reject(mockRespuesta.valor)
      : Promise.resolve(mockRespuesta.valor)
    ).then(ok, ko);
  return consulta;
}

jest.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: jest.fn((tabla: string) => {
      mockLlamadas.push(["from", [tabla]]);
      return mockConsulta();
    }),
  },
  get supabaseConfigurado() {
    return mockConfigurado.valor;
  },
}));

beforeEach(() => {
  mockConfigurado.valor = true;
  mockRespuesta.valor = { data: [], error: null };
  mockLlamadas.length = 0;
  (supabase.from as jest.Mock).mockClear();
});

describe("obtenerAulasDelTutor (pantalla 35)", () => {
  it("pide solo las aulas de las que es titular el tutor, en el orden de la 48b", async () => {
    await obtenerAulasDelTutor("tutor-1");

    expect(mockLlamadas).toContainEqual(["from", ["aulas"]]);
    expect(mockLlamadas).toContainEqual(["eq", ["tutor_titular_id", "tutor-1"]]);
    expect(mockLlamadas).toContainEqual(["order", ["orden", { ascending: true }]]);
  });

  it("convierte las filas: forma, imagen y número de alumnos activos", async () => {
    mockRespuesta.valor = {
      data: [
        {
          id: "a1",
          nombre: "Aula Círculo",
          icono_forma: "circulo",
          icono_url: null,
          color_distintivo: "#2F5FBF",
          alumnos: [
            { id: "x1", activo: true },
            { id: "x2", activo: true },
            { id: "x3", activo: false },
          ],
        },
        {
          id: "a2",
          nombre: null,
          icono_forma: null,
          icono_url: "https://picto/sol.png",
          color_distintivo: null,
          alumnos: null,
        },
      ],
      error: null,
    };

    await expect(obtenerAulasDelTutor("tutor-1")).resolves.toEqual({
      estado: "ok",
      datos: [
        {
          id: "a1",
          nombre: "Aula Círculo",
          simbolo: "🔵",
          color: "#2F5FBF",
          totalAlumnos: 2,
          forma: "cir",
          iconoUrl: null,
        },
        {
          id: "a2",
          nombre: "",
          simbolo: "🔺",
          color: "#7A1F4D",
          totalAlumnos: 0,
          forma: "tri",
          iconoUrl: "https://picto/sol.png",
        },
      ],
    });
  });

  it("si la base de datos da error o no hay red, lo dice (la pantalla avisa)", async () => {
    mockRespuesta.valor = { data: null, error: { message: "sin permiso" } };
    await expect(obtenerAulasDelTutor("tutor-1")).resolves.toEqual({ estado: "error" });

    mockRespuesta.valor = new Error("sin red");
    await expect(obtenerAulasDelTutor("tutor-1")).resolves.toEqual({ estado: "error" });
  });

  it("sin Supabase configurado no llama a la base de datos", async () => {
    mockConfigurado.valor = false;
    expect(usaBaseDatosTutor()).toBe(false);
    await expect(obtenerAulasDelTutor("tutor-1")).resolves.toEqual({ estado: "sin-supabase" });
    expect(supabase.from).not.toHaveBeenCalled();
  });
});

describe("obtenerAlumnosDelAula (pantallas 36 y 37)", () => {
  it("pide los alumnos activos del aula por orden alfabético y los convierte", async () => {
    mockRespuesta.valor = {
      data: [
        {
          id: "al1",
          nombre: "Lucía",
          apellidos: "Martín",
          icono_personal: "🦊",
          color_identificativo: "#B42318",
          aula_id: "a1",
        },
        {
          id: "al2",
          nombre: "Mateo",
          apellidos: null,
          icono_personal: null,
          color_identificativo: null,
          aula_id: "a1",
        },
      ],
      error: null,
    };

    await expect(obtenerAlumnosDelAula("a1")).resolves.toEqual({
      estado: "ok",
      datos: [
        {
          id: "al1",
          nombre: "Lucía",
          nombreCompleto: "Lucía Martín",
          claseId: "a1",
          icono: "🦊",
          color: "#B42318",
        },
        {
          id: "al2",
          nombre: "Mateo",
          nombreCompleto: "Mateo",
          claseId: "a1",
          icono: "⭐",
          color: "#2f62b8",
        },
      ],
    });
    expect(mockLlamadas).toContainEqual(["from", ["alumnos"]]);
    expect(mockLlamadas).toContainEqual(["eq", ["aula_id", "a1"]]);
    expect(mockLlamadas).toContainEqual(["eq", ["activo", true]]);
  });

  it("si falla la lectura devuelve error, y sin Supabase no la intenta", async () => {
    mockRespuesta.valor = { data: null, error: { message: "fallo" } };
    await expect(obtenerAlumnosDelAula("a1")).resolves.toEqual({ estado: "error" });

    mockConfigurado.valor = false;
    await expect(obtenerAlumnosDelAula("a1")).resolves.toEqual({ estado: "sin-supabase" });
  });
});

describe("cambiarAvatarAlumno (ficha 37, lápiz junto al nombre)", () => {
  it("guarda el emoji en icono_personal de ese alumno", async () => {
    mockRespuesta.valor = { data: [{ id: "alu-1" }], error: null };

    expect(await cambiarAvatarAlumno("alu-1", "🐼")).toBeNull();

    expect(mockLlamadas).toContainEqual(["from", ["alumnos"]]);
    expect(mockLlamadas).toContainEqual(["update", [{ icono_personal: "🐼" }]]);
    expect(mockLlamadas).toContainEqual(["eq", ["id", "alu-1"]]);
  });

  it("si la base no cambia ninguna fila (sin permiso) avisa del fallo", async () => {
    mockRespuesta.valor = { data: [], error: null };

    expect(await cambiarAvatarAlumno("alu-1", "🐼")).toBe(ERROR_GUARDAR_AVATAR);
  });

  it("si la base da error o no hay red avisa del fallo", async () => {
    mockRespuesta.valor = { data: null, error: { message: "permiso" } };
    expect(await cambiarAvatarAlumno("alu-1", "🐼")).toBe(ERROR_GUARDAR_AVATAR);

    mockRespuesta.valor = new Error("sin red");
    expect(await cambiarAvatarAlumno("alu-1", "🐼")).toBe(ERROR_GUARDAR_AVATAR);
  });

  it("sin Supabase no llama a la base", async () => {
    mockConfigurado.valor = false;

    expect(await cambiarAvatarAlumno("alu-1", "🐼")).toBeNull();
    expect(supabase.from).not.toHaveBeenCalled();
  });
});
