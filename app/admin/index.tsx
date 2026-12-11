// Panel de Administración · Consola integral (pantalla 48, SCRUM-235 y siguientes).
// Tres accesos arriba (Aulas y clases, Menús y alergias, Nuevo usuario), buscador y filtros
// (Curso, Rol, Aula) y la lista de todos los usuarios del centro. Solo lee: cada cosa se cambia en
// su pantalla. «Nuevo usuario / Perfil» abre la 50b (app/admin/usuario.tsx).
// Sin ventanas emergentes (profesora, noviembre de 2026).
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useRouter } from "expo-router";

import {
  FILTROS_ROL,
  filtrarUsuarios,
  NOMBRE_ROL,
  ordenarConRecientes,
  SIN_FILTROS,
  textoAcceso,
  textoVinculos,
  type FiltrosPanel,
} from "../../src/componentes/administracion/panelUsuarios";
import { Pantalla } from "../../src/pantalla";
import { useSesionOpcional } from "../../src/sesion";
import {
  ERROR_PANEL,
  listarUsuariosPanel,
  type DatosPanel,
  type RolPanel,
  type UsuarioPanel,
} from "../../src/servicios/usuariosPanelService";
import { limpiarMultimediaHuerfana } from "../../src/servicios/pasosService";
import type { Paleta } from "../../src/temas";
import { Icono, Texto, useApariencia, useEstilos, type NombreIcono } from "../../src/ui";

const ANCHO_TABLA = 900;
const SIN_DATOS: DatosPanel = { usuarios: [], cursos: [], aulas: [] };

function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Cuántas opciones de Curso o de Aula se ven (además de «Todos»); el resto va en «+N más». */
const MAX_VISIBLES = 1;

type FiltroConMas = "curso" | "aula";

/**
 * Un color por rol, sacado de la paleta del tema (así se mantiene el contraste de cada tema).
 * El texto siempre va en `texto`; el color se ve en el borde y en el fondo suave.
 */
function tonoDeRol(c: Paleta, rol: RolPanel): { borde: string; fondo: string } {
  switch (rol) {
    case "estudiante":
      return { borde: c.exito, fondo: c.exitoSuave };
    case "tutor":
      return { borde: c.primario, fondo: c.superficieDestacada };
    case "familia":
      return { borde: c.resalte, fondo: c.resalteSuave };
    case "admin":
      return { borde: c.texto, fondo: c.fondo };
    default:
      return { borde: c.textoSecundario, fondo: c.fondo };
  }
}

function Pildora({
  texto,
  activa,
  etiqueta,
  rol,
  comprimible,
  alPulsar,
}: {
  texto: string;
  activa: boolean;
  etiqueta: string;
  /** Si lleva rol, la píldora se pinta con el color de ese rol. */
  rol?: RolPanel;
  /** Si no cabe, el texto se acorta con «…» en vez de saltar de línea. */
  comprimible?: boolean;
  alPulsar: () => void;
}) {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);
  const tono = rol ? tonoDeRol(colores, rol) : null;
  return (
    <Pressable
      style={[
        estilos.pildora,
        comprimible && estilos.pildoraComprimible,
        tono && { borderColor: tono.borde },
        activa && (tono ? { backgroundColor: tono.fondo } : estilos.pildoraActiva),
      ]}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: activa }}
      onPress={alPulsar}
    >
      <Texto
        numberOfLines={comprimible ? 1 : undefined}
        style={[estilos.textoPildora, activa && !tono && estilos.textoPildoraActiva]}
      >
        {/* Con color por rol, lo activo se marca también con una señal que no es solo el color */}
        {activa && tono ? `✓ ${texto}` : texto}
      </Texto>
    </Pressable>
  );
}

/** Etiqueta de rol de la tabla, con el mismo color que su filtro. */
function EtiquetaRol({ rol }: { rol: RolPanel }) {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);
  const tono = tonoDeRol(colores, rol);
  return (
    <View
      style={[estilos.etiquetaRol, { borderColor: tono.borde, backgroundColor: tono.fondo }]}
      testID={`rol-${rol}`}
    >
      <Texto style={estilos.textoEtiquetaRol}>{NOMBRE_ROL[rol]}</Texto>
    </View>
  );
}

