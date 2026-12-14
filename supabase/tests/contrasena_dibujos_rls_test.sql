-- Pruebas de quién puede poner la contraseña de dibujos de un alumno (SCRUM-306): su tutor o un
-- admin, nunca su familia ni otro tutor. La política es la de actualización de public.alumnos.
-- Se ejecutan dentro de una transacción que se deshace al final: no dejan datos.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-00000000dd01', 'tutora306@prueba.es'),
    ('00000000-0000-0000-0000-00000000dd02', 'otro306@prueba.es'),
    ('00000000-0000-0000-0000-00000000dd03', 'familia306@prueba.es');
INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-00000000dd01', 'tutora306@prueba.es', 'Tutora', 'tutor_docente'),
    ('00000000-0000-0000-0000-00000000dd02', 'otro306@prueba.es', 'Otro', 'tutor_docente'),
    ('00000000-0000-0000-0000-00000000dd03', 'familia306@prueba.es', 'Familia', 'familiar');
INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-0000000306c0', 'CEE Purísima', 'PRUEBA-306');
INSERT INTO public.aulas (id, centro_id, nombre, tutor_titular_id) VALUES
    ('00000000-0000-0000-0000-0000000306a0', '00000000-0000-0000-0000-0000000306c0', 'Aula 306',
     '00000000-0000-0000-0000-00000000dd01');
INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-0000000306d1', '00000000-0000-0000-0000-0000000306c0',
     '00000000-0000-0000-0000-0000000306a0', 'EXP-306A', 'Lucía');
INSERT INTO public.vinculos_alumno_supervisor (alumno_id, supervisor_id, tipo_vinculo) VALUES
    ('00000000-0000-0000-0000-0000000306d1', '00000000-0000-0000-0000-00000000dd03', 'familiar');

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

DO $$
DECLARE
    quien TEXT;
    n INTEGER;
BEGIN
    -- 1 y 2. La familia y otro tutor no cambian ninguna fila
    FOREACH quien IN ARRAY ARRAY['00000000-0000-0000-0000-00000000dd03', '00000000-0000-0000-0000-00000000dd02'] LOOP
        PERFORM set_config('request.jwt.claim.sub', quien, true);
        SET LOCAL ROLE authenticated;
        UPDATE public.alumnos SET secuencia_acceso = '["🐱", "🏠", "🌞"]'
        WHERE id = '00000000-0000-0000-0000-0000000306d1';
        GET DIAGNOSTICS n = ROW_COUNT;
        RESET ROLE;
        IF n <> 0 THEN RAISE EXCEPTION 'FALLA: % puede cambiar los dibujos', quien; END IF;
    END LOOP;

    -- 3. Su tutora sí, y con eso se crea la cuenta del alumno
    PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000dd01', true);
    SET LOCAL ROLE authenticated;
    UPDATE public.alumnos SET secuencia_acceso = '["🐱", "🏠", "🌞"]'
    WHERE id = '00000000-0000-0000-0000-0000000306d1';
    GET DIAGNOSTICS n = ROW_COUNT;
    RESET ROLE;
    IF n <> 1 OR NOT EXISTS (SELECT 1 FROM auth.users
        WHERE email = 'alu-00000000-0000-0000-0000-0000000306d1@alumnos.agensible') THEN
        RAISE EXCEPTION 'FALLA: la tutora no puede poner los dibujos';
    END IF;

    RAISE NOTICE 'contrasena_dibujos_rls: las 3 comprobaciones pasan';
END $$;

ROLLBACK;
