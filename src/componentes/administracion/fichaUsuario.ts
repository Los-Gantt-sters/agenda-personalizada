// Reglas de la ficha de usuario (pantalla 50b, SCRUM-277): avatares, obligatorios y contraseña
// temporal. Sin React ni Supabase, para probarlas solas.
import type { FichaUsuario, RolFicha } from "../../servicios/fichaUsuarioService";

export const ROLES_FICHA: readonly { id: RolFicha; nombre: string }[] = [
  { id: "estudiante", nombre: "Estudiante" },
  { id: "tutor", nombre: "Tutor / Docente" },
  { id: "familia", nombre: "Familia" },
  { id: "admin", nombre: "Admin / Cocina" },
];

export const AVATARES: readonly { id: string; nombre: string }[] = [
  { id: "🦁", nombre: "León" },
  { id: "🦋", nombre: "Mariposa" },
  { id: "🚀", nombre: "Cohete" },
  { id: "🐢", nombre: "Tortuga" },
  { id: "⭐", nombre: "Estrella" },
  { id: "🚗", nombre: "Coche" },
];

export const LONGITUD_MINIMA_CONTRASENA = 6;
export const ERROR_CONTRASENA_CORTA = "La contraseña tiene que tener 6 caracteres como mínimo.";

/** Primer problema que impide guardar, en lectura fácil, o null si está todo. */
export function validarFicha(f: FichaUsuario): string | null {
  const obligatorios: [string, string][] = [["nombre", f.nombre]];
  if (f.rol === "estudiante") {
    obligatorios.push(
      ["apellidos", f.apellidos],
      ["curso", f.cursoId],
      ["tutor", f.tutorId],
      ["aula", f.aulaId],
      ["avatar", f.icono],
    );
  } else {
    obligatorios.push(["correo", f.email.includes("@") ? f.email : ""]);
    if (f.rol === "familia" && f.hijos.length < 2) obligatorios.push(["alumno", f.alumnoId]);
  }
  const falta = obligatorios.find(([, valor]) => !valor.trim());
  if (falta) return `Falta: ${falta[0]}.`;
  if (f.rol !== "estudiante" && !f.id && f.contrasena.length < LONGITUD_MINIMA_CONTRASENA) {
    return ERROR_CONTRASENA_CORTA;
  }
  return null;
}

/** «Agensible-1234». */
export function generarContrasenaTemporal(): string {
  const azar = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(azar);
  else azar[0] = Math.floor(Math.random() * 9000);
  return `Agensible-${1000 + (azar[0] % 9000)}`;
}