/**
 * Filtro con pocos botones a la vista: «Todos», lo último que se eligió y un «+N más ▾» que abre la
 * lista completa (la lista la pinta la pantalla, debajo de la línea, sin ventana flotante).
 */
function FiltroCursoOAula({
  nombre,
  plural,
  textoTodos,
  etiquetaTodos,
  opciones,
  valor,
  etiquetaOpcion,
  abierto,
  alDerecha,
  alElegir,
  alAlternar,
  testID,
}: {
  nombre: string;
  plural: string;
  textoTodos: string;
  etiquetaTodos: string;
  /** Ya ordenadas: lo último elegido, delante. */
  opciones: string[];
  valor: string | null;
  etiquetaOpcion: (o: string) => string;
  abierto: boolean;
  /** Pega el filtro al borde derecho de su columna (pantalla ancha, sin hueco a la derecha). */
  alDerecha?: boolean;
  alElegir: (o: string | null) => void;
  alAlternar: () => void;
  testID: string;
}) {
  const estilos = useEstilos(crearEstilos);
  const visibles = opciones.slice(0, MAX_VISIBLES);
  const resto = opciones.length - visibles.length;
  return (
    <View style={[estilos.filaFiltroUna, alDerecha && estilos.filaAlDerecha]}>
      <Texto style={estilos.etiquetaFiltro}>{nombre}:</Texto>
      <Pildora
        texto={textoTodos}
        activa={valor === null}
        etiqueta={etiquetaTodos}
        alPulsar={() => alElegir(null)}
      />
      {visibles.map((o) => (
        <Pildora
          key={o}
          texto={o}
          activa={valor === o}
          etiqueta={etiquetaOpcion(o)}
          comprimible
          alPulsar={() => alElegir(o)}
        />
      ))}
      {resto > 0 && (
        <Pressable
          style={[estilos.botonMas, abierto && estilos.botonMasAbierto]}
          accessibilityRole="button"
          accessibilityLabel={`${abierto ? "Ocultar" : "Ver"} todos los ${plural} (${resto} más)`}
          accessibilityState={{ expanded: abierto }}
          testID={testID}
          onPress={alAlternar}
        >
          <Texto style={estilos.textoMas}>{`+${resto} ${abierto ? "▴" : "▾"}`}</Texto>
        </Pressable>
      )}
    </View>
  );
}

function ListaCompleta({
  titulo,
  opciones,
  valor,
  etiquetaOpcion,
  alElegir,
  testID,
}: {
  titulo: string;
  opciones: string[];
  valor: string | null;
  etiquetaOpcion: (o: string) => string;
  alElegir: (o: string) => void;
  testID: string;
}) {
  const estilos = useEstilos(crearEstilos);
  return (
    <View style={estilos.listaCompleta} testID={testID}>
      <Texto style={estilos.ayudaLista}>{titulo}</Texto>
      <View style={estilos.pildoras}>
        {opciones.map((o) => (
          <Pildora
            key={o}
            texto={o}
            activa={valor === o}
            etiqueta={etiquetaOpcion(o)}
            alPulsar={() => alElegir(o)}
          />
        ))}
      </View>
    </View>
  );
}

function Acceso({
  icono,
  titulo,
  detalle,
  principal,
  etiqueta,
  alPulsar,
  flecha = true,
  testID,
}: {
  icono: NombreIcono;
  titulo: string;
  detalle: string;
  principal?: "suave" | "lleno";
  etiqueta: string;
  alPulsar?: () => void;
  flecha?: boolean;
  testID: string;
}) {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);
  const lleno = principal === "lleno";
  return (
    <Pressable
      style={[
        estilos.acceso,
        principal === "suave" && estilos.accesoSuave,
        lleno && estilos.accesoLleno,
      ]}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={alPulsar ? undefined : "Todavía no está disponible"}
      testID={testID}
      onPress={alPulsar}
    >
      <View style={[estilos.cajaIcono, lleno && estilos.cajaIconoLlena]}>
        <Icono
          nombre={icono}
          color={lleno ? colores.textoSobrePrimario : colores.primario}
          tam={22}
        />
      </View>
      <View style={estilos.textoAcceso}>
        <Texto style={[estilos.tituloAcceso, lleno && estilos.textoSobreLleno]}>{titulo}</Texto>
        <Texto style={[estilos.detalleAcceso, lleno && estilos.textoSobreLleno]}>{detalle}</Texto>
      </View>
      {flecha && <Icono nombre="adelante" color={colores.primario} tam={18} />}
    </Pressable>
  );
}

