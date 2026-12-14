-- Pruebas de 20261213000000_biblioteca_aislamiento_y_clonado_281.sql (SCRUM-281 · T-INT.1 y T-INT.2).
-- Comprueba CA-1 a CA-6 dentro de una transacción que se deshace al final:
--   - Creación por ámbito (centro para tutor / hogar para familia) y aislamiento por creado_por en 31.
--   - Asignación múltiple a varios alumnos con validación de franja horaria y lectura en secuencia_dia.
--   - Clonado individual para un alumno (clonar_tarea_para_alumno) sin tocar plantilla ni otros alumnos.
--   - Borrado conservando historial (eliminar_tarea_biblioteca) y sin dejar pendientes futuras.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-00000000e100', 'admin281@colegio.es'),
    ('00000000-0000-0000-0000-00000000e101', 'tutora281@colegio.es'),
    ('00000000-0000-0000-0000-00000000e102', 'otrotutor281@colegio.es'),
    ('00000000-0000-0000-0000-00000000e103', 'familia281@casa.es'),
    ('00000000-0000-0000-0000-00000000e104', 'otrafamilia281@casa.es'),
    ('00000000-0000-0000-0000-00000000e105', 'alu-00000000-0000-0000-0000-00000000e201@alumnos.agensible'),
    ('00000000-0000-0000-0000-00000000e106', 'alu-00000000-0000-0000-0000-00000000e202@alumnos.agensible');

INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-00000000e100', 'admin281@colegio.es', 'Admin 281', 'admin'),
    ('00000000-0000-0000-0000-00000000e101', 'tutora281@colegio.es', 'Carmen Tutora', 'tutor_docente'),
    ('00000000-0000-0000-0000-00000000e102', 'otrotutor281@colegio.es', 'Otro Tutor', 'tutor_docente'),
    ('00000000-0000-0000-0000-00000000e103', 'familia281@casa.es', 'Familia Alejandro', 'familiar'),
    ('00000000-0000-0000-0000-00000000e104', 'otrafamilia281@casa.es', 'Otra Familia', 'familiar'),
    ('00000000-0000-0000-0000-00000000e105', 'alu-00000000-0000-0000-0000-00000000e201@alumnos.agensible', 'Alejandro', 'estudiante'),
    ('00000000-0000-0000-0000-00000000e106', 'alu-00000000-0000-0000-0000-00000000e202@alumnos.agensible', 'Lucas', 'estudiante');

INSERT INTO public.centros (id, nombre, codigo) VALUES
    ('00000000-0000-0000-0000-00000000e0c1', 'CEE Prueba 281', 'PRUEBA-281');

INSERT INTO public.aulas (id, centro_id, nombre, tutor_titular_id) VALUES
    ('00000000-0000-0000-0000-00000000e0a1', '00000000-0000-0000-0000-00000000e0c1', 'Aula Triángulo', '00000000-0000-0000-0000-00000000e101'),
    ('00000000-0000-0000-0000-00000000e0a2', '00000000-0000-0000-0000-00000000e0c1', 'Aula Círculo', '00000000-0000-0000-0000-00000000e102');

INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-00000000e201', '00000000-0000-0000-0000-00000000e0c1', '00000000-0000-0000-0000-00000000e0a1', 'EXP-281A', 'Alejandro'),
    ('00000000-0000-0000-0000-00000000e202', '00000000-0000-0000-0000-00000000e0c1', '00000000-0000-0000-0000-00000000e0a1', 'EXP-281B', 'Lucas');

INSERT INTO public.vinculos_alumno_supervisor (alumno_id, supervisor_id, tipo_vinculo) VALUES
    ('00000000-0000-0000-0000-00000000e201', '00000000-0000-0000-0000-00000000e103', 'familiar');

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

