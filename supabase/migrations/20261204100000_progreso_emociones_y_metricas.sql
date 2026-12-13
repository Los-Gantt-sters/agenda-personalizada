-- ==============================================================================
-- SCRUM-296 · T-PRG.1 [Base de Datos] Las 5 emociones (09) y métricas por Día, Semana y Mes (43)
-- Historia SCRUM-285.
--
-- 1. ejecuciones.valoracion_emocional admite solo las 5 emociones de la pantalla 09: contento,
--    tranquilo, cansado, triste y enfadado. La SCRUM-136 las añadió pero dejó también las 4 del
--    esquema inicial (neutral, bien, regular y mal), que ninguna pantalla usa. Si quedara alguna
--    fila con ellas, se pasa antes a la emoción equivalente: bien → contento,
--    neutral y regular → tranquilo, mal → triste.
--
-- 2. progreso_alumno (SCRUM-145) devuelve además, calculado en la base:
--      resumen.porcentaje_hechas → % de tareas hechas del periodo (0 si no hay tareas).
--      emociones[].porcentaje    → qué parte de las emociones marcadas es cada una.
--      dias[].porcentaje         → % de tareas hechas de cada día.
--      semanas                   → [{ desde (lunes), hasta (domingo), total, hechas, porcentaje }]
--                                  de cada semana con tareas, para la vista «Mes».
--      avisos_resumen            → { total, urgentes, urgentes_sin_atender } de los avisos de
--                                  «Ayuda» (alertas SOS) del periodo.
--    Lo demás no cambia: mismos campos, mismos criterios y misma comprobación de quién llama.
--    Los porcentajes se redondean al entero más cercano, como en la pantalla.
-- ==============================================================================

-- 1. Las 5 emociones -----------------------------------------------------------
UPDATE public.ejecuciones
SET valoracion_emocional = CASE valoracion_emocional
        WHEN 'bien' THEN 'contento'
        WHEN 'neutral' THEN 'tranquilo'
        WHEN 'regular' THEN 'tranquilo'
        WHEN 'mal' THEN 'triste'
    END
WHERE valoracion_emocional IN ('bien', 'neutral', 'regular', 'mal');

ALTER TABLE public.ejecuciones DROP CONSTRAINT IF EXISTS ejecuciones_valoracion_emocional_check;
ALTER TABLE public.ejecuciones ADD CONSTRAINT ejecuciones_valoracion_emocional_check CHECK (
    valoracion_emocional IN ('contento', 'tranquilo', 'cansado', 'triste', 'enfadado')
);

COMMENT ON COLUMN public.ejecuciones.valoracion_emocional IS
    'Cómo se sintió el alumno al terminar la tarea (pantalla 09): contento, tranquilo, cansado, triste o enfadado. NULL si no contestó.';

-- 2. Métricas de la pantalla 43 --------------------------------------------------
-- Porcentaje entero de una parte sobre un total (0 si el total es 0).
CREATE OR REPLACE FUNCTION public.porcentaje(p_parte NUMERIC, p_total NUMERIC)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
    SELECT CASE WHEN COALESCE(p_total, 0) > 0
                THEN round(100 * COALESCE(p_parte, 0) / p_total)::INTEGER
                ELSE 0
           END;
$$;

COMMENT ON FUNCTION public.porcentaje(NUMERIC, NUMERIC) IS
    'SCRUM-296: porcentaje entero de una parte sobre un total; 0 si el total es 0.';

