-- ==============================================================================
-- SCRUM-278 · T-ADM.6 · Alta y edición de usuarios desde la pantalla 50b
--
-- Administración crea y edita alumnos, tutores, familias y admins. Cada función hace todo en una
-- sola transacción (o se guarda todo o nada) y empieza comprobando que quien llama es admin.
-- Va en la base de datos y no en una Edge Function, igual que la cuenta del alumno
-- (20261130200000_cuenta_alumno_al_dar_de_alta.sql): la clave de servicio no sale de Supabase.
--
-- - Tutor, familia y admin: usuario de Auth con el correo ya confirmado y una contraseña temporal
--   que tienen que cambiar la primera vez que entran (perfiles.debe_cambiar_contrasena).
-- - Alumno: sin dibujos. Su cuenta la crea el disparador de alumnos cuando su tutor se los pone.
-- ==============================================================================

-- Un alumno nuevo ya no nace con la contraseña 🍎⭐🐶 (los que ya existen no cambian)
ALTER TABLE public.alumnos ALTER COLUMN secuencia_acceso DROP DEFAULT;

ALTER TABLE public.perfiles
    ADD COLUMN IF NOT EXISTS debe_cambiar_contrasena BOOLEAN NOT NULL DEFAULT false;

-- La marca solo la quitan estas funciones, no un update desde la app
CREATE OR REPLACE FUNCTION public.proteger_campos_perfil()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user = 'authenticated' AND NOT public.is_admin() AND (
        NEW.rol IS DISTINCT FROM OLD.rol
        OR NEW.activo IS DISTINCT FROM OLD.activo
        OR NEW.centro_id IS DISTINCT FROM OLD.centro_id
        OR NEW.email IS DISTINCT FROM OLD.email
        OR NEW.debe_cambiar_contrasena IS DISTINCT FROM OLD.debe_cambiar_contrasena
    ) THEN
        RAISE EXCEPTION 'Solo administración puede cambiar el rol, el estado, el centro o el correo de un perfil'
            USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- ------------------------------------------------------------------------------
-- Comprobaciones comunes (no se pueden llamar desde la app)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.exigir_admin()
RETURNS VOID LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    IF NOT coalesce(public.is_admin(), false) THEN
        RAISE EXCEPTION 'Solo administración puede hacer esto.' USING ERRCODE = '42501';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.exigir_contrasena(p_contrasena TEXT)
RETURNS VOID LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    IF p_contrasena IS NULL OR length(p_contrasena) < 6 THEN
        RAISE EXCEPTION 'La contraseña tiene que tener 6 caracteres como mínimo.' USING ERRCODE = 'check_violation';
    END IF;
END;
$$;

