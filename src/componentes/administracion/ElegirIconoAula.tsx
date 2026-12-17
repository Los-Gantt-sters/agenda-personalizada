// Elegir el icono de un aula (pantalla 48b · «Cambiar icono»): una forma geométrica, un pictograma
// de ARASAAC buscado por palabra o una imagen subida desde el ordenador (recuadro «+», como en
// «Mi biblioteca de pictogramas»). Sin ventanas emergentes: ocupa la pantalla entera y «Atrás» (de
// la barra de abajo) vuelve a la lista sin cambiar nada.
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { useBuscadorPictogramas } from "../../arasaac";
import { seleccionarArchivoImagenPropio } from "../../servicios/bibliotecaPictogramasService";
import { borrarIconosAula, subirIconoAula } from "../../servicios/iconosAulasService";
import type { Paleta } from "../../temas";
import { Texto, useApariencia, useEstilos } from "../../ui";
import { FORMAS_AULA } from "./formasAula";
import { IconoAula } from "./IconoAula";

export interface IconoElegido {
  iconoForma: string;
  iconoUrl: string | null;
}

export function ElegirIconoAula(props: { alElegir: (icono: IconoElegido) => void }) {
  const estilos = useEstilos(crearEstilos);
  const { colores } = useApariencia();
  const [busqueda, setBusqueda] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [errorSubida, setErrorSubida] = useState<string | null>(null);
  const pictogramas = useBuscadorPictogramas(busqueda, { limite: 12 });
  // Si se vuelve con «Atrás» mientras sube, la imagen ya no se pone en el aula
  const montado = useRef(true);
  useEffect(
    () => () => {
      montado.current = false;
    },
    [],
  );

  async function subirDelOrdenador() {
    if (subiendo) return;
    setErrorSubida(null);
    const elegido = await seleccionarArchivoImagenPropio();
    if (!elegido || !montado.current) return;
    setSubiendo(true);
    const r = await subirIconoAula(elegido.archivo);
    if (!montado.current) {
      if ("url" in r) void borrarIconosAula([r.url]);
      return;
    }
    setSubiendo(false);
    if ("error" in r) {
      setErrorSubida(r.error);
      return;
    }
    props.alElegir({ iconoForma: "tri", iconoUrl: r.url });
  }

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      <Texto style={estilos.titulo}>Formas</Texto>
      <View style={estilos.rejilla}>
        {FORMAS_AULA.map((f) => (
          <Pressable
            key={f.id}
            style={estilos.opcion}
            accessibilityRole="button"
            accessibilityLabel={`Forma ${f.nombre}`}
            testID={`forma-aula-${f.id}`}
            onPress={() => props.alElegir({ iconoForma: f.id, iconoUrl: null })}
          >
            <IconoAula iconoForma={f.id} tam={48} />
            <Texto style={estilos.nombreOpcion}>{f.nombre}</Texto>
          </Pressable>
        ))}
      </View>

      <Texto style={estilos.titulo}>Pictograma de ARASAAC</Texto>
      <TextInput
        style={estilos.campo}
        value={busqueda}
        onChangeText={setBusqueda}
        placeholder="Busca una palabra (por ejemplo: sol, luna, casa)"
        placeholderTextColor={colores.textoSecundario}
        accessibilityLabel="Buscar un pictograma de ARASAAC"
        testID="buscar-pictograma-aula"
      />
      {pictogramas.estado === "cargando" && <Texto style={estilos.ayuda}>Buscando…</Texto>}
      {pictogramas.estado === "error" && (
        <Texto style={estilos.error} accessibilityRole="alert">
          No se ha podido buscar ahora. Prueba otra vez o sube una imagen desde el ordenador.
        </Texto>
      )}
      {pictogramas.estado === "listo" && pictogramas.resultados.length === 0 && (
        <Texto style={estilos.ayuda}>No hay pictogramas con esa palabra.</Texto>
      )}
      <View style={estilos.rejilla}>
        {pictogramas.resultados.map((p) => (
          <Pressable
            key={p.id}
            style={estilos.opcion}
            accessibilityRole="button"
            accessibilityLabel={`Pictograma ${p.palabraClave}`}
            testID={`pictograma-aula-${p.id}`}
            onPress={() => props.alElegir({ iconoForma: "tri", iconoUrl: p.urlImagen })}
          >
            <IconoAula iconoUrl={p.urlImagen} tam={64} />
            <Texto style={estilos.nombreOpcion}>{p.palabraClave}</Texto>
          </Pressable>
        ))}
      </View>

      <Texto style={estilos.titulo}>Imagen del ordenador</Texto>
      <View style={estilos.filaSubida}>
        <Pressable
          style={({ pressed }) => [
            estilos.recuadroMas,
            (pressed || subiendo) && estilos.recuadroPulsado,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Subir una imagen desde el ordenador"
          accessibilityState={{ disabled: subiendo, busy: subiendo }}
          disabled={subiendo}
          testID="subir-imagen-aula"
          onPress={() => void subirDelOrdenador()}
        >
          {subiendo ? (
            <ActivityIndicator color={colores.primario} accessibilityLabel="Subiendo" />
          ) : (
            <>
              <Texto style={estilos.simboloMas}>+</Texto>
              <Texto style={estilos.textoSubir}>Subir</Texto>
            </>
          )}
        </Pressable>
        <View style={estilos.textosSubida}>
          <Texto style={estilos.ayuda} accessibilityLiveRegion="polite">
            {subiendo
              ? "Subiendo la imagen…"
              : "Pulsa «+» y elige una imagen de tu ordenador (JPG, PNG o WebP). Se pondrá como icono del aula."}
          </Texto>
          {errorSubida && (
            <Texto style={estilos.error} accessibilityRole="alert" testID="error-subir-imagen-aula">
              {errorSubida}
            </Texto>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    contenido: { padding: 16, gap: 12, paddingBottom: 32 },
    titulo: { fontSize: 20, fontWeight: "700", color: c.texto, marginTop: 8 },
    rejilla: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    opcion: {
      width: 130,
      minHeight: 110,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      padding: 10,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
    },
    nombreOpcion: { fontSize: 15, fontWeight: "700", color: c.texto, textAlign: "center" },
    campo: {
      minHeight: 52,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: c.borde,
      backgroundColor: c.superficie,
      color: c.texto,
      fontSize: 18,
    },
    ayuda: { fontSize: 15, color: c.textoSecundario },
    error: { fontSize: 16, fontWeight: "700", color: c.peligro },
    filaSubida: { flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" },
    recuadroMas: {
      width: 110,
      height: 110,
      borderRadius: 12,
      borderWidth: 3,
      borderStyle: "dashed",
      borderColor: c.primario,
      backgroundColor: c.superficie,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
    },
    recuadroPulsado: { backgroundColor: c.superficieDestacada },
    simboloMas: { fontSize: 36, lineHeight: 40, fontWeight: "700", color: c.primario },
    textoSubir: { fontSize: 15, fontWeight: "700", color: c.primario },
    textosSubida: { flex: 1, minWidth: 220, gap: 6 },
  });
