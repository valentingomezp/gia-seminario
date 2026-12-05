-- SCRUM-153: usuarios que inician sesión en el sistema (rol administrador).
-- Aditiva: no modifica tablas existentes. El primer administrador se crea con
-- `npm run usuario:admin` (la contraseña nunca se guarda en texto plano).
BEGIN;
CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  usuario VARCHAR(50) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  rol VARCHAR(30) NOT NULL DEFAULT 'administrador',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  ultimo_acceso TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT unique_usuario_nombre UNIQUE (usuario)
);
COMMIT;
