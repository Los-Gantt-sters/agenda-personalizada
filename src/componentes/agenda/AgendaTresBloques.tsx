// Vista del día en tres bloques (T-06.1, HU-06).
// RF4.2: «Hecho» a la izquierda, «Ahora» en el centro (60 %) y «Después» a la derecha.
// RNF4.2: en vertical o en móvil los bloques se apilan en el mismo orden y «Ahora» sigue al 60 %.
// RNF4.1: sin ScrollView; a cada lado solo se pintan las tarjetas que caben.
// T-08.1 (HU-08): en «Ahora», botón «Empezar» (RF6.1; salvo que el tutor lo quite, RF6.8) y botón
// «Terminar» (RF6.4). Al empezar, AgendaDelDia cambia a la pantalla de la tarea; aquí la tarea en
// curso solo se ve así cuando la mira una familia (soloMirar), con el reloj si se quiere.
// Mejora de la profesora (noviembre de 2026): cuántas tareas se ven en «Hecho» y «Después» sale del
// perfil (1, hasta 3 o todas). Con «todas» las tarjetas son más bajas para que quepan más y, si aun
// así no caben, se dice «y 4 más» en lugar de hacer scroll.
// Con «soloMirar» (familias) no salen «Empezar» ni «Terminar»: la agenda se ve igual, sin tocarla.
// RF3.1: «Qué se ve» (botón Accesibilidad o preferencias): solo dibujos, solo texto o los dos. La
// ayuda de voz sigue leyendo el nombre de cada tarea aunque no se vea escrito.
// T-08.6 (SCRUM-264): tarjeta ámbar mínima en «Hecho» para las tareas que hay que retomar.
// Pantallas 39 (tutor) y 40 (familia), SCRUM-305: con `adulto` es la agenda del alumno vista por un
// adulto, como en los bocetos (mismo AgendaView que la 06):
// - «Hecho» y «Después» enseñan todas las tareas, con scroll (a los adultos se les permite), y cada
//   tarjeta dice dónde se hace («9:00 · Clase»).
// - Al pie de «Hecho», «Progreso e historial»; al pie de «Después», el tutor lee que lo general se
//   asigna desde su panel y la familia tiene «Nueva tarea».
// - En «Ahora», en lugar de «Empezar», una píldora dice si el adulto puede personalizar la tarea
//   (es de su tramo horario, SCRUM-144) o solo mirarla, y «Abrir tarea» abre su detalle.
import { useEffect, useState, type ReactNode } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import type { BloquesAgenda, EntradaAgenda } from "./tipos";
import {
  ETIQUETA_LUGAR,
  esPendienteRetomar,
  franjaHoraria,
  horaCorta,
  necesitaEmpezar,
  quienGestiona,
} from "./logica";
import { RADIO } from "./colores";
import { PictogramaTarea } from "./PictogramaTarea";
import { BotonAccionTarea } from "../ejecucion-tarea/BotonAccionTarea";
import { useTranscurrido } from "../ejecucion-tarea/useTranscurrido";
import { RelojVisual } from "../reloj-visual/RelojVisual";
import type { Paleta } from "../../temas";
import { Icono, PictogramaInterfaz, Texto, colorSobre, useApariencia, useEstilos } from "../../ui";
import type { NombrePictogramaInterfaz } from "../../ui";

