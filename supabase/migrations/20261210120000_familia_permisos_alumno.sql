-- La familia también puede dar permisos a su hijo (pantalla 26d desde el panel 34) y guardar sus
-- preferencias (16). Hasta ahora `preferencias_alumnos` solo la podían escribir el tutor del alumno
-- y el administrador; la familia solo leerla. Se le deja crear y cambiar la fila de SUS alumnos,
-- nunca borrarla ni tocar la de otros.

DROP POLICY IF EXISTS "Preferencias: alta por familiares vinculados" ON public.preferencias_alumnos;
CREATE POLICY "Preferencias: alta por familiares vinculados"
    ON public.preferencias_alumnos
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_familiar_of_student(alumno_id));

DROP POLICY IF EXISTS "Preferencias: cambios por familiares vinculados" ON public.preferencias_alumnos;
CREATE POLICY "Preferencias: cambios por familiares vinculados"
    ON public.preferencias_alumnos
    FOR UPDATE
    TO authenticated
    USING (public.is_familiar_of_student(alumno_id))
    WITH CHECK (public.is_familiar_of_student(alumno_id));