-- Vínculo de un alumno con su tutor de aula o su familia: deja uno solo activo de ese tipo
CREATE OR REPLACE FUNCTION public.poner_vinculo(p_alumno UUID, p_supervisor UUID, p_tipo TEXT, p_curso UUID)
RETURNS VOID LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    UPDATE public.vinculos_alumno_supervisor
    SET activo = false, fecha_baja = now()
    WHERE alumno_id = p_alumno AND tipo_vinculo = p_tipo AND activo
      AND supervisor_id IS DISTINCT FROM p_supervisor;

    UPDATE public.vinculos_alumno_supervisor SET curso_lectivo_id = p_curso
    WHERE alumno_id = p_alumno AND supervisor_id = p_supervisor AND tipo_vinculo = p_tipo AND activo;

    IF p_supervisor IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.vinculos_alumno_supervisor
        WHERE alumno_id = p_alumno AND supervisor_id = p_supervisor AND tipo_vinculo = p_tipo AND activo
    ) THEN
        INSERT INTO public.vinculos_alumno_supervisor (alumno_id, supervisor_id, tipo_vinculo, curso_lectivo_id)
        VALUES (p_alumno, p_supervisor, p_tipo, p_curso);
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- Tutor, familia y admin
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_guardar_adulto(
    p_id UUID, p_rol TEXT, p_nombre TEXT, p_email TEXT, p_activo BOOLEAN,
    p_contrasena TEXT, p_aulas UUID[], p_alumno UUID, p_curso UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
-- extensions: donde Supabase tiene pgcrypto (crypt, gen_salt); en las pruebas está en public
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_id     UUID := p_id;
    v_email  TEXT := lower(btrim(p_email));
    v_nombre TEXT := btrim(p_nombre);
    v_centro UUID;
BEGIN
    PERFORM public.exigir_admin();
    IF p_rol NOT IN ('admin', 'tutor_docente', 'familiar') THEN
        RAISE EXCEPTION 'Ese tipo de usuario no se puede guardar aquí.';
    END IF;
    IF coalesce(v_nombre, '') = '' OR coalesce(v_email, '') NOT LIKE '%_@_%' THEN
        RAISE EXCEPTION 'Faltan el nombre o el correo.';
    END IF;
    IF p_id = auth.uid() AND NOT p_activo THEN
        RAISE EXCEPTION 'No puedes ponerte como inactivo.';
    END IF;
    IF EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = v_email AND u.id IS DISTINCT FROM p_id)
       OR EXISTS (SELECT 1 FROM public.perfiles p WHERE lower(p.email) = v_email AND p.id IS DISTINCT FROM p_id) THEN
        RAISE EXCEPTION 'Ya hay una cuenta con ese correo.' USING ERRCODE = 'unique_violation';
    END IF;

    SELECT centro_id INTO v_centro FROM public.perfiles WHERE id = auth.uid();

    IF p_id IS NULL THEN
        PERFORM public.exigir_contrasena(p_contrasena);
        v_id := gen_random_uuid();
        -- Mismas columnas que la cuenta del alumno (como auth.admin.createUser)
        INSERT INTO auth.users (
            instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
            confirmation_token, recovery_token, email_change, email_change_token_new,
            email_change_token_current, phone_change, phone_change_token, reauthentication_token
        ) VALUES (
            '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
            crypt(p_contrasena, gen_salt('bf', 10)), now(),
            '{"provider": "email", "providers": ["email"]}'::jsonb,
            jsonb_build_object('role', p_rol, 'full_name', v_nombre, 'email_verified', true),
            now(), now(),
            '', '', '', '', '', '', '', ''
        );
        INSERT INTO auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
        VALUES (
            v_id, v_id::text, 'email',
            jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', false, 'phone_verified', false),
            now(), now(), now()
        );
        INSERT INTO public.perfiles (id, centro_id, email, nombre_completo, rol, activo, debe_cambiar_contrasena)
        VALUES (v_id, v_centro, v_email, v_nombre, p_rol, p_activo, true);
    ELSE
        UPDATE public.perfiles
        SET email = v_email, nombre_completo = v_nombre, activo = p_activo
        WHERE id = p_id AND rol = p_rol;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No se ha encontrado ese usuario.';
        END IF;
        UPDATE auth.users SET email = v_email, updated_at = now() WHERE id = p_id;
        UPDATE auth.identities
        SET identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_email)), updated_at = now()
        WHERE user_id = p_id AND provider = 'email';
    END IF;

    IF p_rol = 'tutor_docente' THEN
        INSERT INTO public.tutores_docentes (id) VALUES (v_id) ON CONFLICT (id) DO NOTHING;
        -- p_aulas es la lista completa de sus aulas; NULL = no tocar
        IF p_aulas IS NOT NULL THEN
            UPDATE public.aulas SET tutor_titular_id = NULL
            WHERE tutor_titular_id = v_id AND NOT (id = ANY (p_aulas));
            UPDATE public.aulas SET tutor_titular_id = v_id WHERE id = ANY (p_aulas);
        END IF;
    ELSIF p_rol = 'familiar' THEN
        INSERT INTO public.familiares (id) VALUES (v_id) ON CONFLICT (id) DO NOTHING;
        IF p_alumno IS NOT NULL THEN
            -- Desde la ficha de una familia no se le quita el alumno a otra sin que se vea
            IF EXISTS (SELECT 1 FROM public.vinculos_alumno_supervisor
                       WHERE alumno_id = p_alumno AND tipo_vinculo = 'familiar' AND activo AND supervisor_id <> v_id) THEN
                RAISE EXCEPTION 'Ese alumno ya tiene otra familia. Cámbiala desde la ficha del alumno.';
            END IF;
            -- Con un solo alumno, elegir otro es cambiarlo. Con varios no se quita ninguno.
            IF (SELECT count(*) FROM public.vinculos_alumno_supervisor
                WHERE supervisor_id = v_id AND tipo_vinculo = 'familiar' AND activo) = 1 THEN
                UPDATE public.vinculos_alumno_supervisor
                SET activo = false, fecha_baja = now()
                WHERE supervisor_id = v_id AND tipo_vinculo = 'familiar' AND activo AND alumno_id <> p_alumno;
            END IF;
            PERFORM public.poner_vinculo(p_alumno, v_id, 'familiar', p_curso);
        END IF;
    END IF;

    RETURN v_id;
