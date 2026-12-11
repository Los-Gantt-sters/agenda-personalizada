// Campos de la ficha de usuario (pantalla 50b, SCRUM-277): cambian según el rol, como en el boceto.
// Lo que se elige de una lista va en desplegable; lo que depende del rol sale fijo, con candado.
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { FichaUsuario, ListasFicha } from "../../servicios/fichaUsuarioService";
import type { Paleta } from "../../temas";
import { Icono, Texto, useApariencia, useEstilos } from "../../ui";
import { Desplegable, type DesplegableProps } from "./Desplegable";
import { AVATARES, generarContrasenaTemporal } from "./fichaUsuario";
import { ALERGENOS_FIJOS, TIPOS_MENU } from "./menus";

export interface FormularioUsuarioProps {
  ficha: FichaUsuario;
  listas: ListasFicha;
  alCambiar: (cambios: Partial<FichaUsuario>) => void;
}

const ESTADOS = [
  { id: "activo", nombre: "Activo" },
  { id: "inactivo", nombre: "Inactivo" },
];

function Campo({
  etiqueta,
  valor,
  alCambiar,
  ejemplo,
  correo,
}: {
  etiqueta: string;
  valor: string;
  alCambiar: (valor: string) => void;
  ejemplo: string;
  correo?: boolean;
}) {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  return (
    <View style={e.columna}>
      <Texto style={e.etiqueta}>{etiqueta}</Texto>
      <TextInput
        style={e.entrada}
        accessibilityLabel={etiqueta}
        value={valor}
        onChangeText={alCambiar}
        placeholder={ejemplo}
        placeholderTextColor={colores.textoSecundario}
        autoCapitalize={correo ? "none" : "words"}
        autoCorrect={false}
        keyboardType={correo ? "email-address" : "default"}
      />
    </View>
  );
}

function Fijo({ etiqueta, texto }: { etiqueta: string; texto: string }) {
  const { colores } = useApariencia();
  const e = useEstilos(crearEstilos);
  return (
    <View style={e.columna}>
      <Texto style={e.etiqueta}>{etiqueta}</Texto>
      <View style={e.fijo}>
        <Icono nombre="candado" color={colores.textoSecundario} tam={16} />
        <Texto style={e.textoFijo}>{texto}</Texto>
      </View>
    </View>
  );
}

