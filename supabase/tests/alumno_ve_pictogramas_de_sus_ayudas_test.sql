-- ==============================================================================
-- Pruebas de SCRUM-303 · T-18.7 (historia SCRUM-302): 20261204200000_alumno_ve_pictogramas_de_sus_ayudas.sql
-- En un PostgreSQL normal no hay esquema storage, así que se prueba lo que decide la política:
-- public.alumno_ve_pictograma_propio(ruta).
-- Se ejecutan dentro de una transacción que se deshace al final: no dejan datos.
-- Cómo ejecutarlas: ver supabase/tests/README.md.
-- ==============================================================================
BEGIN;

-- ---- Datos de prueba --------------------------------------------------------
-- Tutora titular del aula de Lucía, su familia, una especialista con vínculo ya dado de baja,
-- un tutor de otra aula, Lucía y Pablo (otro alumno, de la misma aula).
INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-0000-0000-0000000b0001', 'tutora@ayudas.es'),
    ('00000000-0000-0000-0000-0000000b0002', 'familia@ayudas.es'),
    ('00000000-0000-0000-0000-0000000b0003', 'especialista@ayudas.es'),
    ('00000000-0000-0000-0000-0000000b0004', 'otro.tutor@ayudas.es'),
    ('00000000-0000-0000-0000-0000000b0005', 'alu-00000000-0000-0000-0000-0000000b0e01@alumnos.agensible'),
    ('00000000-0000-0000-0000-0000000b0006', 'alu-00000000-0000-0000-0000-0000000b0e02@alumnos.agensible');
INSERT INTO public.perfiles (id, email, nombre_completo, rol) VALUES
    ('00000000-0000-0000-0000-0000000b0001', 'tutora@ayudas.es', 'Tutora', 'tutor_docente'),
    ('00000000-0000-0000-0000-0000000b0002', 'familia@ayudas.es', 'Familia', 'familiar'),
    ('00000000-0000-0000-0000-0000000b0003', 'especialista@ayudas.es', 'Especialista', 'especialista'),
    ('00000000-0000-0000-0000-0000000b0004', 'otro.tutor@ayudas.es', 'Otro tutor', 'tutor_docente'),
    ('00000000-0000-0000-0000-0000000b0005', 'alu-00000000-0000-0000-0000-0000000b0e01@alumnos.agensible', 'Lucía', 'estudiante'),
    ('00000000-0000-0000-0000-0000000b0006', 'alu-00000000-0000-0000-0000-0000000b0e02@alumnos.agensible', 'Pablo', 'estudiante')
ON CONFLICT (id) DO UPDATE SET rol = EXCLUDED.rol, email = EXCLUDED.email;

INSERT INTO public.centros (id, nombre, codigo)
VALUES ('00000000-0000-0000-0000-0000000b00c1', 'CEE Purísima', 'PRUEBA-303');
INSERT INTO public.aulas (id, centro_id, nombre, tutor_titular_id) VALUES
    ('00000000-0000-0000-0000-0000000b00a1', '00000000-0000-0000-0000-0000000b00c1', 'Aula Estrella',
     '00000000-0000-0000-0000-0000000b0001'),
    ('00000000-0000-0000-0000-0000000b00a2', '00000000-0000-0000-0000-0000000b00c1', 'Aula Luna',
     '00000000-0000-0000-0000-0000000b0004');
INSERT INTO public.alumnos (id, centro_id, aula_id, codigo_expediente, nombre) VALUES
    ('00000000-0000-0000-0000-0000000b0e01', '00000000-0000-0000-0000-0000000b00c1',
     '00000000-0000-0000-0000-0000000b00a1', 'EXP-303A', 'Lucía'),
    ('00000000-0000-0000-0000-0000000b0e02', '00000000-0000-0000-0000-0000000b00c1',
     '00000000-0000-0000-0000-0000000b00a1', 'EXP-303B', 'Pablo');
INSERT INTO public.vinculos_alumno_supervisor (alumno_id, supervisor_id, tipo_vinculo, activo) VALUES
    ('00000000-0000-0000-0000-0000000b0e01', '00000000-0000-0000-0000-0000000b0002', 'familiar', true),
    ('00000000-0000-0000-0000-0000000b0e01', '00000000-0000-0000-0000-0000000b0003', 'especialista_pt', false);

-- Ayudas de Lucía: una de la tutora, una de la familia, una de la especialista (vínculo de baja),
-- una del tutor de otra aula y una de ARASAAC (sin ruta). Pablo no tiene ninguna de Mi biblioteca.
INSERT INTO public.preferencias_alumnos (alumno_id, configuracion_apariencia) VALUES
    ('00000000-0000-0000-0000-0000000b0e01', jsonb_build_object('ayudas', jsonb_build_array(
        jsonb_build_object('id', 'propio:1', 'texto', 'Mi mochila', 'origen', 'biblioteca',
            'imagenUrl', 'https://caduca/1', 'rutaStorage', '00000000-0000-0000-0000-0000000b0001/1-mochila.png'),
        jsonb_build_object('id', 'propio:2', 'texto', 'Mamá', 'origen', 'biblioteca',
            'imagenUrl', 'https://caduca/2', 'rutaStorage', '00000000-0000-0000-0000-0000000b0002/2-mama.jpg'),
        jsonb_build_object('id', 'propio:3', 'texto', 'Logopeda', 'origen', 'biblioteca',
            'imagenUrl', 'https://caduca/3', 'rutaStorage', '00000000-0000-0000-0000-0000000b0003/3-logo.png'),
        jsonb_build_object('id', 'propio:4', 'texto', 'Ajeno', 'origen', 'biblioteca',
            'imagenUrl', 'https://caduca/4', 'rutaStorage', '00000000-0000-0000-0000-0000000b0004/4-ajeno.png'),
        jsonb_build_object('id', 'arasaac:6929', 'texto', 'Ir al baño', 'origen', 'arasaac',
            'imagenUrl', 'https://api.arasaac.org/6929.png')
    ))),
    ('00000000-0000-0000-0000-0000000b0e02', '{"ayudas": []}'::jsonb);

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;

