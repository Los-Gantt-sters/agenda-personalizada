-- Pruebas de SCRUM-282 · T-STO.1: tabla `public.pictogramas_propios` y aislamiento RLS.
-- Se ejecutan dentro de una transacción que se deshace al final: no dejan datos.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
    ('11111111-0000-4000-8000-000000000101', 'tutor1@prueba.es'),
    ('11111111-0000-4000-8000-000000000102', 'tutor2@prueba.es');

DO $$
DECLARE
    u1 CONSTANT UUID := '11111111-0000-4000-8000-000000000101';
    u2 CONSTANT UUID := '11111111-0000-4000-8000-000000000102';
    v_pic_id UUID;
    v_count INTEGER;
BEGIN
    -- 1. Si existe storage.buckets, el bucket `pictogramas-propios` debe estar en privado.
    IF to_regclass('storage.buckets') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM storage.buckets WHERE id = 'pictogramas-propios' AND public = FALSE
        ) THEN
            RAISE EXCEPTION 'FALLA: el bucket pictogramas-propios no existe o es público';
        END IF;
    END IF;

    SET LOCAL ROLE authenticated;

    -- 2. u1 inserta su pictograma propio y lo lee/actualiza sin problema.
    PERFORM set_config('request.jwt.claim.sub', u1::text, true);
    INSERT INTO public.pictogramas_propios (
        propietario_id, rol, palabra_clave, texto_alternativo, imagen_url, ruta_storage
    ) VALUES (
        u1, 'tutor', 'Grifo', 'Grifo del aula', 'https://cdn.example/grifo.png', u1 || '/grifo.png'
    )
    RETURNING id INTO v_pic_id;

    UPDATE public.pictogramas_propios
    SET palabra_clave = 'Grifo aula'
    WHERE id = v_pic_id;

    SELECT count(*) INTO v_count FROM public.pictogramas_propios WHERE id = v_pic_id;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FALLA: u1 no ve su propio pictograma';
    END IF;

    -- 3. u2 (otro adulto) NO puede leer, actualizar ni borrar el pictograma de u1 (CA-2).
    PERFORM set_config('request.jwt.claim.sub', u2::text, true);
    SELECT count(*) INTO v_count FROM public.pictogramas_propios WHERE id = v_pic_id;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALLA: u2 ha podido leer el pictograma de u1';
    END IF;

    UPDATE public.pictogramas_propios SET palabra_clave = 'Hack' WHERE id = v_pic_id;
    IF FOUND THEN
        RAISE EXCEPTION 'FALLA: u2 ha podido actualizar el pictograma de u1';
    END IF;

    DELETE FROM public.pictogramas_propios WHERE id = v_pic_id;
    IF FOUND THEN
        RAISE EXCEPTION 'FALLA: u2 ha podido borrar el pictograma de u1';
    END IF;

    -- 4. CHECK de rol solo acepta 'tutor' o 'familia'.
    BEGIN
        INSERT INTO public.pictogramas_propios (
            propietario_id, rol, palabra_clave, imagen_url
        ) VALUES (u2, 'admin', 'Prohibido', 'https://cdn.example/x.png');
        RAISE EXCEPTION 'FALLA: se aceptó un rol no permitido en pictogramas_propios';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    -- 5. u1 borra su pictograma y desaparece (CA-6).
    PERFORM set_config('request.jwt.claim.sub', u1::text, true);
    DELETE FROM public.pictogramas_propios WHERE id = v_pic_id;
    SELECT count(*) INTO v_count FROM public.pictogramas_propios WHERE id = v_pic_id;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FALLA: u1 no pudo borrar su propio pictograma';
    END IF;

    RESET ROLE;
    RAISE NOTICE 'biblioteca_pictogramas_propios: todas las comprobaciones pasan';
END $$;

ROLLBACK;
