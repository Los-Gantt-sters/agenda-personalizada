/**
 * Icono de un aula en las pantallas 35 y 36 del tutor (SCRUM-305): su pictograma o imagen propia
 * si el administrador le puso uno en la 48b y, si no, su forma geométrica.
 */

import React from "react";
import { Image } from "react-native";
import { FormaClase } from "../../ui";
import type { AulaTutor } from "./datosAulasTutor";

export function IconoAulaTutor({ aula, tam }: { aula: AulaTutor; tam: number }) {
  if (aula.iconoUrl) {
    return (
      <Image
        source={{ uri: aula.iconoUrl }}
        style={{ width: tam, height: tam }}
        resizeMode="contain"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID={`icono-aula-${aula.id}`}
      />
    );
  }
  return <FormaClase claseId={aula.forma ?? aula.id} simbolo={aula.simbolo} tam={tam} />;
}
