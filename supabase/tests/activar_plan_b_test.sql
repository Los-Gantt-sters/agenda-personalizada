-- ==============================================================================
-- Pruebas de SCRUM-293 (T-RT.2): activar_plan_b, la activación del Plan B en una transacción.
-- Se ejecutan después de supabase_minimo.sql y las migraciones (ver README.md).
-- ==============================================================================
BEGIN;

INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-0000000e0001', 'titular@planb293.test'),
    ('00000000-0000-0000-0000-0000000e0002', 'ajena@planb293.test');
INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-0000000e0001', 'titular@planb293.test', 'Tutora titular', 'tutor_docente'),
    ('00000000-0000-0000-0000-0000000e0002', 'ajena@planb293.test', 'Tutora de otra aula', 'tutor_docente')
ON CONFLICT (id) DO UPDATE SET rol = EXCLUDED.rol;
INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-0000000e00c1', 'CEE Purísima', 'PRUEBA-293');
INSERT INTO public.aulas (id, centro_id, nombre, tutor_titular_id) VALUES
    ('00000000-0000-0000-0000-0000000e00a1', '00000000-0000-0000-0000-0000000e00c1', 'Aula Rombo',
     '00000000-0000-0000-0000-0000000e0001'),
    ('00000000-0000-0000-0000-0000000e00a2', '00000000-0000-0000-0000-0000000e00c1', 'Aula Sol',
     '00000000-0000-0000-0000-0000000e0002');
INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-0000000e0101', '00000000-0000-0000-0000-0000000e00c1',
     '00000000-0000-0000-0000-0000000e00a1', 'EXP-293-1', 'Alejandro'),
    ('00000000-0000-0000-0000-0000000e0102', '00000000-0000-0000-0000-0000000e00c1',
     '00000000-0000-0000-0000-0000000e00a2', 'EXP-293-2', 'Lucía');
INSERT INTO public.tareas (id, titulo) VALUES
    ('00000000-0000-0000-0000-0000000e0201', 'Recreo en el patio'),
    ('00000000-0000-0000-0000-0000000e0202', 'Juegos en clase'),
    ('00000000-0000-0000-0000-0000000e0203', 'Lectura'),
    ('00000000-0000-0000-0000-0000000e0204', 'Dibujo');
-- a1: bloqueada y con Plan B · a2: pendiente y con Plan B · a3: sin Plan B · a4: alumna de otra aula
INSERT INTO public.asignaciones (id, estudiante_id, tarea_id, fecha, estado, plan_b_tarea_id) VALUES
    ('00000000-0000-0000-0000-0000000e0301', '00000000-0000-0000-0000-0000000e0101',
     '00000000-0000-0000-0000-0000000e0201', CURRENT_DATE, 'bloqueada',
     '00000000-0000-0000-0000-0000000e0202'),
    ('00000000-0000-0000-0000-0000000e0302', '00000000-0000-0000-0000-0000000e0101',
     '00000000-0000-0000-0000-0000000e0203', CURRENT_DATE, 'pendiente',
     '00000000-0000-0000-0000-0000000e0202'),
    ('00000000-0000-0000-0000-0000000e0303', '00000000-0000-0000-0000-0000000e0101',
     '00000000-0000-0000-0000-0000000e0204', CURRENT_DATE, 'pendiente', NULL),
    ('00000000-0000-0000-0000-0000000e0304', '00000000-0000-0000-0000-0000000e0102',
     '00000000-0000-0000-0000-0000000e0201', CURRENT_DATE, 'bloqueada',
     '00000000-0000-0000-0000-0000000e0202');

-- Permisos de tabla que Supabase concede por defecto.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated; -- para auth.uid()

