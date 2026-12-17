-- Pruebas del alta y la edición de usuarios desde la 50b (SCRUM-278,
-- migración 20261211000000_alta_usuarios_50b.sql).
-- Se ejecutan dentro de una transacción que se deshace al final: no dejan datos.
-- Si una comprobación falla, se para con un error que dice cuál.
-- Cómo ejecutarlas: ver supabase/tests/README.md.
BEGIN;

-- ---- Datos de prueba --------------------------------------------------------
INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-00000000cc00', 'admin50b@prueba.es'),
    ('00000000-0000-0000-0000-00000000cc03', 'familia50b@prueba.es');
INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-00000000cc00', 'admin50b@prueba.es', 'Marta Soler', 'admin'),
    ('00000000-0000-0000-0000-00000000cc03', 'familia50b@prueba.es', 'Familia Gil', 'familiar');
INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-0000000050c0', 'CEE Purísima', 'PRUEBA-50B');
INSERT INTO public.cursos_lectivos (id, anio_escolar, fecha_inicio, fecha_fin, activo)
VALUES ('00000000-0000-0000-0000-0000000050c1', '2090-2091', '2090-09-01', '2091-06-30', true);
INSERT INTO public.aulas (id, centro_id, curso_lectivo_id, nombre) VALUES
    ('00000000-0000-0000-0000-0000000050a0', '00000000-0000-0000-0000-0000000050c0',
     '00000000-0000-0000-0000-0000000050c1', 'Clase Triángulo');
-- Dos hijos de la misma familia
INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-0000000050d1', '00000000-0000-0000-0000-0000000050c0',
     '00000000-0000-0000-0000-0000000050a0', 'EXP-50B1', 'Sergio'),
    ('00000000-0000-0000-0000-0000000050d2', '00000000-0000-0000-0000-0000000050c0',
     '00000000-0000-0000-0000-0000000050a0', 'EXP-50B2', 'Nora');
INSERT INTO public.vinculos_alumno_supervisor (alumno_id, supervisor_id, tipo_vinculo) VALUES
    ('00000000-0000-0000-0000-0000000050d1', '00000000-0000-0000-0000-00000000cc03', 'familiar'),
    ('00000000-0000-0000-0000-0000000050d2', '00000000-0000-0000-0000-00000000cc03', 'familiar');

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- ---- Comprobaciones ---------------------------------------------------------
DO $$
DECLARE
    admin   CONSTANT UUID := '00000000-0000-0000-0000-00000000cc00';
    familia CONSTANT UUID := '00000000-0000-0000-0000-00000000cc03';
    aula    CONSTANT UUID := '00000000-0000-0000-0000-0000000050a0';
    curso   CONSTANT UUID := '00000000-0000-0000-0000-0000000050c1';
    sergio  CONSTANT UUID := '00000000-0000-0000-0000-0000000050d1';
    nora    CONSTANT UUID := '00000000-0000-0000-0000-0000000050d2';
    tutora  UUID;
    madre   UUID;
    alumno  UUID;
    u       RECORD;
    hash    TEXT;
    n       INTEGER;
    fallos  INTEGER;
