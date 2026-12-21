-- ==============================================================================
-- Avatar del alumno con una foto o un dibujo de la galería (ficha 37 · lápiz junto al nombre).
--
-- El tutor puede poner de avatar uno de los 50 emojis (alumnos.icono_personal) o una imagen de su
-- galería. La app la redibuja a 320 px (sin los datos de la cámara) y la sube a este bucket; su
-- dirección pública va en alumnos.avatar_url, que tapa el emoji donde se pinta una imagen
-- (src/servicios/avatarAlumnoService.ts). El emoji sigue guardado debajo.
--
--   - Bucket PÚBLICO: la pantalla 02 (el alumno elige su tarjeta para entrar) se ve sin sesión, y el
--     usuario decidió (17/12) que el avatar con imagen salga también ahí. La ventana avisa de no
--     subir fotos de la cara del alumno. No es alumnos.foto_url (la «fotografía de rostro» de HU-01),
--     que sigue sin salir de la base sin sesión.
--   - Cada alumno tiene su carpeta (<id del alumno>/<archivo>). Solo su tutor (o especialista con
--     vínculo, como en is_tutor_docente_of_student) y administración pueden subir, cambiar y borrar
--     en ella; la app borra la imagen anterior al cambiar de avatar.
--   - alumnos_acceso() devuelve también avatar_url (cambia lo que devuelve: hay que borrarla y
--     volver a crearla, con los mismos permisos).
--   - Al archivar a un alumno (RGPD) se le quita la imagen del avatar, como la foto.
--
-- En un PostgreSQL sin Supabase (supabase/tests) no existe el esquema storage: el bucket no se crea.
-- ==============================================================================

ALTER TABLE public.alumnos ADD COLUMN IF NOT EXISTS avatar_url TEXT;

COMMENT ON COLUMN public.alumnos.avatar_url IS
    'Imagen de avatar que pone su tutor (bucket público avatares-alumnos). Tapa a icono_personal. No es la foto de su cara (foto_url).';

-- Archivar (estado = archivado) quita la imagen del avatar
CREATE OR REPLACE FUNCTION public.alumnos_quitar_avatar_al_archivar()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.avatar_url := NULL;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_alumnos_quitar_avatar_al_archivar ON public.alumnos;
CREATE TRIGGER trg_alumnos_quitar_avatar_al_archivar
    BEFORE UPDATE OF estado ON public.alumnos
    FOR EACH ROW
    WHEN (NEW.estado = 'archivado')
    EXECUTE FUNCTION public.alumnos_quitar_avatar_al_archivar();

-- La pantalla 02 recibe también la imagen del avatar
DROP FUNCTION IF EXISTS public.alumnos_acceso(UUID);

CREATE FUNCTION public.alumnos_acceso(p_aula UUID)
RETURNS TABLE (
    id UUID,
    nombre TEXT,
    icono_personal TEXT,
    color_identificativo TEXT,
    avatar_url TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    -- Solo los alumnos activos del aula: ni bajas, ni egresados, ni archivados (RGPD). Y solo si el
    -- aula es del curso activo, igual que en aulas_acceso(): con el id de un aula de un curso cerrado
    -- no sale nadie.
    SELECT al.id, al.nombre::TEXT, al.icono_personal::TEXT, al.color_identificativo::TEXT,
           al.avatar_url
    FROM public.alumnos al
    JOIN public.aulas au ON au.id = al.aula_id
    JOIN public.cursos_lectivos cl ON cl.id = au.curso_lectivo_id
    WHERE al.aula_id = p_aula
      AND cl.activo
      AND NOT cl.cerrado
      AND al.activo
      AND al.estado = 'activo'
    ORDER BY al.nombre, al.id;
$$;

COMMENT ON FUNCTION public.alumnos_acceso(UUID) IS
    'SCRUM-249: alumnos de la pantalla 02 (acceso del alumno, sin sesión). Solo nombre de pila, icono, color y la imagen del avatar que pone su tutor (nunca la foto de su cara).';

REVOKE ALL ON FUNCTION public.alumnos_acceso(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.alumnos_acceso(UUID) TO anon, authenticated;

-- Alumno dueño de un archivo del bucket según su ruta (NULL si no empieza por un UUID).
CREATE OR REPLACE FUNCTION public.alumno_de_ruta_avatar(p_ruta TEXT)
RETURNS UUID
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN split_part(p_ruta, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             AND split_part(p_ruta, '/', 2) <> ''
            THEN split_part(p_ruta, '/', 1)::UUID
    END;
$$;

COMMENT ON FUNCTION public.alumno_de_ruta_avatar(TEXT) IS
    'UUID del alumno dueño de un archivo del bucket avatares-alumnos (<id del alumno>/<archivo>).';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage')
       OR to_regclass('storage.buckets') IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
        'avatares-alumnos',
        'avatares-alumnos',
        true,
        5242880, -- 5 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    )
    ON CONFLICT (id) DO UPDATE SET
        public = true,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

    DROP POLICY IF EXISTS "Avatares alumnos: su tutor o administración ve" ON storage.objects;
    DROP POLICY IF EXISTS "Avatares alumnos: su tutor o administración sube" ON storage.objects;
    DROP POLICY IF EXISTS "Avatares alumnos: su tutor o administración cambia" ON storage.objects;
    DROP POLICY IF EXISTS "Avatares alumnos: su tutor o administración borra" ON storage.objects;

    CREATE POLICY "Avatares alumnos: su tutor o administración ve" ON storage.objects
        FOR SELECT TO authenticated
        USING (
            bucket_id = 'avatares-alumnos'
            AND (public.is_admin()
                 OR public.is_tutor_docente_of_student(public.alumno_de_ruta_avatar(name)))
        );

    CREATE POLICY "Avatares alumnos: su tutor o administración sube" ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (
            bucket_id = 'avatares-alumnos'
            AND (public.is_admin()
                 OR public.is_tutor_docente_of_student(public.alumno_de_ruta_avatar(name)))
        );

    CREATE POLICY "Avatares alumnos: su tutor o administración cambia" ON storage.objects
        FOR UPDATE TO authenticated
        USING (
            bucket_id = 'avatares-alumnos'
            AND (public.is_admin()
                 OR public.is_tutor_docente_of_student(public.alumno_de_ruta_avatar(name)))
        )
        WITH CHECK (
            bucket_id = 'avatares-alumnos'
            AND (public.is_admin()
                 OR public.is_tutor_docente_of_student(public.alumno_de_ruta_avatar(name)))
        );

    CREATE POLICY "Avatares alumnos: su tutor o administración borra" ON storage.objects
        FOR DELETE TO authenticated
        USING (
            bucket_id = 'avatares-alumnos'
            AND (public.is_admin()
                 OR public.is_tutor_docente_of_student(public.alumno_de_ruta_avatar(name)))
        );
END $$;
