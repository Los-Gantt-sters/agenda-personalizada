-- ==============================================================================
-- Pruebas de SCRUM-296 · T-PRG.1 (historia SCRUM-285): 20261204100000_progreso_emociones_y_metricas.sql
--   · ejecuciones.valoracion_emocional admite solo las 5 emociones de la pantalla 09.
--   · progreso_alumno da el porcentaje de hechas, el reparto de emociones, las semanas (vista
--     «Mes») y el resumen de avisos de «Ayuda» (alertas SOS) de la pantalla 43.
-- Se ejecutan dentro de una transacción que se deshace al final: no dejan datos.
-- Cómo ejecutarlas: ver supabase/tests/README.md.
-- ==============================================================================
BEGIN;

-- ---- Datos de prueba --------------------------------------------------------
INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-00000000dd01', 'tutora@metricas.es'),
    ('00000000-0000-0000-0000-00000000dd02', 'familia@metricas.es');
INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-00000000dd01', 'tutora@metricas.es', 'Tutora', 'tutor_docente'),
    ('00000000-0000-0000-0000-00000000dd02', 'familia@metricas.es', 'Familia', 'familiar')
ON CONFLICT (id) DO UPDATE SET rol = EXCLUDED.rol;

INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-0000000dd0c1', 'CEE Purísima', 'PRUEBA-296');
INSERT INTO public.aulas (id, centro_id, nombre, tutor_titular_id) VALUES
    ('00000000-0000-0000-0000-0000000dd0a1', '00000000-0000-0000-0000-0000000dd0c1', 'Aula Estrella',
     '00000000-0000-0000-0000-00000000dd01');
INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-0000000dd0e1', '00000000-0000-0000-0000-0000000dd0c1',
     '00000000-0000-0000-0000-0000000dd0a1', 'EXP-296', 'Lucía');
INSERT INTO public.vinculos_alumno_supervisor (alumno_id, supervisor_id, tipo_vinculo) VALUES
    ('00000000-0000-0000-0000-0000000dd0e1', '00000000-0000-0000-0000-00000000dd02', 'familiar');
INSERT INTO public.tareas (id, alumno_id, titulo, ambito, hora_inicio) VALUES
    ('00000000-0000-0000-0000-0000000dd0f1', '00000000-0000-0000-0000-0000000dd0e1', 'Asamblea', 'centro', '09:00');

-- Noviembre de 2026: 3 semanas con tareas (del lunes 2, del lunes 9 y del lunes 30, que acaba en
-- diciembre). 7 tareas, 4 hechas (57 %); una cancelada, que no cuenta.
INSERT INTO public.asignaciones (id, estudiante_id, tarea_id, fecha, estado, pendiente_motivo)
SELECT ('00000000-0000-0000-0000-0000000dd' || v.id)::UUID,
       '00000000-0000-0000-0000-0000000dd0e1', '00000000-0000-0000-0000-0000000dd0f1',
       v.fecha::DATE, v.estado, v.motivo
FROM (VALUES
    ('101', '2026-11-02', 'hecho',      NULL),
    ('102', '2026-11-03', 'completada', NULL),
    ('103', '2026-11-04', 'pendiente',  'tiempo_agotado'),
    ('104', '2026-11-10', 'hecho',      NULL),
    ('105', '2026-11-11', 'pendiente',  'tiempo_agotado'),
    ('106', '2026-11-12', 'pendiente',  NULL),
    ('107', '2026-11-30', 'hecho',      NULL),
    ('108', '2026-11-30', 'cancelada',  NULL)
) AS v(id, fecha, estado, motivo);

INSERT INTO public.ejecuciones (asignacion_id, estudiante_id, inicio, fin, valoracion_emocional)
SELECT ('00000000-0000-0000-0000-0000000dd' || v.id)::UUID,
       '00000000-0000-0000-0000-0000000dd0e1', now(), now(), v.emocion
FROM (VALUES ('101', 'contento'), ('102', 'contento'), ('104', 'cansado'), ('107', NULL))
    AS v(id, emocion);

INSERT INTO public.avisos_peticiones (estudiante_id, necesidad, urgencia, atendido, creado_en) VALUES
    ('00000000-0000-0000-0000-0000000dd0e1', 'bano',     false, true,  '2026-11-03 10:00+01'),
    ('00000000-0000-0000-0000-0000000dd0e1', 'urgencia', true,  true,  '2026-11-10 11:00+01'),
    ('00000000-0000-0000-0000-0000000dd0e1', 'urgencia', true,  false, '2026-11-30 23:30+01'),
    ('00000000-0000-0000-0000-0000000dd0e1', 'agua',     false, false, '2026-12-01 00:30+01'); -- diciembre en Madrid

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;

-- ---- Comprobaciones ---------------------------------------------------------
DO $$
DECLARE
    tutora  CONSTANT TEXT := '00000000-0000-0000-0000-00000000dd01';
    familia CONSTANT TEXT := '00000000-0000-0000-0000-00000000dd02';
    lucia   CONSTANT UUID := '00000000-0000-0000-0000-0000000dd0e1';
    emocion TEXT;
    p JSONB;
    quien TEXT;
