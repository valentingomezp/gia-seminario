# Base de datos MySQL (local y Hostinger)

Desde diciembre de 2026 el sistema usa **MySQL 8 / MariaDB 10.5+** en lugar de PostgreSQL, para poder
alojarlo en el plan Business Web Hosting de Hostinger (que ofrece MySQL con phpMyAdmin).

Todo el esquema está en un solo archivo: [`backend/migrations/001_esquema_mysql.sql`](../backend/migrations/001_esquema_mysql.sql).
Es **aditivo y repetible**: crea solo las tablas que falten y nunca borra ni modifica datos.

El servidor **no crea tablas al arrancar**: primero verifica que el esquema esté completo y, si falta algo,
no inicia y muestra qué falta.

## 1. Crear la base

**En Hostinger:** hPanel → *Bases de datos* → *Administración* → crear base y usuario.
Hostinger les agrega un prefijo (por ejemplo `u123456789_taller` y `u123456789_admin`). Anotar los dos y la contraseña.

**En la PC (desarrollo):** con MySQL Workbench o la consola:

```sql
CREATE DATABASE taller_palomo_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'taller'@'localhost' IDENTIFIED BY 'una-contraseña';
GRANT ALL PRIVILEGES ON taller_palomo_dev.* TO 'taller'@'localhost';
```

## 2. Crear las tablas

Cualquiera de las dos formas:

- **phpMyAdmin:** seleccionar la base → pestaña **Importar** → elegir `backend/migrations/001_esquema_mysql.sql` → **Continuar**.
- **Consola** (desde `backend/`, con el `.env` ya configurado):

  ```bash
  npm run db:prepare -- --database taller_palomo_dev --apply
  npm run db:check -- --database taller_palomo_dev     # solo lectura: confirma que está todo
  ```

## 3. Configurar `backend/.env`

Copiar [`backend/.env.example`](../backend/.env.example) como `backend/.env` y completar `DB_HOST`, `DB_NAME`,
`DB_USER`, `DB_PASSWORD` y `SESION_SECRETO` (32 caracteres o más al azar). En Hostinger, `DB_HOST` es `localhost`
cuando el backend corre en el mismo hosting.

## 4. Primer usuario y datos de prueba

```bash
npm run usuario:admin -- --usuario admin --nombre "Dueño del taller"
npm run db:demo          # opcional: carga datos de demostración (solo en una base vacía)
```

## Diferencias con la versión PostgreSQL

| Tema | Antes (PostgreSQL) | Ahora (MySQL) |
|---|---|---|
| Búsquedas y unicidad de textos | Distinguían mayúsculas | No distinguen mayúsculas ni acentos (`utf8mb4_unicode_ci`): "FILTRO" y "filtro" se consideran el mismo nombre |
| Bloqueo por solicitud (ingresos de stock y adicionales de OT) | `pg_advisory_xact_lock` | Fila bloqueada en `bloqueos_solicitud` hasta el fin de la transacción |
| Preparación del esquema | Una transacción: ante un error se revertía todo | MySQL confirma cada `CREATE TABLE`; como el archivo es repetible, se corrige el problema y se vuelve a ejecutar |
| Fechas | `TIMESTAMPTZ` | `DATETIME(3)` en UTC |
| Tests de integración contra PostgreSQL | `tests/integration/*.postgres.integration.js` | Se quitaron |

Los datos de una base PostgreSQL existente **no se migran automáticamente**.