/** Hora local «9:32» de una fecha ISO. */
function horaDe(iso: string): string {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Proporción de los bloques: 1 + 3 + 1 → «Ahora» = 3/5 = 60 %. */
export const PESO_LADO = 1;
export const PESO_AHORA = 3;

const MARGEN = 16;

export interface Medidas {
  horizontal: boolean;
  escala: number;
  /** Tarjetas que caben a cada lado sin scroll. */
  maxLado: number;
  /** Tarjetas bajas (dibujo y nombre en una fila) para que quepan más. */
  compacta: boolean;
  /** 0 tareas a cada lado (SCRUM-303): sin «Hecho» ni «Después»; «Ahora» ocupa todo. */
  soloAhora: boolean;
  /** Tamaño exacto de cada bloque: «Ahora» = 60 % del espacio útil. */
  lado: { width: number; height: number };
  ahora: { width: number; height: number };
}

/**
 * Decide la disposición y el tamaño de cada bloque para un área dada.
 * maxTareas: cuántas quiere ver el alumno a cada lado (perfil); con más de 3, tarjetas compactas.
 */
export function calcularMedidas(width: number, height: number, maxTareas = 3): Medidas {
  const compacta = maxTareas > 3;
  const horizontal = width >= height;
  // Nunca por debajo de 0,8: en móvil la letra tiene que seguir leyéndose bien.
  const escala = Math.max(0.8, Math.min(1.35, Math.min(width / 1024, height / 768)));
  const total = PESO_LADO * 2 + PESO_AHORA;
  const utilAncho = width - MARGEN * 2;
  const utilAlto = height - MARGEN * 2;
  if (maxTareas <= 0) {
    return {
      horizontal,
      escala,
      maxLado: 0,
      compacta: false,
      soloAhora: true,
      lado: { width: 0, height: 0 },
      ahora: { width: utilAncho, height: utilAlto },
    };
  }
  let lado: Medidas["lado"];
  let ahora: Medidas["ahora"];
  let maxLado: number;
  if (horizontal) {
    const util = utilAncho - MARGEN * 2; // dos huecos entre bloques
    lado = { width: (util * PESO_LADO) / total, height: utilAlto };
    ahora = { width: (util * PESO_AHORA) / total, height: utilAlto };
    // Normal: dibujo arriba y texto debajo. Compacta: dibujo y nombre en una fila.
    const altoMini = compacta ? ALTO_COMPACTA * escala + 10 : 150 * escala + 12;
    const hueco = utilAlto - 24 - 40 * escala - (compacta ? 30 * escala : 0); // «y 4 más»
    maxLado = Math.floor(hueco / altoMini);
  } else {
    const util = utilAlto - MARGEN * 2;
    lado = { width: utilAncho, height: (util * PESO_LADO) / total };
    ahora = { width: utilAncho, height: (util * PESO_AHORA) / total };
    maxLado = Math.floor((utilAncho - 24) / ((compacta ? 150 : 220) * escala + 12));
  }
  // Nunca más de las que pide el perfil, ni más de las que caben.
  return {
    horizontal,
    escala,
    maxLado: Math.max(1, Math.min(maxTareas, maxLado)),
    compacta,
    soloAhora: false,
    lado,
    ahora,
  };
}

/** Alto de la tarjeta compacta (a escala 1). */
const ALTO_COMPACTA = 78;

/** Pantallas 39 (tutor) y 40 (familia): lo que cambia cuando la agenda la mira un adulto. */
export interface OpcionesAdultoAgenda {
  rol: "tutor" | "familia";
  /** «Progreso e historial», al pie de «Hecho» (pantalla 43). */
  alProgreso?: () => void;
  /** Familia: «Nueva tarea», al pie de «Después» (su biblioteca de tareas). */
  alNuevaTarea?: () => void;
}

export function AgendaTresBloques({
  bloques,
  onEmpezar = () => {},
  onConfirmarFin,
  onAbrir,
  maxTareas = 3,
  soloMirar = false,
  verReloj = true,
  onMostrarPasos,
  adulto,
}: {
  bloques: BloquesAgenda;
  /** Cuántas tareas enseñar en «Hecho» y en «Después» (preferencia «Tareas que se ven»). */
  maxTareas?: number;
  /** Familias: ven la agenda pero no pueden empezar ni terminar tareas. */
  soloMirar?: boolean;
  /** RF6.1: «Empezar». Todas las tareas lo piden salvo que el tutor lo quite (RF6.8). */
  onEmpezar?: (idEntrada: string) => void;
  onConfirmarFin: (idEntrada: string) => void;
  onAbrir: (entrada: EntradaAgenda) => void;
  /** Preferencia «Reloj»: si se ve el reloj de la tarea en curso. */
  verReloj?: boolean;
  /** HU-10: «Mostrar pasos» junto a «Empezar» (→ 07f), si la tarea de «Ahora» tiene pasos. */
  onMostrarPasos?: (entrada: EntradaAgenda) => void;
  /** Pantallas 39 y 40: la agenda la mira un adulto (tutor o familia). */
  adulto?: OpcionesAdultoAgenda;
}) {
  const ventana = useWindowDimensions();
  // Se mide el hueco real (puede no ser toda la ventana: márgenes seguros, etc.).
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const m = calcularMedidas(
    area?.width ?? ventana.width,
    area?.height ?? ventana.height,
    // Los adultos ven todas las tareas con scroll: el tamaño de las tarjetas es el normal.
    adulto ? 3 : maxTareas,
  );
  const { horizontal, escala, compacta, soloAhora } = m;
  // Con scroll caben todas; sin él, solo las que entran en la pantalla.
  const maxLado = adulto ? Number.POSITIVE_INFINITY : m.maxLado;
  const estilos = useEstilos(crearEstilos);
  const { colores } = useApariencia();

  // Pie de «Hecho» y de «Después» en las pantallas 39 y 40.
  const pieHecho = adulto?.alProgreso ? (
    <Pressable
      testID="btn-progreso-agenda"
      accessibilityRole="button"
      accessibilityLabel="Progreso e historial"
      onPress={adulto.alProgreso}
      style={({ pressed }) => [estilos.botonPie, pressed && estilos.pulsado]}
    >
      <Icono nombre="grafica" color={colores.texto} tam={20} />
      <Texto style={estilos.textoBotonPie}>Progreso e historial</Texto>
    </Pressable>
  ) : null;
  const pieDespues = !adulto ? null : adulto.rol === "familia" ? (
    adulto.alNuevaTarea ? (
      <Pressable
        testID="btn-nueva-tarea-agenda"
        accessibilityRole="button"
        accessibilityLabel="Nueva tarea"
        onPress={adulto.alNuevaTarea}
        style={({ pressed }) => [
          estilos.botonPie,
          estilos.botonPiePrimario,
          pressed && estilos.pulsado,
        ]}
      >
        <Icono nombre="mas" color={colores.textoSobrePrimario} tam={20} />
        <Texto style={[estilos.textoBotonPie, { color: colores.textoSobrePrimario }]}>
          Nueva tarea
        </Texto>
      </Pressable>
    ) : null
  ) : (
    <Texto style={[estilos.subTexto, estilos.centrado]} testID="texto-asignacion-panel">
      Asignación general desde el panel
    </Texto>
  );

  return (
    <View
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!area || Math.abs(area.width - width) > 1 || Math.abs(area.height - height) > 1)
          setArea({ width, height });
      }}
      style={[estilos.raiz, { flexDirection: horizontal ? "row" : "column" }]}
    >
      {soloAhora ? null : (
        <Bloque
          tipo="hecho"
          etiqueta="Hecho"
          entradas={bloques.hecho.slice(-maxLado)}
          ocultas={Math.max(0, bloques.hecho.length - maxLado)}
          vacio={{ texto: "Todavía nada", pictograma: "esperar" }}
          horizontal={horizontal}
          // Como en los bocetos 39 y 40: en «Hecho», el dibujo arriba y el texto debajo.
          compacta={adulto ? false : compacta}
          escala={escala}
          tam={m.lado}
          onAbrir={onAbrir}
          conScroll={Boolean(adulto)}
          pie={pieHecho}
        />
      )}
      <BloqueAhora
        bloques={bloques}
        escala={escala}
        tam={m.ahora}
        onAbrir={onAbrir}
        onEmpezar={onEmpezar}
        onConfirmarFin={onConfirmarFin}
        soloMirar={soloMirar}
        verReloj={verReloj}
        onMostrarPasos={onMostrarPasos}
        adulto={adulto}
      />
      {soloAhora ? null : (
        <Bloque
          tipo="despues"
          etiqueta="Después"
          entradas={bloques.despues.slice(0, maxLado)}
          ocultas={Math.max(0, bloques.despues.length - maxLado)}
          vacio={{ texto: "Nada más hoy", pictograma: "terminar" }}
          horizontal={horizontal}
          // En «Después», tarjetas bajas (dibujo y nombre en una fila), como en los bocetos.
          compacta={adulto ? true : compacta}
          escala={escala}
          tam={m.lado}
          onAbrir={onAbrir}
          conScroll={Boolean(adulto)}
          pie={pieDespues}
        />
      )}
    </View>
  );
}

