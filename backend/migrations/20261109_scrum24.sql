-- Aplicación explícita sobre una base con SCRUM-21/22 ya instalado.
-- No se incluye en el preparador de Sprint 3: ese plan no crea las tablas de OT.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.detalle_ot_servicios
  ADD COLUMN IF NOT EXISTS es_adicional BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS solicitud_id UUID;
ALTER TABLE public.detalle_ot_repuestos
  ADD COLUMN IF NOT EXISTS es_adicional BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS solicitud_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS unique_ot_servicio_solicitud
  ON public.detalle_ot_servicios (solicitud_id);
CREATE UNIQUE INDEX IF NOT EXISTS unique_ot_repuesto_solicitud
  ON public.detalle_ot_repuestos (solicitud_id);
-- Los índices de (orden_trabajo_id, numero_item) ya pertenecen a SCRUM-21.
COMMIT;
