import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabaseClient";
import { PREFERENCIAS_POR_DEFECTO } from "../../preferencias/opciones";
import {
  cargarPreferenciasPersistidas,
  clavePreferenciasLocales,
  guardarPreferenciasPersistidas,
  preferenciasDesdeFilaBd,
} from "../preferenciasAlumnoService";

type Respuesta = { data: unknown; error: unknown };

const mockConfigurado = { valor: true };
const mockRespuestaSelect: { valor: Respuesta } = { valor: { data: null, error: null } };
const mockRespuestaRpc: { valor: Respuesta } = { valor: { data: true, error: null } };
const mockRespuestaUpsert: { valor: Respuesta } = { valor: { data: null, error: null } };
const mockLlamadas: [string, unknown[]][] = [];

function mockConsulta() {
  const consulta: Record<string, unknown> = {};
  for (const metodo of ["select", "eq"]) {
    consulta[metodo] = (...args: unknown[]) => {
      mockLlamadas.push([metodo, args]);
      return consulta;
    };
  }
  consulta.maybeSingle = () => {
    mockLlamadas.push(["maybeSingle", []]);
    return Promise.resolve(mockRespuestaSelect.valor);
  };
  consulta.upsert = (...args: unknown[]) => {
    mockLlamadas.push(["upsert", args]);
    return Promise.resolve(mockRespuestaUpsert.valor);
  };
  return consulta;
}

jest.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: jest.fn((tabla: string) => {
      mockLlamadas.push(["from", [tabla]]);
      return mockConsulta();
    }),
    rpc: jest.fn((fn: string, params: unknown) => {
      mockLlamadas.push(["rpc", [fn, params]]);
      return Promise.resolve(mockRespuestaRpc.valor);
    }),
  },
  get supabaseConfigurado() {
    return mockConfigurado.valor;
  },
}));

const UUID_ALUMNO = "44444444-4444-4444-8444-444444444444";

beforeEach(async () => {
  await AsyncStorage.clear();
  mockConfigurado.valor = true;
  mockRespuestaSelect.valor = { data: null, error: null };
  mockRespuestaRpc.valor = { data: true, error: null };
  mockRespuestaUpsert.valor = { data: null, error: null };
  mockLlamadas.length = 0;
  (supabase.from as jest.Mock).mockClear();
  (supabase.rpc as jest.Mock).mockClear();
});

describe("preferenciasAlumnoService", () => {
  it("convierte columnas SQL y configuracion_apariencia JSONB en PreferenciasApariencia", () => {
    const prefs = preferenciasDesdeFilaBd({
      tema_color: "oscuro",
      tamano_letra: "gigante",
      tamano_botones: "normal",
      forma_botones: "circular",
      vista_agenda: "semanal",
      reloj_visual_activo: false,
      avisos: "ninguno",
      configuracion_apariencia: {
        fuente: "andika",
        caja: "mayusculas",
        tareasVisibles: "cinco",
      },
    });

    expect(prefs.tema).toBe("oscuro");
    expect(prefs.tamanoLetra).toBe("extra");
    expect(prefs.tamanoBoton).toBe("M");
    expect(prefs.forma).toBe("pill");
    expect(prefs.vistaAgenda).toBe("semanal");
    expect(prefs.reloj).toBe("no");
    expect(prefs.avisoPrevio).toBe("no");
    expect(prefs.fuente).toBe("andika");
    expect(prefs.caja).toBe("mayusculas");
    expect(prefs.tareasVisibles).toBe("cinco");
  });

  it("guarda en AsyncStorage y llama a guardar_preferencias_alumno cuando hay UUID real", async () => {
    const modificadas = {
      ...PREFERENCIAS_POR_DEFECTO,
      tema: "oscuro" as const,
      fuente: "andika" as const,
      vistaAgenda: "semanal" as const,
    };

    const res = await guardarPreferenciasPersistidas(modificadas, UUID_ALUMNO);
    expect(res).toEqual({ local: true, remoto: true });

    expect(mockLlamadas).toContainEqual([
      "rpc",
      ["guardar_preferencias_alumno", { p_alumno: UUID_ALUMNO, p_datos: modificadas }],
    ]);

    const enLocal = await AsyncStorage.getItem(clavePreferenciasLocales(UUID_ALUMNO));
    expect(enLocal).toBeTruthy();
    expect(JSON.parse(enLocal as string).tema).toBe("oscuro");
  });

  it("recurre al upsert directo si el RPC falla y carga desde AsyncStorage si no hay Supabase", async () => {
    mockRespuestaRpc.valor = { data: null, error: { message: "rpc missing" } };
    const modificadas = { ...PREFERENCIAS_POR_DEFECTO, caja: "mayusculas" as const };

    const resGuardado = await guardarPreferenciasPersistidas(modificadas, UUID_ALUMNO);
    expect(resGuardado).toEqual({ local: true, remoto: true });
    expect(mockLlamadas.some(([fn]) => fn === "upsert")).toBe(true);

    mockConfigurado.valor = false;
    const cargadas = await cargarPreferenciasPersistidas(UUID_ALUMNO);
    expect(cargadas?.caja).toBe("mayusculas");
  });
});
