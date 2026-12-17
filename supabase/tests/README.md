# Pruebas de la base de datos

## `secuencia_dia` (SCRUM-71 · T-06.3, HU-06)

Función de la migración `supabase/migrations/20261110000000_secuencia_dia.sql`. Devuelve las tareas del día de un estudiante **en orden cronológico** (RF4.1), con el mismo formato que `EntradaAgenda` de la agenda (`src/componentes/agenda/tipos.ts`).

```ts
const { data, error } = await supabase.rpc("secuencia_dia", {
  p_estudiante: estudianteId, // UUID del alumno
  p_fecha: "2026-11-12", // AAAA-MM-DD
});
```

### Qué hace
- Lee `asignaciones` + `tareas` + `pasos_tarea` del esquema (T-T01.2).
- Solo las asignaciones de **ese alumno y ese día**; quita las **canceladas** y las de tareas **desactivadas** (`tareas.activo = false`).
- Ordena por **hora de inicio** (la de la asignación o, si no tiene, la de la tarea), luego por **orden**; las que no tienen hora van **al final**.
- Traduce al formato de la agenda: estado `hecho` / `completada` → `hecha`; duración = de `hora_inicio` a `hora_fin` de la asignación o, si no hay, `duracion_estimada_minutos` de la tarea; pasos ordenados con `imagen_url` → `pictograma_url`.
- Devuelve también `pendiente_motivo` (SCRUM-265), `requiere_inicio_fin` (si la tarea pide pulsar «Empezar», RF6.8; `true` por defecto) e `inicio_real` / `fin_real` (horas reales de `ejecuciones`, RI6.1; `null` si no se ha empezado). Estos tres últimos, desde `20261124230000_requiere_inicio_fin.sql` (SCRUM-225).
- `SECURITY INVOKER`: respeta las políticas RLS de quien la llama. Solo pueden ejecutarla usuarios con sesión (`authenticated`).

### Ejemplo de una fila
```json
{
  "id": "…a03",
  "estudiante_id": "…001",
  "tarea_id": "…e2",
  "fecha": "2026-11-12",
  "hora_inicio": "09:30:00",
  "duracion_prevista_min": 10,
  "orden": 2,
  "estado": "en_curso",
  "tarea": {
    "id": "…e2",
    "titulo": "Ordenar mi mesa",
    "pictograma_url": null,
    "descripcion": null,
    "pasos": [
      { "orden": 1, "texto": "Recoge los papeles", "pictograma_url": "https://picto/papeles.png" },
      { "orden": 2, "texto": "Guarda los lápices", "pictograma_url": "https://picto/lapices.png" }
    ]
  }
}
```

> **Nota:** el servicio de la agenda (`src/servicios/agendaService.ts`) todavía lee de las tablas `entrada_agenda` y `tarea`, que no existen en el esquema. Se ha acordado con Ana dejarlo así en el Sprint 1; para conectarlo basta con sustituir la consulta de `obtenerSecuenciaDia` por la llamada de arriba (su propio `TODO(T-06.3)`).

### Cómo repetir la prueba (PostgreSQL en Docker)
`secuencia_dia_test.sql` crea datos de prueba dentro de una transacción que se deshace al final y hace 9 comprobaciones (orden, filtros, estados, duración, hora heredada, pasos, día vacío, permisos, `requiere_inicio_fin` y horas reales). Si alguna falla, se para con `FALLA …`.

