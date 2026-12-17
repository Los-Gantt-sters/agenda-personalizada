-- Prueba de integración E2E SQL (SCRUM-287 · T-E2E.2 / CA-5):
-- Flujo completo sobre supabase/seed.sql:
--   1. Tutora Carmen crea tarea, guarda pasos con guardar_pasos y la asigna para hoy a Lucas.
--   2. Alumno Lucas lee secuencia_dia, inicia/termina la tarea y registra emoción 'contento'.
--   3. Tutora Carmen consulta progreso_alumno y comprueba que el contador de hechas y la emoción suben.
-- Se ejecuta dentro de una transacción que se deshace al final: no deja datos.
BEGIN;

-- En Supabase el rol authenticated ya tiene estos permisos; en un PostgreSQL normal no.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;

DO $$
DECLARE
    v_tutor   CONSTANT UUID := 'b0000000-0000-0000-0000-000000000002'; -- Carmen Heredia
    v_lucas   CONSTANT UUID := 'e0000000-0000-0000-0000-000000000002'; -- Lucas
    v_lucas_uid UUID;
    v_hechas_antes INTEGER;
    v_hechas_despues INTEGER;
    v_tarea_id UUID;
    v_asig_id UUID;
    v_secuencia_ok BOOLEAN := FALSE;
    v_prog_antes JSONB;
    v_prog_despues JSONB;
BEGIN
    SELECT id INTO v_lucas_uid
    FROM public.perfiles
    WHERE email = 'alu-' || v_lucas::text || '@alumnos.agensible'
      AND rol = 'estudiante'
    LIMIT 1;

    IF v_lucas_uid IS NULL THEN
        RAISE EXCEPTION 'FALLA E2E: falta la cuenta de alumno para Lucas (ejecuta seed.sql antes)';
    END IF;

    SET LOCAL ROLE authenticated;

    -- 1. Tutora Carmen consulta progreso inicial de hoy
    PERFORM set_config('request.jwt.claim.sub', v_tutor::text, true);
    v_prog_antes := public.progreso_alumno(v_lucas, CURRENT_DATE, CURRENT_DATE);
    v_hechas_antes := COALESCE((v_prog_antes->'resumen'->>'hechas')::INTEGER, 0);

    -- 2. Tutora Carmen crea tarea, guarda pasos y la asigna para hoy a Lucas
    INSERT INTO public.tareas (
        alumno_id, titulo, descripcion, tipo, subtipo, pictograma_id, pictograma_url,
        ambito, duracion_estimada_minutos, creado_por, activo
    ) VALUES (
        NULL,
        'Regar el huerto E2E',
        'Regar las macetas del patio.',
        'personal',
        'general',
        2443,
        'https://static.arasaac.org/pictograms/2443/2443_500.png',
        'centro',
        30,
        v_tutor,
        true
    )
    RETURNING id INTO v_tarea_id;

    PERFORM public.guardar_pasos(
        v_tarea_id,
        jsonb_build_array(
            jsonb_build_object(
                'id', NULL,
                'titulo', 'Coger regadera',
                'texto', 'Coger la regadera verde',
                'pictograma_id', 2443,
                'pictograma_url', 'https://static.arasaac.org/pictograms/2443/2443_500.png',
                'pictograma_origen', 'arasaac'
            ),
            jsonb_build_object(
                'id', NULL,
                'titulo', 'Regar plantas',
                'texto', 'Echar agua despacio',
                'pictograma_id', 2443,
                'pictograma_url', 'https://static.arasaac.org/pictograms/2443/2443_500.png',
                'pictograma_origen', 'arasaac'
            )
        )
    );

    INSERT INTO public.asignaciones (
        estudiante_id, tarea_id, fecha, hora_inicio, hora_fin, orden, estado
    ) VALUES (
        v_lucas, v_tarea_id, CURRENT_DATE, '11:30:00', '12:00:00', 4, 'pendiente'
    )
    RETURNING id INTO v_asig_id;

    -- 3. Alumno Lucas entra en su tableta: ve la tarea en secuencia_dia y la completa con 'contento'
    PERFORM set_config('request.jwt.claim.sub', v_lucas_uid::text, true);

    SELECT EXISTS (
        SELECT 1
        FROM public.secuencia_dia(v_lucas, CURRENT_DATE) s
        WHERE s.id = v_asig_id
          AND s.tarea->>'titulo' = 'Regar el huerto E2E'
          AND jsonb_array_length(COALESCE(s.tarea->'pasos', '[]'::jsonb)) = 2
    ) INTO v_secuencia_ok;

    IF NOT v_secuencia_ok THEN
        RAISE EXCEPTION 'FALLA E2E: Lucas no ve la tarea asignada con sus 2 pasos en secuencia_dia';
    END IF;

    INSERT INTO public.ejecuciones (
        asignacion_id, estudiante_id, inicio, fin, duracion_real_segundos, estado_final, valoracion_emocional
    ) VALUES (
        v_asig_id, v_lucas, NOW() - INTERVAL '10 minutes', NOW(), 600, 'completada', 'contento'
    );

    UPDATE public.asignaciones SET estado = 'hecho' WHERE id = v_asig_id;

    -- 4. Tutora Carmen consulta progreso_alumno y comprueba el resultado (43)
    PERFORM set_config('request.jwt.claim.sub', v_tutor::text, true);
    v_prog_despues := public.progreso_alumno(v_lucas, CURRENT_DATE, CURRENT_DATE);
    v_hechas_despues := COALESCE((v_prog_despues->'resumen'->>'hechas')::INTEGER, 0);

    IF v_hechas_despues <> v_hechas_antes + 1 THEN
        RAISE EXCEPTION 'FALLA E2E: hechas antes=% y despues=%, se esperaba +1', v_hechas_antes, v_hechas_despues;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(COALESCE(v_prog_despues->'tareas', '[]'::jsonb)) t
        WHERE t->>'titulo' = 'Regar el huerto E2E'
          AND t->>'estado' = 'hecha'
          AND t->>'emocion' = 'contento'
    ) THEN
        RAISE EXCEPTION 'FALLA E2E: la tarea completada con emocion contento no aparece en progreso_alumno';
    END IF;

    RESET ROLE;
    RAISE NOTICE 'flujo_tutor_alumno_e2e: ciclo completo Tutor -> Alumno -> Progreso OK';
END $$;

ROLLBACK;