-- 1. La tutora titular activa el Plan B de dos tareas de su alumno: cambian las dos, y la bloqueada
--    vuelve a pendiente para poder hacerse.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000e0001', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n INTEGER;
BEGIN
    n := public.activar_plan_b(ARRAY['00000000-0000-0000-0000-0000000e0301',
                                     '00000000-0000-0000-0000-0000000e0302']::uuid[], true);
    ASSERT n = 2, 'FALLA 1a: tenían que cambiar 2 asignaciones y han cambiado ' || n;
    ASSERT (SELECT count(*) FROM public.asignaciones
            WHERE id IN ('00000000-0000-0000-0000-0000000e0301', '00000000-0000-0000-0000-0000000e0302')
              AND plan_b_activado) = 2,
        'FALLA 1b: el Plan B no ha quedado activado en las dos';
    ASSERT (SELECT estado FROM public.asignaciones
            WHERE id = '00000000-0000-0000-0000-0000000e0301') = 'pendiente',
        'FALLA 1c: la tarea bloqueada no ha vuelto a pendiente';
    ASSERT (SELECT estado FROM public.asignaciones
            WHERE id = '00000000-0000-0000-0000-0000000e0302') = 'pendiente',
        'FALLA 1d: la tarea pendiente ha cambiado de estado';
END $$;

-- 2. Desactivarlo no toca el estado.
DO $$
DECLARE n INTEGER;
BEGIN
    n := public.activar_plan_b(ARRAY['00000000-0000-0000-0000-0000000e0301']::uuid[], false);
    ASSERT n = 1, 'FALLA 2a: no se ha podido desactivar';
    ASSERT (SELECT NOT plan_b_activado AND estado = 'pendiente' FROM public.asignaciones
            WHERE id = '00000000-0000-0000-0000-0000000e0301'),
        'FALLA 2b: al desactivar cambió el estado o no se apagó el Plan B';
END $$;

-- 3. Todo o nada: si una de las asignaciones no es de sus alumnos, no cambia ninguna.
DO $$
BEGIN
    BEGIN
        PERFORM public.activar_plan_b(ARRAY['00000000-0000-0000-0000-0000000e0301',
                                            '00000000-0000-0000-0000-0000000e0304']::uuid[], true);
        RAISE EXCEPTION 'FALLA 3a: ha dejado activar el Plan B de una alumna de otra aula';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    ASSERT NOT (SELECT plan_b_activado FROM public.asignaciones
                WHERE id = '00000000-0000-0000-0000-0000000e0301'),
        'FALLA 3b: ha cambiado la asignación propia aunque otra fallaba';
END $$;

-- 4. Sin Plan B vinculado no se puede activar, y no cambia ninguna de las demás.
DO $$
BEGIN
    BEGIN
        PERFORM public.activar_plan_b(ARRAY['00000000-0000-0000-0000-0000000e0301',
                                            '00000000-0000-0000-0000-0000000e0303']::uuid[], true);
        RAISE EXCEPTION 'FALLA 4a: ha activado el Plan B de una tarea que no tiene';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    ASSERT NOT (SELECT plan_b_activado FROM public.asignaciones
                WHERE id = '00000000-0000-0000-0000-0000000e0301'),
        'FALLA 4b: ha cambiado una asignación aunque otra no tenía Plan B';
END $$;

-- 5. Una lista vacía o repetida no da error: 0 cambios y 1 cambio.
DO $$
BEGIN
    ASSERT public.activar_plan_b('{}'::uuid[], true) = 0, 'FALLA 5a: lista vacía';
    ASSERT public.activar_plan_b(ARRAY['00000000-0000-0000-0000-0000000e0302',
                                       '00000000-0000-0000-0000-0000000e0302']::uuid[], true) = 1,
        'FALLA 5b: una asignación repetida cuenta dos veces';
END $$;

-- 6. Una tutora de otra aula no puede activar el Plan B de este alumno.
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000e0002', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    BEGIN
        PERFORM public.activar_plan_b(ARRAY['00000000-0000-0000-0000-0000000e0302']::uuid[], false);
        RAISE EXCEPTION 'FALLA 6a: una tutora ajena ha cambiado el Plan B';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;

-- 7. Sin sesión (anon) no se puede ejecutar.
RESET ROLE;
DO $$
BEGIN
    ASSERT NOT has_function_privilege('anon', 'public.activar_plan_b(uuid[], boolean)', 'EXECUTE'),
        'FALLA 7a: anon puede ejecutar activar_plan_b';
    ASSERT has_function_privilege('authenticated', 'public.activar_plan_b(uuid[], boolean)', 'EXECUTE'),
        'FALLA 7b: los usuarios con sesión no pueden ejecutar activar_plan_b';
    RAISE NOTICE 'activar_plan_b: las 7 comprobaciones pasan';
END $$;

ROLLBACK;