```bash
docker run -d --rm --name pg-prueba -e POSTGRES_PASSWORD=prueba postgres:16
# esperar unos segundos a que arranque
for f in supabase/tests/supabase_minimo.sql \
         supabase/migrations/20261105000000_schema_inicial.sql \
         supabase/migrations/20261110000000_secuencia_dia.sql \
         supabase/migrations/20261123100000_auto_pendiente.sql \
         supabase/migrations/20261124000000_aulas_configurables.sql \
         supabase/migrations/20261124100000_menus_y_alergias.sql \
         supabase/migrations/20261124230000_requiere_inicio_fin.sql \
         supabase/migrations/20261126000000_seguridad_perfiles_vinculos.sql \
         supabase/migrations/20261128000000_progreso_alumno.sql \
         supabase/migrations/20261128100000_agenda_compartida_y_franjas.sql \
         supabase/migrations/20261129000000_emociones_feedback.sql \
         supabase/migrations/20261130000000_plan_b_asignaciones.sql \
         supabase/migrations/20261130100000_acceso_alumnos_sin_sesion.sql \
         supabase/migrations/20261130200000_cuenta_alumno_al_dar_de_alta.sql \
         supabase/migrations/20261204100000_progreso_emociones_y_metricas.sql \
         supabase/migrations/20261211000000_alta_usuarios_50b.sql \
         supabase/migrations/20261217120000_admin_eliminar_alumno_50b.sql \
         supabase/tests/secuencia_dia_test.sql \
         supabase/tests/auto_pendiente_test.sql \
         supabase/tests/seguridad_perfiles_vinculos_test.sql \
         supabase/tests/progreso_alumno_test.sql \
         supabase/tests/agenda_compartida_y_franjas_test.sql \
         supabase/tests/emociones_feedback_test.sql \
         supabase/tests/plan_b_test.sql \
         supabase/tests/acceso_alumnos_test.sql \
         supabase/tests/cuenta_alumno_test.sql \
         supabase/tests/alta_usuarios_test.sql \
         supabase/tests/contrasena_dibujos_rls_test.sql \
         supabase/tests/progreso_emociones_y_metricas_test.sql; do
  docker exec -i pg-prueba psql -U postgres -q -v ON_ERROR_STOP=1 < "$f" || break
done
docker stop pg-prueba
```

Debe terminar con `NOTICE: secuencia_dia: las 9 comprobaciones pasan`, `NOTICE: auto_pendiente: las 11 comprobaciones pasan`, `NOTICE: seguridad_perfiles_vinculos: las 13 comprobaciones pasan`, `NOTICE: progreso_alumno: las 13 comprobaciones pasan`, `NOTICE: agenda_compartida_y_franjas: las 14 comprobaciones pasan`, `NOTICE: SCRUM-136: OK` (el alumno guarda las 5 emociones y no se admite ninguna otra), `NOTICE: plan_b: las 5 comprobaciones pasan`, `NOTICE: acceso_alumnos: las 7 comprobaciones pasan` `NOTICE: cuenta_alumno: las 9 comprobaciones pasan` `NOTICE: alta_usuarios: las 17 comprobaciones pasan` `NOTICE: contrasena_dibujos_rls: las 3 comprobaciones pasan` y `NOTICE: progreso_emociones_y_metricas: las 9 comprobaciones pasan`.

## Plan B en una transacción (SCRUM-293 · T-RT.2, HU-22)

La migración `20261211120000_activar_plan_b_transaccion.sql` crea `activar_plan_b(p_asignaciones uuid[], p_activo boolean)`. Antes la app activaba el Plan B con dos cambios seguidos en `asignaciones` (`plan_b_activado` y después `estado`): si fallaba el segundo, la tarea quedaba a medias, y Realtime mandaba dos eventos, con lo que la tableta del alumno podía recargar justo en medio.

```ts
const { error } = await supabase.rpc("activar_plan_b", {
  p_asignaciones: ["…uuid", "…uuid"], // asignaciones (la tarea de un alumno un día)
  p_activo: true, // false lo desactiva
});
```

- Una sola sentencia `UPDATE`: o cambian todas las asignaciones pedidas o no cambia ninguna. Al activar, una tarea `bloqueada` vuelve a `pendiente`; al desactivar no se toca el estado. Realtime manda a la tableta **un** evento con el estado completo, y con él sale el aviso 08c y la tarea nueva en «Ahora».
- Devuelve cuántas asignaciones ha cambiado.
- `SECURITY INVOKER`: respeta las políticas RLS de `asignaciones` (el tutor, solo sus alumnos; administración, todos). Si alguna asignación no es suya, falla con `42501` y no cambia ninguna.
- Para activarlo, cada tarea tiene que tener Plan B (el de la asignación o el de la tarea); si no, `check_violation`.
- Solo `authenticated` puede ejecutarla.

`activar_plan_b_test.sql` (7 comprobaciones): activa y desbloquea, desactiva sin tocar el estado, todo o nada con una asignación ajena o sin Plan B, listas vacías o repetidas, tutora ajena y permisos de `anon`.

