-- ==============================================================================
-- Rendimiento y privacidad de la agenda del alumno (03/12/2026)
--
-- Al entrar como alumno, la agenda tardaba ~2 s por día en la base (la del mismo día, con la
-- sesión de su tutor, ~0,1 s). El tiempo se iba en las políticas RLS de los pasos y su multimedia:
-- cada archivo de un paso comprobaba los permisos de la tarea varias veces y, para un alumno,
-- puede_ver_tarea() pasaba por supervisa_tarea(), que recorre todas las asignaciones de la tarea
-- (de todos los alumnos) antes de llegar a la regla del alumno.
--
-- Además, las políticas de lectura de asignaciones, tareas y ejecuciones dejaban a CUALQUIER alumno
-- leer la agenda de otro (`OR auth_user_role() = 'estudiante'`, de schema_inicial.sql).
--
-- Esta migración:
--   1. Índices de asignaciones por alumno y día y por tarea.
--   2. alumno_ve_tarea(): qué tareas ve un alumno (las suyas, las que tiene asignadas y el Plan B
--      activo de sus asignaciones). puede_ver_tarea() la usa en cuanto sabe que es un alumno, sin
--      pasar por supervisa_tarea(). Para los adultos no cambia nada.
--   3. puede_ver_paso() y puede_editar_paso(): la multimedia de un paso se comprueba con una sola
--      llamada, sin volver a pasar por las políticas de pasos_tarea.
--   4. Privacidad: el alumno solo lee y cambia SUS asignaciones y ejecuciones y solo lee sus tareas.
--      Las funciones sin parámetros de las políticas van entre (SELECT …) para que se calculen una
--      vez por consulta y no una vez por fila.
--   5. secuencia_dia() pasa a SECURITY DEFINER: comprueba una sola vez quién llama
--      (puede_ver_agenda) y devuelve lo mismo que antes, más plan_b_activado y plan_b_tarea_id para
--      que la app no tenga que pedir el Plan B aparte.
--
-- Va después de 20261202120000_biblioteca_tareas_y_preferencias_persistentes.sql y mantiene sus
-- reglas: la familia ve las tareas comunes de casa que ha creado ella.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Índices
-- ------------------------------------------------------------------------------
-- La agenda de un alumno en un día (secuencia_dia y políticas)
CREATE INDEX IF NOT EXISTS idx_asignaciones_estudiante_fecha
    ON public.asignaciones (estudiante_id, fecha);
-- Las asignaciones de una tarea (supervisa_tarea, puede_ver_tarea, borrado en cascada)
CREATE INDEX IF NOT EXISTS idx_asignaciones_tarea
    ON public.asignaciones (tarea_id);