function Fila({
  u,
  enTabla,
  alEditar,
}: {
  u: UsuarioPanel;
  enTabla: boolean;
  alEditar: () => void;
}) {
  const estilos = useEstilos(crearEstilos);
  const puedeEditar = u.rol !== "especialista";
  return (
    <View style={[estilos.fila, enTabla && estilos.filaTabla]} testID={`usuario-${u.id}`}>
      <Texto style={[estilos.nombre, enTabla && estilos.colUsuario]}>
        {u.activo === false ? `${u.nombre} · Inactivo` : u.nombre}
      </Texto>
      <View style={enTabla && estilos.colRol}>
        <EtiquetaRol rol={u.rol} />
      </View>
      <Texto style={[estilos.celda, enTabla && estilos.colCurso]}>
        {u.cursos.length ? u.cursos.join(", ") : "—"}
      </Texto>
      <Texto style={[estilos.celda, enTabla && estilos.colVinculos]}>{textoVinculos(u)}</Texto>
      <Texto style={[estilos.celda, enTabla && estilos.colAcceso]}>{textoAcceso(u)}</Texto>
      <Pressable
        style={[estilos.botonEditar, !puedeEditar && estilos.botonDesactivado]}
        accessibilityRole="button"
        accessibilityLabel={`Editar a ${u.nombre}`}
        accessibilityState={{ disabled: !puedeEditar }}
        accessibilityHint={puedeEditar ? undefined : "Todavía no está disponible"}
        testID={`editar-${u.id}`}
        onPress={puedeEditar ? alEditar : undefined}
      >
        <Texto style={estilos.textoEditar}>Editar</Texto>
      </Pressable>
    </View>
  );
}

