-- ==============================================================================
-- SCRUM-281 · T-INT.1 y T-INT.2: Persistencia real de Biblioteca (31),
-- aislamiento por creador y ámbito (CA-1, CA-2), clonado individual de alumno
-- (CA-5) y borrado conservando el historial (CA-6).
--
-- Se apoya en 20261202120000_biblioteca_tareas_y_preferencias_persistentes.sql
-- y 20261203190000_rendimiento_agenda_alumno.sql.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Creador por defecto al insertar en public.tareas
-- ------------------------------------------------------------------------------
ALTER TABLE public.tareas
    ALTER COLUMN creado_por SET DEFAULT auth.uid();

-- ------------------------------------------------------------------------------
-- 2. Aislamiento estricto por creador y ámbito en Biblioteca (alumno_id IS NULL)
-- ------------------------------------------------------------------------------
-- En la biblioteca (31), un adulto solo ve, edita y borra sus propias plantillas
-- (creado_por = auth.uid() y ámbito acorde a su rol). En las agendas de sus
-- alumnos (39/40), supervisa_tarea mantiene visibles las tareas ya asignadas.
DROP POLICY IF EXISTS "Tareas: Lectura de la agenda completa" ON public.tareas;
CREATE POLICY "Tareas: Lectura de la agenda completa" ON public.tareas FOR SELECT TO authenticated
    USING (
        CASE
            WHEN (SELECT public.auth_user_role()) = 'estudiante'
                THEN public.alumno_ve_tarea(id, alumno_id)
            ELSE (SELECT public.is_admin())
                OR (
                    alumno_id IS NULL
                    AND creado_por = (SELECT auth.uid())
                    AND (
                        (ambito = 'centro' AND (SELECT public.auth_user_role()) IN ('tutor_docente', 'especialista'))
                        OR (ambito = 'hogar' AND (SELECT public.auth_user_role()) = 'familiar')
                    )
                )
                OR public.supervisa_tarea(id, alumno_id)
        END
    );

DROP POLICY IF EXISTS "Tareas: Inserción segregada por ámbito" ON public.tareas;
CREATE POLICY "Tareas: Inserción segregada por ámbito" ON public.tareas FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT public.is_admin())
        OR (
            ambito = 'centro'
            AND (creado_por IS NULL OR creado_por = (SELECT auth.uid()))
            AND (alumno_id IS NULL OR public.is_tutor_docente_of_student(alumno_id))
            AND (SELECT public.auth_user_role()) IN ('tutor_docente', 'especialista')
        )
        OR (
            ambito = 'hogar'
            AND (creado_por IS NULL OR creado_por = (SELECT auth.uid()))
            AND (alumno_id IS NULL OR public.is_familiar_of_student(alumno_id))
            AND (SELECT public.auth_user_role()) = 'familiar'
        )
    );

DROP POLICY IF EXISTS "Tareas: Actualización segregada por ámbito" ON public.tareas;
CREATE POLICY "Tareas: Actualización segregada por ámbito" ON public.tareas FOR UPDATE TO authenticated
    USING (
        (SELECT public.is_admin())
        OR (
            ambito = 'centro'
            AND (SELECT public.auth_user_role()) IN ('tutor_docente', 'especialista')
            AND (
                (alumno_id IS NULL AND creado_por = (SELECT auth.uid()))
                OR public.is_tutor_docente_of_student(alumno_id)
            )
        )
        OR (
            ambito = 'hogar'
            AND (SELECT public.auth_user_role()) = 'familiar'
            AND (
                (alumno_id IS NULL AND creado_por = (SELECT auth.uid()))
                OR public.is_familiar_of_student(alumno_id)
            )
        )
    )
    WITH CHECK (
        (SELECT public.is_admin())
        OR (
            ambito = 'centro'
            AND (SELECT public.auth_user_role()) IN ('tutor_docente', 'especialista')
            AND (
                (alumno_id IS NULL AND creado_por = (SELECT auth.uid()))
                OR public.is_tutor_docente_of_student(alumno_id)
            )
        )
        OR (
            ambito = 'hogar'
            AND (SELECT public.auth_user_role()) = 'familiar'
            AND (
                (alumno_id IS NULL AND creado_por = (SELECT auth.uid()))
                OR public.is_familiar_of_student(alumno_id)
            )
        )
    );