function Bloque({
  tipo,
  etiqueta,
  entradas,
  ocultas,
  vacio,
  horizontal,
  compacta,
  escala,
  tam,
  onAbrir,
  conScroll = false,
  pie,
}: {
  tipo: "hecho" | "despues";
  etiqueta: string;
  entradas: EntradaAgenda[];
  /** Tareas que no caben (se dice «y 2 más», sin scroll). */
  ocultas: number;
  vacio: { texto: string; pictograma: NombrePictogramaInterfaz };
  horizontal: boolean;
  compacta: boolean;
  escala: number;
  tam: { width: number; height: number };
  onAbrir: (e: EntradaAgenda) => void;
  /** Pantallas 39 y 40: todas las tareas, con scroll (solo para adultos). */
  conScroll?: boolean;
  /** Pantallas 39 y 40: botón o texto al pie del bloque. */
  pie?: ReactNode;
}) {
  const nombre = tipo === "hecho" ? "Hecho" : "Después";
  const estilos = useEstilos(crearEstilos);
  const direccion = horizontal ? "column" : "row";
  // Los adultos pueden hacer scroll; el alumno, nunca (RNF4.1).
  const contenido =
    entradas.length === 0 ? (
      <View style={estilos.vacio}>
        <PictogramaInterfaz nombre={vacio.pictograma} etiqueta={vacio.texto} tam={72 * escala} />
        <Texto style={[estilos.subTexto, estilos.centrado, { fontSize: 18 * escala }]}>
          {vacio.texto}
        </Texto>
      </View>
    ) : (
      entradas.map((e) => (
        <Mini
          key={e.id}
          entrada={e}
          escala={escala}
          horizontal={horizontal}
          compacta={compacta}
          onAbrir={onAbrir}
        />
      ))
    );
  return (
    <View
      testID={`bloque-${tipo}`}
      accessibilityRole="summary"
      accessibilityLabel={`${nombre}: ${entradas.length ? entradas.map((e) => e.tarea.titulo).join(", ") : vacio.texto}${ocultas ? ` y ${ocultas} más` : ""}`}
      style={[estilos.bloque, tam]}
    >
      <Texto style={[estilos.etiqueta, { fontSize: 22 * escala }]}>{etiqueta}</Texto>
      {/* Los adultos pueden hacer scroll (39 y 40); el alumno, nunca (RNF4.1). */}
      {conScroll ? (
        <ScrollView
          testID={`scroll-${tipo}`}
          style={estilos.lista}
          horizontal={!horizontal}
          contentContainerStyle={[estilos.listaScroll, { flexDirection: direccion }]}
        >
          {contenido}
        </ScrollView>
      ) : (
        <View style={[estilos.lista, { flexDirection: direccion }]}>{contenido}</View>
      )}
      {ocultas > 0 ? (
        <Texto
          style={[estilos.subTexto, estilos.centrado, estilos.mas, { fontSize: 17 * escala }]}
          testID={`mas-${tipo}`}
        >
          {tipo === "hecho" ? `y ${ocultas} antes` : `y ${ocultas} más`}
        </Texto>
      ) : null}
      {pie}
    </View>
  );
}

