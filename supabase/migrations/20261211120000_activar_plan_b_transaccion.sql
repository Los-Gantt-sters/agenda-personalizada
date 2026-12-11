-- ==============================================================================
-- SCRUM-293 · T-RT.2 [Backend/Realtime] Transacción y evento Realtime de activación de Plan B
-- (HU-22, pantallas 47b y 47c -> 08c de la tableta del alumno).
--
-- Antes la app activaba el Plan B con dos cambios seguidos en `asignaciones` (primero
-- `plan_b_activado` y después `estado`). Eso tenía dos fallos:
--   1. Si el segundo fallaba, la tarea se quedaba a medias (con Plan B pero bloqueada).
--   2. Realtime mandaba dos eventos: la tableta podía recargar justo en medio y ver el Plan B con
--      la tarea todavía bloqueada.
--
-- `activar_plan_b` lo hace todo en una sola transacción y con una sola sentencia UPDATE: o cambian
-- todas las asignaciones pedidas o no cambia ninguna, y Realtime manda a la tableta del alumno el
-- estado ya completo (con el que se enseña el aviso 08c y la tarea nueva en «Ahora»).
--
-- SECURITY INVOKER: respeta las políticas RLS de `asignaciones` (el tutor, solo sus alumnos; la
-- administración, todos). Solo pueden ejecutarla usuarios con sesión.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.activar_plan_b(p_asignaciones UUID[], p_activo BOOLEAN)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_ids         UUID[];
    v_pedidas     INTEGER;
    v_cambiadas   INTEGER;
BEGIN
    SELECT coalesce(array_agg(DISTINCT x), '{}') INTO v_ids
    FROM unnest(coalesce(p_asignaciones, '{}')) AS x
    WHERE x IS NOT NULL;
    v_pedidas := cardinality(v_ids);
    IF v_pedidas = 0 THEN
        RETURN 0;
    END IF;
    IF p_activo IS NULL THEN
        RAISE EXCEPTION 'Hay que decir si se activa o se desactiva el Plan B.'
            USING ERRCODE = 'null_value_not_allowed';
    END IF;

    -- Para activarlo, cada tarea tiene que tener un Plan B: el suyo o el que trae la tarea
    IF p_activo AND EXISTS (
        SELECT 1
        FROM public.asignaciones a
        JOIN public.tareas t ON t.id = a.tarea_id
        WHERE a.id = ANY (v_ids)
          AND coalesce(a.plan_b_tarea_id, t.plan_b_tarea_id) IS NULL
    ) THEN
        RAISE EXCEPTION 'Hay tareas sin Plan B vinculado.' USING ERRCODE = 'check_violation';
    END IF;

    -- Una sola sentencia: al activarlo, una tarea bloqueada vuelve a pendiente para poder hacerse
    UPDATE public.asignaciones
    SET plan_b_activado = p_activo,
        estado = CASE WHEN p_activo AND estado = 'bloqueada' THEN 'pendiente' ELSE estado END
    WHERE id = ANY (v_ids);
    GET DIAGNOSTICS v_cambiadas = ROW_COUNT;

    -- Las políticas RLS dejan fuera las que no son de este usuario: si falta alguna, no se cambia
    -- ninguna (la excepción deshace la sentencia)
    IF v_cambiadas <> v_pedidas THEN
        RAISE EXCEPTION 'No se ha podido cambiar el Plan B de esta tarea.'
            USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN v_cambiadas;
END;
$$;

COMMENT ON FUNCTION public.activar_plan_b(UUID[], BOOLEAN) IS
    'SCRUM-293 (HU-22): activa o desactiva el Plan B de varias asignaciones en una transacción; Realtime avisa a la tableta del alumno (08c).';

REVOKE ALL ON FUNCTION public.activar_plan_b(UUID[], BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activar_plan_b(UUID[], BOOLEAN) TO authenticated;