CREATE OR REPLACE FUNCTION public.progreso_alumno(p_estudiante UUID, p_desde DATE, p_hasta DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    resultado JSONB;
BEGIN
    IF p_estudiante IS NULL OR p_desde IS NULL OR p_hasta IS NULL THEN
        RAISE EXCEPTION 'progreso_alumno: faltan el alumno o las fechas' USING ERRCODE = '22004';
    END IF;
    IF p_hasta < p_desde THEN
        RAISE EXCEPTION 'progreso_alumno: el periodo acaba antes de empezar' USING ERRCODE = '22023';
    END IF;
    IF p_hasta - p_desde > 366 THEN
        RAISE EXCEPTION 'progreso_alumno: el periodo no puede pasar de un año' USING ERRCODE = '22023';
    END IF;
    -- Solo quien supervisa al alumno. Sin sesión solo se deja al editor SQL de Supabase y a
    -- service_role: desde la app (rol authenticated o anon) siempre hay que tener sesión.
    IF auth.uid() IS NULL THEN
        IF current_setting('role', true) IN ('authenticated', 'anon') THEN
            RAISE EXCEPTION 'progreso_alumno: hace falta iniciar sesión' USING ERRCODE = '42501';
        END IF;
    ELSIF NOT (public.is_admin()
               OR public.is_tutor_docente_of_student(p_estudiante)
               OR public.is_familiar_of_student(p_estudiante)) THEN
        RAISE EXCEPTION 'progreso_alumno: no supervisas a este alumno' USING ERRCODE = '42501';
    END IF;

    WITH filas AS (
        SELECT
            a.id,
            a.fecha,
            COALESCE(a.hora_inicio, t.hora_inicio) AS hora,
            a.orden,
            t.titulo,
            t.pictograma_url,
            t.ambito,
            CASE a.estado
                WHEN 'hecho' THEN 'hecha'
                WHEN 'completada' THEN 'hecha'
                ELSE a.estado
            END AS estado,
            a.pendiente_motivo,
            COALESCE(a.plan_b_activado, false) AS plan_b,
            e.valoracion_emocional AS emocion,
            e.inicio AS inicio_real,
            e.fin AS fin_real
        FROM public.asignaciones a
        JOIN public.tareas t ON t.id = a.tarea_id
        LEFT JOIN public.ejecuciones e ON e.asignacion_id = a.id
        WHERE a.estudiante_id = p_estudiante
          AND a.fecha BETWEEN p_desde AND p_hasta
          AND a.estado <> 'cancelada'
    )
    SELECT jsonb_build_object(
        'alumno', (
            SELECT jsonb_build_object('id', al.id, 'nombre', al.nombre)
            FROM public.alumnos al
            WHERE al.id = p_estudiante
        ),
        'desde', p_desde,
        'hasta', p_hasta,
        'resumen', (
            SELECT jsonb_build_object(
                'total', count(*),
                'hechas', count(*) FILTER (WHERE estado = 'hecha'),
                'pendientes', count(*) FILTER (WHERE estado = 'pendiente'),
                'en_curso', count(*) FILTER (WHERE estado = 'en_curso'),
                'bloqueadas', count(*) FILTER (WHERE estado = 'bloqueada'),
                'sin_terminar', count(*) FILTER (
                    WHERE estado = 'pendiente' AND pendiente_motivo = 'tiempo_agotado'
                ),
                'planes_b', count(*) FILTER (WHERE plan_b),
                'porcentaje_hechas', public.porcentaje(count(*) FILTER (WHERE estado = 'hecha'), count(*))
            )
            FROM filas
        ),
        'emociones', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'emocion', m.emocion,
                    'total', m.total,
                    'porcentaje', public.porcentaje(m.total, m.suma)
                )
                ORDER BY m.total DESC, m.emocion
            )
            FROM (
                SELECT emocion, count(*) AS total, sum(count(*)) OVER () AS suma
                FROM filas
                WHERE emocion IS NOT NULL
                GROUP BY emocion
            ) m
        ), '[]'::jsonb),
        'dias', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'fecha', d.fecha,
                    'total', d.total,
                    'hechas', d.hechas,
                    'porcentaje', public.porcentaje(d.hechas, d.total)
                )
                ORDER BY d.fecha
            )
            FROM (
                SELECT fecha, count(*) AS total, count(*) FILTER (WHERE estado = 'hecha') AS hechas
                FROM filas
                GROUP BY fecha
            ) d
        ), '[]'::jsonb),
        'semanas', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'desde', s.lunes,
                    'hasta', s.lunes + 6,
                    'total', s.total,
                    'hechas', s.hechas,
                    'porcentaje', public.porcentaje(s.hechas, s.total)
                )
                ORDER BY s.lunes
            )
            FROM (
                SELECT date_trunc('week', fecha)::DATE AS lunes,
                       count(*) AS total,
                       count(*) FILTER (WHERE estado = 'hecha') AS hechas
                FROM filas
                GROUP BY 1
            ) s
        ), '[]'::jsonb),
        'tareas', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', f.id,
                    'fecha', f.fecha,
                    'hora', to_char(f.hora, 'HH24:MI'),
                    'titulo', f.titulo,
                    'pictograma_url', f.pictograma_url,
                    'ambito', f.ambito,
                    'estado', f.estado,
                    'pendiente_motivo', f.pendiente_motivo,
                    'plan_b', f.plan_b,
                    'emocion', f.emocion,
                    'inicio_real', f.inicio_real,
                    'fin_real', f.fin_real
                )
                ORDER BY f.fecha, f.hora NULLS LAST, f.orden, f.id
            )
            FROM filas f
        ), '[]'::jsonb),
        'avisos_resumen', (
            SELECT jsonb_build_object(
                'total', count(*),
                'urgentes', count(*) FILTER (WHERE av.urgencia),
                'urgentes_sin_atender', count(*) FILTER (WHERE av.urgencia AND NOT av.atendido)
            )
            FROM public.avisos_peticiones av
            WHERE av.estudiante_id = p_estudiante
              AND (av.creado_en AT TIME ZONE 'Europe/Madrid')::DATE BETWEEN p_desde AND p_hasta
        ),
        'avisos', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', av.id,
                    'necesidad', av.necesidad,
                    'urgencia', av.urgencia,
                    'atendido', av.atendido,
                    'creado_en', av.creado_en
                )
                ORDER BY av.creado_en DESC
            )
            FROM public.avisos_peticiones av
            WHERE av.estudiante_id = p_estudiante
              AND (av.creado_en AT TIME ZONE 'Europe/Madrid')::DATE BETWEEN p_desde AND p_hasta
        ), '[]'::jsonb)
    )
    INTO resultado;

    RETURN resultado;
END;
$$;

COMMENT ON FUNCTION public.progreso_alumno(UUID, DATE, DATE) IS
    'SCRUM-145 y SCRUM-296: progreso de un alumno en un periodo para la pantalla 43 (alumno, resumen con porcentaje, emociones con porcentaje, días, semanas, tareas, resumen de avisos y avisos).';

-- Supabase da EXECUTE a anon en las funciones nuevas: hay que quitárselo aparte de PUBLIC.
REVOKE ALL ON FUNCTION public.progreso_alumno(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.progreso_alumno(UUID, DATE, DATE) TO authenticated;
