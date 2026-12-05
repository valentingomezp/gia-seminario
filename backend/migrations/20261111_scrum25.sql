-- Aplicación manual, únicamente tras verificar que las líneas existentes proceden
-- del circuito anterior (descuento al generar/agregar) y detener todos los escritores.
-- No ejecutar versiones antiguas y nuevas del backend simultáneamente.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- TRUE clasifica las líneas anteriores sin modificar saldos ni datos históricos.
-- Si la columna ya existe, no se reclasifican las líneas pendientes nuevas.
ALTER TABLE public.detalle_ot_repuestos
  ADD COLUMN IF NOT EXISTS stock_descontado BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.detalle_ot_repuestos
  ALTER COLUMN stock_descontado SET DEFAULT FALSE;

-- No inferir una entrega a partir de una finalización histórica.
ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS fecha_entrega TIMESTAMP WITH TIME ZONE;
COMMIT;
