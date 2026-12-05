-- SCRUM-49: migración aditiva. No crea historial retroactivo ni cambia precios.
BEGIN;
SELECT pg_advisory_xact_lock(20261026, 49);
ALTER TABLE repuestos_insumos ADD COLUMN IF NOT EXISTS fecha_actualizacion_precios TIMESTAMPTZ NULL;
CREATE TABLE IF NOT EXISTS configuracion_precios (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  porcentaje_recargo NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (porcentaje_recargo >= 0)
);
INSERT INTO configuracion_precios (id, porcentaje_recargo) VALUES (1, 0) ON CONFLICT (id) DO NOTHING;
CREATE TABLE IF NOT EXISTS historial_precios_repuestos (
  id BIGSERIAL PRIMARY KEY,
  codigo VARCHAR(255) NOT NULL,
  cuit_proveedor VARCHAR(255) NOT NULL,
  costo_anterior NUMERIC(10,2) NOT NULL,
  costo_nuevo NUMERIC(10,2) NOT NULL CHECK (costo_nuevo > 0),
  venta_anterior NUMERIC(10,2) NOT NULL,
  venta_nueva NUMERIC(10,2) NOT NULL CHECK (venta_nueva >= costo_nuevo),
  fecha_actualizacion TIMESTAMPTZ NOT NULL,
  CONSTRAINT historial_precios_repuesto_fk FOREIGN KEY (codigo, cuit_proveedor)
    REFERENCES repuestos_insumos (codigo, cuit_proveedor) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS historial_precios_repuesto_fecha_idx
  ON historial_precios_repuestos (codigo, cuit_proveedor, fecha_actualizacion DESC, id DESC);
COMMIT;
