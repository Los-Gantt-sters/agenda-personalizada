// Tamaño y forma de los botones de un adulto (tutor, familia...) según sus Preferencias: los de la
// barra de abajo, las tarjetas de su panel y «Salir». Con lo de siempre («Grande» y «Redondeados»)
// todo queda como en los bocetos. Al alumnado no le cambia nada: sus pantallas van sin scroll y ya
// están medidas para que quepan.
import { useMemo } from "react";

import { usePreferenciasOpcional } from "../preferencias/PreferenciasProvider";
import { FORMAS_BOTON, PREFERENCIAS_POR_DEFECTO, TAMANOS_BOTON } from "../preferencias/opciones";
import { useSesionOpcional } from "../sesion/SesionProvider";

export interface BotonesAdulto {
  /** Cuánto crecen o menguan respecto a los de siempre (1 = igual). */
  escala: number;
  /** Radio de un botón cuyo radio de siempre es `base`. */
  radioBoton: (base: number) => number;
  /** Radio de una tarjeta cuyo radio de siempre es `base`. */
  radioTarjeta: (base: number) => number;
}

/** Medidas de los botones de quien tiene la sesión; sin sesión de adulto, las de siempre. */
export function useBotonesAdulto(): BotonesAdulto {
  const preferencias = usePreferenciasOpcional()?.preferencias;
  const rol = useSesionOpcional()?.sesion?.user.role;
  const adulto = rol !== undefined && rol !== "estudiante";
  const tamano = adulto ? preferencias?.tamanoBoton : undefined;
  const forma = adulto ? preferencias?.forma : undefined;

  return useMemo(() => {
    const deSiempre = TAMANOS_BOTON[PREFERENCIAS_POR_DEFECTO.tamanoBoton].escala;
    const escala = tamano ? Math.round((TAMANOS_BOTON[tamano].escala / deSiempre) * 100) / 100 : 1;
    const otraForma =
      forma && forma !== PREFERENCIAS_POR_DEFECTO.forma ? FORMAS_BOTON[forma] : null;
    return {
      escala,
      radioBoton: (base) => (otraForma ? otraForma.radioBoton : base),
      radioTarjeta: (base) => (otraForma ? otraForma.radioTarjeta : base),
    };
  }, [tamano, forma]);
}