/**
 * Tarjeta pequeña de «Hecho» o «Después». En horizontal la columna es
 * estrecha, así que el dibujo va arriba y el texto debajo (sin cortar palabras).
 */
function Mini({
  entrada,
  escala,
  horizontal,
  compacta,
  onAbrir,
}: {
  entrada: EntradaAgenda;
  escala: number;
  horizontal: boolean;
  compacta: boolean;
  onAbrir: (e: EntradaAgenda) => void;
}) {
  // Compacta: dibujo y nombre en una sola fila, para ver muchas tareas a la vez.
  const enFila = !horizontal || compacta;
  const hecha = entrada.estado === "hecha";
  const bloqueada = entrada.estado === "bloqueada";
  const porRetomar = esPendienteRetomar(entrada);
  // Pantalla 06 (SCRUM-266): si se le pasó la hora, la tarjeta lo dice.
  const tiempoAgotado = porRetomar && entrada.pendiente_motivo === "tiempo_agotado";
  // Pantallas 39 y 40: dónde se hace la tarea («9:00 · Clase»).
  const lugar = entrada.tarea.lugar ? ETIQUETA_LUGAR[entrada.tarea.lugar] : null;
  const estilos = useEstilos(crearEstilos);
  const { colores, canal } = useApariencia();
  const verDibujo = canal !== "soloTexto";
  // Todo pictograma incluye siempre su título corto; en «Solo pictograma» se oculta la hora/lugar secundaria.
  const verTitulo = true;
  const verTextoSecundario = canal !== "soloPictograma";
  const rellenoSello = hecha ? colores.exito : colores.aviso;
  const sello = (hecha || bloqueada || porRetomar) && (
    <View
      style={[estilos.sello, !verDibujo && estilos.selloEnLinea, { backgroundColor: rellenoSello }]}
    >
      <Icono
        nombre={hecha ? "check" : porRetomar ? "alerta" : "candado"}
        color={colorSobre(rellenoSello)}
        tam={18}
        grosor={3}
      />
    </View>
  );
  return (
    <Pressable
      testID={`mini-${entrada.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${entrada.tarea.titulo}, ${entrada.hora_inicio ? `a las ${horaCorta(entrada)}` : "sin hora fija"}${hecha ? ", hecha" : ""}${bloqueada ? ", hoy no toca" : ""}${porRetomar ? `, pendiente de retomar${tiempoAgotado ? " porque se acabó el tiempo" : ""}` : ""}${lugar ? `, ${lugar}` : ""}`}
      accessibilityHint="Abre la tarea"
      onPress={() => onAbrir(entrada)}
      style={({ pressed }) => [
        estilos.mini,
        { padding: (compacta ? 6 : 10) * escala },
        horizontal && !compacta
          ? { flexDirection: "column", minHeight: 150 * escala }
          : horizontal
            ? { flexDirection: "row", minHeight: ALTO_COMPACTA * escala }
            : { flexDirection: "row", flex: 1, maxWidth: 360 },
        bloqueada && { borderStyle: "dashed", borderColor: colores.aviso },
        // Como en el boceto 06: fondo amarillo suave y borde ámbar.
        porRetomar && {
          borderWidth: 3,
          borderColor: colores.aviso,
          backgroundColor: colores.resalteSuave,
        },
        pressed && estilos.pulsado,
      ]}
    >
      {verDibujo ? (
        <View>
          <PictogramaTarea
            tarea={entrada.tarea}
            tam={(compacta ? 48 : verTextoSecundario ? 64 : 84) * escala}
          />
          {sello}
        </View>
      ) : (
        sello
      )}
      {verTitulo ? (
        <View
          style={[
            { minWidth: 0 },
            enFila ? { flex: 1 } : { alignSelf: "stretch", alignItems: "center" },
          ]}
        >
          <Texto
            style={[
              estilos.miniTitulo,
              { fontSize: (compacta ? 16 : 19) * escala },
              !enFila && { textAlign: "center" },
            ]}
            numberOfLines={2}
          >
            {entrada.tarea.titulo}
          </Texto>
          {verTextoSecundario || bloqueada || porRetomar ? (
            <Texto
              style={[
                estilos.subTexto,
                { fontSize: (compacta ? 14 : 16) * escala },
                !enFila && estilos.centrado,
                // Sobre el amarillo suave, el gris no llega al contraste: va en ámbar.
                porRetomar && { color: colores.aviso, fontWeight: "700" },
              ]}
              // «Pendiente (tiempo agotado)» no cabe en una línea en la columna estrecha de «Hecho»; con
              // letra extra grande en la tableta necesita tres.
              numberOfLines={tiempoAgotado ? 3 : lugar ? 2 : 1}
            >
              {bloqueada
                ? "Hoy no toca"
                : porRetomar
                  ? `${horaCorta(entrada)} · Pendiente${tiempoAgotado ? " (tiempo agotado)" : ""}`
                  : horaCorta(entrada)}
              {lugar ? ` · ${lugar}` : ""}
            </Texto>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

function BloqueAhora({
  bloques,
  escala,
  tam,
  onAbrir,
  onEmpezar,
  onConfirmarFin,
  soloMirar,
  verReloj,
  onMostrarPasos,
  adulto,
}: {
  bloques: BloquesAgenda;
  escala: number;
  tam: { width: number; height: number };
  onAbrir: (e: EntradaAgenda) => void;
  onEmpezar: (id: string) => void;
  onConfirmarFin: (id: string) => void;
  soloMirar: boolean;
  verReloj: boolean;
  onMostrarPasos?: (entrada: EntradaAgenda) => void;
  adulto?: OpcionesAdultoAgenda;
}) {
  const ahora = bloques.ahora;
  const estilos = useEstilos(crearEstilos);
  const { colores, canal, escalaLetra: L } = useApariencia();
  const verDibujo = canal !== "soloTexto";
  // En «Solo pictograma» se muestra siempre el título corto debajo del dibujo, sin hora secundaria.
  const verTitulo = true;
  const verTextoSecundario = canal !== "soloPictograma";
  // RF6.1: el reloj visual arranca al pulsar «Empezar» y cuenta desde la hora guardada.
  const enCurso = ahora?.estado === "en_curso" && Boolean(ahora.inicio_real);
  const conReloj = enCurso && verReloj;
  const transcurridoMs = useTranscurrido(enCurso ? ahora?.inicio_real : null);

  // Entrada suave de la nueva tarea al avanzar: un fundido corto, sin saltos bruscos.
  const [aparicion] = useState(() => new Animated.Value(1));
  useEffect(() => {
    aparicion.setValue(0);
    Animated.timing(aparicion, { toValue: 1, duration: 200, useNativeDriver: false }).start();
  }, [ahora?.id, aparicion]);

  // El dibujo se queda con el alto que sobra tras etiqueta, título, hora y
  // botón, para que el botón no quede nunca cortado (sin scroll). Los textos crecen con el tamaño
  // de letra del perfil (L); todo pictograma lleva su título corto debajo.
  const bajo = tam.height < 400;
  const fijo =
    12 * 2 +
    12 +
    36 * escala * L +
    (verTitulo ? 44 * escala * 1.25 * (bajo ? 1 : 2) * L : 0) +
    (verTextoSecundario ? 24 * escala * 1.3 * L : 0) +
    72 * L +
    20 * 3 +
    16;
  const tamPicto = Math.max(48, Math.min(tam.width * 0.55, tam.height - fijo, 340));
  // En curso, el dibujo y el reloj van uno al lado del otro (el reloj lleva su rótulo debajo).
  const tamFila = conReloj
    ? Math.max(48, Math.min(tamPicto - 36, (tam.width - 24 * 2 - 24) / 2))
    : tamPicto;
  const accion = ahora && necesitaEmpezar(ahora) ? "empezar" : "terminar";
  // Sin tarea en «Ahora» puede que aún quede alguna a medias: entonces el día no ha terminado.
  // A los adultos se les habla del alumno, no de tú.
  const finDelDia = bloques.diaTerminado
    ? adulto
      ? "Ha terminado todo por hoy"
      : "Has terminado todo por hoy"
    : adulto
      ? "Tiene tareas por retomar"
      : "Tienes tareas por retomar";

  return (
    <View
      testID="bloque-ahora"
      accessibilityRole="summary"
      accessibilityLabel={
        ahora
          ? `Ahora: ${ahora.tarea.titulo}${ahora.estado === "en_curso" ? ", en curso" : ""}`
          : finDelDia
      }
      style={[estilos.bloque, estilos.bloqueAhora, tam]}
    >
      <Texto style={[estilos.etiqueta, estilos.etiquetaAhora, { fontSize: 26 * escala }]}>
        Ahora
      </Texto>
      <Animated.View style={[estilos.ahoraCuerpo, { opacity: aparicion }]}>
        {ahora ? (
          <>
            {/* El dibujo de la tarea actual: al alumno no le hace nada, que sus pasos ya salen con
                «Mostrar pasos» (17/12). Los adultos sí la abren al tocarlo (en solo lectura es la
                única forma de verla). */}
            <TarjetaAhora
              testID={`ahora-${ahora.id}`}
              etiqueta={`${ahora.tarea.titulo}, de ${franjaHoraria(ahora)}`}
              alAbrir={adulto || soloMirar ? () => onAbrir(ahora) : null}
            >
              <View style={estilos.filaPicto}>
                {verDibujo ? <PictogramaTarea tarea={ahora.tarea} tam={tamFila} /> : null}
                {conReloj && (
                  <RelojVisual
                    duracionMs={ahora.duracion_prevista_min * 60_000}
                    transcurridoMs={transcurridoMs}
                    tamano={tamFila}
                  />
                )}
              </View>
              {verTitulo ? (
                <>
                  <Texto
                    style={[
                      estilos.ahoraTitulo,
                      // Sin dibujo, el nombre de la tarea se ve más grande.
                      { fontSize: (verDibujo ? 44 : 60) * escala },
                    ]}
                    numberOfLines={bajo ? 1 : 2}
                  >
                    {ahora.tarea.titulo}
                  </Texto>
                  {verTextoSecundario ? (
                    <Texto style={[estilos.ahoraHora, { fontSize: 24 * escala }]}>
                      {enCurso && ahora.inicio_real
                        ? `Empezaste a las ${horaDe(ahora.inicio_real)}`
                        : franjaHoraria(ahora)}
                    </Texto>
                  ) : null}
                </>
              ) : null}
            </TarjetaAhora>
            {adulto ? (
              <OpcionesAhoraAdulto
                entrada={ahora}
                rol={adulto.rol}
                escala={escala}
                onAbrir={() => onAbrir(ahora)}
              />
            ) : soloMirar ? (
              <View style={estilos.soloMirar} testID="aviso-solo-mirar">
                <Icono nombre="ojo" color={colores.textoSecundario} tam={26} />
                <Texto style={[estilos.subTexto, { fontSize: 18 * escala }]}>
                  Solo para mirar: las tareas solo las completa el alumno
                </Texto>
              </View>
            ) : (
              <View style={estilos.filaAcciones}>
                {/* key: al cambiar de tarea o de acción, el botón vuelve a esperar un momento. */}
                <BotonAccionTarea
                  key={`${ahora.id}-${accion}`}
                  accion={accion}
                  onConfirmar={() =>
                    accion === "empezar" ? onEmpezar(ahora.id) : onConfirmarFin(ahora.id)
                  }
                />
                {/* HU-10 (06): con pasos, al lado de «Empezar» se pueden ver todos (07f). */}
                {onMostrarPasos && accion === "empezar" && (ahora.tarea.pasos?.length ?? 0) > 0 ? (
                  <Pressable
                    testID="btn-mostrar-pasos"
                    accessibilityRole="button"
                    accessibilityLabel={`Mostrar los pasos de ${ahora.tarea.titulo}`}
                    onPress={() => onMostrarPasos(ahora)}
                    style={({ pressed }) => [estilos.botonPasos, pressed && estilos.pulsado]}
                  >
                    <Icono nombre="lista" color={colores.primario} tam={26} />
                    <Texto style={[estilos.textoBotonPasos, { fontSize: 20 * escala }]}>
                      Mostrar pasos
                    </Texto>
                  </Pressable>
                ) : null}
              </View>
            )}
          </>
        ) : (
          <View style={estilos.ahoraTarjeta}>
            <PictogramaInterfaz
              nombre={bloques.diaTerminado ? "celebrar" : "esperar"}
              etiqueta={bloques.diaTerminado ? "Fin del día" : finDelDia}
              tam={tamPicto * 0.8}
            />
            <Texto style={[estilos.ahoraTitulo, { fontSize: 40 * escala }]}>
              {bloques.diaTerminado && !adulto ? "¡Has terminado todo por hoy!" : finDelDia}
            </Texto>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

/**
 * Tarjeta de la tarea de «Ahora» (dibujo, título y hora). Con `alAbrir` es un botón que abre la
 * tarea (adultos: 39, 40 y solo lectura); sin él solo se mira (alumno: sus pasos salen con
 * «Mostrar pasos»).
 */
function TarjetaAhora({
  testID,
  etiqueta,
  alAbrir,
  children,
}: {
  testID: string;
  etiqueta: string;
  alAbrir: (() => void) | null;
  children: ReactNode;
}) {
  const estilos = useEstilos(crearEstilos);
  if (!alAbrir) {
    return (
      <View testID={testID} accessible accessibilityLabel={etiqueta} style={estilos.ahoraTarjeta}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint="Abre la tarea"
      onPress={alAbrir}
      style={({ pressed }) => [estilos.ahoraTarjeta, pressed && estilos.pulsado]}
    >
      {children}
    </Pressable>
  );
}

/**
 * Pantallas 39 y 40: en «Ahora», si el adulto puede personalizar la tarea o solo mirarla, y
 * «Abrir tarea». Quién la gestiona sale de su hora, con la regla de la base de datos (SCRUM-144):
 * de 8:00 a 15:00 el tutor y de 15:00 a 8:00 la familia.
 */
function OpcionesAhoraAdulto({
  entrada,
  rol,
  escala,
  onAbrir,
}: {
  entrada: EntradaAgenda;
  rol: OpcionesAdultoAgenda["rol"];
  escala: number;
  onAbrir: () => void;
}) {
  const estilos = useEstilos(crearEstilos);
  const { colores } = useApariencia();
  const gestiona = quienGestiona(entrada);
  const propia = gestiona === rol;
  const permiso = propia
    ? "Personalizar tarea del alumno"
    : gestiona === "tutor"
      ? "En clase · Solo lectura (gestiona tutor)"
      : "En casa · Solo lectura (gestiona familia)";
  return (
    <View style={estilos.opcionesAdulto}>
      <View
        testID="pildora-permiso-ahora"
        style={[estilos.pildora, propia ? estilos.pildoraPropia : estilos.pildoraAjena]}
      >
        <Texto
          style={[
            estilos.textoPildora,
            { fontSize: 15 * escala, color: propia ? colores.primario : colores.aviso },
          ]}
        >
          {permiso}
        </Texto>
      </View>
      <Pressable
        testID="btn-abrir-tarea"
        accessibilityRole="button"
        accessibilityLabel={`Abrir tarea ${entrada.tarea.titulo}`}
        onPress={onAbrir}
        style={({ pressed }) => [estilos.botonAbrir, pressed && estilos.pulsado]}
      >
        <Icono nombre={propia ? "lapiz" : "ojo"} color={colores.textoSobrePrimario} tam={24} />
        <Texto
          style={[
            estilos.textoBotonAbrir,
            { fontSize: 20 * escala, color: colores.textoSobrePrimario },
          ]}
        >
          Abrir tarea
        </Texto>
      </Pressable>
    </View>
  );
}

// Estilo «Piedra»: bloques planos con borde visible, sin sombras. «Ahora» se distingue por el borde
// granate más grueso y el fondo suave, además de por su tamaño (no solo por el color, RNF14.4).
const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    raiz: { flex: 1, padding: 16, gap: 16, backgroundColor: c.fondo, overflow: "hidden" },
    bloque: {
      backgroundColor: c.superficie,
      borderWidth: 2,
      borderColor: c.borde,
      borderRadius: RADIO,
      padding: 14,
      gap: 12,
      overflow: "hidden",
      minWidth: 0,
      minHeight: 0,
    },
    bloqueAhora: {
      backgroundColor: c.superficieDestacada,
      borderColor: c.primario,
      borderWidth: 4,
      paddingHorizontal: 22,
    },
    etiqueta: { fontWeight: "700", color: c.texto },
    etiquetaAhora: { color: c.primario },
    lista: { flex: 1, gap: 12, minHeight: 0 },
    vacio: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
    centrado: { textAlign: "center" },
    mini: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: c.fondo,
      borderWidth: 2,
      borderColor: c.borde,
      borderRadius: 10,
    },
    miniTitulo: { fontWeight: "700", color: c.texto },
    subTexto: { color: c.textoSecundario },
    sello: {
      position: "absolute",
      right: -8,
      bottom: -6,
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 2,
      // Mismo color que la tarjeta: el sello se separa del pictograma blanco en todos los temas.
      borderColor: c.fondo,
      alignItems: "center",
      justifyContent: "center",
    },
    // «Solo texto»: sin dibujo, el sello va delante del nombre.
    selloEnLinea: { position: "relative", right: 0, bottom: 0 },
    ahoraCuerpo: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20, minHeight: 0 },
    ahoraTarjeta: {
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      borderRadius: RADIO,
      padding: 8,
      maxWidth: "100%",
    },
    filaPicto: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24 },
    ahoraTitulo: {
      fontWeight: "700",
      color: c.texto,
      textAlign: "center",
    },
    ahoraHora: { color: c.textoSecundario },
    mas: { fontWeight: "700" },
    soloMirar: {
      minHeight: 72,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 18,
      borderRadius: 14,
      borderWidth: 2,
      borderStyle: "dashed",
      borderColor: c.borde,
    },
    pulsado: { opacity: 0.85 },
    filaAcciones: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
    },
    botonPasos: {
      minHeight: 72,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 20,
      borderRadius: 16,
      borderWidth: 3,
      borderColor: c.primario,
      backgroundColor: c.superficie,
    },
    textoBotonPasos: { fontWeight: "700", color: c.primario },
    // Pantallas 39 y 40
    listaScroll: { gap: 12, paddingBottom: 4, paddingRight: 4 },
    botonPie: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    botonPiePrimario: { backgroundColor: c.primario, borderColor: c.primario },
    textoBotonPie: { fontSize: 16, fontWeight: "700", color: c.texto, textAlign: "center" },
    opcionesAdulto: { alignItems: "center", gap: 14 },
    pildora: {
      paddingVertical: 6,
      paddingHorizontal: 14,
      borderRadius: 999,
      borderWidth: 2,
    },
    pildoraPropia: { backgroundColor: c.superficie, borderColor: c.primario },
    pildoraAjena: { backgroundColor: c.resalteSuave, borderColor: c.aviso },
    textoPildora: { fontWeight: "700", textAlign: "center" },
    botonAbrir: {
      minHeight: 60,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 28,
      borderRadius: 16,
      backgroundColor: c.primario,
    },
    textoBotonAbrir: { fontWeight: "700" },
  });