DROP POLICY IF EXISTS "Tareas: Eliminación segregada por ámbito" ON public.tareas;
CREATE POLICY "Tareas: Eliminación segregada por ámbito" ON public.tareas FOR DELETE TO authenticated
    USING (
        (SELECT public.is_admin())
        OR (
            ambito = 'centro'
            AND (SELECT public.auth_user_role()) IN ('tutor_docente', 'especialista')
            AND (
                (alumno_id IS NULL AND creado_por = (SELECT auth.uid()))
                OR public.is_tutor_docente_of_student(alumno_id)
            )
        )
        OR (
            ambito = 'hogar'
            AND (SELECT public.auth_user_role()) = 'familiar'
            AND (
                (alumno_id IS NULL AND creado_por = (SELECT auth.uid()))
                OR public.is_familiar_of_student(alumno_id)
            )
        )
    );

CREATE OR REPLACE FUNCTION public.puede_editar_tarea(p_tarea UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.tareas t
        WHERE t.id = p_tarea
          AND (
              public.is_admin()
              OR (
                  t.alumno_id IS NULL
                  AND t.creado_por = auth.uid()
                  AND (
                      (t.ambito = 'centro' AND public.auth_user_role() IN ('tutor_docente', 'especialista'))
                      OR (t.ambito = 'hogar' AND public.auth_user_role() = 'familiar')
                  )
              )
              OR (
                  t.alumno_id IS NOT NULL
                  AND (
                      (t.ambito = 'centro' AND public.auth_user_role() IN ('tutor_docente', 'especialista') AND public.is_tutor_docente_of_student(t.alumno_id))
                      OR (t.ambito = 'hogar' AND public.auth_user_role() = 'familiar' AND public.is_familiar_of_student(t.alumno_id))
                  )
              )
          )
    );
$$;

CREATE OR REPLACE FUNCTION public.puede_ver_tarea(p_tarea UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.tareas t
        WHERE t.id = p_tarea
          AND CASE
              WHEN public.auth_user_role() = 'estudiante'
                  THEN public.alumno_ve_tarea(t.id, t.alumno_id)
              ELSE public.is_admin()
                  OR (
                      t.alumno_id IS NULL
                      AND t.creado_por = auth.uid()
                      AND (
                          (t.ambito = 'centro' AND public.auth_user_role() IN ('tutor_docente', 'especialista'))
                          OR (t.ambito = 'hogar' AND public.auth_user_role() = 'familiar')
                      )
                  )
                  OR public.supervisa_tarea(t.id, t.alumno_id)
          END
    );
$$;