END;
$$;

-- ------------------------------------------------------------------------------
-- Alumno
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_guardar_alumno(
    p_id UUID, p_nombre TEXT, p_apellidos TEXT, p_activo BOOLEAN, p_curso UUID,
    p_aula UUID, p_icono TEXT, p_tutor UUID, p_familia UUID, p_dieta TEXT, p_alergias TEXT[]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_id         UUID := p_id;
    v_nombre     TEXT := btrim(p_nombre);
    v_apellidos  TEXT := nullif(btrim(coalesce(p_apellidos, '')), '');
    v_centro     UUID;
    v_expediente TEXT;
BEGIN
    PERFORM public.exigir_admin();
    IF coalesce(v_nombre, '') = '' THEN
        RAISE EXCEPTION 'Falta el nombre.';
    END IF;
    SELECT centro_id INTO v_centro FROM public.aulas WHERE id = p_aula;
    IF v_centro IS NULL THEN
        RAISE EXCEPTION 'Elige un aula.';
    END IF;
    IF p_tutor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.perfiles WHERE id = p_tutor AND rol = 'tutor_docente') THEN
        RAISE EXCEPTION 'Ese tutor no está dado de alta.';
    END IF;
    IF p_familia IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.perfiles WHERE id = p_familia AND rol = 'familiar') THEN
        RAISE EXCEPTION 'Esa familia no está dada de alta.';
    END IF;

    IF p_id IS NULL THEN
        LOOP
            v_expediente := 'EXP-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
            EXIT WHEN NOT EXISTS (SELECT 1 FROM public.alumnos WHERE codigo_expediente = v_expediente);
        END LOOP;
        INSERT INTO public.alumnos (
            centro_id, aula_id, curso_lectivo_id, codigo_expediente, nombre, apellidos,
            icono_personal, secuencia_acceso, dieta_comedor, alergias, activo
        ) VALUES (
            v_centro, p_aula, p_curso, v_expediente, v_nombre, v_apellidos,
            p_icono, NULL, p_dieta, coalesce(p_alergias, '{}'), p_activo
        ) RETURNING id INTO v_id;
        INSERT INTO public.preferencias_alumnos (alumno_id) VALUES (v_id) ON CONFLICT (alumno_id) DO NOTHING;
    ELSE
        -- No se toca secuencia_acceso: los dibujos los pone su tutor
        UPDATE public.alumnos
        SET nombre = v_nombre, apellidos = v_apellidos, activo = p_activo, curso_lectivo_id = p_curso,
            aula_id = p_aula, icono_personal = p_icono, dieta_comedor = p_dieta,
            alergias = coalesce(p_alergias, '{}')
        WHERE id = p_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No se ha encontrado ese alumno.';
        END IF;
        UPDATE public.perfiles
        SET nombre_completo = btrim(v_nombre || ' ' || coalesce(v_apellidos, '')), activo = p_activo
        WHERE email = 'alu-' || lower(p_id::text) || '@alumnos.agensible';
    END IF;

    IF p_tutor IS NOT NULL THEN
        PERFORM public.poner_vinculo(v_id, p_tutor, 'aula', p_curso);
    END IF;
    PERFORM public.poner_vinculo(v_id, p_familia, 'familiar', p_curso);

    RETURN v_id;
END;
$$;

