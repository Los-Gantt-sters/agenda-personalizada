-- ==============================================================================
-- Pruebas de SCRUM-292 (T-RT.1): avisos SOS del alumno al tutor en tiempo real.
-- Se ejecutan después de supabase_minimo.sql y las migraciones (ver README.md).
--
-- Realtime solo envía a cada usuario las filas que su política de lectura (RLS) le deja ver, así que
-- comprobar la política y la publicación es comprobar lo que le llega a cada tutor.
-- ==============================================================================
BEGIN;

INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-0000000d0001', 'titular@sos.test'),
    ('00000000-0000-0000-0000-0000000d0002', 'ajena@sos.test'),
    ('00000000-0000-0000-0000-0000000d0003', 'alumno@sos.test');
INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-0000000d0001', 'titular@sos.test', 'Tutora titular', 'tutor_docente'),
    ('00000000-0000-0000-0000-0000000d0002', 'ajena@sos.test', 'Tutora de otra aula', 'tutor_docente'),
    ('00000000-0000-0000-0000-0000000d0003', 'alumno@sos.test', 'Alumno', 'estudiante')
ON CONFLICT (id) DO UPDATE SET rol = EXCLUDED.rol;
INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-0000000d00c1', 'CEE Purísima', 'PRUEBA-292');
INSERT INTO public.aulas (id, centro_id, nombre, tutor_titular_id) VALUES
    ('00000000-0000-0000-0000-0000000d00a1', '00000000-0000-0000-0000-0000000d00c1', 'Aula Rombo',
     '00000000-0000-0000-0000-0000000d0001'),
    ('00000000-0000-0000-0000-0000000d00a2', '00000000-0000-0000-0000-0000000d00c1', 'Aula Sol',
     '00000000-0000-0000-0000-0000000d0002');
INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-0000000d0101', '00000000-0000-0000-0000-0000000d00c1',
     '00000000-0000-0000-0000-0000000d00a1', 'EXP-SOS-1', 'Alejandro');

-- Permisos de tabla que Supabase concede por defecto.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated; -- para auth.uid()

-- 1. Las tablas de las que depende el tiempo real están en la publicación de Realtime.
--    (En un PostgreSQL sin Supabase no existe la publicación y no se comprueba.)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        ASSERT EXISTS (SELECT 1 FROM pg_publication_tables
                       WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
                         AND tablename = 'avisos_peticiones'),
            'FALLA 1a: avisos_peticiones no está en la publicación supabase_realtime';
        ASSERT EXISTS (SELECT 1 FROM pg_publication_tables
                       WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
                         AND tablename = 'asignaciones'),
            'FALLA 1b: asignaciones no está en la publicación supabase_realtime';
    END IF;
END $$;

-- 2. El alumno guarda su aviso de ayuda (con la necesidad y la urgencia).
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d0003', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    INSERT INTO public.avisos_peticiones (id, estudiante_id, necesidad, urgencia, sala_actual)
    VALUES ('00000000-0000-0000-0000-0000000d0901', '00000000-0000-0000-0000-0000000d0101',
            'urgencia', true, 'Aula Rombo');
EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FALLA 2: el alumno no ha podido guardar su aviso (%)', SQLERRM;
END $$;

-- 3. Su tutora titular lo ve (y por eso le llega por Realtime).
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d0001', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    ASSERT (SELECT count(*) FROM public.avisos_peticiones
            WHERE id = '00000000-0000-0000-0000-0000000d0901') = 1,
        'FALLA 3: la tutora titular no ve el aviso de su alumno';
END $$;

-- 4. Una tutora que no es de ese alumno ni lo ve ni lo puede cambiar (CA-4).
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d0002', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE filas INTEGER;
BEGIN
    ASSERT (SELECT count(*) FROM public.avisos_peticiones) = 0,
        'FALLA 4a: una tutora ajena ve el aviso';
    UPDATE public.avisos_peticiones SET atendido = true
    WHERE id = '00000000-0000-0000-0000-0000000d0901';
    GET DIAGNOSTICS filas = ROW_COUNT;
    ASSERT filas = 0, 'FALLA 4b: una tutora ajena ha marcado el aviso como atendido';
END $$;

-- 5. La tutora titular lo atiende: se guarda quién y cuándo (CA-3).
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d0001', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE filas INTEGER;
BEGIN
    UPDATE public.avisos_peticiones
    SET atendido = true, atendido_en = now(),
        atendido_por_id = '00000000-0000-0000-0000-0000000d0001'
    WHERE id = '00000000-0000-0000-0000-0000000d0901';
    GET DIAGNOSTICS filas = ROW_COUNT;
    ASSERT filas = 1, 'FALLA 5a: la tutora titular no ha podido atender el aviso';
    ASSERT (SELECT atendido AND atendido_en IS NOT NULL
                AND atendido_por_id = '00000000-0000-0000-0000-0000000d0001'
            FROM public.avisos_peticiones WHERE id = '00000000-0000-0000-0000-0000000d0901'),
        'FALLA 5b: no queda guardado quién y cuándo lo atendió';
END $$;

-- 6. Un aviso con una necesidad que no existe no se guarda.
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d0003', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    BEGIN
        INSERT INTO public.avisos_peticiones (estudiante_id, necesidad)
        VALUES ('00000000-0000-0000-0000-0000000d0101', 'inventada');
        RAISE EXCEPTION 'FALLA 6: se ha guardado una necesidad que no existe';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    RAISE NOTICE 'avisos_realtime: las 6 comprobaciones pasan';
END $$;

ROLLBACK;
