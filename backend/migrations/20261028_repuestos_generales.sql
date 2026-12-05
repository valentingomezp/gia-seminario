-- Etapa 1: relación opcional sin reasignar artículos existentes.
BEGIN;
CREATE TABLE IF NOT EXISTS repuestos_generales (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(255) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE repuestos_insumos ADD COLUMN IF NOT EXISTS repuesto_general_id INTEGER;
ALTER TABLE repuestos_insumos ADD COLUMN IF NOT EXISTS marca VARCHAR(255);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.repuestos_insumos'::regclass
      AND conname = 'repuesto_insumo_general_fk'
  ) THEN
    ALTER TABLE repuestos_insumos ADD CONSTRAINT repuesto_insumo_general_fk
      FOREIGN KEY (repuesto_general_id) REFERENCES repuestos_generales (id)
      ON UPDATE RESTRICT ON DELETE RESTRICT;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS repuestos_insumos_general_idx ON repuestos_insumos (repuesto_general_id);
COMMIT;