-- ------------------------------------------------------------------------------
-- Contraseña temporal
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_poner_contrasena_temporal(p_id UUID, p_contrasena TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
    PERFORM public.exigir_admin();
    PERFORM public.exigir_contrasena(p_contrasena);
    UPDATE public.perfiles SET debe_cambiar_contrasena = true
    WHERE id = p_id AND rol IN ('admin', 'tutor_docente', 'familiar');
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No se ha encontrado ese usuario.';
    END IF;
    UPDATE auth.users SET encrypted_password = crypt(p_contrasena, gen_salt('bf', 10)), updated_at = now()
    WHERE id = p_id;
    -- Quien tuviera una sesión abierta con la contraseña anterior se queda fuera
    DELETE FROM auth.sessions WHERE user_id = p_id;
END;
$$;

-- La llama el propio usuario: cambia SU contraseña y quita la marca a la vez
CREATE OR REPLACE FUNCTION public.cambiar_contrasena_temporal(p_nueva TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.perfiles WHERE id = auth.uid() AND activo AND debe_cambiar_contrasena) THEN
        RAISE EXCEPTION 'No tienes ninguna contraseña temporal que cambiar.' USING ERRCODE = '42501';
    END IF;
    PERFORM public.exigir_contrasena(p_nueva);
    IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND u.encrypted_password = crypt(p_nueva, u.encrypted_password)) THEN
        RAISE EXCEPTION 'Elige una contraseña distinta de la temporal.' USING ERRCODE = 'check_violation';
    END IF;
    UPDATE auth.users SET encrypted_password = crypt(p_nueva, gen_salt('bf', 10)), updated_at = now()
    WHERE id = auth.uid();
    UPDATE public.perfiles SET debe_cambiar_contrasena = false WHERE id = auth.uid();
END;
$$;

-- ------------------------------------------------------------------------------
-- «Inactivo» también en la base
-- ------------------------------------------------------------------------------
-- La cuenta de un alumno dado de baja nace (o se queda) inactiva aunque luego le pongan dibujos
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
    IF NOT NEW.activo THEN
        UPDATE public.perfiles SET activo = false
        WHERE email = 'alu-' || lower(NEW.id::text) || '@alumnos.agensible';
    END IF;
    RETURN NEW;
END;
$$;

-- Un adulto inactivo no tiene rol ni alumnos para las políticas RLS, aunque conserve una sesión
CREATE OR REPLACE FUNCTION public.auth_user_role()
RETURNS VARCHAR AS $$
    SELECT rol FROM public.perfiles WHERE id = auth.uid() AND activo;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.perfil_activo()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (SELECT 1 FROM public.perfiles WHERE id = auth.uid() AND activo);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.is_tutor_docente_of_student(student_id UUID)
RETURNS BOOLEAN AS $$
    SELECT public.perfil_activo() AND (
        EXISTS (
            SELECT 1
            FROM public.alumnos a
            JOIN public.aulas au ON au.id = a.aula_id
            LEFT JOIN public.cursos_lectivos cl ON cl.id = a.curso_lectivo_id
            WHERE a.id = student_id
              AND au.tutor_titular_id = auth.uid()
              AND (cl.id IS NULL OR cl.activo = true)
        )
        OR EXISTS (
            SELECT 1
            FROM public.vinculos_alumno_supervisor v
            LEFT JOIN public.cursos_lectivos cl ON cl.id = v.curso_lectivo_id
            WHERE v.alumno_id = student_id
              AND v.supervisor_id = auth.uid()
              AND v.tipo_vinculo IN ('aula', 'especialista_pt')
              AND v.activo = true
              AND (cl.id IS NULL OR cl.activo = true)
        )
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.is_familiar_of_student(student_id UUID)
RETURNS BOOLEAN AS $$
    SELECT public.perfil_activo() AND EXISTS (
        SELECT 1
        FROM public.vinculos_alumno_supervisor v
        WHERE v.alumno_id = student_id
          AND v.supervisor_id = auth.uid()
          AND v.tipo_vinculo = 'familiar'
          AND v.activo = true
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.exigir_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.exigir_contrasena(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.poner_vinculo(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_guardar_adulto(UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID[], UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_guardar_alumno(UUID, TEXT, TEXT, BOOLEAN, UUID, UUID, TEXT, UUID, UUID, TEXT, TEXT[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_poner_contrasena_temporal(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cambiar_contrasena_temporal(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_guardar_adulto(UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID[], UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_guardar_alumno(UUID, TEXT, TEXT, BOOLEAN, UUID, UUID, TEXT, UUID, UUID, TEXT, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_poner_contrasena_temporal(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cambiar_contrasena_temporal(TEXT) TO authenticated;
