-- Pruebas de la migración 20261203190000_rendimiento_agenda_alumno.sql (rendimiento y privacidad
-- de la agenda del alumno). Se ejecutan dentro de una transacción que se deshace al final: no dejan
-- datos. Si una comprobación falla, se para con un error que dice cuál.
-- Cómo ejecutarlas: ver supabase/tests/README.md.
BEGIN;

-- ---- Datos de prueba --------------------------------------------------------
INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-00000000da01', 'carmen@prueba.es'),
    ('00000000-0000-0000-0000-00000000da02', 'otro.tutor@prueba.es'),
    ('00000000-0000-0000-0000-00000000da03', 'madre@prueba.es'),
    ('00000000-0000-0000-0000-00000000da04', 'admin@prueba.es'),
    ('00000000-0000-0000-0000-00000000da05', 'alu-00000000-0000-0000-0000-00000000d101@alumnos.agensible'),
    ('00000000-0000-0000-0000-00000000da06', 'alu-00000000-0000-0000-0000-00000000d102@alumnos.agensible');

INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-00000000da01', 'carmen@prueba.es', 'Carmen Ruiz', 'tutor_docente'),
    ('00000000-0000-0000-0000-00000000da02', 'otro.tutor@prueba.es', 'Otro Tutor', 'tutor_docente'),
    ('00000000-0000-0000-0000-00000000da03', 'madre@prueba.es', 'Madre de Alejandro', 'familiar'),
    ('00000000-0000-0000-0000-00000000da04', 'admin@prueba.es', 'Administración', 'admin'),
    ('00000000-0000-0000-0000-00000000da05', 'alu-00000000-0000-0000-0000-00000000d101@alumnos.agensible', 'Alejandro', 'estudiante'),
    ('00000000-0000-0000-0000-00000000da06', 'alu-00000000-0000-0000-0000-00000000d102@alumnos.agensible', 'Nora', 'estudiante')
ON CONFLICT (id) DO UPDATE SET rol = EXCLUDED.rol, email = EXCLUDED.email;

INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-00000000dac1', 'CEE Purísima', 'PRUEBA-REND');

INSERT INTO public.aulas (id, centro_id, nombre, tutor_titular_id) VALUES
    ('00000000-0000-0000-0000-00000000daa1', '00000000-0000-0000-0000-00000000dac1', 'Aula Triángulo',
     '00000000-0000-0000-0000-00000000da01'),
    ('00000000-0000-0000-0000-00000000daa2', '00000000-0000-0000-0000-00000000dac1', 'Aula Círculo',
     '00000000-0000-0000-0000-00000000da02');

-- Alejandro y Nora, los dos en la clase de Carmen
INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-00000000d101', '00000000-0000-0000-0000-00000000dac1',
     '00000000-0000-0000-0000-00000000daa1', 'EXP-REND-A', 'Alejandro'),
    ('00000000-0000-0000-0000-00000000d102', '00000000-0000-0000-0000-00000000dac1',
     '00000000-0000-0000-0000-00000000daa1', 'EXP-REND-N', 'Nora');

INSERT INTO public.vinculos_alumno_supervisor (alumno_id, supervisor_id, tipo_vinculo) VALUES
    ('00000000-0000-0000-0000-00000000d101', '00000000-0000-0000-0000-00000000da03', 'familiar');

INSERT INTO public.tareas (id, alumno_id, titulo, ambito, hora_inicio) VALUES
    -- Del catálogo común, asignada a los dos
    ('00000000-0000-0000-0000-00000000dd01', NULL, 'Asamblea', 'centro', '09:00'),
    -- De Alejandro: una de clase y otra de casa
    ('00000000-0000-0000-0000-00000000dd02', '00000000-0000-0000-0000-00000000d101', 'Lavarse las manos', 'centro', NULL),
    ('00000000-0000-0000-0000-00000000dd03', '00000000-0000-0000-0000-00000000d101', 'Merendar', 'hogar', NULL),
    -- De Nora
    ('00000000-0000-0000-0000-00000000dd04', '00000000-0000-0000-0000-00000000d102', 'Leer un cuento', 'centro', NULL),
    -- Plan B del catálogo común, sin asignar a nadie
    ('00000000-0000-0000-0000-00000000dd05', NULL, 'Juegos en clase', 'centro', NULL);

