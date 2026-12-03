// Estado reactivo de la agenda del día (T-06.2, HU-06).
// RF4.1: carga la secuencia del día. RF4.3: al confirmar el fin, la tarea pasa a «Hecho» al momento
// (actualización optimista) y se guarda; si falla, se vuelve a lo que diga el servidor.
// RF4.7: con la suscripción del repositorio (Supabase Realtime) recarga sola cuando el tutor cambia algo.
// T-08.1 (HU-08): RF6.1 «Empezar» pone la tarea en curso al momento y guarda la hora de inicio.
// Mejora de la profesora (noviembre de 2026): «Atrás» deshace «Empezar» y «Terminar». Los cambios
// de una misma tarea se envían en fila, uno detrás de otro, para que «Terminar» y su «Atrás» no se
// adelanten el uno al otro en el servidor.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import type { EntradaAgenda, RepositorioAgenda } from "./tipos";
import {
  confirmarFin as aplicarFin,
  deshacerEmpezar as aplicarDeshacerEmpezar,
  deshacerFin as aplicarDeshacerFin,
  dividirEnBloques,
  empezarTarea,
  retomarTarea,
  type OpcionesBloques,
} from "./logica";
import type { Emocion } from "../ejecucion-tarea/emociones";

export function hoyISO(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
}

