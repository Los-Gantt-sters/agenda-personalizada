// Agenda del día completa (T-06.2, HU-06): une el estado reactivo (useAgendaDia), la vista de tres
// bloques (T-06.1) y la pantalla de la tarea. La pantalla app/agenda.tsx le pasa el repositorio.
// T-08.1 (HU-08): «Empezar» y «Terminar»; al terminar, refuerzo positivo según el perfil (RF6.4).
// T-16.2 (HU-16): aviso 5 minutos antes de la siguiente tarea (RF4.6), según el perfil.
// Mejoras de la profesora (noviembre de 2026):
// - Nada de ventanas emergentes: el detalle, la tarea en curso y la felicitación son pantallas, cada
//   una con su cabecera y su barra de abajo. Por eso la agenda pinta aquí su propia Pantalla.
// - Al pulsar «Empezar» solo se ve esa tarea (sin «Hecho» ni «Después»). El alumno la sigue viendo
//   así mientras está en curso, también si se recarga la app. Un adulto que abre la agenda con una
//   tarea ya empezada ve la agenda entera (abrirTareaEnCurso = false): así su «Atrás» vuelve a su
//   panel y no deshace por error lo que empezó el alumno.
// - Basta un toque en «Empezar» y «Terminar»; «Atrás» los deshace por si el alumno se equivoca:
//   en la tarea en curso vuelve a la agenda sin empezar y en la felicitación, a la tarea sin terminar.
// - Las familias (soloMirar) ven la agenda pero no empiezan ni terminan tareas.
// T-08.4 (SCRUM-262) preguntaba «¿Has terminado?» (pantalla 08) al pulsar «Terminar». Tras la reunión
// con un tutor del centro (03/12/2026) ya no se pregunta, porque confundía más: «Terminar» pasa
// directamente a la felicitación y su «Atrás» vuelve al último paso, con el formato que tenía.
// T-08.5 (SCRUM-263): al abrir una tarea hecha sale la pantalla 10, sin descripción ni valoración.
// T-08.6 (SCRUM-264): una tarea a medias abre la pantalla 10b («Retomar tarea»). El aviso de 5 minutos
// es la pantalla 08b para el alumno: espera a «Vale» y le devuelve justo donde estaba. Nunca corta la
// felicitación; a los adultos solo les sale la franja de arriba.
// HU-10 (SCRUM-95): una tarea con pasos se hace paso a paso (07-07d) al pulsar «Empezar»; su último
// paso lleva a la felicitación y su «Atrás» vuelve a ese paso. «Mostrar pasos» en «Ahora»
// abre todos los pasos a la vez (07f), desde donde también se puede empezar.
// T-AUTO.2 (SCRUM-266): si se acaba el tiempo con la tarea en curso abierta, sale su 10b («Se acabó
// el tiempo») en lugar de volver de golpe a la agenda con otra tarea en «Ahora».
// Pantallas 39 y 40 (SCRUM-305): con `adulto`, la misma agenda vista por el tutor o la familia, con
// sus opciones (ver AgendaTresBloques) y sin «Preferencias» en la barra (marco.sinAccesibilidad).
import { useState, type ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import type { EntradaAgenda, RepositorioAgenda } from "./tipos";
import { useAgendaDia } from "./useAgendaDia";
import { AgendaTresBloques, type OpcionesAdultoAgenda } from "./AgendaTresBloques";
import { PantallaTarea, type VistaTarea } from "./PantallaTarea";
import { PantallaTareaHecha } from "./PantallaTareaHecha";
import { PantallaTareaPendiente } from "./PantallaTareaPendiente";
import { esPendienteRetomar, horaCorta, necesitaEmpezar } from "./logica";
import { Pantalla } from "../../pantalla/Pantalla";
import { Texto, useApariencia } from "../../ui";
import { PantallaPasos07, type VistaPasos } from "../pasos/PantallaPasos07";
import { PantallaTodosPasos07f } from "../pasos/PantallaTodosPasos07f";
import { RefuerzoPositivo } from "../ejecucion-tarea/RefuerzoPositivo";
import type { Emocion } from "../ejecucion-tarea/emociones";
import {
  PREFERENCIAS_EJECUCION_POR_DEFECTO,
  type PreferenciasEjecucion,
} from "../ejecucion-tarea/tipos";
import { useAvisoAnticipado } from "../aviso-anticipado/useAvisoAnticipado";
import { AvisoFlotante } from "../aviso-anticipado/AvisoFlotante";
import { PantallaAviso } from "../aviso-anticipado/PantallaAviso";
import { PantallaPlanBActivo } from "../ejecucion-tarea/PantallaPlanBActivo";
import {
  AVISO_POR_DEFECTO,
  type EventoAviso,
  type PreferenciasAviso,
} from "../aviso-anticipado/tipos";
import type { FormatoMultimediaAlumno } from "../../tipos/permisosAlumno";

/** Cabecera y «Atrás» de la pantalla de la agenda (cambian según quién la mira). */
export interface MarcoAgenda {
  titulo: string;
  simbolo?: ReactNode;
  derecha?: ReactNode;
  /** «Atrás» en la agenda: con null desactivado (el alumno no sale de su agenda por error). */
  alAtras?: (() => void) | null;
  /** Sonido suave en los botones de la barra (pantallas del alumno). */
  conSonido?: boolean;
  /** Etiqueta del alumno arriba a la derecha en 08, 08b, 10 y 10b (p. ej. <ChipAlumno />). */
  alumno?: ReactNode;
  /** Sin «Preferencias» en la barra de abajo (los adultos, como en los bocetos 39 y 40). */
  sinAccesibilidad?: boolean;
}

const MARCO_POR_DEFECTO: MarcoAgenda = { titulo: "Mi agenda", alAtras: null };

export function AgendaDelDia({
  repo,
  estudianteId,
  fecha,
  nombre,
  preferencias = PREFERENCIAS_EJECUCION_POR_DEFECTO,
  preferenciasAviso = AVISO_POR_DEFECTO,
  onAviso,
  onEmocion,
  tareasVisibles = 3,
  soloMirar = false,
  verReloj = true,
  abrirTareaEnCurso = true,
  marco = MARCO_POR_DEFECTO,
  formatosPermitidos,
  adulto,
}: {
  repo: RepositorioAgenda;
  estudianteId: string;
  fecha?: string;
  /** Nombre del estudiante para el refuerzo («¡Muy bien, Marcos!»). */
  nombre?: string;
  preferencias?: PreferenciasEjecucion;
  /** HU-16: aviso 5 minutos antes (RNF4.3: se puede dejar en solo visual). */
  preferenciasAviso?: PreferenciasAviso;
  /** RI4.2: se llama con cada aviso emitido. */
  onAviso?: (evento: EventoAviso) => void;
  /** «¿Cómo te has sentido?»: se llama si el alumno contesta al terminar una tarea. */
  onEmocion?: (idEntrada: string, emocion: Emocion) => void;
  /** Cuántas tareas se ven en «Hecho» y en «Después» (preferencia del alumno: 1, 3 o todas). */
  tareasVisibles?: number;
  /** Familias: la misma agenda, pero sin «Empezar» ni «Terminar». */
  soloMirar?: boolean;
  /** Preferencia «Reloj»: si se ve el reloj mientras se hace una tarea. */
  verReloj?: boolean;
  /**
   * Si una tarea ya empezada se ve sola al abrir la agenda (el alumno). Con false (adultos) se ve la
   * agenda y solo se pasa a la tarea al pulsar «Empezar» en esta pantalla.
   */
  abrirTareaEnCurso?: boolean;
  /** Cabecera y «Atrás» de la agenda. */
  marco?: MarcoAgenda;
  /** Formatos que el tutor deja ver en las tareas (pantalla 26d). Sin ellos se ve todo. */
  formatosPermitidos?: readonly FormatoMultimediaAlumno[] | null;
  /** Pantallas 39 (tutor) y 40 (familia): lo que cambia cuando mira la agenda un adulto. */
  adulto?: OpcionesAdultoAgenda;
}) {
  // Se piden las que quiere ver el alumno; la vista enseña las que quepan en la pantalla.
  const {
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
  } = useAgendaDia(repo, estudianteId, fecha, {
    maxHecho: tareasVisibles,
    maxDespues: tareasVisibles,
  });
  const { colores } = useApariencia();
  // Tarea abierta desde su tarjeta (detalle). Se guarda el id y no la entrada: si el tutor la
  // cambia con el detalle abierto, se ve al momento.
  const [abiertaId, setAbiertaId] = useState<string | null>(null);
  const abierta = entradas.find((e) => e.id === abiertaId) ?? null;
  // Tarea recién terminada mientras se enseña el refuerzo positivo.
  // «¿Cómo te has sentido?»: la respuesta se guarda con la tarea (HU-21) y se avisa con onEmocion.
  const [terminada, setTerminada] = useState<{ id: string; titulo: string } | null>(null);
  // Tarea empezada desde esta pantalla (para los adultos, que no entran directos a la tarea).
  const [empezadaAqui, setEmpezadaAqui] = useState<string | null>(null);
  // Paso y formato de cada tarea, para volver a ellos desde otra pantalla.
  const [vistas, setVistas] = useState<Record<string, VistaTarea>>({});
  // Lo mismo para el detalle abierto, aparte: mirar los pasos no adelanta la tarea al empezarla.
  const [vistaDetalle, setVistaDetalle] = useState<VistaTarea | undefined>(undefined);
  // HU-22: cambios a Plan B que el alumno ya ha visto en la 08c (por entrada y tarea nueva).
  const [planesVistos, setPlanesVistos] = useState<string[]>([]);
  // SCRUM-293: si el tutor quita el Plan B de una tarea, el aviso 08c vuelve a salir cuando lo
  // active otra vez (la clave sería la misma y se daría por visto). Se recalcula al renderizar,
  // como `enCursoVista` más abajo.
  const clavesPlanB = entradas
    .filter((e) => e.plan_b)
    .map((e) => `${e.id}:${e.tarea.id}`)
    .join("|");
  const [clavesPlanBAntes, setClavesPlanBAntes] = useState(clavesPlanB);
  if (clavesPlanB !== clavesPlanBAntes) {
    setClavesPlanBAntes(clavesPlanB);
    const activos = clavesPlanB.split("|");
    setPlanesVistos((vistos) => {
      const siguen = vistos.filter((clave) => activos.includes(clave));
      return siguen.length === vistos.length ? vistos : siguen;
    });
  }
  // HU-10: paso y formato de cada tarea con pasos (07), para volver a ellos desde 08.
  const [vistasPasos, setVistasPasos] = useState<Record<string, VistaPasos>>({});
  // HU-10: tarea cuyos pasos se están viendo todos a la vez (07f).
  const [todosPasosId, setTodosPasosId] = useState<string | null>(null);
  const todosPasos = entradas.find((e) => e.id === todosPasosId) ?? null;
  // Cerrar el aviso solo lo quita de la pantalla: la tarea en curso sigue igual.
  const { aviso, cerrar: cerrarAviso } = useAvisoAnticipado(entradas, preferenciasAviso, onAviso);

  // La tarea en curso que se ve sola. Al alumno se le abre directamente; un adulto solo la ve así
  // si la ha empezado él desde esta pantalla.
  const ahora = bloques.ahora;
  const enCurso =
    !soloMirar && ahora?.estado === "en_curso" && (abrirTareaEnCurso || empezadaAqui === ahora.id)
      ? ahora
      : null;

  // SCRUM-266: la tarea en curso que se estaba viendo. Si deja de estarlo porque se le acabó el
  // tiempo (SCRUM-265) o porque el profesor la deja pendiente, se abre su 10b, que dice el motivo.
  // Una tarea retomada ya traía el motivo: si se deja con «Atrás», vuelve a la agenda como siempre.
  const [enCursoVista, setEnCursoVista] = useState<EntradaAgenda | null>(null);
  if ((enCurso?.id ?? null) !== (enCursoVista?.id ?? null)) {
    const antes = enCursoVista && !enCursoVista.pendiente_motivo ? enCursoVista : null;
    const aMedias = antes ? entradas.find((e) => e.id === antes.id) : undefined;
    if (aMedias && esPendienteRetomar(aMedias)) setAbiertaId(aMedias.id);
    setEnCursoVista(enCurso);
  }

  const olvidarVista = (idEntrada: string) => {
    setVistas((actuales) => {
      const resto = { ...actuales };
      delete resto[idEntrada];
      return resto;
    });
    setVistasPasos((actuales) => {
      const resto = { ...actuales };
      delete resto[idEntrada];
      return resto;
    });
  };

  const cerrarDetalle = () => {
    setAbiertaId(null);
    setVistaDetalle(undefined);
  };

  // «Terminar» (un solo toque, sin preguntar): el refuerzo sale al momento, igual que la tarea pasa
  // a «Hecho» al momento (actualización optimista); si no se guarda, la tarea vuelve a «Ahora» y se
  // avisa abajo. «Atrás» en la felicitación lo deshace.
  const terminar = (idEntrada: string) => {
    if (bloques.ahora?.id !== idEntrada) return;
    setTerminada({ id: idEntrada, titulo: bloques.ahora.tarea.titulo });
    cerrarDetalle();
    void confirmarFin(idEntrada);
  };

  // El alumno ve el aviso a pantalla completa (más abajo); los adultos, en esta franja.
  const franjaAviso = abrirTareaEnCurso ? null : (
    <AvisoFlotante aviso={aviso} preferencias={preferenciasAviso} onCerrar={cerrarAviso} />
  );
  // Aviso discreto solo si algo falla; no tapa la tarea.
  const pieError =
    error || errorGuardado ? (
      <Texto
        accessibilityLiveRegion="polite"
        style={{
          position: "absolute",
          bottom: 4,
          alignSelf: "center",
          color: colores.textoSecundario,
          fontSize: 14,
        }}
      >
        {errorGuardado ? "No se ha guardado. Prueba otra vez." : "Sin conexión con el colegio."}
      </Texto>
    ) : null;

  // ---- La felicitación: «Atrás» = todavía no había terminado ----
  if (terminada) {
    return (
      <RefuerzoPositivo
        tarea={terminada.titulo}
        nombre={nombre}
        preferencias={preferencias.refuerzo}
        derecha={marco.alumno}
        onSeguir={() => {
          olvidarVista(terminada.id);
          setTerminada(null);
        }}
        onDeshacer={() => {
          void deshacerFin(terminada.id);
          setTerminada(null);
        }}
        onEmocion={(emocion) => {
          void guardarEmocion(terminada.id, emocion);
          onEmocion?.(terminada.id, emocion);
        }}
      />
    );
  }

  // ---- Pantalla 08c: el tutor ha activado el Plan B de la tarea de «Ahora» ----
  const clavePlanB = ahora?.plan_b ? `${ahora.id}:${ahora.tarea.id}` : null;
  if (abrirTareaEnCurso && !soloMirar && ahora?.plan_b && !planesVistos.includes(clavePlanB!)) {
    return (
      <PantallaPlanBActivo
        key={`plan-b-${clavePlanB}`}
        original={ahora.plan_b.original}
        nueva={ahora.tarea}
        conSonido={marco.conSonido}
        derecha={marco.alumno}
        onSiguiente={() => {
          setPlanesVistos((vistos) => [...vistos, clavePlanB!]);
          cerrarDetalle();
          olvidarVista(ahora.id);
          // «Siguiente» lleva a los pasos de la tarea nueva (07).
          if (ahora.estado === "pendiente" && necesitaEmpezar(ahora)) {
            setEmpezadaAqui(ahora.id);
            void empezar(ahora.id);
          }
        }}
      />
    );
  }

  // ---- Pantalla 08b: «Vale» y «Atrás» devuelven justo a donde estaba ----
  if (abrirTareaEnCurso && aviso) {
    return (
      <PantallaAviso
        key={`aviso-${aviso.emitido_en}`}
        aviso={aviso}
        preferencias={preferenciasAviso}
        onCerrar={cerrarAviso}
        conSonido={marco.conSonido}
        derecha={marco.alumno}
      />
    );
  }

  // ---- Pantalla 07f: todos los pasos a la vez; «Empezar tarea» lleva al Paso 1 (07) ----
  if (todosPasos) {
    const puedeEmpezar =
      !soloMirar && bloques.ahora?.id === todosPasos.id && todosPasos.estado === "pendiente";
    return (
      <PantallaTodosPasos07f
        key={`todos-pasos-${todosPasos.id}`}
        tarea={todosPasos.tarea}
        alAtras={() => setTodosPasosId(null)}
        onEmpezar={
          puedeEmpezar
            ? () => {
                setTodosPasosId(null);
                setEmpezadaAqui(todosPasos.id);
                void empezar(todosPasos.id);
              }
            : undefined
        }
        conSonido={marco.conSonido}
        formatosAlumno={formatosPermitidos}
      />
    );
  }

  // ---- Pantalla 10: una tarea ya hecha solo enseña el tick, el dibujo y su nombre ----
  if (abierta?.estado === "hecha") {
    return (
      <PantallaTareaHecha
        key={`hecha-${abierta.id}`}
        tarea={abierta.tarea}
        alAtras={cerrarDetalle}
        conSonido={marco.conSonido}
        derecha={marco.alumno}
      />
    );
  }

  // ---- Pantalla 10b: una tarea a medias se puede retomar ----
  if (abierta && esPendienteRetomar(abierta)) {
    const otraEnCurso = entradas.some((e) => e.estado === "en_curso");
    const puedeRetomar = !soloMirar && !otraEnCurso;
    return (
      <PantallaTareaPendiente
        key={`pendiente-${abierta.id}`}
        entrada={abierta}
        conPasoGuardado={Boolean(vistas[abierta.id] ?? vistasPasos[abierta.id])}
        onRetomar={
          puedeRetomar
            ? () => {
                setEmpezadaAqui(abierta.id);
                cerrarDetalle();
                void retomar(abierta.id);
              }
            : undefined
        }
        nota={
          soloMirar
            ? "Solo para mirar: la tarea solo la retoma el alumno"
            : otraEnCurso
              ? "Antes hay que terminar la tarea que está en curso"
              : undefined
        }
        alAtras={cerrarDetalle}
        conSonido={marco.conSonido}
        derecha={marco.alumno}
      />
    );
  }

  // ---- El detalle de una tarea (al tocar su tarjeta): «Atrás» vuelve a la agenda ----
  if (abierta) {
    const esFutura = abierta.estado === "pendiente" && abierta.id !== bloques.ahora?.id;
    if (esFutura && (abierta.tarea.pasos?.length ?? 0) > 0) {
      return (
        <PantallaPasos07
          key={`futura-pasos-${abierta.id}`}
          entrada={abierta}
          alSalir={cerrarDetalle}
          etiquetaSalir="Atrás: volver a la agenda"
          verReloj={false}
          conSonido={marco.conSonido}
          formatosAlumno={formatosPermitidos}
          aviso={
            <View
              testID="aviso-futura-bloqueada"
              style={{
                paddingVertical: 10,
                paddingHorizontal: 16,
                backgroundColor: colores.resalteSuave,
                borderBottomWidth: 2,
                borderBottomColor: colores.aviso,
                alignItems: "center",
              }}
            >
              <Texto
                style={{
                  fontSize: 18,
                  fontWeight: "700",
                  color: colores.aviso,
                  textAlign: "center",
                }}
              >
                {`Todavía no es su hora${abierta.hora_inicio ? ` · Empieza a las ${horaCorta(abierta)}` : ""}`}
              </Texto>
            </View>
          }
          pie={pieError}
        />
      );
    }
    return (
      <PantallaTarea
        key={`detalle-${abierta.id}`}
        entrada={abierta}
        // Una familia que abre la tarea en curso ve también el reloj, pero no «Terminar».
        enCurso={abierta.estado === "en_curso"}
        alAtras={cerrarDetalle}
        etiquetaAtras="Atrás: volver a la agenda"
        verReloj={verReloj}
        conSonido={marco.conSonido}
        aviso={franjaAviso}
        pie={pieError}
        vistaInicial={vistaDetalle}
        onCambioVista={setVistaDetalle}
        formatosPermitidos={formatosPermitidos}
        soloLecturaFutura={esFutura}
      />
    );
  }

  // ---- La tarea en curso: solo se ve ella. «Atrás» = todavía no había empezado ----
  // HU-10: con pasos, la tarea se hace paso a paso (07-07d). «Atrás» en el Paso 1 deshace «Empezar».
  if (enCurso && (enCurso.tarea.pasos?.length ?? 0) > 0) {
    return (
      <PantallaPasos07
        key={`pasos-${enCurso.id}`}
        entrada={enCurso}
        alSalir={() => {
          if (!enCurso.pendiente_motivo) olvidarVista(enCurso.id);
          void deshacerEmpezar(enCurso.id);
        }}
        etiquetaSalir={
          enCurso.pendiente_motivo ? "Atrás: dejarla pendiente" : "Atrás: todavía no he empezado"
        }
        alTerminar={() => terminar(enCurso.id)}
        verReloj={verReloj}
        conSonido={marco.conSonido}
        aviso={franjaAviso}
        pie={pieError}
        formatosAlumno={formatosPermitidos}
        vistaInicial={vistasPasos[enCurso.id]}
        onCambioVista={(vista) => setVistasPasos((v) => ({ ...v, [enCurso.id]: vista }))}
      />
    );
  }
  if (enCurso) {
    return (
      <PantallaTarea
        key={`en-curso-${enCurso.id}`}
        entrada={enCurso}
        enCurso
        alAtras={() => {
          // Una tarea retomada vuelve a estar pendiente y sigue recordando su paso.
          if (!enCurso.pendiente_motivo) olvidarVista(enCurso.id);
          void deshacerEmpezar(enCurso.id);
        }}
        etiquetaAtras={
          enCurso.pendiente_motivo ? "Atrás: dejarla pendiente" : "Atrás: todavía no he empezado"
        }
        onTerminar={() => terminar(enCurso.id)}
        verReloj={verReloj}
        conSonido={marco.conSonido}
        aviso={franjaAviso}
        pie={pieError}
        vistaInicial={vistas[enCurso.id]}
        onCambioVista={(vista) => setVistas((v) => ({ ...v, [enCurso.id]: vista }))}
        formatosPermitidos={formatosPermitidos}
      />
    );
  }

  // ---- La agenda del día ----
  return (
    <Pantalla
      titulo={marco.titulo}
      simbolo={marco.simbolo}
      derecha={marco.derecha}
      alAtras={marco.alAtras}
      conSonido={marco.conSonido}
      sinAccesibilidad={marco.sinAccesibilidad}
      // Los tres bloques ocupan justo el hueco de la pantalla, también para los adultos (tutor y
      // familia): cada columna tiene su propio scroll. Con el scroll general de los adultos, la
      // agenda medía el alto de toda la ventana y no cabía (17/12).
      desplazable={false}
    >
      {cargando && entradas.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator
            size="large"
            color={colores.primario}
            accessibilityLabel="Cargando tu agenda"
          />
        </View>
      ) : (
        <View style={{ flex: 1, backgroundColor: colores.fondo }}>
          {franjaAviso}
          <AgendaTresBloques
            bloques={bloques}
            onEmpezar={(id) => {
              setEmpezadaAqui(id);
              void empezar(id);
            }}
            onConfirmarFin={terminar}
            maxTareas={tareasVisibles}
            soloMirar={soloMirar}
            verReloj={verReloj}
            onAbrir={(e) => setAbiertaId(e.id)}
            onMostrarPasos={(e) => setTodosPasosId(e.id)}
            adulto={adulto}
          />
          {pieError}
        </View>
      )}
    </Pantalla>
  );
}
