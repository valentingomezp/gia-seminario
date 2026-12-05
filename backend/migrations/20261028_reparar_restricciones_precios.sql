BEGIN;

SELECT pg_advisory_xact_lock(20261028, 1);

DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.configuracion_precios'::regclass
          AND conname = 'configuracion_precios_id_check'
    ) THEN
        ALTER TABLE public.configuracion_precios
        ADD CONSTRAINT configuracion_precios_id_check
        CHECK (id = 1);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.configuracion_precios'::regclass
          AND conname = 'configuracion_precios_porcentaje_check'
    ) THEN
        ALTER TABLE public.configuracion_precios
        ADD CONSTRAINT configuracion_precios_porcentaje_check
        CHECK (porcentaje_recargo >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.historial_precios_repuestos'::regclass
          AND conname = 'historial_precios_costo_check'
    ) THEN
        ALTER TABLE public.historial_precios_repuestos
        ADD CONSTRAINT historial_precios_costo_check
        CHECK (costo_nuevo > 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.historial_precios_repuestos'::regclass
          AND conname = 'historial_precios_venta_check'
    ) THEN
        ALTER TABLE public.historial_precios_repuestos
        ADD CONSTRAINT historial_precios_venta_check
        CHECK (venta_nueva >= costo_nuevo);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.historial_precios_repuestos'::regclass
          AND conname = 'historial_precios_repuesto_fk'
    ) THEN
        ALTER TABLE public.historial_precios_repuestos
        ADD CONSTRAINT historial_precios_repuesto_fk
        FOREIGN KEY (codigo, cuit_proveedor)
        REFERENCES public.repuestos_insumos (codigo, cuit_proveedor)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT;
    END IF;

END
$$;

COMMIT;