-- ------------------------------------------------------------------------------
-- 2. Qué tareas ve el alumno de la sesión
-- ------------------------------------------------------------------------------
-- true si el alumno con sesión puede ver la tarea: es suya (p_alumno_tarea), la tiene asignada o es
-- el Plan B activo de una de sus asignaciones (el vínculo de la asignación o, si no tiene, el de la
-- tarea, como hace la app en agendaService.obtenerPlanesB). false si la sesión no es de un alumno.
CREATE OR REPLACE FUNCTION public.alumno_ve_tarea(p_tarea UUID, p_alumno_tarea UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT s.alumno IS NOT NULL
       AND (
           p_alumno_tarea = s.alumno
           OR EXISTS (
               SELECT 1 FROM public.asignaciones a
               WHERE a.estudiante_id = s.alumno AND a.tarea_id = p_tarea
           )
           OR EXISTS (
               SELECT 1
               FROM public.asignaciones a
               JOIN public.tareas t ON t.id = a.tarea_id
               WHERE a.estudiante_id = s.alumno
                 AND a.plan_b_activado
                 AND COALESCE(a.plan_b_tarea_id, t.plan_b_tarea_id) = p_tarea
           )
       )
    FROM (SELECT public.alumno_de_sesion() AS alumno) s;
$$;

COMMENT ON FUNCTION public.alumno_ve_tarea(UUID, UUID) IS
    'Tareas que ve el alumno con sesión: las suyas, las que tiene asignadas y el Plan B activo de sus asignaciones.';

REVOKE ALL ON FUNCTION public.alumno_ve_tarea(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alumno_ve_tarea(UUID, UUID) TO authenticated;

-- Las mismas reglas de antes (20261128100000, 20261128200000 y 20261202120000), pero el alumno va
-- directo a la suya: antes pasaba también por supervisa_tarea(), que para él siempre es false y
-- recorre todas las asignaciones de la tarea.
CREATE OR REPLACE FUNCTION public.puede_ver_tarea(p_tarea UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.tareas t
        WHERE t.id = p_tarea
          AND CASE
              WHEN public.auth_user_role() = 'estudiante'
                  THEN public.alumno_ve_tarea(t.id, t.alumno_id)
              ELSE public.is_admin()
                  OR (t.alumno_id IS NULL AND public.auth_user_role() IN ('tutor_docente', 'admin'))
                  OR (t.alumno_id IS NULL AND t.ambito = 'hogar' AND t.creado_por = auth.uid()
                      AND public.auth_user_role() = 'familiar')
                  -- SCRUM-144: tutor y familia ven las tareas (y sus pasos) de clase y de casa
                  OR public.supervisa_tarea(t.id, t.alumno_id)
          END
    );
$$;

-- ------------------------------------------------------------------------------
-- 3. Multimedia de los pasos: una sola comprobación por archivo
-- ------------------------------------------------------------------------------
-- Antes la política hacía EXISTS sobre pasos_tarea, que a su vez pasaba por sus propias políticas
-- (puede_ver_tarea OR puede_editar_tarea) y luego otra vez por puede_ver_tarea. El resultado es el
-- mismo: se ve si se ve la tarea del paso y se cambia si se puede editar.
CREATE OR REPLACE FUNCTION public.puede_ver_paso(p_paso UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.pasos_tarea p
        WHERE p.id = p_paso AND public.puede_ver_tarea(p.tarea_id)
    );
$$;

CREATE OR REPLACE FUNCTION public.puede_editar_paso(p_paso UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.pasos_tarea p
        WHERE p.id = p_paso AND public.puede_editar_tarea(p.tarea_id)
    );
$$;

REVOKE ALL ON FUNCTION public.puede_ver_paso(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.puede_editar_paso(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_ver_paso(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.puede_editar_paso(UUID) TO authenticated;

DROP POLICY IF EXISTS "Multimedia: Lectura si se ve la tarea" ON public.recursos_multimedia;
DROP POLICY IF EXISTS "Multimedia: Modificación según ámbito de la tarea" ON public.recursos_multimedia;

CREATE POLICY "Multimedia: Lectura si se ve la tarea" ON public.recursos_multimedia
    FOR SELECT TO authenticated
    USING (public.puede_ver_paso(paso_id));
CREATE POLICY "Multimedia: Modificación según ámbito de la tarea" ON public.recursos_multimedia
    FOR ALL TO authenticated
    USING (public.puede_editar_paso(paso_id))
    WITH CHECK (public.puede_editar_paso(paso_id));

-- ------------------------------------------------------------------------------
-- 4. Privacidad: cada alumno, solo su agenda
-- ------------------------------------------------------------------------------
-- Tareas: lo mismo que «Tareas: Lectura de la agenda completa» (20261202120000) para los adultos;
-- el alumno, solo las suyas (alumno_ve_tarea) en lugar de todas.
DROP POLICY IF EXISTS "Tareas: Lectura de la agenda completa" ON public.tareas;
CREATE POLICY "Tareas: Lectura de la agenda completa" ON public.tareas FOR SELECT TO authenticated
    USING (
        CASE
            WHEN (SELECT public.auth_user_role()) = 'estudiante'
                THEN public.alumno_ve_tarea(id, alumno_id)
            ELSE (SELECT public.is_admin())
                OR (alumno_id IS NULL
                    AND (SELECT public.auth_user_role()) IN ('tutor_docente', 'admin')) -- Catálogo común
                OR (alumno_id IS NULL AND ambito = 'hogar' AND creado_por = (SELECT auth.uid())
                    AND (SELECT public.auth_user_role()) = 'familiar') -- Catálogo de casa de la familia
                OR public.supervisa_tarea(id, alumno_id) -- Tutor y familia: clase y casa
        END
    );

-- Asignaciones (la agenda): el alumno lee y cambia (Empezar, Terminar, Atrás) solo las suyas
DROP POLICY IF EXISTS "Asignaciones: Lectura vinculados" ON public.asignaciones;
CREATE POLICY "Asignaciones: Lectura vinculados" ON public.asignaciones FOR SELECT TO authenticated
    USING (
        (SELECT public.is_admin())
        OR estudiante_id = (SELECT public.alumno_de_sesion())
        OR public.is_tutor_docente_of_student(estudiante_id)
        OR public.is_familiar_of_student(estudiante_id)
    );

DROP POLICY IF EXISTS "Asignaciones: Modificación tutores o estudiante" ON public.asignaciones;
CREATE POLICY "Asignaciones: Modificación tutores o estudiante" ON public.asignaciones FOR ALL TO authenticated
    USING (
        (SELECT public.is_admin())
        OR estudiante_id = (SELECT public.alumno_de_sesion())
        OR public.is_tutor_docente_of_student(estudiante_id)
        OR public.is_familiar_of_student(estudiante_id)
    );

-- Ejecuciones (horas reales y emociones): igual, solo las suyas
DROP POLICY IF EXISTS "Ejecuciones: Lectura supervisores y estudiante" ON public.ejecuciones;
CREATE POLICY "Ejecuciones: Lectura supervisores y estudiante" ON public.ejecuciones FOR SELECT TO authenticated
    USING (
        (SELECT public.is_admin())
        OR estudiante_id = (SELECT public.alumno_de_sesion())
        OR public.is_tutor_docente_of_student(estudiante_id)
        OR public.is_familiar_of_student(estudiante_id)
    );

DROP POLICY IF EXISTS "Ejecuciones: Inserción y actualización estudiante o tutor" ON public.ejecuciones;
CREATE POLICY "Ejecuciones: Inserción y actualización estudiante o tutor" ON public.ejecuciones FOR ALL TO authenticated
    USING (
        (SELECT public.is_admin())
        OR estudiante_id = (SELECT public.alumno_de_sesion())
        OR public.is_tutor_docente_of_student(estudiante_id)
        OR public.is_familiar_of_student(estudiante_id)
    );

-- ------------------------------------------------------------------------------
-- 5. secuencia_dia (06)
-- ------------------------------------------------------------------------------
-- Quién puede ver la agenda de un alumno: el propio alumno, su tutor o especialista, su familia y
-- administración. Sin sesión, solo el editor SQL y service_role (como progreso_alumno); desde la
-- app (rol authenticated o anon) siempre hace falta sesión. Es lo mismo que dejaban ver las
-- políticas RLS cuando secuencia_dia era SECURITY INVOKER, salvo que un alumno ya no ve la de otro.
CREATE OR REPLACE FUNCTION public.puede_ver_agenda(p_estudiante UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT CASE
        WHEN p_estudiante IS NULL THEN false
        WHEN auth.uid() IS NULL
            THEN COALESCE(current_setting('role', true), '') NOT IN ('authenticated', 'anon')
        WHEN public.auth_user_role() = 'estudiante'
            THEN public.alumno_de_sesion() IS NOT DISTINCT FROM p_estudiante
        ELSE public.is_admin()
            OR public.is_tutor_docente_of_student(p_estudiante)
            OR public.is_familiar_of_student(p_estudiante)
    END;
$$;

COMMENT ON FUNCTION public.puede_ver_agenda(UUID) IS
    'true si quien llama puede ver la agenda del alumno: él mismo, su tutor o especialista, su familia o administración.';

REVOKE ALL ON FUNCTION public.puede_ver_agenda(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_ver_agenda(UUID) TO authenticated;

-- secuencia_dia: lo mismo que en 20261128200000 (mismas columnas, filas y orden) y además
-- plan_b_activado y plan_b_tarea_id. DROP antes de crear: cambia lo que devuelve. El permiso se
-- comprueba una vez (no tiene columnas: PostgreSQL lo evalúa antes de leer ninguna fila).
DROP FUNCTION IF EXISTS public.secuencia_dia(UUID, DATE);

CREATE FUNCTION public.secuencia_dia(p_estudiante UUID, p_fecha DATE)
RETURNS TABLE (
    id UUID,
    estudiante_id UUID,
    tarea_id UUID,
    fecha DATE,
    hora_inicio TIME,
    duracion_prevista_min INTEGER,
    orden INTEGER,
    estado TEXT,
    tarea JSONB,
    pendiente_motivo TEXT,
    requiere_inicio_fin BOOLEAN,
    inicio_real TIMESTAMPTZ,
    fin_real TIMESTAMPTZ,
    plan_b_activado BOOLEAN,
    plan_b_tarea_id UUID
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        a.id,
        a.estudiante_id,
        a.tarea_id,
        a.fecha,
        -- La hora de la asignación manda; si no tiene, la de la tarea
        COALESCE(a.hora_inicio, t.hora_inicio) AS hora_inicio,
        -- Si la asignación fija inicio y fin, la duración sale de ahí; si no, la estimada de la tarea
        public.duracion_asignacion_min(a.hora_inicio, a.hora_fin, t.duracion_estimada_minutos)
            AS duracion_prevista_min,
        a.orden,
        -- Estados del esquema → estados de la agenda (pendiente, en_curso, hecha, bloqueada)
        CASE a.estado
            WHEN 'hecho' THEN 'hecha'
            WHEN 'completada' THEN 'hecha'
            ELSE a.estado
        END AS estado,
        jsonb_build_object(
            'id', t.id,
            'titulo', t.titulo,
            'pictograma_url', t.pictograma_url,
            'descripcion', t.descripcion,
            -- HU-10: formatos que puede elegir el alumno y pasos con título, texto y multimedia
            'formatos_permitidos', to_jsonb(t.formatos_permitidos),
            'pasos', public.pasos_de_tarea(t.id)
        ) AS tarea,
        a.pendiente_motivo::TEXT AS pendiente_motivo,
        a.requiere_inicio_fin,
        -- RI6.1: horas reales de «Empezar» y «Terminar» (ejecuciones.asignacion_id es UNIQUE)
        e.inicio AS inicio_real,
        e.fin AS fin_real,
        -- HU-22: Plan B activo y su tarea (la de la asignación o, si no tiene, la de la tarea)
        COALESCE(a.plan_b_activado, false) AS plan_b_activado,
        COALESCE(a.plan_b_tarea_id, t.plan_b_tarea_id) AS plan_b_tarea_id
    FROM public.asignaciones a
    JOIN public.tareas t ON t.id = a.tarea_id
    LEFT JOIN public.ejecuciones e ON e.asignacion_id = a.id
    WHERE public.puede_ver_agenda(p_estudiante)
      AND a.estudiante_id = p_estudiante
      AND a.fecha = p_fecha
      AND a.estado <> 'cancelada'
      AND t.activo
    ORDER BY COALESCE(a.hora_inicio, t.hora_inicio) NULLS LAST, a.orden, a.id;
$$;

COMMENT ON FUNCTION public.secuencia_dia(UUID, DATE) IS
    'SCRUM-71 (RF4.1), SCRUM-265, SCRUM-225, SCRUM-94 (HU-10) y HU-22: tareas del día de un estudiante en orden cronológico, con sus pasos multimedia y su Plan B. Solo para el alumno, quien lo supervisa y administración.';

REVOKE ALL ON FUNCTION public.secuencia_dia(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.secuencia_dia(UUID, DATE) TO authenticated;