BEGIN
    -- 1. Las 5 emociones de la pantalla 09 se guardan
    FOREACH emocion IN ARRAY ARRAY['contento', 'tranquilo', 'cansado', 'triste', 'enfadado'] LOOP
        UPDATE public.ejecuciones SET valoracion_emocional = emocion
        WHERE asignacion_id = '00000000-0000-0000-0000-0000000dd107';
    END LOOP;
    UPDATE public.ejecuciones SET valoracion_emocional = NULL
    WHERE asignacion_id = '00000000-0000-0000-0000-0000000dd107';

    -- 2. Las 4 antiguas del esquema inicial ya no, ni ninguna otra
    FOREACH emocion IN ARRAY ARRAY['neutral', 'bien', 'regular', 'mal', 'inventada'] LOOP
        BEGIN
            UPDATE public.ejecuciones SET valoracion_emocional = emocion
            WHERE asignacion_id = '00000000-0000-0000-0000-0000000dd107';
            RAISE EXCEPTION 'FALLA emoción admitida: %', emocion;
        EXCEPTION WHEN check_violation THEN NULL;
        END;
    END LOOP;

    -- Mes de noviembre, como tutora y como familia: los dos ven lo mismo
    SET LOCAL ROLE authenticated;
    FOREACH quien IN ARRAY ARRAY[tutora, familia] LOOP
        PERFORM set_config('request.jwt.claim.sub', quien, true);
        p := public.progreso_alumno(lucia, '2026-11-01', '2026-11-30');

        -- 3. Porcentaje de hechas del periodo y tareas sin terminar a tiempo (auto-pendiente)
        IF p->'resumen' @> '{"total": 7, "hechas": 4, "sin_terminar": 2, "porcentaje_hechas": 57}'::JSONB IS NOT TRUE THEN
            RAISE EXCEPTION 'FALLA resumen (%): %', quien, p->'resumen';
        END IF;

        -- 4. Reparto de emociones: 2 de 3 contento (67 %), 1 de 3 cansado (33 %)
        IF p->'emociones' <> '[{"emocion": "contento", "total": 2, "porcentaje": 67},
                               {"emocion": "cansado", "total": 1, "porcentaje": 33}]'::JSONB THEN
            RAISE EXCEPTION 'FALLA emociones (%): %', quien, p->'emociones';
        END IF;

        -- 5. Semanas de lunes a domingo, también la que acaba en diciembre
        IF p->'semanas' <> '[{"desde": "2026-11-02", "hasta": "2026-11-08", "total": 3, "hechas": 2, "porcentaje": 67},
                             {"desde": "2026-11-09", "hasta": "2026-11-15", "total": 3, "hechas": 1, "porcentaje": 33},
                             {"desde": "2026-11-30", "hasta": "2026-12-06", "total": 1, "hechas": 1, "porcentaje": 100}]'::JSONB THEN
            RAISE EXCEPTION 'FALLA semanas (%): %', quien, p->'semanas';
        END IF;

        -- 6. Porcentaje de cada día
        IF (SELECT string_agg(d->>'fecha' || '=' || (d->>'porcentaje'), ' ' ORDER BY d->>'fecha')
            FROM jsonb_array_elements(p->'dias') d)
           <> '2026-11-02=100 2026-11-03=100 2026-11-04=0 2026-11-10=100 2026-11-11=0 2026-11-12=0 2026-11-30=100' THEN
            RAISE EXCEPTION 'FALLA días (%): %', quien, p->'dias';
        END IF;

        -- 7. Avisos de «Ayuda» del mes (día de Madrid): 3, 2 urgentes y 1 sin atender
        IF p->'avisos_resumen' <> '{"total": 3, "urgentes": 2, "urgentes_sin_atender": 1}'::JSONB
           OR jsonb_array_length(p->'avisos') <> 3 THEN
            RAISE EXCEPTION 'FALLA avisos (%): % %', quien, p->'avisos_resumen', p->'avisos';
        END IF;
    END LOOP;

    -- 8. Vista «Día»: un día sin emociones ni avisos
    p := public.progreso_alumno(lucia, '2026-11-04', '2026-11-04');
    IF p->'resumen' @> '{"total": 1, "hechas": 0, "porcentaje_hechas": 0, "sin_terminar": 1}'::JSONB IS NOT TRUE
       OR p->'emociones' <> '[]'::JSONB
       OR p->'semanas' <> '[{"desde": "2026-11-02", "hasta": "2026-11-08", "total": 1, "hechas": 0, "porcentaje": 0}]'::JSONB
       OR p->'avisos_resumen' <> '{"total": 0, "urgentes": 0, "urgentes_sin_atender": 0}'::JSONB THEN
        RAISE EXCEPTION 'FALLA vista día: %', p;
    END IF;

    -- 9. porcentaje(): redondeo y total 0
    RESET ROLE;
    IF public.porcentaje(1, 3) <> 33 OR public.porcentaje(2, 3) <> 67 OR public.porcentaje(1, 2) <> 50
       OR public.porcentaje(0, 0) <> 0 OR public.porcentaje(NULL, NULL) <> 0 OR public.porcentaje(5, 5) <> 100 THEN
        RAISE EXCEPTION 'FALLA porcentaje()';
    END IF;

    RAISE NOTICE 'progreso_emociones_y_metricas: las 9 comprobaciones pasan';
END $$;

ROLLBACK;
