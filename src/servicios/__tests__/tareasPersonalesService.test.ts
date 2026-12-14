/**
 * Pruebas unitarias del servicio `tareasPersonalesService` y filtrado por rol
 * (SCRUM-89 / SCRUM-92 · T-07.3).
 */

import {
  CATALOGO_BIBLIOTECA_31,
  filtrarTareasBiblioteca31,
} from "../../componentes/tareas-personales/datosTareasPersonales";
import {
  aplicarGuardadoTarea28,
  convertirHoraAMinutos,
  esDuracionValida28c,
  esHoraPermitidaParaRol28c,
  esLimiteHora28c,
  esTramoPermitidoParaRol28c,
  moverDuracion28c,
  moverHoraInicio28c,
  moverMinutosInicio28c,
  resolverDestinoConfirmacion28ok,
  validarProgramacionHorario28c,
} from "../tareasPersonalesService";

describe("Pantalla 28c · selectores «−/+» de hora de inicio y duración", () => {
  it("mueve la hora del Tutor entre las 08 y las 14 sin pasarse ni tocar los minutos", () => {
    expect(moverHoraInicio28c("tutor", "10:35", 1)).toBe("11:35");
    expect(moverHoraInicio28c("tutor", "10:35", -1)).toBe("09:35");
    expect(moverHoraInicio28c("tutor", "14:20", 1)).toBe("14:20");
    expect(moverHoraInicio28c("tutor", "08:00", -1)).toBe("08:00");
    expect(esLimiteHora28c("tutor", "08:15", -1)).toBe(true);
    expect(esLimiteHora28c("tutor", "14:55", 1)).toBe(true);
    expect(esLimiteHora28c("tutor", "11:00", 1)).toBe(false);
  });

  it("mueve la hora de Familia de 15 a 07 pasando por la medianoche", () => {
    expect(moverHoraInicio28c("familia", "23:10", 1)).toBe("00:10");
    expect(moverHoraInicio28c("familia", "00:10", -1)).toBe("23:10");
    expect(moverHoraInicio28c("familia", "07:45", 1)).toBe("07:45");
    expect(moverHoraInicio28c("familia", "15:00", -1)).toBe("15:00");
    expect(esLimiteHora28c("familia", "15:30", -1)).toBe(true);
    expect(esLimiteHora28c("familia", "07:00", 1)).toBe(true);
  });

  it("mueve los minutos de 5 en 5 dando la vuelta como un reloj", () => {
    expect(moverMinutosInicio28c("10:00", 1)).toBe("10:05");
    expect(moverMinutosInicio28c("10:55", 1)).toBe("10:00");
    expect(moverMinutosInicio28c("10:00", -1)).toBe("10:55");
    // Si llega una hora con minutos sueltos, primero se redondea al múltiplo de 5 más cercano
    expect(moverMinutosInicio28c("10:12", 1)).toBe("10:15");
  });

  it("mueve la duración de 5 en 5 entre 5 y 120 minutos", () => {
    expect(moverDuracion28c(45, 1)).toBe(50);
    expect(moverDuracion28c(45, -1)).toBe(40);
    expect(moverDuracion28c(5, -1)).toBe(5);
    expect(moverDuracion28c(120, 1)).toBe(120);
    expect(esDuracionValida28c(25)).toBe(true);
    expect(esDuracionValida28c(0)).toBe(false);
    expect(esDuracionValida28c(22)).toBe(false);
    expect(esDuracionValida28c(125)).toBe(false);
  });

  it("valida horas con minutos de 5 en 5 y duraciones fuera de 15/30/45/60", () => {
    const base = { rol: "tutor" as const, diasSemana: ["Lunes"], alumnosIds: ["ale"] };
    expect(
      validarProgramacionHorario28c({ ...base, horaInicio: "10:35", duracionMinutos: 25 }).valido,
    ).toBe(true);
    expect(
      validarProgramacionHorario28c({ ...base, horaInicio: "10:37", duracionMinutos: 25 }).valido,
    ).toBe(false);
    expect(
      validarProgramacionHorario28c({ ...base, horaInicio: "10:35", duracionMinutos: 130 }).valido,
    ).toBe(false);
  });
});

