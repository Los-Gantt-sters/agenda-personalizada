/**
 * Orquestador del flujo completo de HU-07 (`SCRUM-89` / `SCRUM-92`):
 * - Pantalla 31: Biblioteca de tareas unificada (Tutor / Familia aislados por rol).
 * - Pantalla 28: Crear o editar tarea (Datos generales + número de pasos, sin pestañas superiores ni Plan B).
 * - Pantalla 28p: Buscador general de pictogramas (ARASAAC + Mi biblioteca).
 * - Pantalla 28s (HU-10, SCRUM-95): pasos y multimedia de la tarea. «Pasos» en 28 lleva aquí;
 *   «Atrás» vuelve a 28 y «Guardar» guarda los pasos y lleva a 28ok.
 * - Pantalla 28ok: Confirmación «¡Tarea editada correctamente!» (vuelve a 31 o a 39/40 si se editó solo para un alumno).
 * - Pantalla 28b: Asignar tarea a clase y alumnos (todos marcados por defecto).
 * - Pantalla 28c: Programar horario único (08:00–15:00 Tutor vs 15:00–08:00 Familia).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { urlImagenPictograma } from "../../arasaac/urls";
import { supabaseConfigurado } from "../../lib/supabaseClient";
import { obtenerAlumnosDeFamilia } from "../../servicios/agendaAdultoService";
import { obtenerAlumnosDelAula, obtenerAulasDelTutor } from "../../servicios/aulasTutorService";
import {
  clonarTareaParaAlumno,
  eliminarTareaDeBiblioteca,
  esUuidValido,
  guardarTareaEnBiblioteca,
  listarTareasBiblioteca,
  programarAsignacionesEnSupabase,
  type ArchivoPendientePaso,
} from "../../servicios/tareasBibliotecaService";
import {
  aplicarGuardadoTarea28,
  type DestinoRetorno28ok,
} from "../../servicios/tareasPersonalesService";
import {
  AsignarClaseAlumnos28b,
  type AlumnoAsignacion28b,
  type ClaseAsignacion28b,
  type SeleccionAsignacion28b,
} from "./AsignarClaseAlumnos28b";
import { BibliotecaTareas31 } from "./BibliotecaTareas31";
import { BuscadorPictogramas28p } from "./BuscadorPictogramas28p";
import { ConfirmacionTarea28ok } from "./ConfirmacionTarea28ok";
import {
  CATALOGO_BIBLIOTECA_31,
  type PictogramaBuscador28p,
  type RolBibliotecaAdulto,
  type TareaBiblioteca31,
} from "./datosTareasPersonales";
import { EditorTarea28, type DatosGeneralesTarea28 } from "./EditorTarea28";
import { EditorPasos28s, type PropsBuscadorPictograma } from "../pasos/EditorPasos28s";
import { crearRepositorioPasosMemoria } from "../pasos/repositorioPasosMemoria";
import type { PasoTarea } from "../agenda/tipos";
import { repositorioPasosSupabase, type RepositorioPasos } from "../../servicios/pasosService";
import { ProgramarHorario28c, type DatosGuardadoHorario28c } from "./ProgramarHorario28c";

export type PantallaFlujoTareas = "31" | "28" | "28p" | "28s" | "28ok" | "28b" | "28c";

/** Clave de la tarea para los pasos de 28s (las nuevas aún no tienen id). */
const TAREA_NUEVA = "nueva";

/**
 * Pasos con los que se abre 28s la primera vez: tantos como diga «¿Cuántos pasos tiene la
 * tarea?». Si la tarea ya tenía pasos se cargan; si es nueva (o no los tiene), van vacíos para
 * escribirlos desde cero, sin pasos de ejemplo que confundan a quien la crea.
 */
export function pasosInicialesDe28(
  tarea: Pick<TareaBiblioteca31, "pasos"> | undefined,
  pasosCount: number,
): PasoTarea[] {
  const base = tarea?.pasos ?? [];
  return Array.from({ length: pasosCount }, (_, i) => {
    const p = base[i];
    return p
      ? {
          orden: i + 1,
          titulo: p.titulo.replace(/^Paso \d+:\s*/, ""),
          texto: "",
          pictograma_id: p.pictogramaId,
          pictograma_url: p.pictogramaUrl,
          pictograma_origen: "arasaac" as const,
        }
      : { orden: i + 1, titulo: "", texto: "" };
  });
}