export default function PanelAdministracion() {
  const { colores } = useApariencia();
  const estilos = useEstilos(crearEstilos);
  const router = useRouter();
  const sesion = useSesionOpcional();
  const { width } = useWindowDimensions();
  const enTabla = width >= ANCHO_TABLA;

  const [datos, setDatos] = useState<DatosPanel>(SIN_DATOS);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<FiltrosPanel>(SIN_FILTROS);

  // Guarda lo que devuelve listarUsuariosPanel (se llama cuando ya ha llegado la respuesta)
  const aplicar = useCallback((r: Awaited<ReturnType<typeof listarUsuariosPanel>>) => {
    if (r.success && r.data) setDatos(r.data);
    setErrorCarga(r.success ? null : ERROR_PANEL);
    setCargando(false);
  }, []);

  useEffect(() => {
    let montada = true;
    listarUsuariosPanel().then((r) => montada && aplicar(r));
    // HU-10: de paso, borra del almacenamiento las fotos y vídeos de tareas que ya no existen.
    void limpiarMultimediaHuerfana();
    return () => {
      montada = false;
    };
  }, [aplicar]);

  function reintentar() {
    setCargando(true);
    setErrorCarga(null);
    void listarUsuariosPanel().then(aplicar);
  }

  const visibles = useMemo(() => filtrarUsuarios(datos.usuarios, filtros), [datos, filtros]);

  // «+N más»: lista completa abierta (solo una a la vez) y lo último que se eligió en cada filtro
  const [abierto, setAbierto] = useState<FiltroConMas | null>(null);
  const [recientes, setRecientes] = useState<Record<FiltroConMas, string[]>>({
    curso: [],
    aula: [],
  });
  const cursos = useMemo(
    () => ordenarConRecientes(datos.cursos, recientes.curso),
    [datos.cursos, recientes.curso],
  );
  const aulas = useMemo(
    () => ordenarConRecientes(datos.aulas, recientes.aula),
    [datos.aulas, recientes.aula],
  );

  const cambiar = (cambios: Partial<FiltrosPanel>) => setFiltros((f) => ({ ...f, ...cambios }));

  function elegir(filtro: FiltroConMas, valor: string | null) {
    cambiar({ [filtro]: valor });
    if (valor !== null) {
      setRecientes((r) => ({ ...r, [filtro]: [valor, ...r[filtro].filter((x) => x !== valor)] }));
    }
    setAbierto(null);
  }
  const alternar = (filtro: FiltroConMas) => setAbierto((a) => (a === filtro ? null : filtro));
  const nombreAdmin = sesion?.sesion?.user.fullName;

  async function salir() {
    await sesion?.cerrarSesion();
    router.replace("/");
  }

  return (
    <Pantalla
      sinAyuda
      sinAccesibilidad
      titulo="Panel de Administración · Centro Escolar"
      simbolo={<Icono nombre="escudo" color={colores.primario} tam={32} />}
      derecha={
        sesion ? (
          <View style={estilos.cabeceraDerecha}>
            {nombreAdmin ? (
              <View style={estilos.usuario}>
                <View style={estilos.avatar}>
                  <Texto style={estilos.textoAvatar}>{iniciales(nombreAdmin)}</Texto>
                </View>
                <Texto style={estilos.nombreAdmin}>{nombreAdmin}</Texto>
              </View>
            ) : null}
            <Pressable
              style={estilos.botonSalir}
              accessibilityRole="button"
              accessibilityLabel="Cerrar sesión"
              onPress={() => void salir()}
            >
              <Icono nombre="salir" color={colores.primario} tam={22} />
              <Texto style={estilos.textoSalir}>Salir</Texto>
            </Pressable>
          </View>
        ) : null
      }
    >
      <View style={estilos.pantalla}>
        <View style={estilos.accesos}>
          <Acceso
            icono="paleta"
            titulo="1. Aulas y Clases"
            detalle="Nombre y forma/picto de las 9+ aulas"
            principal="suave"
            etiqueta="Ir a configurar aulas y clases"
            alPulsar={() => router.push("/admin/aulas")}
            testID="acceso-aulas"
          />
          <Acceso
            icono="cubiertos"
            titulo="2. Menús y Alergias"
            detalle="Dietas por alumno para Cocina"
            etiqueta="Ir a menús, dietas y alergias"
            alPulsar={() => router.push("/admin/menus")}
            testID="acceso-menus"
          />
          <Acceso
            icono="mas"
            titulo="3. Nuevo Usuario / Perfil"
            detalle="Alta de alumno, tutor, familia o cocina"
            principal="lleno"
            etiqueta="Nuevo usuario o perfil"
            flecha={false}
            alPulsar={() => router.push("/admin/usuario")}
            testID="acceso-nuevo-usuario"
          />
        </View>

        <View style={estilos.tarjetaFiltros}>
          {/* Línea 1: buscador (ancho de las tarjetas 1 y 2) y Curso (bajo la tarjeta 3) */}
          <View style={[estilos.lineaFiltros, !enTabla && estilos.lineaApilada]}>
            <View style={enTabla ? estilos.columnaDoble : undefined}>
              <View style={estilos.campoBuscar}>
                <Icono nombre="buscar" color={colores.primario} tam={18} />
                <TextInput
                  style={estilos.inputBuscar}
                  value={filtros.texto}
                  onChangeText={(t) => cambiar({ texto: t })}
                  placeholder="Buscar usuario por nombre, correo, aula o dieta…"
                  placeholderTextColor={colores.textoSecundario}
                  accessibilityLabel="Buscar usuario por nombre, correo, aula o dieta"
                  testID="buscar-usuario"
                />
              </View>
            </View>
            <View style={enTabla ? estilos.columnaSimple : undefined}>
              <FiltroCursoOAula
                nombre="Curso"
                plural="cursos"
                textoTodos="Todos"
                etiquetaTodos="Mostrar todos los cursos"
                opciones={cursos}
                valor={filtros.curso}
                etiquetaOpcion={(c) => `Solo el curso ${c}`}
                abierto={abierto === "curso"}
                alDerecha={enTabla}
                alElegir={(v) => elegir("curso", v)}
                alAlternar={() => alternar("curso")}
                testID="mas-cursos"
              />
            </View>
          </View>
          {abierto === "curso" && (
            <ListaCompleta
              titulo="Todos los cursos"
              opciones={cursos}
              valor={filtros.curso}
              etiquetaOpcion={(c) => `Solo el curso ${c}`}
              alElegir={(v) => elegir("curso", v)}
              testID="lista-cursos"
            />
          )}

          {/* Línea 2: Rol (ancho de las tarjetas 1 y 2) y Aula (bajo la tarjeta 3) */}
          <View style={[estilos.lineaFiltros, !enTabla && estilos.lineaApilada]}>
            <View style={enTabla ? estilos.columnaDoble : undefined}>
              <View style={estilos.filaFiltro}>
                <Texto style={estilos.etiquetaFiltro}>Rol:</Texto>
                <Pildora
                  texto={`Todos (${datos.usuarios.length})`}
                  activa={filtros.rol === null}
                  etiqueta="Mostrar todos los roles"
                  alPulsar={() => cambiar({ rol: null })}
                />
                {FILTROS_ROL.map((r) => (
                  <Pildora
                    key={r.id}
                    texto={r.nombre}
                    activa={filtros.rol === r.id}
                    etiqueta={`Solo ${r.nombre.toLowerCase()}`}
                    rol={r.id}
                    alPulsar={() => cambiar({ rol: r.id })}
                  />
                ))}
              </View>
            </View>
            <View style={enTabla ? estilos.columnaSimple : undefined}>
              <FiltroCursoOAula
                nombre="Aula"
                plural="aulas"
                textoTodos="Todas"
                etiquetaTodos="Mostrar todas las aulas"
                opciones={aulas}
                valor={filtros.aula}
                etiquetaOpcion={(a) => `Solo el aula ${a}`}
                abierto={abierto === "aula"}
                alDerecha={enTabla}
                alElegir={(v) => elegir("aula", v)}
                alAlternar={() => alternar("aula")}
                testID="mas-aulas"
              />
            </View>
          </View>
          {abierto === "aula" && (
            <ListaCompleta
              titulo="Todas las aulas"
              opciones={aulas}
              valor={filtros.aula}
              etiquetaOpcion={(a) => `Solo el aula ${a}`}
              alElegir={(v) => elegir("aula", v)}
              testID="lista-aulas"
            />
          )}
        </View>

        {cargando && <Texto style={estilos.estado}>Cargando usuarios…</Texto>}

        {errorCarga && (
          <View style={estilos.filaError}>
            <Icono nombre="alerta" color={colores.peligro} tam={22} />
            <Texto style={estilos.error} accessibilityRole="alert">
              {errorCarga}
            </Texto>
            <Pressable
              style={estilos.botonEditar}
              accessibilityRole="button"
              accessibilityLabel="Reintentar la carga"
              onPress={reintentar}
            >
              <Texto style={estilos.textoEditar}>Reintentar</Texto>
            </Pressable>
          </View>
        )}

        {!cargando && !errorCarga && visibles.length === 0 && (
          <Texto style={estilos.estado}>
            {datos.usuarios.length === 0
              ? "Todavía no hay usuarios."
              : "Ningún usuario coincide con la búsqueda."}
          </Texto>
        )}

        {!cargando && !errorCarga && visibles.length > 0 && (
          <ScrollView contentContainerStyle={estilos.lista}>
            {enTabla && (
              <View style={[estilos.fila, estilos.filaTabla, estilos.cabeceraTabla]}>
                <Texto style={[estilos.titulo, estilos.colUsuario]}>USUARIO</Texto>
                <Texto style={[estilos.titulo, estilos.colRol]}>ROL</Texto>
                <Texto style={[estilos.titulo, estilos.colCurso]}>CURSO</Texto>
                <Texto style={[estilos.titulo, estilos.colVinculos]}>
                  AULA Y VÍNCULOS (TUTOR / FAMILIA)
                </Texto>
                <Texto style={[estilos.titulo, estilos.colAcceso]}>MENÚ / ACCESO</Texto>
                <View style={estilos.huecoEditar} />
              </View>
            )}
            {visibles.map((u) => (
              <Fila
                key={u.id}
                u={u}
                enTabla={enTabla}
                alEditar={() => router.push(`/admin/usuario?id=${u.id}&rol=${u.rol}`)}
              />
            ))}
          </ScrollView>
        )}
      </View>
    </Pantalla>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: c.fondo, padding: 12, gap: 10 },
    cabeceraDerecha: { flexDirection: "row", alignItems: "center", gap: 10 },
    usuario: { flexDirection: "row", alignItems: "center", gap: 8 },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: c.primario,
    },
    textoAvatar: { fontSize: 14, fontWeight: "700", color: c.textoSobrePrimario },
    nombreAdmin: { fontSize: 16, fontWeight: "700", color: c.texto },
    botonSalir: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.primario,
    },
    textoSalir: { fontSize: 16, fontWeight: "700", color: c.primario },

    accesos: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    acceso: {
      flexGrow: 1,
      flexBasis: 240,
      minHeight: 64,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    accesoSuave: { borderColor: c.primario, backgroundColor: c.superficieDestacada },
    accesoLleno: { borderColor: c.primario, backgroundColor: c.primario },
    cajaIcono: {
      width: 42,
      height: 42,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: c.superficieDestacada,
    },
    cajaIconoLlena: { backgroundColor: "rgba(255,255,255,0.18)" },
    textoAcceso: { flex: 1 },
    tituloAcceso: { fontSize: 16, fontWeight: "700", color: c.texto },
    detalleAcceso: { fontSize: 14, color: c.textoSecundario },
    textoSobreLleno: { color: c.textoSobrePrimario },

    tarjetaFiltros: {
      gap: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    campoBuscar: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: c.primario,
      backgroundColor: c.fondo,
    },
    inputBuscar: { flex: 1, minHeight: 40, fontSize: 16, color: c.texto },
    lineaFiltros: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    lineaApilada: { flexDirection: "column", alignItems: "stretch" },
    // Mismas proporciones que las tres tarjetas de arriba: 2 columnas + 1
    columnaDoble: { flex: 2 },
    columnaSimple: { flex: 1 },
    filaFiltro: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
    // Curso y Aula: siempre en una línea; la opción a la vista se acorta si no cabe
    filaFiltroUna: { flexDirection: "row", alignItems: "center", flexWrap: "nowrap", gap: 6 },
    filaAlDerecha: { justifyContent: "flex-end" },
    pildoraComprimible: { flexShrink: 1, minWidth: 0 },
    pildoras: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    botonMas: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 12,
      borderRadius: 22,
      borderWidth: 2,
      borderStyle: "dashed",
      borderColor: c.primario,
      backgroundColor: c.superficie,
    },
    botonMasAbierto: { borderStyle: "solid", backgroundColor: c.superficieDestacada },
    textoMas: { fontSize: 15, fontWeight: "700", color: c.primario },
    listaCompleta: {
      gap: 8,
      padding: 10,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: c.primario,
      backgroundColor: c.superficieDestacada,
    },
    ayudaLista: { fontSize: 14, fontWeight: "700", color: c.texto },
    etiquetaRol: {
      alignSelf: "flex-start",
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 14,
      borderWidth: 2,
    },
    textoEtiquetaRol: { fontSize: 14, fontWeight: "700", color: c.texto },
    etiquetaFiltro: { fontSize: 15, fontWeight: "700", color: c.texto },
    pildora: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 14,
      borderRadius: 22,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    pildoraActiva: { borderColor: c.primario, backgroundColor: c.primario },
    textoPildora: { fontSize: 15, fontWeight: "700", color: c.texto },
    textoPildoraActiva: { color: c.textoSobrePrimario },

    estado: { fontSize: 18, color: c.textoSecundario },
    filaError: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" },
    error: { fontSize: 16, fontWeight: "700", color: c.peligro },

    lista: { gap: 8, paddingBottom: 24 },
    fila: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    filaTabla: { flexWrap: "nowrap", gap: 12 },
    cabeceraTabla: { borderWidth: 0, backgroundColor: c.fondo, paddingVertical: 4 },
    titulo: { fontSize: 13, fontWeight: "700", color: c.textoSecundario },
    nombre: { fontSize: 17, fontWeight: "700", color: c.texto, minWidth: 160 },
    celda: { fontSize: 15, color: c.texto },
    colUsuario: { flex: 1.3 },
    colRol: { flex: 1 },
    colCurso: { flex: 0.9 },
    colVinculos: { flex: 2.4 },
    colAcceso: { flex: 1.5 },
    huecoEditar: { width: 96 },
    botonEditar: {
      minHeight: 48,
      minWidth: 96,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: c.primario,
      backgroundColor: c.superficie,
    },
    botonDesactivado: { opacity: 0.45 },
    textoEditar: { fontSize: 16, fontWeight: "700", color: c.primario },
  });
