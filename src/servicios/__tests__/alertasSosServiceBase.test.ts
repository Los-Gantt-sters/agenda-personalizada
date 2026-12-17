/**
 * Alertas SOS del tutor con la base de datos (`public.avisos_peticiones`):
 * - solo se piden los avisos de los alumnos de sus aulas, sin los avisos de ejemplo;
 * - «Marcar atendida» lo guarda en la base (con quién y cuándo) y, si no se puede, el aviso
 *   vuelve a salir sin leer.
 */

import {
  alertasSosCargadasDe,
  conectarAlertasSosSupabase,
  marcarAlertaSosAtendida,
  MAX_ALERTAS_SOS_PANEL,
  obtenerAlertasSosActivas,
  suscribirAlertasSosNuevas,
} from "../alertasSosService";
import * as servicioSonidos from "../sonidos";

const TUTOR = "b0000000-0000-0000-0000-000000000002";
const AVISO_ELENA = "a9cad639-79c3-4b9b-9d07-24d9fef9d941";

interface Lectura {
  columnas: string;
  filtros: [string, unknown][];
  orden?: unknown[];
  limite?: number;
}
interface Actualizacion {
  valores: Record<string, unknown>;
  filtro: [string, unknown];
}

const mockFrom = jest.fn();
/** Lo que haría Supabase Realtime al cambiar la tabla: volver a leer los avisos. */
let mockCambioEnLaTabla: () => void = () => {};
/** Lo que haría Supabase Realtime al conectar, cortarse y volver a conectar el canal. */
let mockEstadoDelCanal: (estado: string) => void = () => {};
jest.mock("../../lib/supabaseClient", () => ({
  supabaseConfigurado: true,
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    channel: () => {
      const canal = {
        on: (_evento: string, _filtro: unknown, alCambiar: () => void) => {
          mockCambioEnLaTabla = alCambiar;
          return canal;
        },
        subscribe: (alCambiarEstado?: (estado: string) => void) => {
          mockEstadoDelCanal = alCambiarEstado ?? (() => {});
          return canal;
        },
      };
      return canal;
    },
    removeChannel: jest.fn(),
  },
}));

jest.spyOn(servicioSonidos, "reproducirSonido").mockImplementation(() => {});

let filas: Record<string, unknown>[] = [];
let resultadoActualizar: { data: unknown; error: unknown } = { data: [], error: null };
let lecturas: Lectura[] = [];
let actualizaciones: Actualizacion[] = [];
let desconectar: () => void = () => {};

const filaElena = (atendido: boolean) => ({
  id: AVISO_ELENA,
  estudiante_id: "e0000000-0000-0000-0000-000000000003",
  necesidad: "urgencia",
  urgencia: true,
  sala_actual: null,
  atendido,
  creado_en: new Date().toISOString(),
  alumnos: {
    id: "e0000000-0000-0000-0000-000000000003",
    nombre: "Elena",
    apellidos: null,
    aulas: { nombre: "Aula Triángulo" },
  },
});

/** Deja terminar las promesas pendientes (lecturas y guardados simulados). */
const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

beforeEach(() => {
  filas = [filaElena(false)];
  resultadoActualizar = { data: [{ id: AVISO_ELENA }], error: null };
  lecturas = [];
  actualizaciones = [];
  mockFrom.mockImplementation(() => ({
    select: (columnas: string) => {
      const lectura: Lectura = { columnas, filtros: [] };
      lecturas.push(lectura);
      const consulta = {
        eq: (columna: string, valor: unknown) => {
          lectura.filtros.push([columna, valor]);
          return consulta;
        },
        order: (...args: unknown[]) => {
          lectura.orden = args;
          return consulta;
        },
        limit: (n: number) => {
          lectura.limite = n;
          return Promise.resolve({ data: filas, error: null });
        },
      };
      return consulta;
    },
    update: (valores: Record<string, unknown>) => ({
      eq: (columna: string, valor: unknown) => ({
        select: () => {
          actualizaciones.push({ valores, filtro: [columna, valor] });
          return Promise.resolve(resultadoActualizar);
        },
      }),
    }),
  }));
});

afterEach(() => {
  desconectar();
});

