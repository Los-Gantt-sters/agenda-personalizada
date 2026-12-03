-- ==============================================================================
-- Persistencia completa de Biblioteca de tareas (31/28/28s/28b/28c) y
-- Preferencias de alumnos (16-26)
--
-- 1. Permite a tutores y familias crear, editar y eliminar tareas comunes de la
--    biblioteca (`alumno_id IS NULL`) respetando su ámbito (`centro` / `hogar`).
-- 2. Añade `configuracion_apariencia` JSONB a `public.preferencias_alumnos` y la
--    función `public.guardar_preferencias_alumno(UUID, JSONB)` para guardar
--    todas las preferencias visuales y de accesibilidad desde alumno, tutor,
--    familia o administración.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Políticas RLS de public.tareas y permisos de pasos para biblioteca común
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Tareas: Lectura de la agenda completa" ON public.tareas;
CREATE POLICY "Tareas: Lectura de la agenda completa" ON public.tareas FOR SELECT TO authenticated
    USING (
        public.is_admin()
        OR (alumno_id IS NULL AND public.auth_user_role() IN ('tutor_docente', 'admin'))
        OR (
            alumno_id IS NULL
            AND ambito = 'hogar'
            AND creado_por = auth.uid()
            AND public.auth_user_role() = 'familiar'
        )
        OR public.supervisa_tarea(id, alumno_id)
        OR (public.auth_user_role() = 'estudiante')
    );

DROP POLICY IF EXISTS "Tareas: Inserción segregada por ámbito" ON public.tareas;
CREATE POLICY "Tareas: Inserción segregada por ámbito" ON public.tareas FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            ambito = 'centro'
            AND (alumno_id IS NULL OR public.is_tutor_docente_of_student(alumno_id))
            AND public.auth_user_role() = 'tutor_docente'
        )
        OR (
            ambito = 'hogar'
            AND (alumno_id IS NULL OR public.is_familiar_of_student(alumno_id))
            AND public.auth_user_role() = 'familiar'
        )
    );

DROP POLICY IF EXISTS "Tareas: Actualización segregada por ámbito" ON public.tareas;
CREATE POLICY "Tareas: Actualización segregada por ámbito" ON public.tareas FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR (
            ambito = 'centro'
            AND (alumno_id IS NULL OR public.is_tutor_docente_of_student(alumno_id))
            AND public.auth_user_role() = 'tutor_docente'
        )
        OR (
            ambito = 'hogar'
            AND (
                (alumno_id IS NULL AND creado_por = auth.uid())
                OR public.is_familiar_of_student(alumno_id)
            )
            AND public.auth_user_role() = 'familiar'
        )
    )
    WITH CHECK (
        public.is_admin()
        OR (
            ambito = 'centro'
            AND (alumno_id IS NULL OR public.is_tutor_docente_of_student(alumno_id))
            AND public.auth_user_role() = 'tutor_docente'
        )
        OR (
            ambito = 'hogar'
            AND (
                (alumno_id IS NULL AND creado_por = auth.uid())
                OR public.is_familiar_of_student(alumno_id)
            )
            AND public.auth_user_role() = 'familiar'
        )
    );

DROP POLICY IF EXISTS "Tareas: Eliminación segregada por ámbito" ON public.tareas;
CREATE POLICY "Tareas: Eliminación segregada por ámbito" ON public.tareas FOR DELETE TO authenticated
    USING (
        public.is_admin()
        OR (
            ambito = 'centro'
            AND (alumno_id IS NULL OR public.is_tutor_docente_of_student(alumno_id))
            AND public.auth_user_role() = 'tutor_docente'
        )
        OR (
            ambito = 'hogar'
            AND (
                (alumno_id IS NULL AND creado_por = auth.uid())
                OR public.is_familiar_of_student(alumno_id)
            )
            AND public.auth_user_role() = 'familiar'
        )
    );

CREATE OR REPLACE FUNCTION public.puede_editar_tarea(p_tarea UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.tareas t
        WHERE t.id = p_tarea
          AND (
              public.is_admin()
              OR (t.alumno_id IS NULL AND t.ambito = 'centro' AND public.auth_user_role() = 'tutor_docente')
              OR (t.alumno_id IS NULL AND t.ambito = 'hogar' AND t.creado_por = auth.uid() AND public.auth_user_role() = 'familiar')
              OR (public.is_tutor_docente_of_student(t.alumno_id) AND t.ambito = 'centro')
              OR (public.is_familiar_of_student(t.alumno_id) AND t.ambito = 'hogar')
          )
    );