INSERT INTO public.pasos_tarea (id, tarea_id, orden, titulo, texto) VALUES
    ('00000000-0000-0000-0000-00000000de01', '00000000-0000-0000-0000-00000000dd02', 1, 'Abre el grifo', 'Gira el grifo.'),
    ('00000000-0000-0000-0000-00000000de02', '00000000-0000-0000-0000-00000000dd02', 2, 'Enjabona', 'Pon jabón en las manos.'),
    ('00000000-0000-0000-0000-00000000de03', '00000000-0000-0000-0000-00000000dd05', 1, 'Elige un juego', 'Elige un juego.'),
    ('00000000-0000-0000-0000-00000000de04', '00000000-0000-0000-0000-00000000dd04', 1, 'Abre el libro', 'Abre el libro.');

INSERT INTO public.recursos_multimedia (paso_id, tipo, archivo_url, origen) VALUES
    ('00000000-0000-0000-0000-00000000de01', 'imagen', 'https://ejemplo.es/grifo.jpg', 'externo'),
    ('00000000-0000-0000-0000-00000000de01', 'video', 'https://ejemplo.es/grifo.mp4', 'externo'),
    ('00000000-0000-0000-0000-00000000de02', 'imagen', 'https://ejemplo.es/jabon.jpg', 'externo'),
    ('00000000-0000-0000-0000-00000000de02', 'video', 'https://ejemplo.es/jabon.mp4', 'externo'),
    ('00000000-0000-0000-0000-00000000de04', 'imagen', 'https://ejemplo.es/libro.jpg', 'externo');

INSERT INTO public.asignaciones
    (id, estudiante_id, tarea_id, fecha, hora_inicio, orden, estado, plan_b_activado, plan_b_tarea_id)
VALUES
    -- Alejandro, jueves 12: Asamblea (empezada), Lavarse (con el Plan B activo) y Merendar
    ('00000000-0000-0000-0000-00000000db11', '00000000-0000-0000-0000-00000000d101',
     '00000000-0000-0000-0000-00000000dd01', '2026-11-12', NULL, 1, 'en_curso', false, NULL),
    ('00000000-0000-0000-0000-00000000db12', '00000000-0000-0000-0000-00000000d101',
     '00000000-0000-0000-0000-00000000dd02', '2026-11-12', '10:00', 2, 'pendiente', true,
     '00000000-0000-0000-0000-00000000dd05'),
    ('00000000-0000-0000-0000-00000000db13', '00000000-0000-0000-0000-00000000d101',
     '00000000-0000-0000-0000-00000000dd03', '2026-11-12', '17:00', 3, 'pendiente', false, NULL),
    -- Una cancelada, que no sale
    ('00000000-0000-0000-0000-00000000db14', '00000000-0000-0000-0000-00000000d101',
     '00000000-0000-0000-0000-00000000dd03', '2026-11-12', '18:00', 4, 'cancelada', false, NULL),
    -- Alejandro, martes 10
    ('00000000-0000-0000-0000-00000000db15', '00000000-0000-0000-0000-00000000d101',
     '00000000-0000-0000-0000-00000000dd01', '2026-11-10', NULL, 1, 'hecho', false, NULL),
    -- Nora, jueves 12
    ('00000000-0000-0000-0000-00000000db21', '00000000-0000-0000-0000-00000000d102',
     '00000000-0000-0000-0000-00000000dd01', '2026-11-12', NULL, 1, 'pendiente', false, NULL),
    ('00000000-0000-0000-0000-00000000db22', '00000000-0000-0000-0000-00000000d102',
     '00000000-0000-0000-0000-00000000dd04', '2026-11-12', '11:00', 2, 'pendiente', false, NULL);

