-- Esquema completo del sistema del Taller El Palomo para MySQL 8 / MariaDB 10.5+.
--
-- Se puede aplicar de dos formas (las dos dan el mismo resultado):
--   1. phpMyAdmin: seleccionar la base, pestaña "Importar", elegir este archivo y "Continuar".
--   2. Consola:    npm run db:prepare -- --database <nombre_de_la_base> --apply
--
-- Es aditivo y repetible: CREATE TABLE IF NOT EXISTS no toca tablas que ya existen ni sus datos,
-- y la configuración inicial de precios se inserta solo si falta. No borra nada.
-- Las fechas se guardan en UTC (el backend usa timezone +00:00).

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `clientes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(100) NOT NULL,
  `apellido` VARCHAR(100) NOT NULL,
  `documento` VARCHAR(20) NULL,
  `telefono` VARCHAR(30) NULL,
  `email` VARCHAR(100) NULL,
  `activo` TINYINT(1) NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_cliente_documento` (`documento`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proveedores` (
  `cuit` VARCHAR(15) NOT NULL,
  `razon_social` VARCHAR(100) NOT NULL,
  `telefono` VARCHAR(30) NULL,
  `email` VARCHAR(100) NULL,
  `direccion` VARCHAR(200) NULL,
  `activo` TINYINT(1) NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`cuit`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `servicios` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(100) NOT NULL,
  `descripcion` TEXT NULL,
  `precio_base` DECIMAL(10,2) NOT NULL,
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_servicio_nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repuestos_generales` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(255) NOT NULL,
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `vehiculos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `patente` VARCHAR(15) NOT NULL,
  `marca` VARCHAR(50) NOT NULL,
  `modelo` VARCHAR(50) NOT NULL,
  `anio` INT NULL,
  `color` VARCHAR(30) NULL,
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `cliente_id` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_vehiculo_patente` (`patente`),
  CONSTRAINT `vehiculos_cliente_fk` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repuestos_insumos` (
  `codigo` VARCHAR(255) NOT NULL,
  `cuit_proveedor` VARCHAR(255) NOT NULL,
  `repuesto_general_id` INT NULL,
  `marca` VARCHAR(255) NULL,
  `descripcion` VARCHAR(255) NULL,
  `es_fraccionable` TINYINT(1) NOT NULL DEFAULT 0,
  `unidad_medida` VARCHAR(255) NOT NULL,
  `stock_actual` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `stock_minimo` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `precio_costo_unidad` DECIMAL(10,2) NOT NULL,
  `precio_venta_unidad` DECIMAL(10,2) NOT NULL,
  `fecha_actualizacion_precios` DATETIME(3) NULL,
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`codigo`, `cuit_proveedor`),
  KEY `repuestos_insumos_general_idx` (`repuesto_general_id`),
  CONSTRAINT `repuesto_insumo_proveedor_fk` FOREIGN KEY (`cuit_proveedor`) REFERENCES `proveedores` (`cuit`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `repuesto_insumo_general_fk` FOREIGN KEY (`repuesto_general_id`) REFERENCES `repuestos_generales` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `estados` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(50) NOT NULL,
  `ambito` VARCHAR(50) NOT NULL,
  `descripcion` VARCHAR(255) NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_estado_nombre_ambito` (`nombre`, `ambito`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `presupuestos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `cliente_id` INT NOT NULL,
  `vehiculo_id` INT NOT NULL,
  `estado_id` INT NOT NULL,
  `motivo` TEXT NOT NULL,
  `diagnostico` TEXT NULL,
  `fecha_hora_inicio` DATETIME(3) NOT NULL,
  `fecha_vigencia` DATETIME(3) NULL,
  `kilometraje` INT NULL,
  `nivel_combustible` VARCHAR(10) NULL,
  `estado_visual` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `presupuestos_cliente_fk` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `presupuestos_vehiculo_fk` FOREIGN KEY (`vehiculo_id`) REFERENCES `vehiculos` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `presupuestos_estado_fk` FOREIGN KEY (`estado_id`) REFERENCES `estados` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `detalle_servicios` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `presupuesto_id` INT NOT NULL,
  `servicio_id` INT NOT NULL,
  `numero_item` INT NOT NULL,
  `nombre` VARCHAR(150) NOT NULL,
  `cantidad` INT NOT NULL,
  `precio_unitario_historico` DECIMAL(12,2) NOT NULL,
  `recargo_descuento` DECIMAL(5,2) NOT NULL DEFAULT 0,
  `subtotal` DECIMAL(12,2) NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_detalle_servicio_item` (`presupuesto_id`, `numero_item`),
  CONSTRAINT `detalle_servicios_presupuesto_fk` FOREIGN KEY (`presupuesto_id`) REFERENCES `presupuestos` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `detalle_servicios_servicio_fk` FOREIGN KEY (`servicio_id`) REFERENCES `servicios` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `detalle_repuestos_insumos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `presupuesto_id` INT NOT NULL,
  `codigo_repuesto` VARCHAR(50) NOT NULL,
  `cuit_proveedor` VARCHAR(20) NOT NULL,
  `numero_item` INT NOT NULL,
  `descripcion` VARCHAR(255) NOT NULL,
  `cantidad` DECIMAL(10,2) NOT NULL,
  `precio_unitario_historico` DECIMAL(12,2) NOT NULL,
  `subtotal` DECIMAL(12,2) NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_detalle_repuesto_item` (`presupuesto_id`, `numero_item`),
  CONSTRAINT `detalle_repuestos_presupuesto_fk` FOREIGN KEY (`presupuesto_id`) REFERENCES `presupuestos` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ordenes_trabajo` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `presupuesto_id` INT NOT NULL,
  `cliente_id` INT NOT NULL,
  `vehiculo_id` INT NOT NULL,
  `estado_id` INT NOT NULL,
  `observaciones` TEXT NULL,
  `fecha_generacion` DATETIME(3) NOT NULL,
  `fecha_inicio_trabajo` DATETIME(3) NULL,
  `fecha_cierre` DATETIME(3) NULL,
  `fecha_entrega` DATETIME(3) NULL,
  `stock_devuelto` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_orden_trabajo_presupuesto` (`presupuesto_id`),
  CONSTRAINT `ordenes_trabajo_presupuesto_fk` FOREIGN KEY (`presupuesto_id`) REFERENCES `presupuestos` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ordenes_trabajo_cliente_fk` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ordenes_trabajo_vehiculo_fk` FOREIGN KEY (`vehiculo_id`) REFERENCES `vehiculos` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ordenes_trabajo_estado_fk` FOREIGN KEY (`estado_id`) REFERENCES `estados` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `detalle_ot_servicios` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orden_trabajo_id` INT NOT NULL,
  `servicio_id` INT NOT NULL,
  `numero_item` INT NOT NULL,
  `nombre` VARCHAR(150) NOT NULL,
  `cantidad` INT NOT NULL,
  `es_adicional` TINYINT(1) NOT NULL DEFAULT 0,
  `solicitud_id` CHAR(36) COLLATE utf8mb4_bin NULL,
  `precio_unitario_historico` DECIMAL(12,2) NOT NULL,
  `recargo_descuento` DECIMAL(5,2) NOT NULL DEFAULT 0,
  `subtotal` DECIMAL(12,2) NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_ot_servicio_solicitud` (`solicitud_id`),
  UNIQUE KEY `unique_detalle_ot_servicio_item` (`orden_trabajo_id`, `numero_item`),
  CONSTRAINT `detalle_ot_servicios_orden_fk` FOREIGN KEY (`orden_trabajo_id`) REFERENCES `ordenes_trabajo` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `detalle_ot_servicios_servicio_fk` FOREIGN KEY (`servicio_id`) REFERENCES `servicios` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `detalle_ot_repuestos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orden_trabajo_id` INT NOT NULL,
  `codigo_repuesto` VARCHAR(255) NOT NULL,
  `cuit_proveedor` VARCHAR(255) NOT NULL,
  `numero_item` INT NOT NULL,
  `descripcion` VARCHAR(255) NOT NULL,
  `cantidad` DECIMAL(10,2) NOT NULL,
  `stock_descontado` TINYINT(1) NOT NULL DEFAULT 0,
  `es_adicional` TINYINT(1) NOT NULL DEFAULT 0,
  `solicitud_id` CHAR(36) COLLATE utf8mb4_bin NULL,
  `precio_unitario_historico` DECIMAL(12,2) NOT NULL,
  `subtotal` DECIMAL(12,2) NOT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_ot_repuesto_solicitud` (`solicitud_id`),
  UNIQUE KEY `unique_detalle_ot_repuesto_item` (`orden_trabajo_id`, `numero_item`),
  KEY `detalle_ot_repuestos_articulo_idx` (`codigo_repuesto`, `cuit_proveedor`),
  CONSTRAINT `detalle_ot_repuestos_orden_fk` FOREIGN KEY (`orden_trabajo_id`) REFERENCES `ordenes_trabajo` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `historial_estados_ot` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orden_trabajo_id` INT NOT NULL,
  `estado_anterior_id` INT NULL,
  `estado_nuevo_id` INT NOT NULL,
  `fecha_hora` DATETIME(3) NOT NULL,
  `observacion` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `historial_estados_ot_orden_fk` FOREIGN KEY (`orden_trabajo_id`) REFERENCES `ordenes_trabajo` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `historial_estados_ot_anterior_fk` FOREIGN KEY (`estado_anterior_id`) REFERENCES `estados` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `historial_estados_ot_nuevo_fk` FOREIGN KEY (`estado_nuevo_id`) REFERENCES `estados` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SCRUM-153: usuarios que inician sesión. El primero se crea con `npm run usuario:admin`.
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `usuario` VARCHAR(50) NOT NULL,
  `nombre` VARCHAR(100) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `rol` VARCHAR(30) NOT NULL DEFAULT 'administrador',
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `ultimo_acceso` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_usuario_nombre` (`usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SCRUM-158: correos enviados a clientes (presupuestos y avisos de retiro).
CREATE TABLE IF NOT EXISTS `envios_correo` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tipo` VARCHAR(30) NOT NULL,
  `referencia_id` INT NOT NULL,
  `destinatario` VARCHAR(255) NOT NULL,
  `modo` VARCHAR(10) NOT NULL,
  `fecha` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `envios_correo_referencia_idx` (`tipo`, `referencia_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SCRUM-49: recargo general (una única fila, id = 1) e historial de precios.
CREATE TABLE IF NOT EXISTS `configuracion_precios` (
  `id` INT NOT NULL,
  `porcentaje_recargo` DECIMAL(8,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  CONSTRAINT `configuracion_precios_id_check` CHECK (`id` = 1),
  CONSTRAINT `configuracion_precios_porcentaje_check` CHECK (`porcentaje_recargo` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `configuracion_precios` (`id`, `porcentaje_recargo`) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS `historial_precios_repuestos` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(255) NOT NULL,
  `cuit_proveedor` VARCHAR(255) NOT NULL,
  `costo_anterior` DECIMAL(10,2) NOT NULL,
  `costo_nuevo` DECIMAL(10,2) NOT NULL,
  `venta_anterior` DECIMAL(10,2) NOT NULL,
  `venta_nueva` DECIMAL(10,2) NOT NULL,
  `fecha_actualizacion` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `historial_precios_repuesto_fecha_idx` (`codigo`, `cuit_proveedor`, `fecha_actualizacion` DESC, `id` DESC),
  CONSTRAINT `historial_precios_repuesto_fk` FOREIGN KEY (`codigo`, `cuit_proveedor`) REFERENCES `repuestos_insumos` (`codigo`, `cuit_proveedor`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `historial_precios_costo_check` CHECK (`costo_nuevo` > 0),
  CONSTRAINT `historial_precios_venta_check` CHECK (`venta_nueva` >= `costo_nuevo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SCRUM-50: evita registrar dos veces el mismo ingreso de stock (idempotencia por UUID).
CREATE TABLE IF NOT EXISTS `solicitudes_incremento_stock` (
  `solicitud_id` CHAR(36) COLLATE utf8mb4_bin NOT NULL,
  `codigo` VARCHAR(255) NOT NULL,
  `cuit_proveedor` VARCHAR(255) NOT NULL,
  `cantidad` DECIMAL(10,2) NOT NULL,
  `stock_resultante` DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (`solicitud_id`),
  CONSTRAINT `solicitud_stock_repuesto_fk` FOREIGN KEY (`codigo`, `cuit_proveedor`) REFERENCES `repuestos_insumos` (`codigo`, `cuit_proveedor`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `solicitud_stock_cantidad_check` CHECK (`cantidad` > 0),
  CONSTRAINT `solicitud_stock_resultante_check` CHECK (`stock_resultante` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bloqueos por solicitud (reemplaza a pg_advisory_xact_lock de PostgreSQL).
-- Cada solicitud bloquea una fila hasta el fin de su transacción; dos pedidos con el
-- mismo UUID se procesan uno después del otro. No guarda datos de negocio.
CREATE TABLE IF NOT EXISTS `bloqueos_solicitud` (
  `id` INT UNSIGNED NOT NULL,
  `usos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