BEGIN
    -- 1. Quien no es admin no puede usar ninguna función de administración
    PERFORM set_config('request.jwt.claim.sub', familia::text, true);
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_guardar_adulto(NULL, 'admin', 'Intruso', 'intruso@x.es', true, 'secreta1', NULL, NULL, NULL);
    EXCEPTION WHEN insufficient_privilege THEN fallos := fallos + 1;
    END;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_guardar_alumno(NULL, 'X', 'Y', true, curso, aula, '⭐', NULL, NULL, 'normal', '{}');
    EXCEPTION WHEN insufficient_privilege THEN fallos := fallos + 1;
    END;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_poner_contrasena_temporal(admin, 'secreta1');
    EXCEPTION WHEN insufficient_privilege THEN fallos := fallos + 1;
    END;
    RESET ROLE;
    IF fallos <> 3 THEN RAISE EXCEPTION 'FALLA 1: un no admin pudo usar % funciones', 3 - fallos; END IF;

    -- 2. Alta de tutor: cuenta confirmada, perfil con rol y marca, titular del aula
    PERFORM set_config('request.jwt.claim.sub', admin::text, true);
    SET LOCAL ROLE authenticated;
    tutora := public.admin_guardar_adulto(NULL, 'tutor_docente', 'Ana Ruiz', ' Ana@X.es ', true, 'temporal1', ARRAY[aula], NULL, curso);
    RESET ROLE;
    SELECT * INTO u FROM auth.users WHERE id = tutora;
    IF u.email <> 'ana@x.es' OR u.email_confirmed_at IS NULL OR u.confirmation_token <> ''
       OR u.encrypted_password <> crypt('temporal1', u.encrypted_password)
       OR NOT EXISTS (SELECT 1 FROM auth.identities WHERE user_id = tutora AND identity_data ->> 'email' = 'ana@x.es')
       OR NOT EXISTS (SELECT 1 FROM public.perfiles WHERE id = tutora AND rol = 'tutor_docente' AND activo AND debe_cambiar_contrasena)
       OR (SELECT tutor_titular_id FROM public.aulas WHERE id = aula) IS DISTINCT FROM tutora THEN
        RAISE EXCEPTION 'FALLA 2: alta de tutor';
    END IF;

    -- 3. Alta de familia con su vínculo; cambiar su único alumno lo sustituye. Un alumno que ya
    --    tiene otra familia no se le puede dar desde aquí
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_guardar_adulto(NULL, 'familiar', 'Familia Mora', 'mora@x.es', true, 'temporal1', NULL, sergio, curso);
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM = 'Ese alumno ya tiene otra familia. Cámbiala desde la ficha del alumno.' THEN fallos := 1; END IF;
    END;
    RESET ROLE;
    IF fallos <> 1 THEN RAISE EXCEPTION 'FALLA 3: se quita el alumno a otra familia'; END IF;
    UPDATE public.vinculos_alumno_supervisor SET activo = false WHERE alumno_id IN (sergio, nora);
    SET LOCAL ROLE authenticated;
    madre := public.admin_guardar_adulto(NULL, 'familiar', 'Familia Mora', 'mora@x.es', true, 'temporal1', NULL, sergio, curso);
    RESET ROLE;
    IF (SELECT supervisor_id FROM public.vinculos_alumno_supervisor WHERE alumno_id = sergio AND tipo_vinculo = 'familiar' AND activo) IS DISTINCT FROM madre
       THEN
        RAISE EXCEPTION 'FALLA 3: vínculo de la familia nueva';
    END IF;
    SET LOCAL ROLE authenticated;
    PERFORM public.admin_guardar_adulto(madre, 'familiar', 'Familia Mora', 'mora@x.es', true, NULL, NULL, nora, curso);
    RESET ROLE;
    IF (SELECT array_agg(alumno_id) FROM public.vinculos_alumno_supervisor WHERE supervisor_id = madre AND activo) IS DISTINCT FROM ARRAY[nora] THEN
        RAISE EXCEPTION 'FALLA 3: cambiar de alumno';
    END IF;

    -- 4. Correo repetido (mayúsculas y espacios): error claro y nada creado
    SELECT count(*) INTO n FROM auth.users;
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_guardar_adulto(NULL, 'admin', 'Otra', '  ANA@x.es ', true, 'temporal1', NULL, NULL, NULL);
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM = 'Ya hay una cuenta con ese correo.' THEN fallos := 1; END IF;
    END;
    RESET ROLE;
    IF fallos <> 1 OR (SELECT count(*) FROM auth.users) <> n THEN RAISE EXCEPTION 'FALLA 4: correo repetido'; END IF;

    -- 5. Contraseña temporal corta
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_guardar_adulto(NULL, 'admin', 'Otra', 'otra@x.es', true, '12345', NULL, NULL, NULL);
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM = 'La contraseña tiene que tener 6 caracteres como mínimo.' THEN fallos := 1; END IF;
    END;
    RESET ROLE;
    IF fallos <> 1 THEN RAISE EXCEPTION 'FALLA 5: contraseña corta'; END IF;

    -- 6. Alumno nuevo: sin dibujos ni cuenta, con vínculos, menú, alergias y preferencias
    SET LOCAL ROLE authenticated;
    alumno := public.admin_guardar_alumno(NULL, 'Lucía', 'Gómez', true, curso, aula, '🦁', tutora, madre, 'sin_gluten', ARRAY['huevo']);
    RESET ROLE;
    IF NOT EXISTS (SELECT 1 FROM public.alumnos WHERE id = alumno AND secuencia_acceso IS NULL AND icono_personal = '🦁'
                     AND dieta_comedor = 'sin_gluten' AND alergias = ARRAY['huevo'] AND curso_lectivo_id = curso
                     AND codigo_expediente LIKE 'EXP-%')
       OR EXISTS (SELECT 1 FROM auth.users WHERE email = 'alu-' || alumno || '@alumnos.agensible')
       OR (SELECT count(*) FROM public.vinculos_alumno_supervisor WHERE alumno_id = alumno AND activo) <> 2
       OR NOT EXISTS (SELECT 1 FROM public.preferencias_alumnos WHERE alumno_id = alumno) THEN
        RAISE EXCEPTION 'FALLA 6: alta de alumno';
    END IF;

    -- 7. Cuando se le ponen los dibujos se crea su cuenta; al inactivarlo, también su perfil
    UPDATE public.alumnos SET secuencia_acceso = '["🍎", "⭐", "🐶"]' WHERE id = alumno;
    SET LOCAL ROLE authenticated;
    PERFORM public.admin_guardar_alumno(alumno, 'Lucía', 'Gómez Ruiz', false, curso, aula, '🦁', tutora, NULL, 'normal', '{}');
    RESET ROLE;
    IF NOT EXISTS (SELECT 1 FROM public.perfiles WHERE email = 'alu-' || alumno || '@alumnos.agensible'
                     AND NOT activo AND nombre_completo = 'Lucía Gómez Ruiz')
       OR (SELECT secuencia_acceso FROM public.alumnos WHERE id = alumno) IS NULL
       OR EXISTS (SELECT 1 FROM public.vinculos_alumno_supervisor WHERE alumno_id = alumno AND tipo_vinculo = 'familiar' AND activo) THEN
        RAISE EXCEPTION 'FALLA 7: cuenta y edición del alumno';
    END IF;

    -- 8. Editar una familia con dos hijos sin elegir alumno conserva los dos
    UPDATE public.vinculos_alumno_supervisor SET activo = false WHERE alumno_id IN (sergio, nora);
    UPDATE public.vinculos_alumno_supervisor SET activo = true WHERE supervisor_id = familia;
    SET LOCAL ROLE authenticated;
    PERFORM public.admin_guardar_adulto(familia, 'familiar', 'Familia Gil Díaz', 'familia50b@prueba.es', true, NULL, NULL, NULL, curso);
    RESET ROLE;
    IF (SELECT count(*) FROM public.vinculos_alumno_supervisor WHERE supervisor_id = familia AND activo) <> 2 THEN
        RAISE EXCEPTION 'FALLA 8: se han perdido vínculos';
    END IF;

    -- 9. Cambiar el correo cambia el de acceso
    SET LOCAL ROLE authenticated;
    PERFORM public.admin_guardar_adulto(tutora, 'tutor_docente', 'Ana Ruiz', 'ana.ruiz@x.es', true, NULL, NULL, NULL, curso);
    RESET ROLE;
    IF (SELECT email FROM auth.users WHERE id = tutora) <> 'ana.ruiz@x.es'
       OR (SELECT identity_data ->> 'email' FROM auth.identities WHERE user_id = tutora) <> 'ana.ruiz@x.es'
       OR (SELECT email FROM public.perfiles WHERE id = tutora) <> 'ana.ruiz@x.es'
       OR (SELECT tutor_titular_id FROM public.aulas WHERE id = aula) IS DISTINCT FROM tutora THEN
        RAISE EXCEPTION 'FALLA 9: cambio de correo';
    END IF;

    -- 10. Un admin no puede ponerse como inactivo
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_guardar_adulto(admin, 'admin', 'Marta Soler', 'admin50b@prueba.es', false, NULL, NULL, NULL, NULL);
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM = 'No puedes ponerte como inactivo.' THEN fallos := 1; END IF;
    END;
    RESET ROLE;
    IF fallos <> 1 THEN RAISE EXCEPTION 'FALLA 10: autoinactivación'; END IF;

    -- 11. Cambiar la temporal: no vale la misma; con otra se quita la marca
    PERFORM set_config('request.jwt.claim.sub', tutora::text, true);
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.cambiar_contrasena_temporal('temporal1');
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM = 'Elige una contraseña distinta de la temporal.' THEN fallos := 1; END IF;
    END;
    SET LOCAL ROLE authenticated;
    PERFORM public.cambiar_contrasena_temporal('mia-nueva');
    RESET ROLE;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = tutora;
    IF fallos <> 1 OR hash <> crypt('mia-nueva', hash)
       OR (SELECT debe_cambiar_contrasena FROM public.perfiles WHERE id = tutora) THEN
        RAISE EXCEPTION 'FALLA 11: cambio de contraseña';
    END IF;

    -- 12. Nadie se quita la marca con un update (admin la vuelve a poner con una temporal)
    PERFORM set_config('request.jwt.claim.sub', admin::text, true);
    SET LOCAL ROLE authenticated;
    PERFORM public.admin_poner_contrasena_temporal(madre, 'temporal2');
    RESET ROLE;
    PERFORM set_config('request.jwt.claim.sub', madre::text, true);
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        UPDATE public.perfiles SET debe_cambiar_contrasena = false WHERE id = madre;
    EXCEPTION WHEN insufficient_privilege THEN fallos := 1;
    END;
    RESET ROLE;
    SELECT encrypted_password INTO hash FROM auth.users WHERE id = madre;
    IF fallos <> 1 OR hash <> crypt('temporal2', hash) THEN RAISE EXCEPTION 'FALLA 12: marca sin proteger'; END IF;

    -- 13. Una temporal nueva cierra las sesiones abiertas
    INSERT INTO auth.sessions (user_id) VALUES (madre);
    PERFORM set_config('request.jwt.claim.sub', admin::text, true);
    SET LOCAL ROLE authenticated;
    PERFORM public.admin_poner_contrasena_temporal(madre, 'temporal3');
    RESET ROLE;
    IF EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = madre) THEN
        RAISE EXCEPTION 'FALLA 13: la sesión sigue abierta';
    END IF;

    -- 14. Inactivo sin dibujos: aunque su tutor se los ponga, su cuenta nace inactiva
    SET LOCAL ROLE authenticated;
    alumno := public.admin_guardar_alumno(NULL, 'Hugo', 'Sanz', false, curso, aula, '⭐', tutora, NULL, 'normal', '{}');
    RESET ROLE;
    UPDATE public.alumnos SET secuencia_acceso = '["🍎", "⭐", "🐶"]' WHERE id = alumno;
    IF (SELECT activo FROM public.perfiles WHERE email = 'alu-' || alumno || '@alumnos.agensible') IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'FALLA 14: la cuenta del alumno inactivo está activa';
    END IF;

    -- 15. Un adulto inactivo deja de tener acceso a sus alumnos también en la base
    PERFORM set_config('request.jwt.claim.sub', tutora::text, true);
    IF NOT public.is_tutor_docente_of_student(alumno) THEN RAISE EXCEPTION 'FALLA 15: la tutora activa'; END IF;
    UPDATE public.perfiles SET activo = false WHERE id = tutora;
    IF public.is_tutor_docente_of_student(alumno) OR public.auth_user_role() IS NOT NULL THEN
        RAISE EXCEPTION 'FALLA 15: la tutora inactiva sigue teniendo acceso';
    END IF;
    PERFORM set_config('request.jwt.claim.sub', familia::text, true);
    UPDATE public.vinculos_alumno_supervisor SET activo = true WHERE supervisor_id = familia AND alumno_id = nora;
    UPDATE public.perfiles SET activo = false WHERE id = familia;
    IF public.is_familiar_of_student(nora) THEN RAISE EXCEPTION 'FALLA 15: la familia inactiva'; END IF;

    -- 16. Cambiar el curso del alumno actualiza también el de sus vínculos
    INSERT INTO public.cursos_lectivos (id, anio_escolar, fecha_inicio, fecha_fin, activo)
    VALUES ('00000000-0000-0000-0000-0000000050c2', '2091-2092', '2091-09-01', '2092-06-30', false);
    UPDATE public.perfiles SET activo = true WHERE id = tutora;
    PERFORM set_config('request.jwt.claim.sub', admin::text, true);
    SET LOCAL ROLE authenticated;
    PERFORM public.admin_guardar_alumno(alumno, 'Hugo', 'Sanz', true, '00000000-0000-0000-0000-0000000050c2', aula, '⭐', tutora, NULL, 'normal', '{}');
    RESET ROLE;
    IF (SELECT curso_lectivo_id FROM public.vinculos_alumno_supervisor WHERE alumno_id = alumno AND tipo_vinculo = 'aula' AND activo)
       IS DISTINCT FROM '00000000-0000-0000-0000-0000000050c2'::uuid THEN
        RAISE EXCEPTION 'FALLA 16: el vínculo conserva el curso antiguo';
    END IF;

    -- 17. Eliminar alumno (pantalla 50b): solo admin puede; borra al alumno, sus datos en cascada
    --     y su cuenta técnica de acceso visual (auth.users, identities, sessions y perfiles)
    PERFORM set_config('request.jwt.claim.sub', tutora::text, true);
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_eliminar_alumno(alumno);
    EXCEPTION WHEN insufficient_privilege THEN fallos := fallos + 1;
    END;
    BEGIN
        SET LOCAL ROLE anon;
        PERFORM public.admin_eliminar_alumno(alumno);
    EXCEPTION WHEN insufficient_privilege THEN fallos := fallos + 1;
    END;
    RESET ROLE;
    IF fallos <> 2 THEN RAISE EXCEPTION 'FALLA 17: alguien sin permiso pudo eliminar un alumno'; END IF;

    INSERT INTO auth.sessions (user_id)
    SELECT id FROM auth.users WHERE email = 'alu-' || alumno || '@alumnos.agensible';

    PERFORM set_config('request.jwt.claim.sub', admin::text, true);
    fallos := 0;
    BEGIN
        SET LOCAL ROLE authenticated;
        PERFORM public.admin_eliminar_alumno('00000000-0000-0000-0000-000000009999');
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM = 'No se ha encontrado ese alumno.' THEN fallos := 1; END IF;
    END;
    RESET ROLE;
    IF fallos <> 1 THEN RAISE EXCEPTION 'FALLA 17: alumno inexistente'; END IF;

    SET LOCAL ROLE authenticated;
    PERFORM public.admin_eliminar_alumno(alumno);
    RESET ROLE;
    IF EXISTS (SELECT 1 FROM public.alumnos WHERE id = alumno)
       OR EXISTS (SELECT 1 FROM public.preferencias_alumnos WHERE alumno_id = alumno)
       OR EXISTS (SELECT 1 FROM public.vinculos_alumno_supervisor WHERE alumno_id = alumno)
       OR EXISTS (SELECT 1 FROM public.perfiles WHERE email = 'alu-' || alumno || '@alumnos.agensible')
       OR EXISTS (SELECT 1 FROM auth.users WHERE email = 'alu-' || alumno || '@alumnos.agensible')
       OR EXISTS (SELECT 1 FROM auth.identities WHERE identity_data ->> 'email' = 'alu-' || alumno || '@alumnos.agensible') THEN
        RAISE EXCEPTION 'FALLA 17: quedan rastros del alumno eliminado';
    END IF;

    RAISE NOTICE 'alta_usuarios: las 17 comprobaciones pasan';
END $$;

ROLLBACK;