```bash
docker exec -i pg-prueba psql -U postgres -q -v ON_ERROR_STOP=1 < supabase/migrations/20261211120000_activar_plan_b_transaccion.sql
docker exec -i pg-prueba psql -U postgres -q -v ON_ERROR_STOP=1 < supabase/tests/activar_plan_b_test.sql
```

Debe terminar con `NOTICE: activar_plan_b: las 7 comprobaciones pasan`.

> **Orden de despliegue:** aplicar esta migración en Supabase **antes** de desplegar la app: `activarPlanB` ya no cambia `asignaciones` directamente, llama a la función.

## Caducidad automática (SCRUM-265 · T-AUTO.1, SCRUM-237)

`caducar_tareas_agenda()` pasa a `pendiente`, con `pendiente_motivo = 'tiempo_agotado'`, las tareas cuya franja ha terminado sin pulsar «Terminar». En Supabase se ejecuta cada minuto con `pg_cron`; en un PostgreSQL sin esa extensión, la migración avisa y no programa nada.

> **Orden de despliegue:** aplicar `20261123100000_auto_pendiente.sql` solo cuando la pantalla 10b (SCRUM-264) esté en `main`. Sin ella, una tarea caducada se ve como una pendiente normal y vuelve a «Ahora».

`supabase_minimo.sql` crea lo mínimo de Supabase (esquema `auth`, `auth.uid()`, roles `authenticated` y `anon`) para que las migraciones carguen en un PostgreSQL normal. Con Supabase real o `supabase start` no hace falta.

## Seguridad de perfiles y vínculos (SCRUM-278 · T-ADM.6)

La migración `20261126000000_seguridad_perfiles_vinculos.sql` cierra dos políticas de `schema_inicial.sql` que dejaban saltarse la seguridad por filas:

- **`perfiles`:** un usuario podía cambiarse su propio `rol` (un familiar podía hacerse `admin`). Ahora un disparador (`proteger_campos_perfil`) solo deja a administración cambiar `rol`, `activo`, `centro_id` y `email`. El resto del perfil (p. ej. el nombre) lo sigue cambiando cada usuario, y el editor SQL de Supabase y `service_role` no se bloquean.
- **`vinculos_alumno_supervisor`:** cualquier tutor o familiar podía crear o borrar vínculos de cualquier alumno. Ahora solo administración o el tutor de ese alumno (`is_tutor_docente_of_student`). El alta de alumnos de un tutor sigue funcionando si es el tutor titular del aula.

`seguridad_perfiles_vinculos_test.sql` comprueba las dos cosas con usuarios simulados (13 comprobaciones). Sin la migración falla con «una familia ha podido cambiarse el rol».

## Progreso del alumno (SCRUM-145 · T-25.1, HU-25)

`progreso_alumno(p_estudiante, p_desde, p_hasta)` devuelve en un solo JSON lo que necesita la pantalla 43 «Progreso e historial», la misma para tutor y familia:

```ts
const { data, error } = await supabase.rpc("progreso_alumno", {
  p_estudiante: estudianteId, // UUID del alumno
  p_desde: "2026-11-23", // AAAA-MM-DD, incluido
  p_hasta: "2026-11-29", // AAAA-MM-DD, incluido (como mucho, un año después de p_desde)
});
```

- **`alumno`:** `{ id, nombre }`, para el título de la pantalla.
- **`resumen`:** `total`, `hechas`, `pendientes`, `en_curso`, `bloqueadas`, `sin_terminar` (pendientes porque se acabó su tiempo, SCRUM-265) y `planes_b` (con Plan B activado).
- **`emociones`:** `[{ emocion, total }]`, de la más a la menos frecuente (columna `ejecuciones.valoracion_emocional`).
- **`dias`:** `[{ fecha, total, hechas }]` de cada día del periodo que tiene tareas.
- **`tareas`:** la tabla, en orden de día y hora: `fecha`, `hora` (HH:MM, la de la asignación o la de la tarea), `titulo`, `pictograma_url`, `ambito` (`centro` o `hogar`), `estado` (`hecha`, `pendiente`, `en_curso` o `bloqueada`), `pendiente_motivo`, `plan_b`, `emocion`, `inicio_real` y `fin_real`.
- **`avisos`:** lo que ha pedido en «Ayuda» en el periodo (`necesidad`, `urgencia`, `atendido`, `creado_en`), del más reciente al más antiguo. El día se cuenta con la hora de Madrid.

