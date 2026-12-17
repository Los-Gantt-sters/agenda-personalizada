-- ==============================================================================
-- Límites de tamaño (5 MB) y tipos MIME permitidos (JPG, PNG, WebP) en el
-- bucket privado `pictogramas-propios` (SCRUM-282 · T-STO.1 · CA-5).
-- Idempotente y compatible con PostgreSQL estándar de pruebas (sin storage).
-- ==============================================================================
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'storage'
         AND table_name = 'buckets'
         AND column_name = 'file_size_limit'
     )
  THEN
    UPDATE storage.buckets
    SET file_size_limit = 5242880,
        allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
    WHERE id = 'pictogramas-propios';
  END IF;
END $$;
