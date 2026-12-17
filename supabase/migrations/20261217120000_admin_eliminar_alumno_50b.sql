-- ==============================================================================
-- Eliminación definitiva de un alumno desde la ficha de usuario (pantalla 50b)
--
-- Borra al alumno de public.alumnos (sus preferencias, vínculos, historial de aula, asignaciones,
-- ejecuciones, avisos y tareas propias caen en cascada; los archivos de Storage de sus pasos se
-- anotan solos en multimedia_por_borrar) y elimina también su cuenta técnica de acceso por dibujos
-- (alu-<id>@alumnos.agensible) en auth.users / auth.identities / auth.sessions / public.perfiles.
-- Solo administración puede ejecutarla.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.admin_eliminar_alumno(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_email  TEXT;
    v_cuenta UUID;
BEGIN
    PERFORM public.exigir_admin();

    IF p_id IS NULL THEN
        RAISE EXCEPTION 'No se ha encontrado ese alumno.' USING ERRCODE = 'P0002';
    END IF;

    v_email := 'alu-' || lower(p_id::text) || '@alumnos.agensible';

    DELETE FROM public.alumnos WHERE id = p_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No se ha encontrado ese alumno.' USING ERRCODE = 'P0002';
    END IF;

    SELECT u.id INTO v_cuenta
    FROM auth.users u
    WHERE lower(u.email) = v_email
    LIMIT 1;

    IF v_cuenta IS NOT NULL THEN
        DELETE FROM auth.sessions WHERE user_id = v_cuenta;
        DELETE FROM auth.identities WHERE user_id = v_cuenta;
        DELETE FROM public.perfiles WHERE id = v_cuenta AND rol = 'estudiante';
        DELETE FROM auth.users WHERE id = v_cuenta;
    END IF;

    DELETE FROM public.perfiles
    WHERE lower(email) = v_email
      AND rol = 'estudiante';
END;
$$;

COMMENT ON FUNCTION public.admin_eliminar_alumno(UUID) IS
    'Pantalla 50b: elimina definitivamente un alumno y su cuenta técnica de acceso visual (solo administración).';

REVOKE ALL ON FUNCTION public.admin_eliminar_alumno(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_eliminar_alumno(UUID) TO authenticated;