describe("alertasSosService con la base de datos", () => {
  it("sin conectar no enseña los avisos de ejemplo y, al conectar, solo pide los de las aulas del tutor", async () => {
    expect(obtenerAlertasSosActivas()).toEqual([]);

    desconectar = conectarAlertasSosSupabase(TUTOR);
    expect(alertasSosCargadasDe(TUTOR)).toBe(false);
    await esperar();

    expect(lecturas[0].columnas).toContain("alumnos!inner(");
    expect(lecturas[0].columnas).toContain("aulas!inner(nombre, tutor_titular_id)");
    expect(lecturas[0].filtros).toEqual([["alumnos.aulas.tutor_titular_id", TUTOR]]);
    // Solo los 20 últimos, para no cargar todo el historial de avisos
    expect(MAX_ALERTAS_SOS_PANEL).toBe(20);
    expect(lecturas[0].orden).toEqual(["creado_en", { ascending: false }]);
    expect(lecturas[0].limite).toBe(20);
    expect(alertasSosCargadasDe(TUTOR)).toBe(true);
    expect(obtenerAlertasSosActivas()).toEqual([
      expect.objectContaining({
        id: AVISO_ELENA,
        nombreAlumno: "Elena",
        salaActual: "Aula Triángulo",
        esUrgencia: true,
        atendida: false,
      }),
    ]);
  });

  it("«Marcar atendida» lo guarda con el tutor y la hora, y sigue atendida aunque una lectura anterior diga lo contrario", async () => {
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();

    marcarAlertaSosAtendida(AVISO_ELENA);
    expect(obtenerAlertasSosActivas()[0].atendida).toBe(true);
    await esperar();

    expect(actualizaciones).toEqual([
      {
        valores: expect.objectContaining({ atendido: true, atendido_por_id: TUTOR }),
        filtro: ["id", AVISO_ELENA],
      },
    ]);
    expect(typeof actualizaciones[0].valores.atendido_en).toBe("string");

    // Una lectura que empezó antes de guardar todavía la trae sin atender: no se deshace
    desconectar();
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();
    expect(obtenerAlertasSosActivas()[0].atendida).toBe(true);

    // Cuando la base ya la devuelve atendida, queda confirmada
    filas = [filaElena(true)];
    desconectar();
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();
    expect(obtenerAlertasSosActivas()[0].atendida).toBe(true);
  });

  it("si la base no deja guardarla, la alerta vuelve a salir sin leer", async () => {
    resultadoActualizar = { data: [], error: null };
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();

    marcarAlertaSosAtendida(AVISO_ELENA);
    expect(obtenerAlertasSosActivas()[0].atendida).toBe(true);
    await esperar();

    expect(obtenerAlertasSosActivas()[0].atendida).toBe(false);
  });

  it("avisa de las alertas que llegan después de conectarse, no de las que ya había", async () => {
    const nuevas: string[][] = [];
    const dejarDeEscuchar = suscribirAlertasSosNuevas((lista) =>
      nuevas.push(lista.map((a) => a.nombreAlumno)),
    );
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();
    expect(nuevas).toEqual([]);

    filas = [
      {
        ...filaElena(false),
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1",
        necesidad: "agua",
        urgencia: false,
        alumnos: {
          id: "e1",
          nombre: "Mario",
          apellidos: null,
          aulas: { nombre: "Aula Triángulo" },
        },
      },
      filaElena(false),
    ];
    mockCambioEnLaTabla();
    await esperar();
    expect(nuevas).toEqual([["Mario"]]);

    // Volver a leer lo mismo no avisa otra vez
    mockCambioEnLaTabla();
    await esperar();
    expect(nuevas).toEqual([["Mario"]]);
    dejarDeEscuchar();
  });

  it("al volver la conexión del canal recupera los avisos que llegaron mientras no la había", async () => {
    const nuevas: string[][] = [];
    const dejarDeEscuchar = suscribirAlertasSosNuevas((lista) =>
      nuevas.push(lista.map((a) => a.nombreAlumno)),
    );
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();
    // Primera conexión: no repite la lectura inicial
    mockEstadoDelCanal("SUBSCRIBED");
    await esperar();
    expect(lecturas).toHaveLength(1);

    // Se corta la conexión y, sin Realtime, llega un aviso
    mockEstadoDelCanal("CLOSED");
    filas = [
      {
        ...filaElena(false),
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2",
        necesidad: "bano",
        urgencia: false,
        alumnos: {
          id: "e2",
          nombre: "Lucía",
          apellidos: null,
          aulas: { nombre: "Aula Triángulo" },
        },
      },
      filaElena(false),
    ];
    await esperar();
    expect(nuevas).toEqual([]);

    // Vuelve la conexión: lo recupera sin esperar a la lectura de respaldo
    mockEstadoDelCanal("SUBSCRIBED");
    await esperar();
    expect(lecturas).toHaveLength(2);
    expect(nuevas).toEqual([["Lucía"]]);
    expect(obtenerAlertasSosActivas().map((a) => a.nombreAlumno)).toContain("Lucía");
    dejarDeEscuchar();
  });

  it("los cambios de estado del canal que no son una conexión no leen nada", async () => {
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();
    mockEstadoDelCanal("SUBSCRIBED");
    mockEstadoDelCanal("CHANNEL_ERROR");
    mockEstadoDelCanal("TIMED_OUT");
    await esperar();
    expect(lecturas).toHaveLength(1);
  });

  it("al desconectarse no deja los avisos de este tutor para el siguiente", async () => {
    desconectar = conectarAlertasSosSupabase(TUTOR);
    await esperar();
    expect(obtenerAlertasSosActivas()).toHaveLength(1);

    desconectar();
    desconectar = () => {};
    expect(obtenerAlertasSosActivas()).toEqual([]);
    expect(alertasSosCargadasDe(TUTOR)).toBe(false);
  });
});
