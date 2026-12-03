// Preferencias de apariencia del estudiante activo (RI3.1). El tema vive en TemaProvider (T-04.1);
// aquí se guarda todo lo demás (letra, botones, forma, formato 17, locución, vistaAgenda 24,
// tareasVisibles 24, reloj y avisoPrevio 25, ayudas 26 y barrido por pulsadores) y se sincroniza
// también con MotorBarridoProvider cuando está montado.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useMotorBarridoOpcional } from "../componentes/barrido-pulsadores/MotorBarridoProvider";
import {
  cargarPreferenciasPersistidas,
  guardarPreferenciasPersistidas,
} from "../servicios/preferenciasAlumnoService";
import { esIdDeAlumnoReal } from "../servicios/destinoAgendaAlumno";
import { useSesionOpcional } from "../sesion/SesionProvider";
import { useTema, type NombreTema } from "../temas";
import { EstilosApariencia, estilosApariencia } from "./estilos";
import {
  PREFERENCIAS_POR_DEFECTO,
  PreferenciasApariencia,
  normalizarPreferencias,
} from "./opciones";

interface ValorPreferencias {
  preferencias: PreferenciasApariencia;
  /** Medidas ya calculadas (tamaños de texto y botones, radios, fuente). */
  estilos: EstilosApariencia;
  /** Cambia una o varias preferencias. Los cambios se aplican y persisten en el proveedor (RF3.15). */
  cambiar: (cambios: Partial<PreferenciasApariencia>) => void;
  /** Vuelve a los valores por defecto (los de la variante A del prototipo). */
  restablecer: () => void;
}

const PreferenciasContext = createContext<ValorPreferencias | null>(null);

type SinTema = Omit<PreferenciasApariencia, "tema">;

const CORREO_ALUMNO = /^alu-(.+)@alumnos\.agensible$/i;

interface Props {
  /** Preferencias con las que empieza (p. ej. las guardadas del perfil). Se sanean al entrar. */
  preferenciasIniciales?: Partial<PreferenciasApariencia>;
  /** Activa la carga y guardado automático en AsyncStorage / Supabase (por defecto `false` para tests). */
  persistir?: boolean;
  children: React.ReactNode;
}

export function PreferenciasProvider({
  preferenciasIniciales,
  persistir = false,
  children,
}: Props) {
  const { nombre: tema, cambiarTema } = useTema();
  const motorBarrido = useMotorBarridoOpcional();
  const actualizarMotorBarrido = motorBarrido?.actualizarConfiguracion;
  const sesion = useSesionOpcional()?.sesion;

  const alumnoSesionId = useMemo(() => {
    if (!sesion || sesion.user.role !== "estudiante") return null;
    const matchCorreo = CORREO_ALUMNO.exec(sesion.user.email ?? "");
    if (matchCorreo?.[1] && esIdDeAlumnoReal(matchCorreo[1])) return matchCorreo[1];
    return esIdDeAlumnoReal(sesion.user.id) ? sesion.user.id : null;
  }, [sesion]);

  const [resto, setResto] = useState<SinTema>(() => {
    const { tema: _tema, ...sinTema } = normalizarPreferencias(preferenciasIniciales);
    return sinTema;
  });

  const temaRef = useRef<NombreTema>(tema);
  const restoRef = useRef<SinTema>(resto);

  useEffect(() => {
    temaRef.current = tema;
    restoRef.current = resto;
  }, [tema, resto]);

  const preferencias = useMemo<PreferenciasApariencia>(() => ({ ...resto, tema }), [resto, tema]);

  // Carga las preferencias persistidas cuando arranca la app o cambia el alumno de la sesión.
  useEffect(() => {
    if (!persistir) return;
    let vigente = true;
    void cargarPreferenciasPersistidas(alumnoSesionId).then((cargadas) => {
      if (!vigente || !cargadas) return;
      const { tema: temaCargado, ...sinTema } = cargadas;
      temaRef.current = temaCargado;
      restoRef.current = sinTema;
      cambiarTema(temaCargado);
      setResto(sinTema);
    });
    return () => {
      vigente = false;
    };
  }, [persistir, alumnoSesionId, cambiarTema]);

  // Sincroniza el modo y la velocidad de barrido con MotorBarridoProvider cuando está activo
  useEffect(() => {
    if (!actualizarMotorBarrido) return;
    actualizarMotorBarrido({
      modo: resto.modoBarrido,
      intervaloMs: resto.intervaloBarridoMs,
    });
  }, [actualizarMotorBarrido, resto.intervaloBarridoMs, resto.modoBarrido]);

  const cambiar = useCallback(
    (cambios: Partial<PreferenciasApariencia>) => {
      const siguiente = normalizarPreferencias({
        ...restoRef.current,
        tema: temaRef.current,
        ...cambios,
      });
      const { tema: nuevoTema, ...sinTema } = siguiente;
      if (cambios.tema !== undefined) {
        temaRef.current = nuevoTema;
        cambiarTema(nuevoTema);
      }
      if (Object.keys(cambios).some((k) => k !== "tema")) {
        restoRef.current = sinTema;
        setResto(sinTema);
      }
      if (persistir) {
        void guardarPreferenciasPersistidas(siguiente, alumnoSesionId);
      }
    },
    [cambiarTema, persistir, alumnoSesionId],
  );

  const restablecer = useCallback(() => {
    const defecto = normalizarPreferencias(PREFERENCIAS_POR_DEFECTO);
    const { tema: temaPorDefecto, ...sinTema } = defecto;
    temaRef.current = temaPorDefecto;
    restoRef.current = sinTema;
    cambiarTema(temaPorDefecto);
    setResto(sinTema);
    if (persistir) {
      void guardarPreferenciasPersistidas(defecto, alumnoSesionId);
    }
  }, [cambiarTema, persistir, alumnoSesionId]);

  const valor = useMemo<ValorPreferencias>(
    () => ({ preferencias, estilos: estilosApariencia(preferencias), cambiar, restablecer }),
    [preferencias, cambiar, restablecer],
  );

  return <PreferenciasContext.Provider value={valor}>{children}</PreferenciasContext.Provider>;
}

/** Devuelve las preferencias activas. Debe usarse dentro de <PreferenciasProvider>. */
export function usePreferencias(): ValorPreferencias {
  const valor = useContext(PreferenciasContext);
  if (!valor) {
    throw new Error("usePreferencias debe usarse dentro de <PreferenciasProvider>");
  }
  return valor;
}

/**
 * Devuelve las preferencias activas, o null fuera de <PreferenciasProvider>. Para componentes
 * reutilizables que también se montan sueltos (p. ej. en los tests).
 */
export function usePreferenciasOpcional(): ValorPreferencias | null {
  return useContext(PreferenciasContext);
}
