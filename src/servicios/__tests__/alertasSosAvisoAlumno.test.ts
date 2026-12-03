/**
 * Aviso SOS enviado desde la tablet del alumno con la base de datos: se guarda en
 * `public.avisos_peticiones` para que le llegue a su tutor, pero la alarma NO suena en la
 * tablet del alumno (antes pitaba cada 4 s para siempre, porque allí nadie lo marca atendido).
 */

import {
  detenerAlarmaAcusticaSos,
  enviarAvisoAyudaSupabase,
  estaAlarmaAcusticaSosActiva,
  obtenerAlertasSosActivas,
} from "../alertasSosService";
import * as servicioSonidos from "../sonidos";

const ALUMNO = "e0000000-0000-0000-0000-000000000003";

const mockInsert = jest.fn();
jest.mock("../../lib/supabaseClient", () => ({
  supabaseConfigurado: true,
  supabase: {
    from: () => ({ insert: (...args: unknown[]) => mockInsert(...args) }),
  },
}));

const reproducirSonido = jest
  .spyOn(servicioSonidos, "reproducirSonido")
  .mockImplementation(() => {});

beforeEach(() => {
  mockInsert.mockReset();
  mockInsert.mockResolvedValue({ error: null });
  reproducirSonido.mockClear();
});

afterEach(() => {
  detenerAlarmaAcusticaSos();
});

describe("aviso SOS enviado por el alumno con la base de datos", () => {
  it("se guarda en la base y no hace sonar la alarma en la tablet del alumno", async () => {
    const enviado = await enviarAvisoAyudaSupabase({
      alumnoId: ALUMNO,
      nombreAlumno: "Elena",
      claveNecesidad: "urgencia",
      salaActual: "Aula Triángulo",
    });

    expect(enviado).toBe(true);
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ estudiante_id: ALUMNO, necesidad: "urgencia", urgencia: true }),
    );
    expect(estaAlarmaAcusticaSosActiva()).toBe(false);
    expect(reproducirSonido).not.toHaveBeenCalled();
    expect(obtenerAlertasSosActivas()).toEqual([]);
  });

  it("sin un alumno real (modo demostración) sigue avisando en el mismo dispositivo", async () => {
    const enviado = await enviarAvisoAyudaSupabase({
      alumnoId: "alu",
      nombreAlumno: "Alumno",
      claveNecesidad: "agua",
    });

    expect(enviado).toBe(false);
    expect(mockInsert).not.toHaveBeenCalled();
    expect(obtenerAlertasSosActivas()).toHaveLength(1);
    expect(estaAlarmaAcusticaSosActiva()).toBe(true);
  });
});
