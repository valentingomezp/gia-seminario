-- SCRUM-50: deduplicación técnica, sin tablas de movimientos ni historial ficticio.
-- Aplicación manual. El arranque y los tests no ejecutan esta migración.
BEGIN;
SELECT pg_advisory_xact_lock(20261026, 50);
CREATE TABLE IF NOT EXISTS solicitudes_incremento_stock (
  solicitud_id UUID PRIMARY KEY,
  codigo VARCHAR(255) NOT NULL,
  cuit_proveedor VARCHAR(255) NOT NULL,
  cantidad NUMERIC(10,2) NOT NULL CHECK (cantidad > 0),
  stock_resultante NUMERIC(10,2) NOT NULL CHECK (stock_resultante >= 0),
  CONSTRAINT solicitud_stock_repuesto_fk FOREIGN KEY (codigo, cuit_proveedor)
    REFERENCES repuestos_insumos (codigo, cuit_proveedor) ON UPDATE RESTRICT ON DELETE RESTRICT
);
COMMIT;