-- ---- Comprobaciones ---------------------------------------------------------
DO $$
DECLARE
    lucia   CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0005';
    pablo   CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0006';
    tutora  CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0001';
    familia CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0002';
    de_tutora    CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0001/1-mochila.png';
    de_familia   CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0002/2-mama.jpg';
    de_baja      CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0003/3-logo.png';
    de_ajeno     CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0004/4-ajeno.png';
    no_elegido   CONSTANT TEXT := '00000000-0000-0000-0000-0000000b0001/9-otro.png';
BEGIN
    SET LOCAL ROLE authenticated;

    -- 1. Lucía ve el pictograma de su tutora que tiene como ayuda (CA-1)
    PERFORM set_config('request.jwt.claim.sub', lucia, true);
    IF NOT public.alumno_ve_pictograma_propio(de_tutora) THEN
        RAISE EXCEPTION 'FALLA 1: Lucía no ve la ayuda de su tutora';
    END IF;

    -- 2. ...y el de su familia
    IF NOT public.alumno_ve_pictograma_propio(de_familia) THEN
        RAISE EXCEPTION 'FALLA 2: Lucía no ve la ayuda de su familia';
    END IF;

    -- 3. No ve el resto de la biblioteca de su tutora (lo que no es una de sus ayudas)
    IF public.alumno_ve_pictograma_propio(no_elegido) THEN
        RAISE EXCEPTION 'FALLA 3: Lucía ve un pictograma de su tutora que no es una ayuda';
    END IF;

    -- 4. No ve el de un adulto ajeno aunque esté en sus ayudas (CA-3)
    IF public.alumno_ve_pictograma_propio(de_ajeno) THEN
        RAISE EXCEPTION 'FALLA 4: Lucía ve el pictograma de un tutor de otra aula';
    END IF;

    -- 5. Ni el de un adulto con el vínculo dado de baja
    IF public.alumno_ve_pictograma_propio(de_baja) THEN
        RAISE EXCEPTION 'FALLA 5: Lucía ve el pictograma de una especialista dada de baja';
    END IF;

    -- 6. Rutas raras: nulas, sin carpeta, que suben de carpeta o que no empiezan por un id
    IF public.alumno_ve_pictograma_propio(NULL)
       OR public.alumno_ve_pictograma_propio('00000000-0000-0000-0000-0000000b0001/')
       OR public.alumno_ve_pictograma_propio('00000000-0000-0000-0000-0000000b0001/../x.png')
       OR public.alumno_ve_pictograma_propio('/00000000-0000-0000-0000-0000000b0001/1-mochila.png')
       OR public.alumno_ve_pictograma_propio('mochila.png') THEN
        RAISE EXCEPTION 'FALLA 6: se ha aceptado una ruta no válida';
    END IF;

    -- 7. Otro alumno de la misma aula no ve las ayudas de Lucía
    PERFORM set_config('request.jwt.claim.sub', pablo, true);
    IF public.alumno_ve_pictograma_propio(de_tutora) OR public.alumno_ve_pictograma_propio(de_familia) THEN
        RAISE EXCEPTION 'FALLA 7: Pablo ve las ayudas de Lucía';
    END IF;

    -- 8. Esta regla es solo para alumnos: a un adulto no le abre nada (tiene su propia política)
    PERFORM set_config('request.jwt.claim.sub', familia, true);
    IF public.alumno_ve_pictograma_propio(de_tutora) THEN
        RAISE EXCEPTION 'FALLA 8: la familia ve la biblioteca de la tutora';
    END IF;
    PERFORM set_config('request.jwt.claim.sub', tutora, true);
    IF public.alumno_ve_pictograma_propio(de_familia) THEN
        RAISE EXCEPTION 'FALLA 8: la tutora ve la biblioteca de la familia';
    END IF;

    -- 9. Sin sesión no se ve nada
    PERFORM set_config('request.jwt.claim.sub', '', true);
    IF public.alumno_ve_pictograma_propio(de_tutora) THEN
        RAISE EXCEPTION 'FALLA 9: sin sesión se ve un pictograma';
    END IF;

    -- 10. Si la tutora quita la ayuda, Lucía deja de verla
    RESET ROLE;
    UPDATE public.preferencias_alumnos
    SET configuracion_apariencia = '{"ayudas": []}'::jsonb
    WHERE alumno_id = '00000000-0000-0000-0000-0000000b0e01';
    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claim.sub', lucia, true);
    IF public.alumno_ve_pictograma_propio(de_tutora) THEN
        RAISE EXCEPTION 'FALLA 10: Lucía sigue viendo una ayuda quitada';
    END IF;

    -- 11. anon no puede ejecutarla
    RESET ROLE;
    IF has_function_privilege('anon', 'public.alumno_ve_pictograma_propio(text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'FALLA 11: anon puede ejecutar alumno_ve_pictograma_propio';
    END IF;

    RAISE NOTICE 'alumno_ve_pictogramas_de_sus_ayudas: las 11 comprobaciones pasan';
END $$;

ROLLBACK;
