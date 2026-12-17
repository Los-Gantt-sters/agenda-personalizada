// Ficha de usuario (pantalla 50b, SCRUM-277): administración da de alta alumnos, tutores, familias y
// admins, y los edita desde «Editar» de la 48 (?id=…&rol=…; el rol no se cambia). Los datos y el
// guardado están en fichaUsuarioService. Sin ventanas emergentes ni scroll.
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import {
  ERROR_CONTRASENA_CORTA,
  LONGITUD_MINIMA_CONTRASENA,
  ROLES_FICHA,
  validarFicha,
} from "../../src/componentes/administracion/fichaUsuario";
import { FormularioUsuario } from "../../src/componentes/administracion/FormularioUsuario";
import { Pantalla } from "../../src/pantalla";
import {
  cargarFicha,
  cargarListasFicha,
  eliminarAlumnoFicha,
  fichaVacia,
  guardarFicha,
  ponerContrasenaTemporal,
  type FichaUsuario,
  type ListasFicha,
  type RolFicha,
} from "../../src/servicios/fichaUsuarioService";
import type { Paleta } from "../../src/temas";
import { Icono, Texto, useApariencia, useEstilos } from "../../src/ui";

export default function FichaDeUsuario() {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  const router = useRouter();
  const { id, rol: rolParam } = useLocalSearchParams<{ id?: string; rol?: string }>();
  const rolEditado = ROLES_FICHA.find((r) => r.id === rolParam)?.id;
  const editando = id && rolEditado ? { id, rol: rolEditado } : null;
  const idEditado = editando?.id;
  const [aviso, setAviso] = useState<string | null>(null);
  const [listas, setListas] = useState<ListasFicha | null>(null);
  const [ficha, setFicha] = useState<FichaUsuario | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  // El estado no cambia a tiempo entre dos toques muy seguidos: la referencia sí
  const enCurso = useRef(false);

  useEffect(() => {
    let montada = true;
    async function cargar() {
      const r = await cargarListasFicha();
      if (!montada) return;
      if (!r.success || !r.data) return setError(r.error ?? null);
      const vacia = fichaVacia(rolEditado ?? "estudiante", r.data);
      if (!idEditado || !rolEditado) {
        setListas(r.data);
        return setFicha(vacia);
      }
      const f = await cargarFicha(idEditado, rolEditado);
      if (!montada) return;
      if (!f.success || !f.data) return setError(f.error ?? null);
      setListas(r.data);
      // Sin curso guardado se propone el activo
      setFicha({ ...f.data, cursoId: f.data.cursoId || vacia.cursoId });
    }
    void cargar();
    return () => {
      montada = false;
    };
  }, [idEditado, rolEditado]);

  function cambiar(cambios: Partial<FichaUsuario>) {
    setError(null);
    setAviso(null);
    setFicha((f) => f && { ...f, ...cambios });
  }

  function elegirRol(rol: RolFicha) {
    // Editando no se cambia de rol: vaciaría la ficha y «Guardar» daría de alta a otra persona
    if (!listas || !ficha || editando) return;
    setError(null);
    const { nombre, apellidos, email } = ficha;
    setFicha({ ...fichaVacia(rol, listas), nombre, apellidos, email });
  }

  async function guardar() {
    if (!ficha || enCurso.current) return;
    const problema = validarFicha(ficha);
    if (problema) return setError(problema);
    enCurso.current = true;
    setGuardando(true);
    const r = await guardarFicha(ficha);
    if (r.success) {
      router.replace("/admin");
      return;
    }
    enCurso.current = false;
    setGuardando(false);
    setError(r.error ?? null);
  }

  async function ponerTemporal() {
    if (!ficha?.id) return;
    setAviso(null);
    if (ficha.contrasena.length < LONGITUD_MINIMA_CONTRASENA) {
      return setError(ERROR_CONTRASENA_CORTA);
    }
    const r = await ponerContrasenaTemporal(ficha.id, ficha.contrasena);
    if (!r.success) return setError(r.error ?? null);
    setError(null);
    setAviso("Contraseña temporal puesta. La cambiará la próxima vez que entre.");
  }

  async function eliminar() {
    if (!ficha?.id || ficha.rol !== "estudiante" || enCurso.current) return;
    enCurso.current = true;
    setGuardando(true);
    setError(null);
    setAviso(null);
    const r = await eliminarAlumnoFicha(ficha.id);
    if (r.success) {
      router.replace("/admin");
      return;
    }
    enCurso.current = false;
    setGuardando(false);
    setConfirmandoEliminar(false);
    setError(r.error ?? null);
  }

  const puedeEliminarAlumno = Boolean(editando?.rol === "estudiante" && ficha?.id);
  const nombreAlumno =
    [ficha?.nombre, ficha?.apellidos].filter(Boolean).join(" ").trim() || "este alumno";
  const roles = editando ? ROLES_FICHA.filter((r) => r.id === editando.rol) : ROLES_FICHA;

  return (
    <Pantalla
      sinAyuda
      sinAccesibilidad
      titulo={
        editando
          ? "Administración · Ficha y configuración de usuario"
          : "Administración · Nuevo usuario"
      }
      simbolo={<Icono nombre="persona" color={colores.primario} tam={36} />}
      alAdelante={ficha && !guardando ? () => void guardar() : null}
      textoAdelante="Guardar usuario"
      etiquetaAdelante="Guardar usuario"
    >
      <View style={e.pantalla}>
        {error && (
          <View style={e.filaError}>
            <Icono nombre="alerta" color={colores.peligro} tam={22} />
            <Texto style={e.error} accessibilityRole="alert">
              {error}
            </Texto>
          </View>
        )}
        {aviso && (
          <Texto style={e.estado} accessibilityLiveRegion="polite">
            {aviso}
          </Texto>
        )}
        {!ficha && !error && <Texto style={e.estado}>Cargando…</Texto>}
        {ficha && listas && (
          <View style={e.tarjeta}>
            <View style={e.roles}>
              <Texto style={e.titulo}>Tipo de perfil</Texto>
              {roles.map((r) => (
                <Pressable
                  key={r.id}
                  style={[e.rol, ficha.rol === r.id && e.rolElegido]}
                  accessibilityRole="button"
                  accessibilityLabel={editando ? r.nombre : `Rol: ${r.nombre}`}
                  accessibilityState={{ selected: ficha.rol === r.id }}
                  onPress={() => elegirRol(r.id)}
                >
                  <Texto style={e.textoRol}>{r.nombre}</Texto>
                </Pressable>
              ))}
            </View>
            <FormularioUsuario
              ficha={ficha}
              listas={listas}
              alCambiar={cambiar}
              alPonerTemporal={() => void ponerTemporal()}
            />
            {puedeEliminarAlumno && (
              <View style={e.zonaEliminar}>
                {confirmandoEliminar ? (
                  <>
                    <Texto style={e.textoConfirmar} accessibilityLiveRegion="polite">
                      {`¿Eliminar definitivamente a ${nombreAlumno}? Se borrarán su ficha, su agenda y su acceso.`}
                    </Texto>
                    <View style={e.botonesConfirmar}>
                      <Pressable
                        style={e.botonCancelar}
                        accessibilityRole="button"
                        accessibilityLabel="Cancelar eliminación"
                        disabled={guardando}
                        onPress={() => setConfirmandoEliminar(false)}
                      >
                        <Texto style={e.textoCancelar}>Cancelar</Texto>
                      </Pressable>
                      <Pressable
                        style={e.botonConfirmarEliminar}
                        accessibilityRole="button"
                        accessibilityLabel="Confirmar eliminación"
                        disabled={guardando}
                        onPress={() => void eliminar()}
                      >
                        <Texto style={e.textoConfirmarEliminar}>Confirmar eliminación</Texto>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <Pressable
                    style={e.botonEliminar}
                    accessibilityRole="button"
                    accessibilityLabel="Eliminar alumno"
                    disabled={guardando}
                    onPress={() => {
                      setError(null);
                      setAviso(null);
                      setConfirmandoEliminar(true);
                    }}
                  >
                    <Icono nombre="cerrar" color={colores.peligro} tam={18} />
                    <Texto style={e.textoEliminar}>Eliminar alumno</Texto>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
      </View>
    </Pantalla>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    pantalla: {
      flex: 1,
      justifyContent: "center",
      padding: 12,
      gap: 8,
      backgroundColor: c.fondo,
    },
    filaError: { flexDirection: "row", alignItems: "center", gap: 8 },
    error: { flexShrink: 1, fontSize: 18, fontWeight: "700", color: c.peligro },
    estado: { fontSize: 18, color: c.texto },
    tarjeta: {
      gap: 8,
      padding: 14,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    roles: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
    titulo: { flex: 1, minWidth: 160, fontSize: 17, fontWeight: "700", color: c.texto },
    rol: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 16,
      borderRadius: 999,
      borderWidth: 2,
      borderColor: c.borde,
    },
    rolElegido: { borderColor: c.primario, backgroundColor: c.superficieDestacada },
    textoRol: { fontSize: 15, fontWeight: "700", color: c.texto },
    zonaEliminar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 10,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: c.borde,
    },
    botonEliminar: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.peligro,
      backgroundColor: c.superficie,
    },
    textoEliminar: { fontSize: 15, fontWeight: "700", color: c.peligro },
    textoConfirmar: {
      flex: 1,
      minWidth: 240,
      fontSize: 15,
      fontWeight: "700",
      color: c.peligro,
    },
    botonesConfirmar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
    botonCancelar: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    textoCancelar: { fontSize: 15, fontWeight: "700", color: c.texto },
    botonConfirmarEliminar: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.peligro,
      backgroundColor: c.peligroSuave,
    },
    textoConfirmarEliminar: { fontSize: 15, fontWeight: "700", color: c.texto },
  });
