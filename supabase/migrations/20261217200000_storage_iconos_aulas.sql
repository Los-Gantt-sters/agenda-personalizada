-- ==============================================================================
-- Imagen propia como icono de un aula (pantalla 48b · «Cambiar icono»).
--
-- El administrador ya no pega la dirección de una imagen: la sube desde su ordenador, como en
-- «Mi biblioteca de pictogramas». La app la redibuja a 512 px como mucho (sin los datos de la
-- cámara) y la sube a este bucket; en aulas.icono_url se guarda su dirección pública
-- (src/servicios/iconosAulasService.ts).
--   - PÚBLICO: la pantalla 01 (el alumno elige su clase) enseña los iconos de las aulas antes de
--     iniciar sesión (aulas_para_acceso), así que la imagen tiene que verse sin sesión. Solo son
--     iconos de aulas: no se suben fotos de alumnos.
--   - Solo administración sube, cambia y borra (la app borra las que ya no usa ningún aula al
--     pulsar «Guardar configuración»). La lectura con sesión también es solo suya: las demás
--     pantallas usan la dirección pública.
--   - Límite de 5 MB y solo JPG, PNG y WebP, como el bucket de pictogramas propios.
--
-- En un PostgreSQL sin Supabase (supabase/tests) no existe el esquema storage: no se hace nada.
-- ==============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage')
       OR to_regclass('storage.buckets') IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
        'iconos-aulas',
        'iconos-aulas',
        true,
        5242880, -- 5 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    )
    ON CONFLICT (id) DO UPDATE SET
        public = true,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

    DROP POLICY IF EXISTS "Iconos aulas: administración ve" ON storage.objects;
    DROP POLICY IF EXISTS "Iconos aulas: administración sube" ON storage.objects;
    DROP POLICY IF EXISTS "Iconos aulas: administración cambia" ON storage.objects;
    DROP POLICY IF EXISTS "Iconos aulas: administración borra" ON storage.objects;

    CREATE POLICY "Iconos aulas: administración ve" ON storage.objects
        FOR SELECT TO authenticated
        USING (bucket_id = 'iconos-aulas' AND public.is_admin());

    CREATE POLICY "Iconos aulas: administración sube" ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'iconos-aulas' AND public.is_admin());

    CREATE POLICY "Iconos aulas: administración cambia" ON storage.objects
        FOR UPDATE TO authenticated
        USING (bucket_id = 'iconos-aulas' AND public.is_admin())
        WITH CHECK (bucket_id = 'iconos-aulas' AND public.is_admin());

    CREATE POLICY "Iconos aulas: administración borra" ON storage.objects
        FOR DELETE TO authenticated
        USING (bucket_id = 'iconos-aulas' AND public.is_admin());
END $$;