export function FormularioUsuario({ ficha, listas, alCambiar }: FormularioUsuarioProps) {
  const e = useEstilos(crearEstilos);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [otra, setOtra] = useState("");
  const { rol } = ficha;

  /** Desplegable de un solo valor; solo hay uno abierto a la vez. */
  const lista = (
    etiqueta: string,
    props: Pick<DesplegableProps, "opciones" | "elegidos" | "alCambiar" | "vacio"> &
      Partial<DesplegableProps>,
  ) => (
    <Desplegable
      etiqueta={etiqueta}
      abierto={abierto === etiqueta}
      alAbrir={(abrir) => setAbierto(abrir ? etiqueta : null)}
      {...props}
    />
  );

  const uno = (valor: string) => (valor ? [valor] : []);

  const fila = (hijos: ReactNode, nombres: string[]) => (
    <View style={[e.fila, nombres.includes(abierto ?? "") && e.encima]}>{hijos}</View>
  );

  function anadirAlergia() {
    const nueva = otra.trim();
    if (nueva && !ficha.alergias.includes(nueva)) {
      alCambiar({ alergias: [...ficha.alergias, nueva] });
    }
    setOtra("");
  }

  const curso = lista("Curso escolar", {
    opciones: listas.cursos,
    elegidos: uno(ficha.cursoId),
    alCambiar: ([cursoId]) => alCambiar({ cursoId }),
    vacio: "Elige un curso…",
  });
  const estado = lista("Estado", {
    opciones: ESTADOS,
    elegidos: [ficha.activo ? "activo" : "inactivo"],
    alCambiar: ([v]) => alCambiar({ activo: v === "activo" }),
    vacio: "",
  });

  const nombre = (
    <Campo
      etiqueta={rol === "estudiante" ? "Nombre" : "Nombre y apellidos"}
      valor={ficha.nombre}
      alCambiar={(v) => alCambiar({ nombre: v })}
      ejemplo={rol === "familia" ? "Ej.: Familia García" : "Nombre"}
    />
  );

  const correo = (etiqueta: string) => (
    <Campo
      etiqueta={etiqueta}
      valor={ficha.email}
      alCambiar={(v) => alCambiar({ email: v })}
      ejemplo="nombre@ejemplo.es"
      correo
    />
  );

  const contrasena = (
    <View style={e.columna}>
      <Texto style={e.etiqueta}>Contraseña temporal</Texto>
      <View style={e.conBoton}>
        <TextInput
          style={[e.entrada, e.crece]}
          accessibilityLabel="Contraseña temporal"
          accessibilityHint="La cambiará al entrar por primera vez"
          value={ficha.contrasena}
          onChangeText={(v) => alCambiar({ contrasena: v })}
          placeholder="6 caracteres como mínimo"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable
          style={e.boton}
          accessibilityRole="button"
          accessibilityLabel="Generar una contraseña temporal"
          onPress={() => alCambiar({ contrasena: generarContrasenaTemporal() })}
        >
          <Texto style={e.textoBoton}>Generar</Texto>
        </Pressable>
      </View>
    </View>
  );

  const acceso = <Fijo etiqueta="Método de acceso" texto="Correo electrónico y contraseña" />;

  if (rol === "estudiante") {
    const avatares = AVATARES.some((a) => a.id === ficha.icono)
      ? AVATARES
      : [...AVATARES, ...uno(ficha.icono).map((id) => ({ id, nombre: id }))];
    return (
      <>
        {fila(
          <>
            {nombre}
            <Campo
              etiqueta="Apellidos"
              valor={ficha.apellidos}
              alCambiar={(v) => alCambiar({ apellidos: v })}
              ejemplo="Apellidos"
            />
            {curso}
            {estado}
          </>,
          ["Curso escolar", "Estado"],
        )}
        {fila(
          <>
            {lista("Tutor / Docente asignado", {
              opciones: listas.tutores,
              elegidos: uno(ficha.tutorId),
              alCambiar: ([tutorId]) => alCambiar({ tutorId }),
              vacio: "Elige un tutor dado de alta…",
            })}
            {lista("Familia vinculada", {
              opciones: [{ id: "", nombre: "Sin familia vinculada" }, ...listas.familias],
              elegidos: [ficha.familiaId],
              alCambiar: ([familiaId]) => alCambiar({ familiaId }),
              vacio: "Sin familia vinculada",
            })}
          </>,
          ["Tutor / Docente asignado", "Familia vinculada"],
        )}
        {fila(
          <>
            {lista("Aula asignada", {
              opciones: listas.aulas,
              elegidos: uno(ficha.aulaId),
              alCambiar: ([aulaId]) => alCambiar({ aulaId }),
              vacio: "Elige un aula…",
            })}
            {lista("Avatar", {
              opciones: avatares,
              elegidos: uno(ficha.icono),
              alCambiar: ([icono]) => alCambiar({ icono }),
              vacio: "Elige un avatar…",
              haciaArriba: true,
            })}
          </>,
          ["Aula asignada", "Avatar"],
        )}
        {fila(
          <>
            {lista("Menú de comedor", {
              opciones: TIPOS_MENU,
              elegidos: [ficha.dieta],
              alCambiar: ([dieta]) => alCambiar({ dieta: dieta as FichaUsuario["dieta"] }),
              vacio: "Normal",
              haciaArriba: true,
            })}
            {lista("Alergias", {
              opciones: ALERGENOS_FIJOS,
              elegidos: ficha.alergias,
              alCambiar: (alergias) => alCambiar({ alergias }),
              vacio: "Sin alergias registradas",
              multiple: true,
              haciaArriba: true,
              extra: (
                <View style={e.conBoton}>
                  <TextInput
                    style={[e.entrada, e.crece]}
                    accessibilityLabel="Otra alergia"
                    value={otra}
                    onChangeText={setOtra}
                    onSubmitEditing={anadirAlergia}
                    placeholder="Otra alergia"
                  />
                  <Pressable
                    style={e.boton}
                    accessibilityRole="button"
                    accessibilityLabel="Añadir la alergia"
                    onPress={anadirAlergia}
                  >
                    <Texto style={e.textoBoton}>Añadir</Texto>
                  </Pressable>
                </View>
              ),
            })}
          </>,
          ["Menú de comedor", "Alergias"],
        )}
        <View style={e.dibujos}>
          <Texto style={e.textoDibujos}>
            Contraseña de dibujos: no se pone aquí. La elige su tutor/a desde la ficha del alumno.
          </Texto>
          <Texto style={e.pildora}>
            {ficha.tieneDibujos ? "Ya puesta por su tutor/a" : "Pendiente del tutor/a"}
          </Texto>
        </View>
      </>
    );
  }

  if (rol === "tutor") {
    return (
      <>
        {fila(
          <>
            {nombre}
            {curso}
            {estado}
          </>,
          ["Curso escolar", "Estado"],
        )}
        {fila(
          <>
            {correo("Correo institucional")}
            {lista("Aulas asignadas", {
              opciones: listas.aulas,
              elegidos: ficha.aulaIds,
              alCambiar: (aulaIds) => alCambiar({ aulaIds }),
              vacio: "Ninguna todavía",
              multiple: true,
            })}
          </>,
          ["Aulas asignadas"],
        )}
        {fila(
          <>
            <Fijo etiqueta="Franja horaria de asignación" texto="Mañana: de 08:00 a 15:00" />
            {acceso}
          </>,
          [],
        )}
        {!ficha.id && fila(contrasena, [])}
      </>
    );
  }

  if (rol === "familia") {
    const alumno = listas.alumnos.find((a) => a.id === ficha.alumnoId);
    return (
      <>
        {fila(
          <>
            {nombre}
            {curso}
            {estado}
          </>,
          ["Curso escolar", "Estado"],
        )}
        {fila(
          <>
            {correo("Correo de acceso")}
            {ficha.hijos.length > 1 ? (
              <Fijo etiqueta="Alumnos vinculados" texto={ficha.hijos.join(" · ")} />
            ) : (
              lista("Alumno vinculado", {
                opciones: listas.alumnos,
                elegidos: uno(ficha.alumnoId),
                alCambiar: ([alumnoId]) => alCambiar({ alumnoId }),
                vacio: "Elige un alumno dado de alta…",
              })
            )}
          </>,
          ["Alumno vinculado"],
        )}
        {fila(
          <>
            <Fijo etiqueta="Franja horaria de asignación" texto="Tarde y hogar: de 15:00 a 08:00" />
            {acceso}
          </>,
          [],
        )}
        {fila(
          <>
            {!ficha.id && contrasena}
            <Fijo
              etiqueta="Tutor de referencia"
              texto={alumno?.tutor ?? "Se rellena al elegir el alumno"}
            />
          </>,
          [],
        )}
      </>
    );
  }

  return (
    <>
      {fila(
        <>
          {nombre}
          {estado}
        </>,
        ["Estado"],
      )}
      {fila(
        <>
          {correo("Correo institucional")}
          <Fijo
            etiqueta="Ámbito de responsabilidad"
            texto="Permisos totales: administración y Cocina"
          />
        </>,
        [],
      )}
      {fila(
        <>
          {acceso}
          {!ficha.id && contrasena}
        </>,
        [],
      )}
    </>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    fila: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    encima: { zIndex: 10 },
    columna: { flex: 1, minWidth: 220, gap: 2 },
    crece: { flex: 1 },
    etiqueta: { fontSize: 14, fontWeight: "700", color: c.texto },
    entrada: {
      minHeight: 48,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
      fontSize: 16,
      color: c.texto,
    },
    fijo: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderStyle: "dashed",
      borderColor: c.borde,
    },
    textoFijo: { flexShrink: 1, fontSize: 16, color: c.textoSecundario },
    conBoton: { flexDirection: "row", gap: 8 },
    boton: {
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.primario,
    },
    textoBoton: { fontSize: 15, fontWeight: "700", color: c.primario },
    dibujos: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 10,
      padding: 10,
      borderRadius: 12,
      borderWidth: 2,
      borderStyle: "dashed",
      borderColor: c.borde,
    },
    textoDibujos: { flex: 1, minWidth: 220, fontSize: 15, color: c.texto },
    pildora: { fontSize: 14, fontWeight: "700", color: c.primario },
  });