DO $$
DECLARE
    tutora       CONSTANT TEXT := '00000000-0000-0000-0000-00000000e101';
    otro_tutor   CONSTANT TEXT := '00000000-0000-0000-0000-00000000e102';
    familia      CONSTANT TEXT := '00000000-0000-0000-0000-00000000e103';
    otra_fam     CONSTANT TEXT := '00000000-0000-0000-0000-00000000e104';
    alu1_sub     CONSTANT TEXT := '00000000-0000-0000-0000-00000000e105';
    alejandro    CONSTANT UUID := '00000000-0000-0000-0000-00000000e201';
    lucas        CONSTANT UUID := '00000000-0000-0000-0000-00000000e202';
    hoy          CONSTANT DATE := (NOW() AT TIME ZONE 'Europe/Madrid')::DATE;
    manana       CONSTANT DATE := hoy + 1;
    t_centro     UUID;
    t_sin_uso    UUID;
    t_hogar      UUID;
    t_clon       UUID;
    asig_ale_hoy UUID;
    asig_ale_man UUID;
    asig_luc_hoy UUID;
    n            INTEGER;
    titulo_check TEXT;
    progreso     JSONB;
BEGIN
    SET LOCAL ROLE authenticated;

    -- 1. CA-1: Carmen crea una plantilla de clase (centro) y guarda sus pasos
    PERFORM set_config('request.jwt.claim.sub', tutora, true);
    INSERT INTO public.tareas (alumno_id, titulo, descripcion, ambito, duracion_estimada_minutos)
    VALUES (NULL, 'Lavarse las manos 281', 'Antes de comer', 'centro', 30)
    RETURNING id INTO t_centro;

    PERFORM public.guardar_pasos(
        t_centro,
        '[{"titulo": "Abrir grifo", "texto": "Con calma", "pictograma_id": 2443}]'::jsonb
    );

    INSERT INTO public.tareas (alumno_id, titulo, ambito)
    VALUES (NULL, 'Plantilla sin asignaciones', 'centro')
    RETURNING id INTO t_sin_uso;

    -- Carmen no puede crear tarea con ámbito 'hogar'
    BEGIN
        INSERT INTO public.tareas (alumno_id, titulo, ambito)
        VALUES (NULL, 'Intento hogar tutor', 'hogar');
        RAISE EXCEPTION 'FALLA 1: tutor pudo insertar en ambito hogar';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    -- 2. CA-1: Familia crea una plantilla de casa (hogar) y no puede crear en 'centro'
    PERFORM set_config('request.jwt.claim.sub', familia, true);
    INSERT INTO public.tareas (alumno_id, titulo, ambito, duracion_estimada_minutos)
    VALUES (NULL, 'Preparar mochila 281', 'hogar', 30)
    RETURNING id INTO t_hogar;

    BEGIN
        INSERT INTO public.tareas (alumno_id, titulo, ambito)
        VALUES (NULL, 'Intento centro familia', 'centro');
        RAISE EXCEPTION 'FALLA 2: familia pudo insertar en ambito centro';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    -- 3. CA-2: Otro tutor NO ve ni puede editar ni borrar las plantillas de Carmen
    PERFORM set_config('request.jwt.claim.sub', otro_tutor, true);
    SELECT count(*) INTO n FROM public.tareas WHERE id IN (t_centro, t_hogar, t_sin_uso);
    IF n <> 0 THEN
        RAISE EXCEPTION 'FALLA 3: otro tutor ve % plantillas ajenas', n;
    END IF;
    UPDATE public.tareas SET titulo = 'Hack' WHERE id = t_centro;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 OR public.puede_editar_tarea(t_centro) THEN
        RAISE EXCEPTION 'FALLA 3: otro tutor pudo editar plantilla ajena';
    END IF;
    BEGIN
        PERFORM public.eliminar_tarea_biblioteca(t_centro);
        RAISE EXCEPTION 'FALLA 3: otro tutor pudo eliminar plantilla ajena';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    -- Otra familia NO ve ni edita la tarea de casa de Familia Alejandro
    PERFORM set_config('request.jwt.claim.sub', otra_fam, true);
    SELECT count(*) INTO n FROM public.tareas WHERE id = t_hogar;
    IF n <> 0 OR public.puede_editar_tarea(t_hogar) THEN
        RAISE EXCEPTION 'FALLA 3: otra familia ve o edita tarea de hogar ajena';
    END IF;

    -- 4. CA-3 y CA-4: Asignación masiva para Alejandro y Lucas en franja de tutor y bloqueo fuera de franja
    PERFORM set_config('request.jwt.claim.sub', tutora, true);
    INSERT INTO public.asignaciones (estudiante_id, tarea_id, fecha, hora_inicio, hora_fin, orden)
    VALUES (alejandro, t_centro, hoy, '09:30', '10:00', 1)
    RETURNING id INTO asig_ale_hoy;

    INSERT INTO public.asignaciones (estudiante_id, tarea_id, fecha, hora_inicio, hora_fin, orden)
    VALUES (alejandro, t_centro, manana, '09:30', '10:00', 1)
    RETURNING id INTO asig_ale_man;

    INSERT INTO public.asignaciones (estudiante_id, tarea_id, fecha, hora_inicio, hora_fin, orden)
    VALUES (lucas, t_centro, hoy, '09:30', '10:00', 1)
    RETURNING id INTO asig_luc_hoy;

    -- Tutor que cruza 15:00 (14:30 + 45 min) o programa a las 17:00 falla
    BEGIN
        INSERT INTO public.asignaciones (estudiante_id, tarea_id, fecha, hora_inicio, hora_fin)
        VALUES (alejandro, t_centro, hoy, '14:30', '15:15');
        RAISE EXCEPTION 'FALLA 4: tutor pudo programar cruzando las 15:00';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    -- Familia a las 10:00 falla
    PERFORM set_config('request.jwt.claim.sub', familia, true);
    BEGIN
        INSERT INTO public.asignaciones (estudiante_id, tarea_id, fecha, hora_inicio, hora_fin)
        VALUES (alejandro, t_hogar, hoy, '10:00', '10:30');
        RAISE EXCEPTION 'FALLA 4: familia pudo programar a las 10:00';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    -- Verificar que secuencia_dia devuelve la tarea al alumno, al tutor y a la familia
    PERFORM set_config('request.jwt.claim.sub', alu1_sub, true);
    SELECT count(*) INTO n FROM public.secuencia_dia(alejandro, hoy) WHERE tarea_id = t_centro;
    IF n <> 1 THEN RAISE EXCEPTION 'FALLA 4: alumno no ve asignación en secuencia_dia'; END IF;

    PERFORM set_config('request.jwt.claim.sub', familia, true);
    SELECT count(*) INTO n FROM public.secuencia_dia(alejandro, hoy) WHERE tarea_id = t_centro;
    IF n <> 1 THEN RAISE EXCEPTION 'FALLA 4: familia no ve asignación en secuencia_dia (40)'; END IF;

    -- 5. CA-5: Clonado individual para Alejandro sin alterar la plantilla ni la agenda de Lucas
    PERFORM set_config('request.jwt.claim.sub', tutora, true);
    t_clon := public.clonar_tarea_para_alumno(
        t_centro,
        alejandro,
        asig_ale_hoy,
        'Lavarse las manos (Alejandro)',
        'Paso adaptado',
        NULL,
        NULL,
        true
    );

    IF t_clon IS NULL OR t_clon = t_centro THEN
        RAISE EXCEPTION 'FALLA 5: clonar_tarea_para_alumno no creó nueva tarea';
    END IF;

    SELECT titulo INTO titulo_check FROM public.tareas WHERE id = t_centro;
    IF titulo_check <> 'Lavarse las manos 281' THEN
        RAISE EXCEPTION 'FALLA 5: la plantilla original cambió a %', titulo_check;
    END IF;

    SELECT tarea->>'titulo' INTO titulo_check
    FROM public.secuencia_dia(alejandro, hoy)
    WHERE id = asig_ale_hoy;
    IF titulo_check <> 'Lavarse las manos (Alejandro)' THEN
        RAISE EXCEPTION 'FALLA 5: agenda de Alejandro muestra %', titulo_check;
    END IF;

    SELECT tarea->>'titulo' INTO titulo_check
    FROM public.secuencia_dia(lucas, hoy)
    WHERE id = asig_luc_hoy;
    IF titulo_check <> 'Lavarse las manos 281' THEN
        RAISE EXCEPTION 'FALLA 5: agenda de Lucas cambió a %', titulo_check;
    END IF;

    IF (SELECT count(*) FROM public.pasos_tarea WHERE tarea_id = t_clon) <> 1 THEN
        RAISE EXCEPTION 'FALLA 5: los pasos no se clonaron a la copia';
    END IF;

    -- Otro tutor no puede clonar para Alejandro
    PERFORM set_config('request.jwt.claim.sub', otro_tutor, true);
    BEGIN
        PERFORM public.clonar_tarea_para_alumno(t_centro, alejandro, NULL, 'Hack', NULL, NULL, NULL, true);
        RAISE EXCEPTION 'FALLA 5: otro tutor pudo clonar para Alejandro';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    -- 6. CA-6: Borrado de biblioteca conservando el historial
    -- Lucas termina hoy la tarea t_centro (deja registro en ejecuciones); además Alejandro tiene t_centro mañana.
    PERFORM set_config('request.jwt.claim.sub', (SELECT id::TEXT FROM public.perfiles WHERE id = '00000000-0000-0000-0000-00000000e106'), true);
    INSERT INTO public.ejecuciones (asignacion_id, estudiante_id, inicio, fin, estado_final, valoracion_emocional)
    VALUES (asig_luc_hoy, lucas, NOW() - INTERVAL '20 minutes', NOW(), 'completada', 'contento');
    UPDATE public.asignaciones SET estado = 'hecho' WHERE id = asig_luc_hoy;

    PERFORM set_config('request.jwt.claim.sub', tutora, true);
    IF NOT public.eliminar_tarea_biblioteca(t_centro) THEN
        RAISE EXCEPTION 'FALLA 6: eliminar_tarea_biblioteca devolvió false';
    END IF;

    -- Ya no está activa ni sale en secuencia_dia (ni hoy ni mañana)
    IF EXISTS (SELECT 1 FROM public.tareas WHERE id = t_centro AND activo) THEN
        RAISE EXCEPTION 'FALLA 6: la tarea sigue activa tras eliminarla';
    END IF;
    IF EXISTS (SELECT 1 FROM public.secuencia_dia(alejandro, manana) WHERE tarea_id = t_centro) THEN
        RAISE EXCEPTION 'FALLA 6: la tarea borrada sigue saliendo en agenda futura';
    END IF;
    -- Se limpió la asignación futura pendiente sin ejecución
    IF EXISTS (SELECT 1 FROM public.asignaciones WHERE id = asig_ale_man) THEN
        RAISE EXCEPTION 'FALLA 6: asignación futura pendiente sin ejecución no se limpió';
    END IF;
    -- Pero el historial completado de Lucas en ejecuciones y progreso_alumno (43) se conserva intacto
    IF NOT EXISTS (SELECT 1 FROM public.ejecuciones WHERE asignacion_id = asig_luc_hoy AND valoracion_emocional = 'contento') THEN
        RAISE EXCEPTION 'FALLA 6: se borró el historial de ejecuciones';
    END IF;
    progreso := public.progreso_alumno(lucas, hoy, hoy);
    IF COALESCE((progreso->'resumen'->>'hechas')::INTEGER, 0) < 1 THEN
        RAISE EXCEPTION 'FALLA 6: progreso_alumno perdió la tarea completada tras borrarla de biblioteca: %', progreso;
    END IF;

    -- Borrado de tarea sin asignaciones sí la elimina físicamente
    IF NOT public.eliminar_tarea_biblioteca(t_sin_uso) THEN
        RAISE EXCEPTION 'FALLA 6: no borró tarea sin uso';
    END IF;
    IF EXISTS (SELECT 1 FROM public.tareas WHERE id = t_sin_uso) THEN
        RAISE EXCEPTION 'FALLA 6: tarea sin asignaciones debería borrarse físicamente';
    END IF;

    RESET ROLE;

    -- 7. anon no puede ejecutar las funciones RPC nuevas
    IF has_function_privilege('anon', 'public.clonar_tarea_para_alumno(uuid, uuid, uuid, text, text, integer, text, boolean)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.eliminar_tarea_biblioteca(uuid)', 'EXECUTE') THEN
        RAISE EXCEPTION 'FALLA 7: anon puede ejecutar RPCs de biblioteca';
    END IF;

    RAISE NOTICE 'biblioteca_aislamiento_y_clonado_281: las 7 comprobaciones pasan';
END $$;

ROLLBACK;