export function useAgendaDia(
  repo: RepositorioAgenda,
  estudianteId: string,
  fecha: string = hoyISO(),
  opciones?: OpcionesBloques,
) {
  const [entradas, setEntradas] = useState<EntradaAgenda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);

  // Copia de las entradas para leerlas dentro de callbacks sin volver a crearlos.
  const entradasRef = useRef(entradas);
  useEffect(() => {
    entradasRef.current = entradas;
  }, [entradas]);
  // Entradas que se están guardando, con el cambio que se espera: el servidor aún no lo tiene y
  // una recarga no debe "devolverlas" a como estaban (p. ej. de «Hecho» otra vez a «Ahora»).
  const guardando = useRef(new Map<string, Partial<EntradaAgenda>>());
  // Último envío pendiente de cada tarea: el siguiente cambio de esa tarea espera a que acabe.
  const colas = useRef(new Map<string, Promise<void>>());
  // Número de cada carga, la última que se ha mostrado y la primera que vale (las de antes eran de
  // otro alumno o de otro día).
  const peticion = useRef(0);
  const mostrada = useRef(0);
  const primeraValida = useRef(1);

  const recargar = useCallback(async () => {
    const n = ++peticion.current;
    try {
      const datos = await repo.obtenerSecuenciaDia(estudianteId, fecha);
      // Al abrir se carga dos veces (al montar y al conectarse Realtime): la primera respuesta se
      // enseña en cuanto llega, sin esperar a la segunda. Solo se descarta una respuesta más vieja
      // que la que ya se ve.
      if (n < primeraValida.current || n <= mostrada.current) return;
      mostrada.current = n;
      setEntradas(
        datos.map((e) => {
          const cambio = guardando.current.get(e.id);
          return cambio && e.estado !== "cancelada" && e.estado !== "bloqueada"
            ? { ...e, ...cambio }
            : e;
        }),
      );
      setError(null);
    } catch (e: any) {
      if (n === peticion.current) setError(e?.message ?? "No se ha podido cargar la agenda");
    } finally {
      // También deja de cargar con la primera respuesta, aunque haya otra pedida detrás.
      if (n === peticion.current || n === mostrada.current) setCargando(false);
    }
  }, [repo, estudianteId, fecha]);

  // Varias notificaciones seguidas (p. ej. el tutor reordena 5 tareas) = una recarga.
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recargarPronto = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(recargar, 120);
  }, [recargar]);

  useEffect(() => {
    // Lo que se pidió antes de este alumno y este día ya no vale
    primeraValida.current = peticion.current + 1;
    recargar();
    const baja = repo.suscribir(estudianteId, fecha, recargarPronto, () => {
      const ids = new Set<string>();
      for (const e of entradasRef.current) {
        ids.add(e.id);
        ids.add(`tarea:${e.tarea_id}`);
      }
      return ids;
    });
    // Al volver a la app (tableta que se apagó, pestaña en segundo plano).
    const sub = AppState.addEventListener("change", (s) => s === "active" && recargarPronto());
    return () => {
      baja();
      sub.remove();
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [repo, estudianteId, fecha, recargar, recargarPronto]);

  /** Aplica un cambio al momento, lo guarda y, si falla, vuelve a lo que diga el servidor. */
  const guardar = useCallback(
    async (
      idEntrada: string,
      aplicar: (entradas: readonly EntradaAgenda[]) => EntradaAgenda[],
      enviar: (cambio: EntradaAgenda) => Promise<void>,
    ) => {
      const antes = entradasRef.current;
      const despues = aplicar(antes);
      if (despues.every((e, i) => e.estado === antes[i]?.estado)) return false; // no era la de «Ahora»
      const cambiada = despues.find((e) => e.id === idEntrada)!;
      const esperado: Partial<EntradaAgenda> = {
        estado: cambiada.estado,
        inicio_real: cambiada.inicio_real,
        fin_real: cambiada.fin_real,
      };
      guardando.current.set(idEntrada, esperado);
      entradasRef.current = despues;
      setEntradas(despues);
      setErrorGuardado(null);
      // En fila detrás del envío anterior de esta tarea (aunque ese fallara).
      const anterior = colas.current.get(idEntrada) ?? Promise.resolve();
      const envio = anterior.catch(() => {}).then(() => enviar(cambiada));
      colas.current.set(idEntrada, envio);
      try {
        await envio;
      } catch (e: any) {
        // La recarga de abajo devuelve la tarea a como estaba para que se pueda repetir.
        setErrorGuardado(e?.message ?? "No se ha podido guardar");
      } finally {
        // Si mientras tanto llegó otro cambio de esta tarea, su protección y su fila siguen.
        if (guardando.current.get(idEntrada) === esperado) guardando.current.delete(idEntrada);
        if (colas.current.get(idEntrada) === envio) colas.current.delete(idEntrada);
        // Una carga pedida antes de terminar de guardar puede traer la tarea como estaba: no se
        // enseña y manda la recarga de ahora.
        primeraValida.current = peticion.current + 1;
        recargarPronto();
      }
      return true;
    },
    [recargarPronto],
  );

  /** RF6.1: «Empezar». Devuelve false si la tarea no era la de «Ahora» o ya estaba empezada. */
  const empezar = useCallback(
    (idEntrada: string) =>
      guardar(
        idEntrada,
        (antes) => empezarTarea(antes, idEntrada),
        (e) => repo.marcarEnCurso(idEntrada, e.inicio_real!),
      ),
    [guardar, repo],
  );

  /** T-08.6: «Retomar tarea». Devuelve false si no se puede retomar o ya hay otra en curso. */
  const retomar = useCallback(
    (idEntrada: string) =>
      guardar(
        idEntrada,
        (antes) => retomarTarea(antes, idEntrada),
        (e) => repo.marcarEnCurso(idEntrada, e.inicio_real!),
      ),
    [guardar, repo],
  );

  /** RF4.3 y RF6.4: «Terminar». Devuelve false si la tarea no era la de «Ahora». */
  const confirmarFin = useCallback(
    (idEntrada: string) =>
      guardar(
        idEntrada,
        (antes) => aplicarFin(antes, idEntrada),
        (e) => repo.marcarHecha(idEntrada, e.fin_real ?? undefined),
      ),
    [guardar, repo],
  );

  /** «Atrás» tras «Empezar»: la tarea vuelve a pendiente. Devuelve false si no estaba en curso. */
  const deshacerEmpezar = useCallback(
    (idEntrada: string) =>
      guardar(
        idEntrada,
        (antes) => aplicarDeshacerEmpezar(antes, idEntrada),
        () => repo.desmarcarEnCurso(idEntrada),
      ),
    [guardar, repo],
  );

  /** «Atrás» tras «Terminar»: la tarea vuelve a «Ahora». Devuelve false si no se puede deshacer. */
  const deshacerFin = useCallback(
    (idEntrada: string) =>
      guardar(
        idEntrada,
        (antes) => aplicarDeshacerFin(antes, idEntrada),
        (e) => repo.desmarcarHecha(idEntrada, e.estado === "en_curso" ? "en_curso" : "pendiente"),
      ),
    [guardar, repo],
  );

  /** HU-21: «¿Cómo te has sentido?». Va detrás del envío de «Terminar» de esa tarea. */
  const guardarEmocion = useCallback(
    async (idEntrada: string, emocion: Emocion) => {
      try {
        await colas.current.get(idEntrada)?.catch(() => {});
        await repo.guardarEmocion(idEntrada, emocion);
      } catch (e: any) {
        setErrorGuardado(e?.message ?? "No se ha podido guardar");
      }
    },
    [repo],
  );

  const maxHecho = opciones?.maxHecho;
  const maxDespues = opciones?.maxDespues;
  const bloques = useMemo(
    () => dividirEnBloques(entradas, { maxHecho, maxDespues }),
    [entradas, maxHecho, maxDespues],
  );

  return {
    bloques,
    entradas,
    cargando,
    error,
    errorGuardado,
    empezar,
    retomar,
    confirmarFin,
    deshacerEmpezar,
    deshacerFin,
    guardarEmocion,
    recargar,
  };
}