-- ------------------------------------------------------------------------------
-- 3. Clonado individual para un alumno (CA-5)
-- ------------------------------------------------------------------------------
-- Crea una copia independiente en public.tareas con alumno_id = p_alumno,
-- opcionalmente copia los pasos de la tarea origen y reasigna la asignación
-- concreta (o las asignaciones activas pendientes/en curso/bloqueadas desde hoy
-- de ese alumno) sin alterar la plantilla de la biblioteca ni a otros alumnos.
CREATE OR REPLACE FUNCTION public.clonar_tarea_para_alumno(
    p_tarea_origen UUID,
    p_alumno UUID,
    p_asignacion UUID DEFAULT NULL,
    p_titulo TEXT DEFAULT NULL,
    p_descripcion TEXT DEFAULT NULL,
    p_pictograma_id INTEGER DEFAULT NULL,
    p_pictograma_url TEXT DEFAULT NULL,
    p_copiar_pasos BOOLEAN DEFAULT true
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_rol TEXT;
    v_ambito TEXT;
    v_origen RECORD;
    v_nueva_id UUID;
    v_titulo TEXT;
    v_url TEXT;
    v_hoy DATE := (NOW() AT TIME ZONE 'Europe/Madrid')::DATE;
BEGIN
    IF p_tarea_origen IS NULL OR p_alumno IS NULL THEN
        RAISE EXCEPTION 'clonar_tarea_para_alumno: faltan la tarea origen o el alumno'
            USING ERRCODE = '22004';
    END IF;

    IF auth.uid() IS NULL THEN
        IF current_setting('role', true) IN ('authenticated', 'anon') THEN
            RAISE EXCEPTION 'clonar_tarea_para_alumno: hace falta iniciar sesión'
                USING ERRCODE = '42501';
        END IF;
        v_rol := 'admin';
    ELSE
        v_rol := public.auth_user_role();
    END IF;

    SELECT * INTO v_origen
    FROM public.tareas
    WHERE id = p_tarea_origen;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'clonar_tarea_para_alumno: no existe la tarea origen'
            USING ERRCODE = 'P0002';
    END IF;

    IF NOT (
        public.is_admin()
        OR (
            v_rol IN ('tutor_docente', 'especialista')
            AND public.is_tutor_docente_of_student(p_alumno)
            AND public.puede_ver_tarea(p_tarea_origen)
        )
        OR (
            v_rol = 'familiar'
            AND public.is_familiar_of_student(p_alumno)
            AND public.puede_ver_tarea(p_tarea_origen)
        )
    ) THEN
        RAISE EXCEPTION 'clonar_tarea_para_alumno: sin permisos sobre el alumno o la tarea'
            USING ERRCODE = '42501';
    END IF;

    v_ambito := CASE
        WHEN v_rol = 'familiar' THEN 'hogar'
        WHEN v_rol IN ('tutor_docente', 'especialista') THEN 'centro'
        ELSE v_origen.ambito
    END;

    -- Tutor solo clona tareas de clase y familia solo las de casa (salvo admin).
    IF NOT public.is_admin() AND auth.uid() IS NOT NULL AND v_origen.ambito IS DISTINCT FROM v_ambito THEN
        RAISE EXCEPTION 'clonar_tarea_para_alumno: no puedes personalizar una tarea de otro ámbito'
            USING ERRCODE = '42501';
    END IF;

    v_titulo := NULLIF(btrim(COALESCE(p_titulo, '')), '');
    IF v_titulo IS NULL THEN
        v_titulo := v_origen.titulo;
    END IF;

    v_url := COALESCE(NULLIF(btrim(p_pictograma_url), ''), v_origen.pictograma_url);
    IF NOT public.es_url_externa_valida(v_url) THEN
        RAISE EXCEPTION 'clonar_tarea_para_alumno: URL de pictograma no válida'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.tareas (
        alumno_id,
        titulo,
        descripcion,
        tipo,
        subtipo,
        pictograma_id,
        pictograma_url,
        ambito,
        prioridad,
        plan_b_tarea_id,
        duracion_estimada_minutos,
        dias_semana,
        estado,
        hora_inicio,
        hora_fin,
        duracion_minutos,
        orden,
        formatos_permitidos,
        requiere_presencia_tutor,
        activo,
        creado_por
    )
    VALUES (
        p_alumno,
        v_titulo,
        COALESCE(p_descripcion, v_origen.descripcion),
        v_origen.tipo,
        v_origen.subtipo,
        COALESCE(p_pictograma_id, v_origen.pictograma_id),
        v_url,
        v_ambito,
        v_origen.prioridad,
        v_origen.plan_b_tarea_id,
        v_origen.duracion_estimada_minutos,
        v_origen.dias_semana,
        'pendiente',
        v_origen.hora_inicio,
        v_origen.hora_fin,
        v_origen.duracion_minutos,
        v_origen.orden,
        v_origen.formatos_permitidos,
        v_origen.requiere_presencia_tutor,
        true,
        COALESCE(auth.uid(), v_origen.creado_por)
    )
    RETURNING id INTO v_nueva_id;

    IF COALESCE(p_copiar_pasos, true) THEN
        INSERT INTO public.pasos_tarea (
            tarea_id,
            orden,
            titulo,
            texto,
            pictograma_id,
            imagen_url,
            pictograma_origen
        )
        SELECT
            v_nueva_id,
            p.orden,
            p.titulo,
            p.texto,
            p.pictograma_id,
            p.imagen_url,
            p.pictograma_origen
        FROM public.pasos_tarea p
        WHERE p.tarea_id = p_tarea_origen
        ORDER BY p.orden;

        INSERT INTO public.recursos_multimedia (
            paso_id,
            tipo,
            archivo_url,
            descripcion_alternativa,
            origen,
            tipo_mime,
            tamano_bytes,
            duracion_segundos
        )
        SELECT
            pn.id,
            rm.tipo,
            rm.archivo_url,
            rm.descripcion_alternativa,
            rm.origen,
            rm.tipo_mime,
            rm.tamano_bytes,
            rm.duracion_segundos
        FROM public.pasos_tarea po
        JOIN public.recursos_multimedia rm ON rm.paso_id = po.id
        JOIN public.pasos_tarea pn ON pn.tarea_id = v_nueva_id AND pn.orden = po.orden
        WHERE po.tarea_id = p_tarea_origen
          AND rm.ruta_storage IS NULL;
    END IF;

    IF p_asignacion IS NOT NULL THEN
        UPDATE public.asignaciones
        SET tarea_id = v_nueva_id,
            actualizado_en = NOW()
        WHERE id = p_asignacion
          AND estudiante_id = p_alumno;
    ELSE
        UPDATE public.asignaciones
        SET tarea_id = v_nueva_id,
            actualizado_en = NOW()
        WHERE estudiante_id = p_alumno
          AND tarea_id = p_tarea_origen
          AND fecha >= v_hoy
          AND estado IN ('pendiente', 'en_curso', 'bloqueada');
    END IF;

    RETURN v_nueva_id;
END;
$$;

COMMENT ON FUNCTION public.clonar_tarea_para_alumno(UUID, UUID, UUID, TEXT, TEXT, INTEGER, TEXT, BOOLEAN) IS
    'SCRUM-281 (CA-5): clona una tarea para un alumno concreto sin alterar la plantilla de biblioteca ni a los demás alumnos.';

REVOKE ALL ON FUNCTION public.clonar_tarea_para_alumno(UUID, UUID, UUID, TEXT, TEXT, INTEGER, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clonar_tarea_para_alumno(UUID, UUID, UUID, TEXT, TEXT, INTEGER, TEXT, BOOLEAN) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. Borrado seguro de biblioteca conservando el historial (CA-6)
-- ------------------------------------------------------------------------------
-- Evita que DELETE FROM public.tareas dispare ON DELETE CASCADE sobre ejecuciones
-- e historial pasado: si existen asignaciones, marca la tarea con activo = false
-- (secuencia_dia ya la oculta al instante y progreso_alumno conserva el historial)
-- y retira las asignaciones futuras pendientes sin ejecución.
CREATE OR REPLACE FUNCTION public.eliminar_tarea_biblioteca(p_tarea UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_hoy DATE := (NOW() AT TIME ZONE 'Europe/Madrid')::DATE;
    v_tiene_asignaciones BOOLEAN;
BEGIN
    IF p_tarea IS NULL THEN
        RETURN false;
    END IF;

    IF auth.uid() IS NULL AND current_setting('role', true) IN ('authenticated', 'anon') THEN
        RAISE EXCEPTION 'eliminar_tarea_biblioteca: hace falta iniciar sesión'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.tareas WHERE id = p_tarea) THEN
        RETURN false;
    END IF;

    IF auth.uid() IS NOT NULL AND NOT public.puede_editar_tarea(p_tarea) THEN
        RAISE EXCEPTION 'eliminar_tarea_biblioteca: sin permisos para eliminar esta tarea'
            USING ERRCODE = '42501';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.asignaciones a WHERE a.tarea_id = p_tarea
    ) INTO v_tiene_asignaciones;

    IF NOT v_tiene_asignaciones THEN
        DELETE FROM public.tareas WHERE id = p_tarea;
        RETURN true;
    END IF;

    UPDATE public.tareas
    SET activo = false,
        actualizado_en = NOW()
    WHERE id = p_tarea;

    -- Quita asignaciones futuras sin ejecución para que tampoco queden como pendientes fantasma en 43.
    DELETE FROM public.asignaciones a
    WHERE a.tarea_id = p_tarea
      AND a.estado = 'pendiente'
      AND a.fecha >= v_hoy
      AND NOT EXISTS (
          SELECT 1 FROM public.ejecuciones e WHERE e.asignacion_id = a.id
      );

    RETURN true;
END;
$$;

COMMENT ON FUNCTION public.eliminar_tarea_biblioteca(UUID) IS
    'SCRUM-281 (CA-6): retira una tarea de la biblioteca y de las agendas futuras conservando el historial de ejecuciones.';

REVOKE ALL ON FUNCTION public.eliminar_tarea_biblioteca(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eliminar_tarea_biblioteca(UUID) TO authenticated;
