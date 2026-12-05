-- Base común del proyecto. Ejecutar antes de SCRUM-49 y SCRUM-50.
-- CREATE IF NOT EXISTS conserva tablas y restricciones preexistentes.
BEGIN;
CREATE TABLE IF NOT EXISTS clientes (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  apellido VARCHAR(100) NOT NULL,
  documento VARCHAR(20) UNIQUE,
  telefono VARCHAR(30),
  email VARCHAR(100),
  activo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS proveedores (
  cuit VARCHAR(15) PRIMARY KEY,
  razon_social VARCHAR(100) NOT NULL,
  telefono VARCHAR(30),
  email VARCHAR(100),
  direccion VARCHAR(200),
  activo BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS servicios (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  descripcion TEXT,
  precio_base NUMERIC(10,2) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS vehiculos (
  id SERIAL PRIMARY KEY,
  patente VARCHAR(15) NOT NULL UNIQUE,
  marca VARCHAR(50) NOT NULL,
  modelo VARCHAR(50) NOT NULL,
  anio INTEGER,
  color VARCHAR(30),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS repuestos_insumos (
  codigo VARCHAR(255) NOT NULL,
  cuit_proveedor VARCHAR(255) NOT NULL REFERENCES proveedores(cuit) ON UPDATE CASCADE ON DELETE CASCADE,
  descripcion VARCHAR(255),
  es_fraccionable BOOLEAN NOT NULL DEFAULT FALSE,
  unidad_medida VARCHAR(255) NOT NULL,
  stock_actual NUMERIC(10,2) NOT NULL DEFAULT 0,
  stock_minimo NUMERIC(10,2) NOT NULL DEFAULT 0,
  precio_costo_unidad NUMERIC(10,2) NOT NULL,
  precio_venta_unidad NUMERIC(10,2) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (codigo, cuit_proveedor)
);
-- Compatibilidad aditiva con las bajas lógicas que antes agregaba el arranque.
-- Si la columna ya existe, no cambia ningún valor ni su definición.
ALTER TABLE vehiculos ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE repuestos_insumos ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
COMMIT;
