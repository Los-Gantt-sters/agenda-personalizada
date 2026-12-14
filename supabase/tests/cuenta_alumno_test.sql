-- Pruebas de la cuenta de inicio de sesión del alumno al darlo de alta (MOD HU-01 · SCRUM-231,
-- migración 20261130200000_cuenta_alumno_al_dar_de_alta.sql).
-- Se ejecutan dentro de una transacción que se deshace al final: no dejan datos.
-- Si una comprobación falla, se para con un error que dice cuál.
-- Cómo ejecutarlas: ver supabase/tests/README.md.
BEGIN;

-- ---- Datos de prueba --------------------------------------------------------
INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-0000000001c0', 'CEE Purísima', 'PRUEBA-CTA');
INSERT INTO public.aulas (id, centro_id, nombre)
VALUES ('00000000-0000-0000-0000-0000000001b0', '00000000-0000-0000-0000-0000000001c0', 'Clase Triángulo');

-- Una cuenta creada a mano con la API antes de existir el disparador (como las del 29/11), sin
-- perfil: el alta de su alumno no debe duplicarla
INSERT INTO auth.users (id, email, encrypted_password)
VALUES ('00000000-0000-0000-0000-0000000001a9', 'alu-00000000-0000-0000-0000-0000000001d9@alumnos.agensible',
        crypt('gato-gato-gato', gen_salt('bf', 4)));

-- ---- Comprobaciones ---------------------------------------------------------
DO $$
DECLARE
    centro   CONSTANT UUID := '00000000-0000-0000-0000-0000000001c0';
    aula     CONSTANT UUID := '00000000-0000-0000-0000-0000000001b0';
    lucia    CONSTANT UUID := '00000000-0000-0000-0000-0000000001d1';
    hugo     CONSTANT UUID := '00000000-0000-0000-0000-0000000001d2';
    pablo    CONSTANT UUID := '00000000-0000-0000-0000-0000000001d3';
    sara     CONSTANT UUID := '00000000-0000-0000-0000-0000000001d9';
    correo   TEXT;
    usuario  RECORD;
    hash     TEXT;
    fallo    BOOLEAN;
