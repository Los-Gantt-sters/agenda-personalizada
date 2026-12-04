-- ==============================================================================
-- SCRUM-303 · T-18.7 [Base de Datos] El alumno ve los pictogramas de Mi biblioteca que sus adultos
-- le han puesto como ayuda (historia SCRUM-302, MOD HU-18).
--
-- En la 26 el adulto puede poner como ayuda de la 14 un pictograma propio de Mi biblioteca (51).
-- Se guarda en preferencias_alumnos.configuracion_apariencia->'ayudas' con su ruta en el bucket
-- privado `pictogramas-propios` (rutaStorage = '<id del adulto>/<archivo>'). Hasta ahora solo el
-- dueño podía leer el archivo (storage_pictogramas_propios_lectura), así que en la tableta del
-- alumno no se podía firmar la URL y la tarjeta se quedaba sin imagen.
--
-- Nueva política de lectura para el alumno con sesión. Puede leer un archivo solo si se cumplen
-- las dos cosas:
--   1. Es una de SUS ayudas: la ruta está en las ayudas guardadas en sus preferencias.
--   2. Es de uno de SUS adultos: la carpeta es la del tutor titular de su aula o la de alguien con
--      un vínculo activo con él (vinculos_alumno_supervisor: aula, familia o especialista).
-- Así no ve el resto de la biblioteca de sus adultos, ni nada de un adulto ajeno aunque alguien
-- pusiera su ruta en las ayudas. La política del dueño no cambia, y los adultos siguen sin ver la
-- biblioteca de otros adultos.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.alumno_ve_pictograma_propio(p_ruta TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_alumno UUID;
    v_dueno UUID;
BEGIN
    IF p_ruta IS NULL OR p_ruta LIKE '%..%' OR p_ruta LIKE '/%' THEN
        RETURN false;
    END IF;

    -- La carpeta es el id del adulto que lo subió.
    IF split_part(p_ruta, '/', 1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR split_part(p_ruta, '/', 2) = '' THEN
        RETURN false;
    END IF;
    v_dueno := split_part(p_ruta, '/', 1)::UUID;

    v_alumno := public.alumno_de_sesion();
    IF v_alumno IS NULL THEN
        RETURN false;
    END IF;

    -- 1. Es una de sus ayudas.
    IF NOT EXISTS (
        SELECT 1
        FROM public.preferencias_alumnos pa,
             jsonb_array_elements(
                 CASE WHEN jsonb_typeof(pa.configuracion_apariencia->'ayudas') = 'array'
                      THEN pa.configuracion_apariencia->'ayudas'
                      ELSE '[]'::jsonb
                 END
             ) AS ayuda
        WHERE pa.alumno_id = v_alumno
          AND ayuda->>'rutaStorage' = p_ruta
    ) THEN
        RETURN false;
    END IF;

    -- 2. Es de uno de sus adultos.
    RETURN EXISTS (
        SELECT 1
        FROM public.alumnos al
        JOIN public.aulas au ON au.id = al.aula_id
        WHERE al.id = v_alumno
          AND au.tutor_titular_id = v_dueno
    ) OR EXISTS (
        SELECT 1
        FROM public.vinculos_alumno_supervisor v
        WHERE v.alumno_id = v_alumno
          AND v.supervisor_id = v_dueno
          AND v.activo
    );
END;
$$;

COMMENT ON FUNCTION public.alumno_ve_pictograma_propio(TEXT) IS
    'SCRUM-303: true si el alumno con sesión tiene ese pictograma de Mi biblioteca como ayuda y es de su tutor o de un adulto vinculado a él.';

REVOKE ALL ON FUNCTION public.alumno_ve_pictograma_propio(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alumno_ve_pictograma_propio(TEXT) TO authenticated;

-- En un PostgreSQL sin Supabase (supabase/tests) no existe el esquema storage: no se crea la política.
DO $$
BEGIN
    IF to_regclass('storage.objects') IS NULL THEN
        RAISE NOTICE 'Sin storage.objects: no se crea la política de pictogramas-propios para el alumno';
        RETURN;
    END IF;

    DROP POLICY IF EXISTS "storage_pictogramas_propios_lectura_alumno" ON storage.objects;
    CREATE POLICY "storage_pictogramas_propios_lectura_alumno" ON storage.objects
        FOR SELECT TO authenticated
        USING (
            bucket_id = 'pictogramas-propios'
            AND public.alumno_ve_pictograma_propio(name)
        );
END $$;