export interface FlujoTareasPersonalesProps {
  /** Rol activo: `"tutor"` (08:00–15:00) o `"familia"` (15:00–08:00). */
  rol?: RolBibliotecaAdulto;
  /** Nombre del usuario mostrado en cabecera. */
  nombreUsuario?: string;
  /** Pantalla inicial del flujo (`"31"` por defecto, o `"28"` / `"28c"` al entrar desde 41/42b). */
  pantallaInicial?: PantallaFlujoTareas;
  /**
   * Si se entra a editar o reprogramar desde la tarea de un alumno concreto (Pantallas 41 o 42b),
   * nombre del alumno (p. ej. `"Alejandro Pérez"` o `"Lucas"`).
   */
  alumnoEditadoInicial?: string | null;
  /** UUID del alumno concreto en Supabase cuando se edita/clona desde 41/42b. */
  alumnoEditadoId?: string | null;
  /** UUID opcional de la asignación concreta a reasignar tras clonar la tarea. */
  asignacionEditadaId?: string | null;
  /** ID de la tarea inicial sobre la que operar. */
  tareaInicialId?: string;
  /** Catálogo inicial de tareas. */
  catalogoInicial?: TareaBiblioteca31[];
  /** Se invoca al volver al panel principal (33 en Tutor o 34 en Familia) desde 31. */
  alVolverPanel?: () => void;
  /**
   * Se invoca cuando termina una edición o reprogramación individual de alumno
   * y el flujo regresa a la agenda del alumno (`"39"` en Tutor o `"40"` en Familia).
   */
  alVolverAgendaAlumno?: (
    destino: "39" | "40",
    overrideAlumno: { alumno: string; tarea: TareaBiblioteca31 } | null,
  ) => void;
  /** Se invoca al guardar un horario en 28c. */
  alHorarioGuardado?: (horario: DatosGuardadoHorario28c) => void;
  /** Acción para cerrar sesión. */
  alCerrarSesion?: () => void;
  /**
   * Dónde se guardan los pasos de 28s: Supabase (`repositorioPasosSupabase`) o, por defecto,
   * en memoria (demo y pruebas).
   */
  repoPasos?: RepositorioPasos;
  /** Conecta la biblioteca, creación/borrado de tareas y programación de horarios con Supabase. */
  usarBaseDeDatos?: boolean;
  /** ID del usuario adulto (tutor o familiar) autenticado en Supabase. */
  usuarioId?: string | null;
}

/** Tarea nueva en blanco: sin título, sin pictograma y con un paso. */
const BORRADOR_VACIO: DatosGeneralesTarea28 = {
  titulo: "",
  descripcion: "",
  pictogramaId: 0,
  pictogramaNombre: "",
  pasosCount: 1,
};

/**
 * Componente integrador del flujo `31 <-> 28 <-> 28p -> 28ok` y `31 -> 28b -> 28c`
 * con aislamiento por rol activo y soporte de edición individual por alumno.
 * @param props Propiedades de configuración del flujo
 * @returns Pantalla activa del flujo de tareas personales
 */