INSERT INTO public.ejecuciones (asignacion_id, estudiante_id, inicio) VALUES
    ('00000000-0000-0000-0000-00000000db11', '00000000-0000-0000-0000-00000000d101', '2026-11-12 09:01+01'),
    ('00000000-0000-0000-0000-00000000db21', '00000000-0000-0000-0000-00000000d102', '2026-11-12 09:02+01');

-- En Supabase el rol authenticated ya tiene estos permisos; en un PostgreSQL normal no.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- ---- Comprobaciones ---------------------------------------------------------
DO $$
DECLARE
    ale_id   CONSTANT UUID := '00000000-0000-0000-0000-00000000d101';
    nora_id  CONSTANT UUID := '00000000-0000-0000-0000-00000000d102';
    planb    CONSTANT UUID := '00000000-0000-0000-0000-00000000dd05';
    jueves   CONSTANT DATE := '2026-11-12';
    carmen   CONSTANT TEXT := '00000000-0000-0000-0000-00000000da01';
    otro     CONSTANT TEXT := '00000000-0000-0000-0000-00000000da02';
    madre    CONSTANT TEXT := '00000000-0000-0000-0000-00000000da03';
    admin    CONSTANT TEXT := '00000000-0000-0000-0000-00000000da04';
    ale      CONSTANT TEXT := '00000000-0000-0000-0000-00000000da05';
    nora     CONSTANT TEXT := '00000000-0000-0000-0000-00000000da06';
    ref_ale  JSONB;
    ref_nora JSONB;
    r        RECORD;
    n        INTEGER;
    titulos  TEXT[];