Mismos criterios que `secuencia_dia`: las canceladas no cuentan y `hecho`/`completada` salen como `hecha`. Las tareas desactivadas después sí cuentan, porque son historial.

**Tutor y familia ven todas las tareas del alumno, de clase y de casa**: los dos tienen que saber qué hace en el colegio y en casa. Lo que se reparte es el horario para poner tareas (ver la sección siguiente). La función es `SECURITY DEFINER` y comprueba ella misma quién llama: rechaza (`42501`) a quien no es administración, tutor o especialista del alumno o su familia, y también al rol `authenticated` sin usuario. Así, un alumno no ve el progreso de otro. Desde el editor SQL de Supabase (sin sesión) funciona y lo ve todo.

`progreso_alumno_test.sql` hace 13 comprobaciones: alumno y resumen, emociones, días, orden y campos de la tabla, avisos por día de Madrid, que el tutor ve también las tareas de casa, que la familia ve también las de clase, permisos, periodos no válidos, periodo vacío, sin sesión (app y editor SQL) y que `anon` no pueda ejecutarla.

### Las 5 emociones y las métricas de la 43 (SCRUM-296 · T-PRG.1, historia SCRUM-285)

`20261204100000_progreso_emociones_y_metricas.sql`:

- **`ejecuciones.valoracion_emocional`** admite solo las 5 emociones de la pantalla 09: `contento`, `tranquilo`, `cansado`, `triste` y `enfadado` (o `NULL` si no contestó). Las 4 del esquema inicial (`neutral`, `bien`, `regular`, `mal`) ya no se admiten; si quedara alguna fila con ellas, la migración la pasa antes a la equivalente.
- **`progreso_alumno`** devuelve además, calculado en la base (porcentajes enteros redondeados; 0 si no hay tareas):
  - `resumen.porcentaje_hechas`: % de tareas hechas del periodo.
  - `emociones[].porcentaje`: qué parte de las emociones marcadas es cada una.
  - `dias[].porcentaje`: % de hechas de cada día.
  - `semanas`: `[{ desde, hasta, total, hechas, porcentaje }]` de cada semana (de lunes a domingo) con tareas, para la vista «Mes».
  - `avisos_resumen`: `{ total, urgentes, urgentes_sin_atender }` de los avisos de «Ayuda» (alertas SOS) del periodo.
- `porcentaje(parte, total)` es la función auxiliar que usa.

`progreso_emociones_y_metricas_test.sql` hace 9 comprobaciones: las 5 emociones se guardan, las antiguas y las inventadas no, y en un mes (como tutora y como familia) el porcentaje y las tareas sin terminar a tiempo, el reparto de emociones, las semanas (también la que acaba en el mes siguiente), el porcentaje de cada día, los avisos por día de Madrid, la vista de un día y el redondeo de `porcentaje()`.

## Agenda completa y tramos horarios (SCRUM-144, HU-25)

`20261128100000_agenda_compartida_y_franjas.sql` aplica la regla del centro:

- **Tutor y familia ven la agenda completa del alumno**, lo que hace en el colegio y en casa. La política «Tareas: Lectura segregada RGPD» (que dejaba al tutor ver solo las de clase y a la familia solo las de casa) se sustituye por «Tareas: Lectura de la agenda completa». Quien supervisa al alumno (`supervisa_tarea`) ve todas sus tareas y también las del catálogo común que tiene asignadas. Con esto `secuencia_dia` (agenda 39/40) y los pasos (`puede_ver_tarea`, si está la migración de pasos) devuelven a los dos adultos las tareas de clase y de casa.
- **Cada uno pone tareas en su tramo:** el tutor (y los especialistas) de 08:00 a 15:00 y la familia de 15:00 a 08:00, como en la pantalla 28c. Lo comprueba un disparador en `asignaciones` al poner una tarea en la agenda, al cambiarle el día o la hora y al quitarla.
- **Cómo se calcula el tramo:** la franja va de la hora de inicio a la de fin (si no hay fin, el inicio más la duración estimada de la tarea). Si pasa de un tramo a otro (p. ej. de 14:30 a 15:30), no la puede poner ninguno de los dos. Si la tarea no tiene hora, manda su ámbito: `centro` es del tutor y `hogar` de la familia. Al que se sale de su tramo se le rechaza con `42501` y un mensaje que dice qué horario le toca.
- **Lo que no se limita:** los cambios de estado (Empezar, Terminar, bloquear, Plan B) no dependen del tramo, aunque la app reenvíe la misma hora. Administración, el alumno y lo que se hace sin sesión (editor SQL, `service_role`, `pg_cron`) tampoco tienen límite.
- **Lo que no cambia:** crear, cambiar y borrar la definición de una tarea sigue siendo por ámbito: la familia no crea tareas de clase ni el tutor de casa.

