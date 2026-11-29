/**
 * La base de datos crea la cuenta del alumno al darlo de alta (MOD HU-01 · SCRUM-231): pasa los
 * emojis de su ficha a la contraseña «slug-slug-slug» con public.slug_dibujo_acceso. Si esa lista
 * no coincide con los 9 dibujos de la pantalla de contraseña, el alumno no podría entrar nunca.
 */
import { DIBUJOS_CREDENCIAL_VISUAL } from "../estudiante";

// El proyecto no carga los tipos de Node (es una app de React Native): se declara solo lo que usa
// esta prueba, que sí se ejecuta en Node con Jest.
declare const __dirname: string;
const { readdirSync, readFileSync } = jest.requireActual<{
  readdirSync: (ruta: string) => string[];
  readFileSync: (ruta: string, codificacion: "utf8") => string;
}>("fs");
const { join } = jest.requireActual<{ join: (...partes: string[]) => string }>("path");

const CARPETA_MIGRACIONES = join(__dirname, "../../../supabase/migrations");

/** Pares emoji → slug de la última migración que define public.slug_dibujo_acceso. */
function dibujosDeLaBaseDeDatos(): Record<string, string> {
  const migracion = readdirSync(CARPETA_MIGRACIONES)
    .filter((nombre) => nombre.endsWith(".sql"))
    .sort()
    .map((nombre) => readFileSync(join(CARPETA_MIGRACIONES, nombre), "utf8"))
    .filter((sql) => sql.includes("FUNCTION public.slug_dibujo_acceso"))
    .pop();
  if (!migracion) throw new Error("Ninguna migración define public.slug_dibujo_acceso");
  const funcion = migracion.slice(migracion.indexOf("FUNCTION public.slug_dibujo_acceso"));
  const cuerpo = funcion.slice(0, funcion.indexOf("END;"));
  const pares: Record<string, string> = {};
  for (const [, emoji, slug] of cuerpo.matchAll(/WHEN '([^']+)' THEN '([^']+)'/g)) {
    pares[emoji] = slug;
  }
  return pares;
}

describe("Dibujos de la contraseña en la base de datos (SCRUM-231)", () => {
  it("son los mismos 9 dibujos, con el mismo emoji y slug, que la pantalla de contraseña", () => {
    const enLaApp = Object.fromEntries(DIBUJOS_CREDENCIAL_VISUAL.map((d) => [d.icono, d.slug]));
    expect(dibujosDeLaBaseDeDatos()).toEqual(enLaApp);
  });
});