BEGIN
    -- 1. Alta con su secuencia (🍎 ⭐ 🐶): cuenta con el correo técnico, ya confirmada y
    --    con la contraseña de sus dibujos; identidad de correo y perfil de estudiante
    INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre, apellidos, secuencia_acceso)
    VALUES (lucia, centro, aula, 'EXP-CTA1', 'Lucía', 'Gómez Ruiz', '["🍎", "⭐", "🐶"]');
    correo := 'alu-' || lucia || '@alumnos.agensible';
    SELECT * INTO usuario FROM auth.users WHERE email = correo;
    IF usuario.id IS NULL
       OR usuario.encrypted_password <> crypt('manzana-estrella-perro', usuario.encrypted_password)
       OR usuario.email_confirmed_at IS NULL
       OR usuario.aud <> 'authenticated' OR usuario.role <> 'authenticated'
       OR usuario.instance_id <> '00000000-0000-0000-0000-000000000000'
       OR usuario.confirmation_token <> '' OR usuario.recovery_token <> '' THEN
        RAISE EXCEPTION 'FALLA cuenta del alta: %', to_jsonb(usuario) - 'encrypted_password';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.identities i
                   WHERE i.user_id = usuario.id AND i.provider = 'email'
                     AND i.provider_id = usuario.id::text AND i.identity_data ->> 'email' = correo) THEN
        RAISE EXCEPTION 'FALLA identidad de la cuenta';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.perfiles p
                   WHERE p.id = usuario.id AND p.rol = 'estudiante' AND p.activo AND p.email = correo
                     AND p.nombre_completo = 'Lucía Gómez Ruiz' AND p.centro_id = centro) THEN
        RAISE EXCEPTION 'FALLA perfil de estudiante';
    END IF;

    -- 2. Alta con su secuencia, aunque el teclado añada el selector de variante (⭐ + U+FE0F)
    INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre, secuencia_acceso)
    VALUES (hugo, centro, aula, 'EXP-CTA2', 'Hugo', jsonb_build_array('🌞', '⭐' || U&'\FE0F', '⚽'));
    SELECT encrypted_password INTO hash FROM auth.users WHERE email = 'alu-' || hugo || '@alumnos.agensible';
    IF hash IS NULL OR hash <> crypt('sol-estrella-pelota', hash) THEN
        RAISE EXCEPTION 'FALLA contraseña con selector de variante';
    END IF;

    -- 3. Cambiar la secuencia cambia la contraseña (la vieja ya no vale) y no crea otra cuenta
    UPDATE public.alumnos SET secuencia_acceso = '["🐱", "🏠", "🌈"]' WHERE id = hugo;
    SELECT encrypted_password INTO hash FROM auth.users WHERE email = 'alu-' || hugo || '@alumnos.agensible';
    IF hash <> crypt('gato-casa-arcoiris', hash) OR hash = crypt('sol-estrella-pelota', hash)
       OR (SELECT count(*) FROM auth.users WHERE email = 'alu-' || hugo || '@alumnos.agensible') <> 1 THEN
        RAISE EXCEPTION 'FALLA cambio de contraseña';
    END IF;

    -- 4. Guardar la misma secuencia (o cambiar otros datos) no toca la contraseña
    UPDATE public.alumnos SET secuencia_acceso = secuencia_acceso, nombre = 'Hugo A.' WHERE id = hugo;
    IF (SELECT encrypted_password FROM auth.users WHERE email = 'alu-' || hugo || '@alumnos.agensible') <> hash THEN
        RAISE EXCEPTION 'FALLA la contraseña cambia sin cambiar los dibujos';
    END IF;

    -- 5. Dibujos que no son de los 9: no se da de alta (ni se cambia), con un mensaje claro
    fallo := false;
    BEGIN
        INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre, secuencia_acceso)
        VALUES (gen_random_uuid(), centro, aula, 'EXP-CTA4', 'Elena', '["🦖", "🏀", "🍕"]');
    EXCEPTION WHEN check_violation THEN
        fallo := SQLERRM LIKE '%9 dibujos%';
    END;
    IF NOT fallo OR EXISTS (SELECT 1 FROM public.alumnos WHERE codigo_expediente = 'EXP-CTA4') THEN
        RAISE EXCEPTION 'FALLA alta con dibujos que no existen';
    END IF;
    fallo := false;
    BEGIN
        UPDATE public.alumnos SET secuencia_acceso = '["🍎", "⭐"]' WHERE id = hugo;
    EXCEPTION WHEN check_violation THEN
        fallo := true;
    END;
    IF NOT fallo OR (SELECT encrypted_password FROM auth.users WHERE email = 'alu-' || hugo || '@alumnos.agensible') <> hash THEN
        RAISE EXCEPTION 'FALLA cambio a una secuencia de 2 dibujos';
    END IF;

    -- 6. Sin acceso visual no hay cuenta; al pasar a acceso visual, se crea
    INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre, metodo_acceso, secuencia_acceso)
    VALUES (pablo, centro, aula, 'EXP-CTA3', 'Pablo', 'pin', '["🍎", "⭐", "🐶"]');
    IF EXISTS (SELECT 1 FROM auth.users WHERE email = 'alu-' || pablo || '@alumnos.agensible') THEN
        RAISE EXCEPTION 'FALLA cuenta para un alumno sin acceso visual';
    END IF;
    UPDATE public.alumnos SET metodo_acceso = 'visual' WHERE id = pablo;
    SELECT encrypted_password INTO hash FROM auth.users WHERE email = 'alu-' || pablo || '@alumnos.agensible';
    IF hash IS NULL OR hash <> crypt('manzana-estrella-perro', hash) THEN
        RAISE EXCEPTION 'FALLA cuenta al pasar a acceso visual';
    END IF;

    -- 7. Cuenta que ya existía (hecha a mano, sin perfil): no se duplica, se le crea el perfil y el
    --    alta le pone la contraseña de su ficha. Lo que hace la migración con los alumnos que ya
    --    había (sin poner contraseña) la deja como estaba.
    INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre, secuencia_acceso)
    VALUES (sara, centro, aula, 'EXP-CTA9', 'Sara', '["🚗", "🚗", "🐶"]');
    correo := 'alu-' || sara || '@alumnos.agensible';
    SELECT encrypted_password INTO hash FROM auth.users WHERE email = correo;
    IF (SELECT count(*) FROM auth.users WHERE email = correo) <> 1
       OR hash <> crypt('coche-coche-perro', hash)
       OR NOT EXISTS (SELECT 1 FROM public.perfiles
                      WHERE id = '00000000-0000-0000-0000-0000000001a9' AND rol = 'estudiante') THEN
        RAISE EXCEPTION 'FALLA cuenta que ya existía';
    END IF;
    UPDATE auth.users SET encrypted_password = crypt('gato-gato-gato', gen_salt('bf', 4)) WHERE email = correo;
    PERFORM public.asegurar_cuenta_alumno(a, false) FROM public.alumnos a WHERE a.id = sara;
    SELECT encrypted_password INTO hash FROM auth.users WHERE email = correo;
    IF hash <> crypt('gato-gato-gato', hash) THEN
        RAISE EXCEPTION 'FALLA completar una cuenta le cambia la contraseña';
    END IF;

    -- 8. Las funciones que escriben en auth no las puede llamar la app
    IF has_function_privilege('authenticated', 'public.asegurar_cuenta_alumno(public.alumnos, boolean)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.asegurar_cuenta_alumno(public.alumnos, boolean)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.cuenta_alumno_al_guardar()', 'EXECUTE') THEN
        RAISE EXCEPTION 'FALLA permisos: la app puede crear cuentas';
    END IF;

    -- 9. Contraseña de una secuencia: 3 dibujos de los 9, en orden; si no, NULL
    IF public.contrasena_dibujos('["🍎", "🐶", "⭐"]') <> 'manzana-perro-estrella'
       OR public.contrasena_dibujos('["🍎", "🐶"]') IS NOT NULL
       OR public.contrasena_dibujos('["🍎", "🐶", "⭐", "🌞"]') IS NOT NULL
       OR public.contrasena_dibujos('"🍎"') IS NOT NULL
       OR public.contrasena_dibujos(NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'FALLA contrasena_dibujos';
    END IF;

    RAISE NOTICE 'cuenta_alumno: las 9 comprobaciones pasan';
END $$;

ROLLBACK;
