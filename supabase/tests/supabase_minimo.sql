-- Piezas mínimas de Supabase para cargar las migraciones en un PostgreSQL normal (solo pruebas).
-- En Supabase real (o con `supabase start`) ya existen y este archivo no hace falta.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT,
    raw_user_meta_data JSONB,
    -- Columnas que rellena la cuenta del alumno (20261130200000_cuenta_alumno_al_dar_de_alta.sql)
    instance_id UUID,
    aud VARCHAR(255),
    role VARCHAR(255),
    encrypted_password VARCHAR(255),
    email_confirmed_at TIMESTAMPTZ,
    raw_app_meta_data JSONB,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    confirmation_token VARCHAR(255),
    recovery_token VARCHAR(255),
    email_change VARCHAR(255),
    email_change_token_new VARCHAR(255),
    email_change_token_current VARCHAR(255),
    phone_change TEXT,
    phone_change_token VARCHAR(255),
    reauthentication_token VARCHAR(255)
);
CREATE TABLE IF NOT EXISTS auth.identities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    identity_data JSONB NOT NULL,
    provider TEXT NOT NULL,
    last_sign_in_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    UNIQUE (provider_id, provider)
);
-- Sesiones abiertas: se borran al poner una contraseña temporal
CREATE TABLE IF NOT EXISTS auth.sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID
$$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
END $$;