$$;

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
          AND (
              public.is_admin()
              OR (t.alumno_id IS NULL AND public.auth_user_role() IN ('tutor_docente', 'admin'))
              OR (t.alumno_id IS NULL AND t.ambito = 'hogar' AND t.creado_por = auth.uid() AND public.auth_user_role() = 'familiar')
              OR public.supervisa_tarea(t.id, t.alumno_id)
              OR (
                  public.alumno_de_sesion() IS NOT NULL
                  AND (
                      t.alumno_id = public.alumno_de_sesion()
                      OR EXISTS (
                          SELECT 1 FROM public.asignaciones asg
                          WHERE asg.tarea_id = t.id
                            AND asg.estudiante_id = public.alumno_de_sesion()
                      )
                  )
              )
          )
    );
$$;

-- ------------------------------------------------------------------------------
-- 2. Preferencias completas persistentes en public.preferencias_alumnos
-- ------------------------------------------------------------------------------
ALTER TABLE public.preferencias_alumnos
    ADD COLUMN IF NOT EXISTS configuracion_apariencia JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.preferencias_alumnos.configuracion_apariencia IS
    'Preferencias completas de apariencia y accesibilidad (pantallas 16-26) en formato JSONB.';

CREATE OR REPLACE FUNCTION public.guardar_preferencias_alumno(p_alumno UUID, p_datos JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_es_el_alumno BOOLEAN;
    v_datos JSONB := COALESCE(p_datos, '{}'::jsonb);
    v_tema_color TEXT;
    v_tamano_letra TEXT;
    v_tamano_botones TEXT;
    v_forma_botones TEXT;
    v_vista_agenda TEXT;
    v_tipo_repr TEXT;
    v_reloj_activo BOOLEAN;
    v_aviso_previo BOOLEAN;
    v_modo_pulsacion TEXT;
BEGIN
    IF p_alumno IS NULL THEN
        RETURN false;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.perfiles
        WHERE id = auth.uid()
          AND rol = 'estudiante'
          AND lower(email) = 'alu-' || p_alumno::TEXT || '@alumnos.agensible'
    ) INTO v_es_el_alumno;

    IF NOT (
        v_es_el_alumno
        OR public.is_admin()
        OR public.is_tutor_docente_of_student(p_alumno)
        OR public.is_familiar_of_student(p_alumno)
    ) THEN
        RETURN false;
    END IF;

    v_tema_color := CASE v_datos->>'tema'
        WHEN 'oscuro' THEN 'oscuro'
        WHEN 'altoContrasteClaro' THEN 'alto_contraste'
        WHEN 'altoContrasteOscuro' THEN 'alto_contraste'
        WHEN 'pastel' THEN 'pastel'
        WHEN 'claro' THEN 'claro'
        ELSE NULL
    END;

    v_tamano_letra := CASE v_datos->>'tamanoLetra'
        WHEN 'normal' THEN 'normal'
        WHEN 'grande' THEN 'grande'
        WHEN 'extra' THEN 'gigante'
        ELSE NULL
    END;

    v_tamano_botones := CASE v_datos->>'tamanoBoton'
        WHEN 'M' THEN 'normal'
        WHEN 'L' THEN 'grande'
        WHEN 'XL' THEN 'gigante'
        ELSE NULL
    END;

    v_forma_botones := CASE v_datos->>'forma'
        WHEN 'square' THEN 'cuadrado'
        WHEN 'round' THEN 'redondeado'
        WHEN 'pill' THEN 'circular'
        ELSE NULL
    END;

    v_vista_agenda := CASE v_datos->>'vistaAgenda'
        WHEN 'diaria' THEN 'diaria'
        WHEN 'semanal' THEN 'semanal'
        ELSE NULL
    END;

    v_tipo_repr := CASE v_datos->>'formatoTarea'
        WHEN 'fotoReal' THEN 'foto'
        WHEN 'video' THEN 'video'
        WHEN 'pictograma' THEN 'pictograma'
        WHEN 'soloPictograma' THEN 'pictograma'
        WHEN 'textoFacil' THEN 'pictograma'
        ELSE NULL
    END;

    v_reloj_activo := CASE v_datos->>'reloj'
        WHEN 'si' THEN true
        WHEN 'no' THEN false
        ELSE NULL
    END;

    v_aviso_previo := CASE v_datos->>'avisoPrevio'
        WHEN 'si' THEN true
        WHEN 'no' THEN false
        ELSE NULL
    END;

    v_modo_pulsacion := CASE v_datos->>'modoBarrido'
        WHEN 'desactivado' THEN 'simple'
        WHEN 'manual' THEN 'mantener'
        WHEN 'automatico' THEN 'sostenida'
        ELSE NULL
    END;

    INSERT INTO public.preferencias_alumnos (
        alumno_id,
        tema_color,
        paleta,
        tamano_letra,
        letra,
        tamano_botones,
        botones,
        forma_botones,
        vista_agenda,
        tipo_representacion,
        reloj_visual_activo,
        avisos,
        avisos_solo_visuales,
        modo_pulsacion,
        configuracion_apariencia
    )
    VALUES (
        p_alumno,
        COALESCE(v_tema_color, 'claro'),
        COALESCE(v_tema_color, 'claro'),
        COALESCE(v_tamano_letra, 'normal'),
        COALESCE(v_tamano_letra, 'normal'),
        COALESCE(v_tamano_botones, 'grande'),
        COALESCE(v_tamano_botones, 'grande'),
        COALESCE(v_forma_botones, 'redondeado'),
        COALESCE(v_vista_agenda, 'diaria'),
        COALESCE(v_tipo_repr, 'pictograma'),
        COALESCE(v_reloj_activo, true),
        CASE WHEN COALESCE(v_aviso_previo, true) THEN 'combinado' ELSE 'ninguno' END,
        NOT COALESCE(v_aviso_previo, true),
        COALESCE(v_modo_pulsacion, 'mantener'),
        v_datos
    )
    ON CONFLICT (alumno_id) DO UPDATE SET
        tema_color = COALESCE(v_tema_color, public.preferencias_alumnos.tema_color),
        paleta = COALESCE(v_tema_color, public.preferencias_alumnos.paleta),
        tamano_letra = COALESCE(v_tamano_letra, public.preferencias_alumnos.tamano_letra),
        letra = COALESCE(v_tamano_letra, public.preferencias_alumnos.letra),
        tamano_botones = COALESCE(v_tamano_botones, public.preferencias_alumnos.tamano_botones),
        botones = COALESCE(v_tamano_botones, public.preferencias_alumnos.botones),
        forma_botones = COALESCE(v_forma_botones, public.preferencias_alumnos.forma_botones),
        vista_agenda = COALESCE(v_vista_agenda, public.preferencias_alumnos.vista_agenda),
        tipo_representacion = COALESCE(v_tipo_repr, public.preferencias_alumnos.tipo_representacion),
        reloj_visual_activo = COALESCE(v_reloj_activo, public.preferencias_alumnos.reloj_visual_activo),
        avisos = CASE
            WHEN v_aviso_previo IS NULL THEN public.preferencias_alumnos.avisos
            WHEN v_aviso_previo THEN 'combinado'
            ELSE 'ninguno'
        END,
        avisos_solo_visuales = CASE
            WHEN v_aviso_previo IS NULL THEN public.preferencias_alumnos.avisos_solo_visuales
            ELSE NOT v_aviso_previo
        END,
        modo_pulsacion = COALESCE(v_modo_pulsacion, public.preferencias_alumnos.modo_pulsacion),
        configuracion_apariencia = COALESCE(public.preferencias_alumnos.configuracion_apariencia, '{}'::jsonb) || v_datos;

    RETURN true;
END;
$$;

COMMENT ON FUNCTION public.guardar_preferencias_alumno(UUID, JSONB) IS
    'Guarda las preferencias completas (16-26) del alumno en configuracion_apariencia y columnas compatibles.';

REVOKE ALL ON FUNCTION public.guardar_preferencias_alumno(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_preferencias_alumno(UUID, JSONB) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. Realtime para avisos de Ayuda / SOS (`public.avisos_peticiones`)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
       AND NOT EXISTS (
           SELECT 1 FROM pg_publication_tables
           WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
             AND tablename = 'avisos_peticiones'
       ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.avisos_peticiones;
    END IF;
END $$;
