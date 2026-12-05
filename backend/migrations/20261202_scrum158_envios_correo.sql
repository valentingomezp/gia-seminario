-- SCRUM-158: registro de los correos enviados a clientes (presupuestos y avisos de retiro).
-- Aditiva: no modifica tablas existentes. (El backend también la crea al iniciar con sequelize.sync()).
BEGIN;
CREATE TABLE IF NOT EXISTS envios_correo (
  id SERIAL PRIMARY KEY,
  tipo VARCHAR(30) NOT NULL,
  referencia_id INTEGER NOT NULL,
  destinatario VARCHAR(255) NOT NULL,
  modo VARCHAR(10) NOT NULL,
  fecha TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS envios_correo_referencia_idx ON envios_correo (tipo, referencia_id);
COMMIT;