BEGIN
    -- 1. Desde el editor SQL (sin sesión) secuencia_dia devuelve lo de siempre: en orden, sin la
    --    cancelada, con pasos y multimedia, horas reales y, nuevo, el Plan B.
    ref_ale := (SELECT jsonb_agg(to_jsonb(s)) FROM public.secuencia_dia(ale_id, jueves) s);
    ref_nora := (SELECT jsonb_agg(to_jsonb(s)) FROM public.secuencia_dia(nora_id, jueves) s);
    SELECT array_agg(e->'tarea'->>'titulo') INTO titulos FROM jsonb_array_elements(ref_ale) e;
    IF titulos IS DISTINCT FROM ARRAY['Asamblea', 'Lavarse las manos', 'Merendar'] THEN
        RAISE EXCEPTION 'FALLA orden o filtros de secuencia_dia: %', titulos;
    END IF;
    IF jsonb_array_length(ref_ale->1->'tarea'->'pasos') <> 2
       OR ref_ale->1->'tarea'->'pasos'->0->'foto'->>'url' <> 'https://ejemplo.es/grifo.jpg'
       OR ref_ale->1->'tarea'->'pasos'->0->'video'->>'url' <> 'https://ejemplo.es/grifo.mp4' THEN
        RAISE EXCEPTION 'FALLA pasos y multimedia en secuencia_dia: %', ref_ale->1->'tarea';
    END IF;
    IF (ref_ale->0->>'inicio_real')::TIMESTAMPTZ IS DISTINCT FROM '2026-11-12 09:01+01'::TIMESTAMPTZ
       OR ref_ale->0->>'estado' <> 'en_curso' THEN
        RAISE EXCEPTION 'FALLA hora real o estado en secuencia_dia: %', ref_ale->0;
    END IF;
    IF (ref_ale->1->>'plan_b_activado')::BOOLEAN IS DISTINCT FROM true
       OR (ref_ale->1->>'plan_b_tarea_id')::UUID IS DISTINCT FROM planb
       OR (ref_ale->0->>'plan_b_activado')::BOOLEAN IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'FALLA Plan B en secuencia_dia: %', ref_ale;
    END IF;

    SET LOCAL ROLE authenticated;

    -- 2. El tutor ve exactamente lo mismo de sus dos alumnos.
    PERFORM set_config('request.jwt.claim.sub', carmen, true);
    IF (SELECT jsonb_agg(to_jsonb(s)) FROM public.secuencia_dia(ale_id, jueves) s) IS DISTINCT FROM ref_ale
       OR (SELECT jsonb_agg(to_jsonb(s)) FROM public.secuencia_dia(nora_id, jueves) s) IS DISTINCT FROM ref_nora THEN
        RAISE EXCEPTION 'FALLA el tutor no ve la agenda completa de sus alumnos';
    END IF;

    -- 3. La familia ve la de su hijo, no la de otra alumna.
    PERFORM set_config('request.jwt.claim.sub', madre, true);
    IF (SELECT jsonb_agg(to_jsonb(s)) FROM public.secuencia_dia(ale_id, jueves) s) IS DISTINCT FROM ref_ale THEN
        RAISE EXCEPTION 'FALLA la familia no ve la agenda completa de su hijo';
    END IF;
    IF (SELECT count(*) FROM public.secuencia_dia(nora_id, jueves)) <> 0 THEN
        RAISE EXCEPTION 'FALLA la familia ve la agenda de otra alumna';
    END IF;

    -- 4. Un tutor de otra clase no ve nada.
    PERFORM set_config('request.jwt.claim.sub', otro, true);
    IF (SELECT count(*) FROM public.secuencia_dia(ale_id, jueves)) <> 0 THEN
        RAISE EXCEPTION 'FALLA otro tutor ve la agenda de Alejandro';
    END IF;

    -- 5. Administración lo ve todo.
    PERFORM set_config('request.jwt.claim.sub', admin, true);
    IF (SELECT jsonb_agg(to_jsonb(s)) FROM public.secuencia_dia(ale_id, jueves) s) IS DISTINCT FROM ref_ale THEN
        RAISE EXCEPTION 'FALLA administración no ve la agenda completa';
    END IF;

    -- 6. Alejandro ve su agenda entera (pasos, multimedia y Plan B), pero no la de Nora.
    PERFORM set_config('request.jwt.claim.sub', ale, true);
    IF (SELECT jsonb_agg(to_jsonb(s)) FROM public.secuencia_dia(ale_id, jueves) s) IS DISTINCT FROM ref_ale THEN
        RAISE EXCEPTION 'FALLA Alejandro no ve su agenda completa';
    END IF;
    IF (SELECT count(*) FROM public.secuencia_dia(nora_id, jueves)) <> 0 THEN
        RAISE EXCEPTION 'FALLA RGPD: Alejandro ve la agenda de Nora';
    END IF;

    -- 7. En las tablas, Alejandro solo lee lo suyo: sus asignaciones y ejecuciones, sus tareas, el
    --    Plan B activo (con sus pasos) y la multimedia de sus pasos.
    SELECT count(*) INTO n FROM public.asignaciones;
    IF n <> 5 OR EXISTS (SELECT 1 FROM public.asignaciones WHERE estudiante_id = nora_id) THEN
        RAISE EXCEPTION 'FALLA RGPD: Alejandro lee % asignaciones (debían ser sus 5)', n;
    END IF;
    IF EXISTS (SELECT 1 FROM public.ejecuciones WHERE estudiante_id = nora_id)
       OR (SELECT count(*) FROM public.ejecuciones) <> 1 THEN
        RAISE EXCEPTION 'FALLA RGPD: Alejandro lee ejecuciones de otra alumna';
    END IF;
    SELECT array_agg(titulo ORDER BY titulo) INTO titulos FROM public.tareas;
    IF titulos IS DISTINCT FROM ARRAY['Asamblea', 'Juegos en clase', 'Lavarse las manos', 'Merendar'] THEN
        RAISE EXCEPTION 'FALLA tareas que ve Alejandro: %', titulos;
    END IF;
    IF (SELECT count(*) FROM public.pasos_tarea WHERE tarea_id = planb) <> 1 THEN
        RAISE EXCEPTION 'FALLA Alejandro no ve los pasos de su Plan B activo';
    END IF;
    IF (SELECT count(*) FROM public.recursos_multimedia) <> 4 THEN
        RAISE EXCEPTION 'FALLA Alejandro no ve justo la multimedia de sus pasos';
    END IF;

    -- 8. Alejandro empieza y termina sus tareas, pero no puede tocar las de Nora.
    UPDATE public.asignaciones SET estado = 'en_curso' WHERE id = '00000000-0000-0000-0000-00000000db12';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'FALLA Alejandro no puede empezar su tarea'; END IF;
    INSERT INTO public.ejecuciones (asignacion_id, estudiante_id, inicio)
    VALUES ('00000000-0000-0000-0000-00000000db12', ale_id, now());
    UPDATE public.ejecuciones SET fin = now(), valoracion_emocional = 'contento'
    WHERE asignacion_id = '00000000-0000-0000-0000-00000000db12';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'FALLA Alejandro no puede terminar su tarea'; END IF;
    UPDATE public.asignaciones SET estado = 'hecho' WHERE id = '00000000-0000-0000-0000-00000000db22';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'FALLA RGPD: Alejandro ha cambiado una tarea de Nora'; END IF;
    BEGIN
        INSERT INTO public.ejecuciones (asignacion_id, estudiante_id, inicio)
        VALUES ('00000000-0000-0000-0000-00000000db22', nora_id, now());
        RAISE EXCEPTION 'FALLA RGPD: Alejandro ha guardado una ejecución de Nora';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;

    -- 9. Nora no ve las tareas de Alejandro, ni su Plan B, ni sus pasos ni su multimedia.
    PERFORM set_config('request.jwt.claim.sub', nora, true);
    SELECT array_agg(titulo ORDER BY titulo) INTO titulos FROM public.tareas;
    IF titulos IS DISTINCT FROM ARRAY['Asamblea', 'Leer un cuento'] THEN
        RAISE EXCEPTION 'FALLA RGPD: Nora ve estas tareas: %', titulos;
    END IF;
    IF EXISTS (SELECT 1 FROM public.pasos_tarea WHERE tarea_id <> '00000000-0000-0000-0000-00000000dd04')
       OR (SELECT count(*) FROM public.recursos_multimedia) <> 1
       OR public.puede_ver_tarea(planb)
       OR public.puede_ver_tarea('00000000-0000-0000-0000-00000000dd02') THEN
        RAISE EXCEPTION 'FALLA RGPD: Nora ve pasos o archivos de Alejandro';
    END IF;

    -- 10. Desde la app sin usuario (rol authenticated sin sesión) no se ve ninguna agenda.
    PERFORM set_config('request.jwt.claim.sub', '', true);
    IF (SELECT count(*) FROM public.secuencia_dia(ale_id, jueves)) <> 0 THEN
        RAISE EXCEPTION 'FALLA sin sesión se ve la agenda';
    END IF;

    RESET ROLE;

    -- 11. Permisos: la app llama a secuencia_dia con sesión; anon no. Las funciones de ayuda de las
    --     políticas no las puede llamar anon.
    IF NOT has_function_privilege('authenticated', 'public.secuencia_dia(uuid, date)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.secuencia_dia(uuid, date)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.puede_ver_agenda(uuid)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.alumno_ve_tarea(uuid, uuid)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.puede_ver_paso(uuid)', 'EXECUTE') THEN
        RAISE EXCEPTION 'FALLA permisos de ejecución';
    END IF;

    RAISE NOTICE 'rendimiento_agenda_alumno: las 11 comprobaciones pasan';
END $$;

ROLLBACK;