`agenda_compartida_y_franjas_test.sql` hace 14 comprobaciones:

1. Los tramos: mañana, tarde, noche, madrugada y los que pasan de uno a otro.
2. La familia lee las tareas de clase y las del catálogo, y la agenda del día le devuelve las tres.
3. El tutor lee también las de casa.
4. Otro tutor y otra familia no ven nada.
5. El tutor pone tareas por la mañana.
6. El tutor no puede poner tareas por la tarde ni que pasen de las 15:00, ni tareas de casa sin hora.
7. El tutor no mueve de hora ni de día la tarea de la familia, ni la quita.
8. El tutor sí cambia su estado.
9. El tutor mueve las suyas.
10. La familia pone tareas por la tarde, de noche y de madrugada.
11. La familia no puede poner tareas por la mañana ni que entren en las 08:00.
12. La familia no mueve las suyas a la mañana ni quita las del tutor, pero sí quita las suyas.
13. La familia no crea tareas de clase.
14. Administración y el editor SQL no tienen límite de horario.

## Acceso del alumno sin sesión (SCRUM-249 · T-01.7, MOD HU-01)

La pantalla de acceso del alumno (01 y 02) se ve **antes** de iniciar sesión, y las políticas RLS de `aulas` y `alumnos` solo dejan leer a usuarios con sesión. La migración `20261130100000_acceso_alumnos_sin_sesion.sql` crea dos funciones que puede llamar `anon` y que devuelven solo lo que pinta la pantalla:

| Función | Devuelve | Pantalla |
|---|---|---|
| `aulas_acceso()` | `id`, `nombre`, `icono_forma`, `icono_url`, `orden` (en el orden de la 48b) | 01 / 01b |
| `alumnos_acceso(p_aula)` | `id`, `nombre` (de pila), `icono_personal`, `color_identificativo` de los alumnos **activos** del aula | 02 / 02b |

**Protección de datos:** no salen apellidos, expediente, fecha de nacimiento, dieta, método ni secuencia de acceso. La **foto** tampoco, de momento: junto al `id` y con solo 729 contraseñas posibles (3 dibujos de 9) facilitaría intentar entrar a ciegas; queda pendiente de decidir en el equipo cómo protegerla. `acceso_alumnos_test.sql` comprueba el orden, que solo salen las aulas del curso activo (ni las de cursos cerrados ni las del curso siguiente) y los alumnos activos de esas aulas, las columnas exactas que devuelven, los permisos de `anon` y que `anon` sigue sin políticas sobre las tablas. En la app las usa `src/servicios/accesoAlumnosService.ts`. Sin Supabase configurado, la pantalla usa sus datos de prueba; si fallan, avisa y deja «Volver a probar» (nunca enseña los de prueba en su lugar).

## Cuenta del alumno al darlo de alta (MOD HU-01 · SCRUM-231)

El alumno entra con 3 dibujos: la app pide a Supabase Auth entrar con el correo técnico `alu-<id del alumno>@alumnos.agensible` y la contraseña `slug-slug-slug` de sus dibujos (`signInEstudianteConDibujos`). La migración `20261130200000_cuenta_alumno_al_dar_de_alta.sql` pone un disparador en `alumnos` que crea y mantiene esa cuenta sola, venga de donde venga el alta:

- **Alta de un alumno con acceso visual:** crea su usuario en `auth.users` (correo ya confirmado), su identidad en `auth.identities` y su perfil con rol `estudiante`, igual que `auth.admin.createUser`.
- **Cambio de `secuencia_acceso`:** cambia la contraseña. Guardar la misma secuencia o cambiar otros datos no la toca.
- **Paso a acceso visual** de un alumno sin cuenta: se la crea.
- La secuencia guarda los emojis de los 9 dibujos de la pantalla de contraseña (`DIBUJOS_CREDENCIAL_VISUAL`). Con otro emoji el alta o el cambio se rechazan (`check_violation`), porque el alumno no podría entrar nunca.
- Al aplicarla, crea la cuenta de los alumnos que ya estaban dados de alta sin ella, sin cambiar la contraseña de las cuentas que ya existen.

`asegurar_cuenta_alumno` y la función del disparador escriben en `auth` y se saltan RLS: no las puede llamar la app (ni `anon` ni `authenticated`). `cuenta_alumno_test.sql` comprueba las 9 cosas: la cuenta, la identidad y el perfil del alta; el selector de variante (⭐ + U+FE0F); el cambio de contraseña; que no cambia sin cambiar los dibujos; el rechazo de dibujos que no existen; el paso a acceso visual; las cuentas que ya existían; los permisos, y `contrasena_dibujos`. Para que se pueda cargar en un PostgreSQL normal, `supabase_minimo.sql` tiene las columnas de `auth.users` que rellena y la tabla `auth.identities`. Que la lista de dibujos de la migración coincide con la de la app lo comprueba `src/tipos/__tests__/dibujosCredencialSql.test.ts`.

## Rendimiento y privacidad de la agenda del alumno

Desde que los pasos tienen fotos y vídeos (`recursos_multimedia`), la agenda tardaba unos 2 s por día al entrar como alumno: para cada archivo, la seguridad por filas volvía a mirar el paso, la tarea y todas sus asignaciones. La migración `20261203190000_rendimiento_agenda_alumno.sql` lo arregla sin cambiar lo que ve cada uno:

- **Índices** de `asignaciones` por alumno y fecha y por tarea.
- **Alumno:** `alumno_ve_tarea` mira de una vez si la tarea es suya, si la tiene asignada o si es el Plan B activo de una de sus asignaciones. `puede_ver_tarea` la usa con el alumno y deja lo de siempre para los adultos. La multimedia pregunta por el paso (`puede_ver_paso` y `puede_editar_paso`) en vez de pasar por la seguridad de `pasos_tarea`.
- **`secuencia_dia`** comprueba una sola vez quién puede ver la agenda (`puede_ver_agenda`: el propio alumno, su tutor o especialista, su familia, administración y el editor SQL) y devuelve también `plan_b_activado` y `plan_b_tarea_id`, para que la app no tenga que pedirlos aparte.
- **Privacidad:** antes cualquier alumno podía leer las tareas, asignaciones y ejecuciones de otro. Ahora cada alumno solo lee y guarda lo suyo (y la tarea y los pasos de su Plan B activo). Tutor, familia y administración siguen igual.

`rendimiento_agenda_alumno_test.sql` hace 11 comprobaciones: lo que devuelve `secuencia_dia` (orden, pasos, multimedia, horas reales y Plan B), que tutor, familia de su hijo, administración y el propio alumno ven exactamente lo mismo, que no lo ven otro tutor, otra familia, otro alumno ni la app sin sesión, lo que el alumno lee en cada tabla, que empieza y termina sus tareas pero no las de otro, y los permisos. Sin la migración falla. Como cada alumno solo guarda en sus ejecuciones, el alumno de `emociones_feedback_test.sql` usa ahora su correo técnico, como al entrar con los dibujos.

En la app (`src/servicios/agendaService.ts`), la agenda del día ya no pide aparte las horas reales ni el Plan B si `secuencia_dia` los trae. Con una base sin la migración sigue funcionando como antes.

## Avisos SOS en tiempo real (SCRUM-292 · T-RT.1, HU-14)

El aviso del alumno se guarda en `avisos_peticiones` y le llega a su tutor por Realtime (`conectarAlertasSosSupabase`, en `src/servicios/alertasSosService.ts`). Realtime solo envía a cada usuario las filas que su política de lectura le deja ver, así que `avisos_realtime_test.sql` comprueba la base de lo que le llega a cada tutor (6 comprobaciones):