export function FlujoTareasPersonales({
  rol = "tutor",
  nombreUsuario,
  pantallaInicial = "31",
  alumnoEditadoInicial = null,
  alumnoEditadoId = null,
  asignacionEditadaId = null,
  tareaInicialId,
  // Con Supabase, la biblioteca sale solo de la base (vacía hasta que carga); sin ella, la de ejemplo.
  catalogoInicial = supabaseConfigurado ? [] : CATALOGO_BIBLIOTECA_31,
  alVolverPanel,
  alVolverAgendaAlumno,
  alHorarioGuardado,
  alCerrarSesion,
  repoPasos,
  usarBaseDeDatos = false,
  usuarioId = null,
}: FlujoTareasPersonalesProps) {
  const [pantalla, setPantalla] = useState<PantallaFlujoTareas>(pantallaInicial);
  // «Salir» más reciente, para el buscador de pictogramas de los pasos (que no debe cambiar).
  const alCerrarSesionRef = useRef(alCerrarSesion);
  useEffect(() => {
    alCerrarSesionRef.current = alCerrarSesion;
  }, [alCerrarSesion]);
  // Buscador de pictogramas de cada paso en 28s (28p de la HU-07: ARASAAC y «Mi biblioteca»).
  // Se crea una sola vez: si fuera una función nueva en cada render, React lo montaría de nuevo
  // cada vez que el panel se repinta (p. ej. al comprobar las alertas SOS cada 5 s) y se perdería
  // lo escrito y los resultados de ARASAAC.
  const conSalir = Boolean(alCerrarSesion);
  const BuscadorPictogramaPasos = useMemo(
    () =>
      function BuscadorPictogramaPasos({ alElegir, alAtras }: PropsBuscadorPictograma) {
        return (
          <BuscadorPictogramas28p
            rol={rol}
            nombreUsuario={nombreUsuario}
            alSeleccionarPictograma={(picto) => {
              if (!picto) return alAtras();
              alElegir({
                id: picto.pictogramaId,
                url: picto.pictogramaUrl,
                origen: picto.fuente === "mio" ? "propio" : "arasaac",
              });
            }}
            alAtras={alAtras}
            alCerrarSesion={conSalir ? () => alCerrarSesionRef.current?.() : undefined}
          />
        );
      },
    [rol, nombreUsuario, conSalir],
  );
  const repoMemoria = useMemo(() => crearRepositorioPasosMemoria(), []);
  const archivosPendientesRef = useRef<Map<string, ArchivoPendientePaso>>(new Map());
  const repo = useMemo<RepositorioPasos>(() => {
    if (repoPasos) return repoPasos;
    if (!usarBaseDeDatos) return repoMemoria;
    return {
      async obtenerPasos(id) {
        if (esUuidValido(id)) return repositorioPasosSupabase.obtenerPasos(id);
        return repoMemoria.obtenerPasos(id);
      },
      async guardarPasos(_id, pasos) {
        if (pasos.some((p) => !(p.titulo ?? p.texto).trim())) {
          throw new Error("Todos los pasos necesitan un título");
        }
        return pasos.map((p, i) => {
          const titulo = (p.titulo ?? p.texto).trim();
          const texto = p.texto.trim() || titulo;
          return { ...p, orden: i + 1, titulo, texto };
        });
      },
      async subirMultimedia(id, tipo, archivo) {
        if (esUuidValido(id)) return repositorioPasosSupabase.subirMultimedia(id, tipo, archivo);
        const recurso = await repoMemoria.subirMultimedia(id, tipo, archivo);
        if (recurso.ruta) {
          archivosPendientesRef.current.set(recurso.ruta, { tipo, archivo });
        }
        return recurso;
      },
      async borrarMultimedia(rutas) {
        const rutasBd: string[] = [];
        for (const r of rutas) {
          archivosPendientesRef.current.delete(r);
          if (esUuidValido(r.split("/")[0])) rutasBd.push(r);
        }
        if (rutasBd.length > 0) {
          await repositorioPasosSupabase.borrarMultimedia(rutasBd);
        }
      },
    };
  }, [repoPasos, usarBaseDeDatos, repoMemoria]);
  // Pasos ya guardados en esta sesión, por tarea, para volver a abrir 28s con ellos.
  const [pasosPorTarea, setPasosPorTarea] = useState<Record<string, PasoTarea[]>>({});
  const [catalogo, setCatalogo] = useState<TareaBiblioteca31[]>(catalogoInicial);
  const [alumnoEditado, setAlumnoEditado] = useState<string | null>(alumnoEditadoInicial);
  const [avisoError, setAvisoError] = useState<string | null>(null);
  const [clases28b, setClases28b] = useState<ClaseAsignacion28b[] | undefined>(undefined);
  const [alumnosPorClase28b, setAlumnosPorClase28b] = useState<
    Record<string, AlumnoAsignacion28b[]> | undefined
  >(undefined);

  useEffect(() => {
    if (!usarBaseDeDatos) return;
    let vigente = true;
    void listarTareasBiblioteca(rol, usuarioId).then((res) => {
      if (!vigente) return;
      if (res.estado === "ok") {
        setAvisoError(null);
        setCatalogo(res.datos);
      } else if (res.estado === "error") {
        setAvisoError(res.mensaje);
      }
    });

    if (rol === "tutor" && usuarioId) {
      void obtenerAulasDelTutor(usuarioId).then(async (resAulas) => {
        if (!vigente || resAulas.estado !== "ok" || resAulas.datos.length === 0) return;
        const clasesCargadas: ClaseAsignacion28b[] = [];
        const mapaAlumnos: Record<string, AlumnoAsignacion28b[]> = {};

        await Promise.all(
          resAulas.datos.map(async (aula) => {
            const resAlu = await obtenerAlumnosDelAula(aula.id);
            const lista = resAlu.estado === "ok" ? resAlu.datos : [];
            mapaAlumnos[aula.id] = lista.map((al) => ({
              id: al.id,
              nombre: al.nombre,
              iniciales: al.nombre.trim().slice(0, 1).toUpperCase() || "A",
              color: al.color || "#2F5FBF",
            }));
            clasesCargadas.push({
              id: aula.id,
              nombre: aula.nombre,
              subtitulo: `${lista.length} ${lista.length === 1 ? "alumno" : "alumnos"}`,
              simbolo: aula.simbolo || "🏫",
              color: aula.color || "#2F5FBF",
            });
          }),
        );

        if (!vigente) return;
        setClases28b(clasesCargadas);
        setAlumnosPorClase28b(mapaAlumnos);
      });
    } else if (rol === "familia" && usuarioId) {
      void obtenerAlumnosDeFamilia(usuarioId).then((resAlu) => {
        if (!vigente || resAlu.estado !== "ok" || resAlu.datos.length === 0) return;
        const lista: AlumnoAsignacion28b[] = resAlu.datos.map((al) => ({
          id: al.id,
          nombre: al.nombre,
          iniciales: al.nombre.trim().slice(0, 1).toUpperCase() || "A",
          color: al.color || "#1E7A46",
        }));
        setClases28b([
          {
            id: "hogar",
            nombre: "Casa / Familia",
            subtitulo: `${lista.length} ${lista.length === 1 ? "alumno" : "alumnos"}`,
            simbolo: "🏠",
            color: "#1E7A46",
          },
        ]);
        setAlumnosPorClase28b({ hogar: lista });
      });
    }

    return () => {
      vigente = false;
    };
  }, [usarBaseDeDatos, rol, usuarioId]);

  const tareaPorDefecto = useMemo(
    () =>
      catalogo.find((t) => t.id === tareaInicialId) ??
      catalogo.find((t) => t.owner === rol) ??
      catalogo[0],
    [catalogo, tareaInicialId, rol],
  );

  const [tareaActivaId, setTareaActivaId] = useState<string | null>(tareaPorDefecto?.id ?? null);

  const [borrador28, setBorrador28] = useState<DatosGeneralesTarea28>(() =>
    supabaseConfigurado && !tareaPorDefecto
      ? BORRADOR_VACIO
      : {
          titulo: tareaPorDefecto?.titulo ?? "Lavarse las manos",
          descripcion:
            tareaPorDefecto?.descripcion ??
            "Tarea de higiene antes del recreo y del comedor con pictogramas y audio.",
          pictogramaId: tareaPorDefecto?.pictogramaId ?? 2443,
          pictogramaNombre: tareaPorDefecto?.titulo ?? "Lavarse las manos",
          pasosCount: tareaPorDefecto?.pasosCount ?? 5,
        },
  );

  const [seleccion28b, setSeleccion28b] = useState<SeleccionAsignacion28b | null>(null);
  const [ultimoOverrideAlumno, setUltimoOverrideAlumno] = useState<{
    alumno: string;
    tarea: TareaBiblioteca31;
  } | null>(null);

  const primerAlumnoRespaldoId = useMemo(() => {
    if (!alumnosPorClase28b) return null;
    for (const lista of Object.values(alumnosPorClase28b)) {
      const encontrado = lista.find((al) => esUuidValido(al.id));
      if (encontrado) return encontrado.id;
    }
    return null;
  }, [alumnosPorClase28b]);

  const abrirCrearNuevaTarea = () => {
    archivosPendientesRef.current.clear();
    // Una tarea nueva empieza sin pasos, aunque antes se haya creado otra en esta sesión.
    setPasosPorTarea((prev) => {
      const resto = { ...prev };
      delete resto[TAREA_NUEVA];
      return resto;
    });
    setAvisoError(null);
    setTareaActivaId(null);
    setAlumnoEditado(null);
    // Con Supabase, una tarea nueva empieza en blanco: nada de datos de ejemplo.
    if (supabaseConfigurado) {
      setBorrador28(BORRADOR_VACIO);
      setPantalla("28");
      return;
    }
    setBorrador28({
      titulo: rol === "familia" ? "Preparar la mochila" : "Lavarse las manos",
      descripcion: "Tarea paso a paso en Lectura Fácil con pictogramas y audio.",
      pictogramaId: rol === "familia" ? 2475 : 2443,
      pictogramaNombre: rol === "familia" ? "Preparar la mochila" : "Lavarse las manos",
      pasosCount: 4,
    });
    setPantalla("28");
  };

  const abrirEditarTareaBiblioteca = (tarea: TareaBiblioteca31) => {
    archivosPendientesRef.current.clear();
    setAvisoError(null);
    setTareaActivaId(tarea.id);
    setAlumnoEditado(null);
    setBorrador28({
      titulo: tarea.titulo,
      descripcion: tarea.descripcion,
      pictogramaId: tarea.pictogramaId,
      pictogramaUrl: tarea.pictogramaUrl,
      pictogramaNombre: tarea.titulo,
      pasosCount: tarea.pasosCount,
    });
    setPantalla("28");
  };

  const abrirAsignarTarea = (tarea: TareaBiblioteca31 | null) => {
    setAvisoError(null);
    if (tarea) {
      setTareaActivaId(tarea.id);
      setBorrador28({
        titulo: tarea.titulo,
        descripcion: tarea.descripcion,
        pictogramaId: tarea.pictogramaId,
        pictogramaUrl: tarea.pictogramaUrl,
        pictogramaNombre: tarea.titulo,
        pasosCount: tarea.pasosCount,
      });
    }
    setPantalla("28b");
  };

  const manejarSeleccionPictograma28p = (picto: PictogramaBuscador28p | null) => {
    if (picto) {
      setBorrador28((prev) => ({
        ...prev,
        pictogramaId: picto.pictogramaId,
        pictogramaUrl: picto.pictogramaUrl,
        pictogramaNombre: picto.titulo,
      }));
    }
    setPantalla("28");
  };

  // «Pasos» en 28: guarda el borrador y abre 28s.
  const manejarContinuarPasos28 = (datos: DatosGeneralesTarea28) => {
    setBorrador28(datos);
    setPantalla("28s");
  };

  // «Guardar» en 28s: guarda la tarea con el número de pasos final y va a 28ok.
  const manejarPasosGuardados28s = (pasos: PasoTarea[]) => {
    setAvisoError(null);
    const datos = { ...borrador28, pasosCount: Math.max(1, pasos.length) };
    setBorrador28(datos);

    const aplicarGuardadoLocal = () => {
      const claveLocal = tareaActivaId ?? TAREA_NUEVA;
      setPasosPorTarea((prev) => ({ ...prev, [claveLocal]: pasos }));
      const resultado = aplicarGuardadoTarea28(
        catalogo,
        rol,
        {
          titulo: datos.titulo,
          descripcion: datos.descripcion,
          pictogramaId: datos.pictogramaId,
          pictogramaUrl: datos.pictogramaUrl || urlImagenPictograma(datos.pictogramaId),
          pasosCount: datos.pasosCount,
        },
        tareaActivaId,
        alumnoEditado,
      );
      setCatalogo(resultado.catalogoActualizado);
      setUltimoOverrideAlumno(resultado.overrideAlumno);
      setPantalla("28ok");
    };

    if (!usarBaseDeDatos) {
      aplicarGuardadoLocal();
      return;
    }

    const pictogramaUrlFinal = datos.pictogramaUrl || urlImagenPictograma(datos.pictogramaId);
    const tareaAEnviar: TareaBiblioteca31 = {
      id: esUuidValido(tareaActivaId) ? tareaActivaId : "",
      owner: rol,
      mine: true,
      titulo: datos.titulo,
      descripcion: datos.descripcion,
      pictogramaId: datos.pictogramaId,
      pictogramaUrl: pictogramaUrlFinal,
      pasosCount: datos.pasosCount,
      subtitulo: `${datos.pasosCount} ${datos.pasosCount === 1 ? "paso" : "pasos"}`,
    };

    const alumnoIndividualUuid = esUuidValido(alumnoEditadoId)
      ? alumnoEditadoId.trim()
      : esUuidValido(alumnoEditado)
        ? alumnoEditado.trim()
        : null;

    if (alumnoEditado && alumnoIndividualUuid) {
      void clonarTareaParaAlumno({
        rol,
        usuarioId,
        tareaOrigenId: esUuidValido(tareaActivaId) ? tareaActivaId : null,
        alumnoId: alumnoIndividualUuid,
        asignacionId: esUuidValido(asignacionEditadaId) ? asignacionEditadaId : null,
        tarea: tareaAEnviar,
        pasos,
        archivosPendientes: archivosPendientesRef.current,
      }).then((res) => {
        if (res.estado === "ok") {
          archivosPendientesRef.current.clear();
          setAvisoError(null);
          setUltimoOverrideAlumno({ alumno: alumnoEditado, tarea: res.datos });
          setTareaActivaId(res.datos.id);
          setPasosPorTarea((prev) => ({ ...prev, [res.datos.id]: pasos }));
          setPantalla("28ok");
        } else if (res.estado === "error") {
          setAvisoError(res.mensaje);
          setPantalla("31");
        } else {
          aplicarGuardadoLocal();
        }
      });
      return;
    }

    void guardarTareaEnBiblioteca({
      rol,
      usuarioId,
      tarea: tareaAEnviar,
      pasos,
      alumnoRespaldoId: primerAlumnoRespaldoId,
      archivosPendientes: archivosPendientesRef.current,
    }).then((res) => {
      if (res.estado === "ok") {
        archivosPendientesRef.current.clear();
        setAvisoError(null);
        setCatalogo((prev) => {
          const existe = prev.some((t) => t.id === res.datos.id || t.id === tareaActivaId);
          return existe
            ? prev.map((t) => (t.id === res.datos.id || t.id === tareaActivaId ? res.datos : t))
            : [res.datos, ...prev];
        });
        setTareaActivaId(res.datos.id);
        setPasosPorTarea((prev) => ({ ...prev, [res.datos.id]: pasos }));
        setPantalla("28ok");
      } else if (res.estado === "error") {
        setAvisoError(res.mensaje);
        setPantalla("31");
      } else {
        aplicarGuardadoLocal();
      }
    });
  };

  const manejarEliminarTareaBiblioteca = (tarea: TareaBiblioteca31) => {
    setAvisoError(null);
    if (!usarBaseDeDatos) {
      setCatalogo((prev) => prev.filter((t) => t.id !== tarea.id));
      setTareaActivaId((actual) => (actual === tarea.id ? null : actual));
      return;
    }
    void eliminarTareaDeBiblioteca(tarea.id).then((res) => {
      if (res.estado === "error") {
        setAvisoError(res.mensaje);
        return;
      }
      setCatalogo((prev) => prev.filter((t) => t.id !== tarea.id));
      setTareaActivaId((actual) => (actual === tarea.id ? null : actual));
    });
  };

  const manejarAceptar28ok = (destino: DestinoRetorno28ok) => {
    if (destino === "39" || destino === "40") {
      alVolverAgendaAlumno?.(destino, ultimoOverrideAlumno);
      setAlumnoEditado(null);
    }
    setPantalla("31");
  };

  if (pantalla === "28") {
    return (
      <EditorTarea28
        rol={rol}
        nombreUsuario={nombreUsuario}
        alumnoEditado={alumnoEditado}
        tituloInicial={borrador28.titulo}
        descripcionInicial={borrador28.descripcion}
        pictogramaIdInicial={borrador28.pictogramaId}
        pictogramaUrlInicial={borrador28.pictogramaUrl}
        pictogramaNombreInicial={borrador28.pictogramaNombre}
        pasosCountInicial={borrador28.pasosCount}
        alAbrirBuscadorPictograma={(datosActuales) => {
          setBorrador28(datosActuales);
          setPantalla("28p");
        }}
        alContinuarPasos={manejarContinuarPasos28}
        alAtras={() => {
          if (alumnoEditado) {
            alVolverAgendaAlumno?.(rol === "familia" ? "40" : "39", null);
          }
          setPantalla("31");
        }}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (pantalla === "28s") {
    const clave = tareaActivaId ?? TAREA_NUEVA;
    const tarea = catalogo.find((t) => t.id === tareaActivaId);
    const pasosIniciales28s =
      pasosPorTarea[clave] ??
      (usarBaseDeDatos && esUuidValido(clave)
        ? undefined
        : pasosInicialesDe28(tarea, borrador28.pasosCount));
    return (
      <EditorPasos28s
        key={clave}
        tareaId={clave}
        repo={repo}
        pasosIniciales={pasosIniciales28s}
        numeroPasos={borrador28.pasosCount}
        nombreAdulto={nombreUsuario}
        alSalir={alCerrarSesion}
        alAtras={() => setPantalla("28")}
        onGuardado={manejarPasosGuardados28s}
        BuscadorPictograma={BuscadorPictogramaPasos}
      />
    );
  }

  if (pantalla === "28p") {
    return (
      <BuscadorPictogramas28p
        rol={rol}
        nombreUsuario={nombreUsuario}
        alSeleccionarPictograma={manejarSeleccionPictograma28p}
        alAtras={() => setPantalla("28")}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (pantalla === "28ok") {
    return (
      <ConfirmacionTarea28ok
        rol={rol}
        nombreUsuario={nombreUsuario}
        tituloTarea={borrador28.titulo}
        pasosCount={borrador28.pasosCount}
        pictogramaTareaId={borrador28.pictogramaId}
        alumnoEditado={alumnoEditado}
        alAceptar={manejarAceptar28ok}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (pantalla === "28b") {
    return (
      <AsignarClaseAlumnos28b
        rol={rol}
        nombreUsuario={nombreUsuario}
        tituloTarea={borrador28.titulo}
        pictogramaTareaId={borrador28.pictogramaId}
        // Con Supabase, solo las clases y alumnos de la base (ninguno mientras cargan).
        clases={supabaseConfigurado ? (clases28b ?? []) : clases28b}
        alumnos={supabaseConfigurado ? [] : undefined}
        alumnosPorClase={supabaseConfigurado ? (alumnosPorClase28b ?? {}) : alumnosPorClase28b}
        claseInicialId={clases28b?.[0]?.id}
        alContinuarHorario={(seleccion) => {
          setSeleccion28b(seleccion);
          setPantalla("28c");
        }}
        alAtras={() => setPantalla("31")}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  if (pantalla === "28c") {
    const destinatarios = seleccion28b
      ? `${seleccion28b.claseNombre} (${seleccion28b.alumnosSeleccionadosIds.length} alumnos)`
      : alumnoEditado
        ? `${alumnoEditado}`
        : undefined;

    return (
      <ProgramarHorario28c
        rol={rol}
        nombreUsuario={nombreUsuario}
        tituloTarea={borrador28.titulo}
        destinatariosTexto={destinatarios}
        pictogramaTareaId={borrador28.pictogramaId}
        avisoError={avisoError}
        alGuardarHorario={(horario) => {
          alHorarioGuardado?.(horario);
          if (usarBaseDeDatos) {
            if (!tareaActivaId) {
              setAvisoError("Guarda primero la tarea antes de asignarla en la base de datos.");
              return;
            }
            const alumnoObjetivo = esUuidValido(alumnoEditadoId)
              ? alumnoEditadoId.trim()
              : alumnoEditado;
            const alumnosIds =
              seleccion28b?.alumnosSeleccionadosIds ?? (alumnoObjetivo ? [alumnoObjetivo] : []);
            setAvisoError(null);
            void programarAsignacionesEnSupabase({
              rol,
              tareaId: tareaActivaId,
              alumnosIds,
              diasSemana: horario.diasSeleccionados,
              horaInicio: horario.horaInicio,
              duracionMinutos: horario.duracionMinutos,
            }).then((res) => {
              if (res.estado === "error") {
                setAvisoError(res.mensaje);
                return;
              }
              setAvisoError(null);
              if (alumnoEditado) {
                alVolverAgendaAlumno?.(rol === "familia" ? "40" : "39", ultimoOverrideAlumno);
                setAlumnoEditado(null);
              }
              setPantalla("31");
            });
            return;
          }
          if (alumnoEditado) {
            alVolverAgendaAlumno?.(rol === "familia" ? "40" : "39", ultimoOverrideAlumno);
            setAlumnoEditado(null);
          }
          setPantalla("31");
        }}
        alAtras={() => {
          setAvisoError(null);
          setPantalla(alumnoEditado ? "31" : "28b");
        }}
        alCerrarSesion={alCerrarSesion}
      />
    );
  }

  return (
    <BibliotecaTareas31
      rol={rol}
      nombreUsuario={nombreUsuario}
      tareas={catalogo}
      tareaSeleccionadaInicialId={tareaActivaId ?? undefined}
      alCrearNuevaTarea={abrirCrearNuevaTarea}
      alEditarTarea={abrirEditarTareaBiblioteca}
      alEliminarTarea={manejarEliminarTareaBiblioteca}
      avisoError={avisoError}
      alAsignar={abrirAsignarTarea}
      alAtras={alVolverPanel ?? null}
      alCerrarSesion={alCerrarSesion}
    />
  );
}
