// Avatares que el tutor puede poner a un alumno desde su ficha (37, lápiz junto al nombre). Se
// guardan en alumnos.icono_personal y el alumno los ve al elegir su tarjeta en la pantalla de
// entrar. Administración ya no los elige: el alta pone el de por defecto.
// Emojis de Unicode 10 o anteriores, sin selector de variación (U+FE0F), para que salgan igual en
// tabletas antiguas y para poder compararlos tal cual con lo guardado en la base.

/** El de las fichas nuevas, el mismo que pone la base por defecto (alumnos.icono_personal). */
export const AVATAR_POR_DEFECTO = "⭐";

export const AVATARES_ALUMNO: readonly { id: string; nombre: string }[] = [
  { id: "🦁", nombre: "León" },
  { id: "🐯", nombre: "Tigre" },
  { id: "🐼", nombre: "Panda" },
  { id: "🐨", nombre: "Koala" },
  { id: "🐻", nombre: "Oso" },
  { id: "🐶", nombre: "Perro" },
  { id: "🐱", nombre: "Gato" },
  { id: "🐰", nombre: "Conejo" },
  { id: "🦊", nombre: "Zorro" },
  { id: "🐸", nombre: "Rana" },
  { id: "🐵", nombre: "Mono" },
  { id: "🐷", nombre: "Cerdito" },
  { id: "🐴", nombre: "Caballo" },
  { id: "🦄", nombre: "Unicornio" },
  { id: "🦒", nombre: "Jirafa" },
  { id: "🐘", nombre: "Elefante" },
  { id: "🦓", nombre: "Cebra" },
  { id: "🐢", nombre: "Tortuga" },
  { id: "🦖", nombre: "Dinosaurio" },
  { id: "🐙", nombre: "Pulpo" },
  { id: "🐳", nombre: "Ballena" },
  { id: "🐬", nombre: "Delfín" },
  { id: "🐠", nombre: "Pez" },
  { id: "🦈", nombre: "Tiburón" },
  { id: "🦉", nombre: "Búho" },
  { id: "🦜", nombre: "Loro" },
  { id: "🐧", nombre: "Pingüino" },
  { id: "🐥", nombre: "Pollito" },
  { id: "🦋", nombre: "Mariposa" },
  { id: "🐝", nombre: "Abeja" },
  { id: "🐞", nombre: "Mariquita" },
  { id: "🦔", nombre: "Erizo" },
  { id: "⭐", nombre: "Estrella" },
  { id: "🌈", nombre: "Arcoíris" },
  { id: "🌞", nombre: "Sol" },
  { id: "🌙", nombre: "Luna" },
  { id: "🌻", nombre: "Girasol" },
  { id: "🍎", nombre: "Manzana" },
  { id: "🍓", nombre: "Fresa" },
  { id: "🍉", nombre: "Sandía" },
  { id: "⚽", nombre: "Balón" },
  { id: "🏀", nombre: "Baloncesto" },
  { id: "🎨", nombre: "Pinturas" },
  { id: "🎸", nombre: "Guitarra" },
  { id: "🚗", nombre: "Coche" },
  { id: "🚀", nombre: "Cohete" },
  { id: "🚂", nombre: "Tren" },
  { id: "🚲", nombre: "Bicicleta" },
  { id: "⛵", nombre: "Barco" },
  { id: "🎈", nombre: "Globo" },
];

/** Nombre del avatar para leerlo en voz alta («Dinosaurio»), o el propio emoji si no es del catálogo. */
export function nombreAvatar(icono: string): string {
  return AVATARES_ALUMNO.find((a) => a.id === icono)?.nombre ?? icono;
}