describe("SCRUM-92 · tareasPersonalesService (Aislamiento por rol y edición individual)", () => {
  it("aísla estrictamente el catálogo de Biblioteca (31) entre Tutor y Familia", () => {
    const tareasTutor = filtrarTareasBiblioteca31(CATALOGO_BIBLIOTECA_31, "tutor", "all");
    const tareasFamilia = filtrarTareasBiblioteca31(CATALOGO_BIBLIOTECA_31, "familia", "all");

    expect(tareasTutor.every((t) => t.owner === "tutor")).toBe(true);
    expect(tareasFamilia.every((t) => t.owner === "familia")).toBe(true);

    const soloMiasTutor = filtrarTareasBiblioteca31(CATALOGO_BIBLIOTECA_31, "tutor", "mine");
    expect(soloMiasTutor.every((t) => t.mine && t.owner === "tutor")).toBe(true);
  });

  it("valida las franjas horarias por rol (Tutor 08:00-15:00 vs Familia 15:00-08:00)", () => {
    expect(convertirHoraAMinutos("08:00")).toBe(480);
    expect(convertirHoraAMinutos("15:00")).toBe(900);
    expect(Number.isNaN(convertirHoraAMinutos("hora-invalida"))).toBe(true);

    // Tutor: solo 08:00 a 14:59
    expect(esHoraPermitidaParaRol28c("tutor", "08:00")).toBe(true);
    expect(esHoraPermitidaParaRol28c("tutor", "12:30")).toBe(true);
    expect(esHoraPermitidaParaRol28c("tutor", "15:00")).toBe(false);
    expect(esHoraPermitidaParaRol28c("tutor", "07:30")).toBe(false);

    // Familia: 15:00 a 07:59
    expect(esHoraPermitidaParaRol28c("familia", "15:00")).toBe(true);
    expect(esHoraPermitidaParaRol28c("familia", "19:00")).toBe(true);
    expect(esHoraPermitidaParaRol28c("familia", "07:30")).toBe(true);
    expect(esHoraPermitidaParaRol28c("familia", "09:30")).toBe(false);

    expect(
      validarProgramacionHorario28c({
        rol: "tutor",
        alumnosIds: [],
        diasSemana: ["Lunes"],
        horaInicio: "09:30",
        duracionMinutos: 30,
      }).valido,
    ).toBe(false);

    expect(
      validarProgramacionHorario28c({
        rol: "familia",
        alumnosIds: ["ale"],
        diasSemana: [],
        horaInicio: "17:30",
        duracionMinutos: 30,
      }).valido,
    ).toBe(false);

    // El intervalo completo (inicio + duración) tampoco debe cruzar a la franja contraria
    expect(esTramoPermitidoParaRol28c("tutor", "14:30", 30)).toBe(true);
    expect(esTramoPermitidoParaRol28c("tutor", "14:30", 45)).toBe(false);
    expect(esTramoPermitidoParaRol28c("familia", "07:30", 30)).toBe(true);
    expect(esTramoPermitidoParaRol28c("familia", "07:30", 45)).toBe(false);
    expect(esTramoPermitidoParaRol28c("familia", "23:30", 60)).toBe(true);
    expect(
      validarProgramacionHorario28c({
        rol: "tutor",
        alumnosIds: ["ale"],
        diasSemana: ["Lunes"],
        horaInicio: "14:30",
        duracionMinutos: 45,
      }),
    ).toEqual({
      valido: false,
      error: "El perfil Tutor solo puede programar tareas entre las 08:00 y las 15:00.",
    });
  });

  it("aplica edición individual para un alumno concreto SIN alterar el catálogo general de la Biblioteca", () => {
    const resultadoIndividual = aplicarGuardadoTarea28(
      CATALOGO_BIBLIOTECA_31,
      "tutor",
      {
        titulo: "Lavarse las manos con apoyo visual",
        descripcion: "Versión adaptada solo para Alejandro Pérez.",
        pictogramaId: 2443,
        pictogramaUrl: "https://static.arasaac.org/pictograms/2443/2443_500.png",
        pasosCount: 3,
      },
      "t1",
      "Alejandro Pérez",
    );

    // El catálogo general NO se modifica
    expect(resultadoIndividual.catalogoActualizado).toBe(CATALOGO_BIBLIOTECA_31);
    expect(resultadoIndividual.catalogoActualizado.find((t) => t.id === "t1")?.titulo).toBe(
      "Lavarse las manos",
    );

    // Se genera el override exclusivo para Alejandro Pérez
    expect(resultadoIndividual.overrideAlumno).toEqual(
      expect.objectContaining({
        alumno: "Alejandro Pérez",
        tarea: expect.objectContaining({
          titulo: "Lavarse las manos con apoyo visual",
          pasosCount: 3,
        }),
      }),
    );

    // Si alumnoEditado es null, sí actualiza la tarea en la Biblioteca del rol
    const resultadoBiblioteca = aplicarGuardadoTarea28(
      CATALOGO_BIBLIOTECA_31,
      "tutor",
      {
        titulo: "Lavarse las manos antes de comer",
        descripcion: "Actualizada en mi biblioteca.",
        pictogramaId: 2443,
        pictogramaUrl: "https://static.arasaac.org/pictograms/2443/2443_500.png",
        pasosCount: 4,
      },
      "t1",
      null,
    );

    expect(resultadoBiblioteca.overrideAlumno).toBeNull();
    expect(resultadoBiblioteca.catalogoActualizado.find((t) => t.id === "t1")?.titulo).toBe(
      "Lavarse las manos antes de comer",
    );

    expect(resolverDestinoConfirmacion28ok("tutor", null)).toBe("31");
    expect(resolverDestinoConfirmacion28ok("tutor", "Alejandro Pérez")).toBe("39");
    expect(resolverDestinoConfirmacion28ok("familia", "Alejandro Pérez")).toBe("40");
  });
});
