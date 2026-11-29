-- ==============================================================================
-- MOD HU-01 (SCRUM-231) · Cuenta de inicio de sesión del alumno al darlo de alta
--
-- El alumno entra con 3 dibujos (pantallas 02 → 03): la app pide a Supabase Auth entrar con el
-- correo técnico alu-<id del alumno>@alumnos.agensible y la contraseña «slug-slug-slug» de sus
-- dibujos (authService.signInEstudianteConDibujos). Hasta ahora nada creaba esa cuenta: desde la
-- PR #163 la pantalla 02 enseña los alumnos de la tabla alumnos, pero no podían entrar.
--
-- Desde esta migración la base de datos crea y mantiene esa cuenta sola, venga de donde venga el
-- alta (alumnosService.crearAlumno, la ficha 50b, el panel del tutor o el editor SQL):
--   - Alta de un alumno con acceso visual: crea su usuario en auth.users (correo ya confirmado),
--     su identidad en auth.identities y su perfil con rol «estudiante», igual que la API de
--     administración de Supabase (auth.admin.createUser).
--   - Cambio de su secuencia_acceso: cambia la contraseña.
--   - Paso a acceso visual de un alumno sin cuenta: se la crea.
-- La secuencia guarda los emojis de los 9 dibujos de la pantalla de contraseña (src/tipos/
-- estudiante.ts, DIBUJOS_CREDENCIAL_VISUAL). Con otro emoji el alumno no podría entrar nunca, así
-- que el alta o el cambio se rechazan con un mensaje claro.
--
-- Va en la base de datos y no en una Edge Function: el proyecto no tiene ninguna, y así sirve para
-- cualquier pantalla sin tocarla. Las funciones que escriben en auth no se pueden llamar desde la
-- app (ni anon ni authenticated): solo las usa el disparador.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. De los emojis de la ficha a la contraseña de Supabase Auth
-- ------------------------------------------------------------------------------
-- Slug del dibujo (el de la pantalla 03) a partir del emoji que guarda la ficha; NULL si no es uno
-- de los 9. Se quita el selector de variante (U+FE0F) que algunos teclados añaden a ⭐ o ⚽.
-- Si cambian los dibujos de DIBUJOS_CREDENCIAL_VISUAL, hay que cambiar también esta lista (lo
-- comprueba src/tipos/__tests__/dibujosCredencialSql.test.ts).
CREATE OR REPLACE FUNCTION public.slug_dibujo_acceso(p_emoji TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
    SELECT CASE replace(btrim(p_emoji), U&'\FE0F', '')
        WHEN '🍎' THEN 'manzana'
        WHEN '🐶' THEN 'perro'
        WHEN '⭐' THEN 'estrella'
        WHEN '🌞' THEN 'sol'
        WHEN '🚗' THEN 'coche'
        WHEN '🏠' THEN 'casa'
        WHEN '🌈' THEN 'arcoiris'
        WHEN '🐱' THEN 'gato'
        WHEN '⚽' THEN 'pelota'
    END;
$$;

-- Contraseña para una secuencia: los 3 slugs en orden, unidos con guiones, igual que
-- signInEstudianteConDibujos. NULL si no son exactamente 3 dibujos de los 9 (se pueden repetir).
CREATE OR REPLACE FUNCTION public.contrasena_dibujos(p_secuencia JSONB)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    v_slugs TEXT[];
BEGIN
    IF p_secuencia IS NULL OR jsonb_typeof(p_secuencia) <> 'array'
       OR jsonb_array_length(p_secuencia) <> 3 THEN
        RETURN NULL;
    END IF;
    SELECT array_agg(public.slug_dibujo_acceso(t.emoji) ORDER BY t.n) INTO v_slugs
    FROM jsonb_array_elements_text(p_secuencia) WITH ORDINALITY AS t(emoji, n);
    IF array_position(v_slugs, NULL) IS NOT NULL THEN
        RETURN NULL;
    END IF;
    RETURN array_to_string(v_slugs, '-');
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Crear o completar la cuenta de un alumno
-- ------------------------------------------------------------------------------
-- Devuelve el id de su usuario de Auth (NULL si no entra con dibujos o no tiene secuencia).
-- Si la cuenta ya existe (p. ej. creada a mano con la API) no la duplica: solo le pone la
-- contraseña de su secuencia si p_poner_contrasena, y le crea el perfil si le faltaba.
CREATE OR REPLACE FUNCTION public.asegurar_cuenta_alumno(p_alumno public.alumnos, p_poner_contrasena BOOLEAN)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
-- extensions: donde Supabase tiene pgcrypto (crypt, gen_salt); en las pruebas está en public
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_email      TEXT := 'alu-' || lower(p_alumno.id::text) || '@alumnos.agensible';
    v_nombre     TEXT := btrim(p_alumno.nombre || ' ' || coalesce(p_alumno.apellidos, ''));
    v_contrasena TEXT;
    v_usuario    UUID;
BEGIN
    IF p_alumno.metodo_acceso IS DISTINCT FROM 'visual' OR p_alumno.secuencia_acceso IS NULL THEN
        RETURN NULL;
    END IF;

    v_contrasena := public.contrasena_dibujos(p_alumno.secuencia_acceso);
    IF v_contrasena IS NULL THEN
        RAISE EXCEPTION 'La contraseña de dibujos de % tiene que ser 3 de los 9 dibujos de la pantalla de acceso: manzana, perro, estrella, sol, coche, casa, arcoíris, gato y pelota.', p_alumno.nombre
            USING ERRCODE = 'check_violation';
    END IF;

    SELECT u.id INTO v_usuario FROM auth.users u WHERE lower(u.email) = v_email LIMIT 1;

    IF v_usuario IS NULL THEN
        -- Mismas columnas que deja auth.admin.createUser (los tokens vacíos, no NULL: Auth los lee
        -- como texto y con NULL falla al entrar)
        v_usuario := gen_random_uuid();
        INSERT INTO auth.users (
            instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
            confirmation_token, recovery_token, email_change, email_change_token_new,
            email_change_token_current, phone_change, phone_change_token, reauthentication_token
        ) VALUES (
            '00000000-0000-0000-0000-000000000000', v_usuario, 'authenticated', 'authenticated', v_email,
            crypt(v_contrasena, gen_salt('bf', 10)), now(),
            '{"provider": "email", "providers": ["email"]}'::jsonb,
            jsonb_build_object('role', 'estudiante', 'full_name', v_nombre, 'email_verified', true),
            now(), now(),
            '', '', '', '', '', '', '', ''
        );
        INSERT INTO auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
        VALUES (
            v_usuario, v_usuario::text, 'email',
            jsonb_build_object('sub', v_usuario::text, 'email', v_email,
                               'email_verified', false, 'phone_verified', false),
            now(), now(), now()
        );
    ELSIF p_poner_contrasena THEN
        UPDATE auth.users
        SET encrypted_password = crypt(v_contrasena, gen_salt('bf', 10)), updated_at = now()
        WHERE id = v_usuario;
    END IF;

    -- Perfil de estudiante: con él la app sabe que es un alumno (SCRUM-280) y la base, cuál
    -- (alumno_de_sesion busca el perfil por este correo)
    INSERT INTO public.perfiles (id, centro_id, email, nombre_completo, rol, activo)
    VALUES (v_usuario, p_alumno.centro_id, v_email, v_nombre, 'estudiante', true)
    ON CONFLICT (id) DO NOTHING;

    RETURN v_usuario;
END;
$$;

COMMENT ON FUNCTION public.asegurar_cuenta_alumno(public.alumnos, BOOLEAN) IS
    'SCRUM-231: crea o completa la cuenta de Auth y el perfil de un alumno con acceso visual. Solo la usa el disparador de alumnos.';

-- ------------------------------------------------------------------------------
-- 3. Disparador: al dar de alta un alumno o cambiar su contraseña de dibujos
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cuenta_alumno_al_guardar()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_poner_contrasena BOOLEAN;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_poner_contrasena := true;
    ELSE
        v_poner_contrasena := NEW.secuencia_acceso IS DISTINCT FROM OLD.secuencia_acceso;
    END IF;
    PERFORM public.asegurar_cuenta_alumno(NEW, v_poner_contrasena);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_alumnos_cuenta ON public.alumnos;
CREATE TRIGGER trg_alumnos_cuenta
    AFTER INSERT OR UPDATE OF secuencia_acceso, metodo_acceso ON public.alumnos
    FOR EACH ROW EXECUTE FUNCTION public.cuenta_alumno_al_guardar();

-- Nadie las llama desde la app: escriben en auth y se saltan RLS
REVOKE ALL ON FUNCTION public.asegurar_cuenta_alumno(public.alumnos, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cuenta_alumno_al_guardar() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 4. Alumnos que ya estaban dados de alta sin cuenta
-- ------------------------------------------------------------------------------
-- Se les crea, sin cambiar la contraseña de las cuentas que ya existen. Si alguno tiene dibujos que
-- no son de los 9, se avisa y se sigue: hay que corregir su ficha.
DO $$
DECLARE
    v_alumno public.alumnos;
BEGIN
    FOR v_alumno IN SELECT * FROM public.alumnos LOOP
        BEGIN
            PERFORM public.asegurar_cuenta_alumno(v_alumno, false);
        EXCEPTION WHEN check_violation THEN
            RAISE NOTICE 'El alumno % (%) se queda sin cuenta: sus dibujos no son de los 9 de la pantalla de acceso', v_alumno.nombre, v_alumno.id;
        END;
    END LOOP;
END $$;