- `avisos_peticiones` y `asignaciones` están en la publicación `supabase_realtime`.
- El alumno guarda su aviso; su tutora titular lo ve; **una tutora de otra aula ni lo ve ni lo puede marcar como atendido** (CA-4).
- Al atenderlo se guarda quién y cuándo (CA-3).
- No se guarda una necesidad que no existe.

Si la publicación no existe (PostgreSQL sin Supabase), la primera comprobación se salta. Para que se compruebe, crearla **antes** de aplicar las migraciones (`CREATE PUBLICATION supabase_realtime;`).

```bash
# después de las migraciones, como las demás pruebas:
docker exec -i pg-prueba psql -U postgres -q -v ON_ERROR_STOP=1 < supabase/tests/avisos_realtime_test.sql
```

Debe terminar con `NOTICE: avisos_realtime: las 6 comprobaciones pasan`.

> **Si no llegan los avisos al momento en Supabase:** comprobar que `avisos_peticiones` está publicada con `select tablename from pg_publication_tables where pubname = 'supabase_realtime';`. La migración que la publica es `20261202120000_biblioteca_tareas_y_preferencias_persistentes.sql`. Mientras tanto el panel del tutor sigue enterándose, pero solo por la lectura de respaldo de cada 5 segundos.

Al volver la conexión del canal, el panel del tutor lee de nuevo los avisos y recupera los que llegaron mientras tanto (CA-6).

## Pictogramas de Mi biblioteca en las ayudas del alumno (SCRUM-303 · T-18.7, historia SCRUM-302)

En la 26 el adulto puede poner como ayuda de la 14 un pictograma propio de Mi biblioteca (51). La ayuda se guarda en `preferencias_alumnos.configuracion_apariencia->'ayudas'` con la ruta del archivo en el bucket privado `pictogramas-propios` (`rutaStorage = '<id del adulto>/<archivo>'`). Hasta ahora solo lo leía quien lo subió, así que la tableta del alumno no podía firmar la URL.

`20261204200000_alumno_ve_pictogramas_de_sus_ayudas.sql` añade la política `storage_pictogramas_propios_lectura_alumno` sobre `storage.objects`. Se apoya en `alumno_ve_pictograma_propio(ruta)`, y el alumno con sesión (`alumno_de_sesion()`) puede leer un archivo solo si se cumplen **las dos** cosas:

1. **Es una de sus ayudas:** la ruta está en las ayudas de sus preferencias.
2. **Es de uno de sus adultos:** la carpeta es la del tutor titular de su aula o la de alguien con un vínculo **activo** con él (aula, familia o especialista).

No ve el resto de la biblioteca de sus adultos ni nada de un adulto ajeno, aunque su ruta esté en las ayudas. La política del dueño no cambia, y los adultos siguen sin ver la biblioteca de otros adultos.

`alumno_ve_pictogramas_de_sus_ayudas_test.sql` hace 11 comprobaciones:

- el alumno ve la ayuda de su tutora y la de su familia;
- no ve un pictograma de su tutora que no es una ayuda, ni el de un adulto de otra aula, ni el de una especialista dada de baja;
- se rechazan las rutas no válidas;
- otro alumno no ve las ayudas de este;
- la regla no abre nada a los adultos;
- sin sesión no se ve nada;
- al quitar la ayuda deja de verse;
- `anon` no puede ejecutar la función.

En un PostgreSQL sin Supabase no existe `storage.objects` y la migración solo crea la función.

## Biblioteca de pictogramas propios y flujo Tutor → Alumno E2E (SCRUM-282 / SCRUM-287)

- `biblioteca_pictogramas_propios_test.sql`: comprueba creación, actualización y borrado en `public.pictogramas_propios` con aislamiento estricto `propietario_id = auth.uid()` entre distintos adultos, restricción `CHECK` de rol (`tutor` / `familia`) y privacidad del bucket cuando existe `storage.buckets`.
- `flujo_tutor_alumno_e2e_test.sql`: prueba de extremo a extremo en PostgreSQL (Tutor crea tarea y pasos con `guardar_pasos`, asigna para hoy, Alumno la consulta en `secuencia_dia`, la completa con valoración `'contento'` y el Tutor ve las métricas actualizadas en `progreso_alumno`).
