> **Documento histórico (PostgreSQL).** Desde diciembre de 2026 el sistema usa MySQL: ver [BASE-DE-DATOS-MYSQL.md](BASE-DE-DATOS-MYSQL.md).

# Preparación de entorno e integración — Sprint 3

Fecha: 27/10/2026. No se crearon bases ni se ejecutaron cambios de esquema/datos durante esta preparación. Las conexiones reales se limitaron a comprobaciones de solo lectura de taller_palomo_test. La creación de taller_palomo_dev y cualquier preparación de taller_mecanico_db quedan pendientes de autorización.

## Problema encontrado

El backend consultaba fecha_actualizacion_precios, configuracion_precios e historial_precios_repuestos ANTES de sequelize.sync(). Una base nueva o una habitual sin repuestos_insumos fallaba antes de poder completar las tablas. Después del sync agregaba columnas activo desde el mismo arranque, mezclando inicialización, migración y ejecución del servidor. La comprobación tampoco cubría la estructura de idempotencia obligatoria de SCRUM-50.

Además, la configuración utilizaba taller_mecanico como nombre por defecto, diferente de la base habitual informada (taller_mecanico_db), y un password por defecto. El script histórico de testing cargaba .env.test con override y sincronizaba tablas implícitamente. .gitignore cubría algunos archivos de entorno, pero no todas las variantes privadas.

La solución separa dos responsabilidades: el responsable prepara explícitamente la base existente, y el servidor comprueba que el esquema completo sea compatible antes de escuchar. Arrancar la aplicación nunca crea tablas, aplica migraciones, agrega columnas ni sincroniza modelos.

## Esquema y orden de preparación

| Paso | Archivo | Aporte |
| --- | --- | --- |
| 1 | backend/migrations/0001_esquema_base.sql | clientes, proveedores, servicios, vehiculos y repuestos_insumos, con PK, unicidades, FK, timestamps y bajas lógicas |
| 2 | backend/migrations/20261026_scrum49.sql | fecha específica de precios, configuración inicial de recargo e historial con FK compuesta y su índice |
| 3 | backend/migrations/20261026_scrum50.sql | solicitudes_incremento_stock, UUID único y FK compuesta para deduplicar incrementos |
| — | SCRUM-51 | No requiere otra tabla: consulta cantidades y estados existentes |

El manifiesto fija este orden; no se depende de ordenar nombres cronológicamente. Las dos migraciones ya entregadas para SCRUM-49/50 se conservaron sin cambios.

La base agrega activo de manera aditiva únicamente a vehiculos y repuestos_insumos si falta, sustituyendo las operaciones que antes ejecutaba el arranque. Si existe la columna, conserva valores, defaults y definición. Si no existe, los registros existentes reciben TRUE: el responsable debe revisar esa interpretación antes de autorizar el cambio. No se inventan fechas de precios ni movimientos históricos.

El stock y los importes conservan NUMERIC(10,2), el recargo NUMERIC(8,2) y el artículo su PK codigo + cuit_proveedor. Se mantienen claves de vehículos a clientes y repuestos a proveedores. Las nuevas tablas base reproducen las acciones CASCADE que actualmente resultan de registrar las asociaciones Sequelize. Hay declaraciones distintas entre hasMany (CASCADE) y belongsTo (RESTRICT) en el código existente; no se modificaron esos modelos ni se reemplazaron FK existentes. La comprobación acepta las acciones existentes de esas FK base si son válidas, mientras exige RESTRICT para las FK compuestas del historial y de idempotencia según sus migraciones. Las bajas de la API siguen siendo lógicas. Cualquier cambio futuro de acciones referenciales requiere una decisión y migración separadas.

## Comandos disponibles y garantías

Desde backend:

~~~powershell
npm run db:plan -- --database taller_palomo_dev
npm run db:prepare -- --database taller_palomo_dev --apply
npm run db:check -- --database taller_palomo_dev
~~~

- db:plan no abre conexión, no carga credenciales y no aplica SQL; muestra archivos y SHA-256. Rechaza --apply si se intenta combinar con su modo --plan.
- db:prepare sin --apply también muestra únicamente el plan. Con --apply exige --database, coincidencia con DB_NAME y current_database() dentro de la transacción antes del DDL. No crea la base PostgreSQL; esta debe existir.
- La preparación usa una única transacción para los tres archivos, bloqueo asesor, lock_timeout de 5 segundos y statement_timeout de 60 segundos. Quita únicamente el envoltorio transaccional externo de cada archivo y no confirma pasos parciales.
- Antes de COMMIT comprueba el esquema final. Si falla SQL o hay una incompatibilidad, revierte toda la preparación. Las tablas preexistentes no se reemplazan y no se cambian tipos ni restricciones automáticamente.
- Los scripts son repetibles sobre el esquema esperado: CREATE/ADD COLUMN IF NOT EXISTS y la inserción inicial del recargo con ON CONFLICT DO NOTHING conservan los datos. No hay un registro adicional de migraciones: la compatibilidad se determina por el esquema efectivo y el plan entrega hashes para auditoría externa.
- db:check trabaja dentro de SET TRANSACTION READ ONLY. Consulta metadatos y la configuración id=1, sin reparar ni modificar nada.
- El arranque hace esa misma comprobación: tablas, columnas, tipos/capacidades/precisiones, NOT NULL requeridos, secuencias/identidades, PK, unicidades, FK validadas, CHECK, defaults y el índice de historial. La ausencia de SCRUM-50 también impide iniciar la API. Informa los faltantes y termina con código 1; no simula un arranque correcto.
- Se valida además que el puerto haya empezado a escuchar antes de anunciar que la API está disponible.

El script antiguo scripts/inicializarTestDb.js ahora solo muestra el plan y explica el reemplazo. Ya no sincroniza ni modifica testing por el simple hecho de invocarlo.

## Instalación desde cero

Se verificó esta preparación con Node.js 24.14.0 y npm 11.9.0. Instalar una versión compatible con los engines de las dependencias bloqueadas, PostgreSQL y sus herramientas psql, createdb y pg_dump. Tener disponible un rol PostgreSQL autorizado para crear la base y preparar su esquema. No se crean roles ni se configuran contraseñas desde el proyecto.

Después de clonar o descomprimir el repositorio, desde su raíz:

~~~powershell
npm ci --prefix backend
npm ci --prefix frontend
~~~

Los lockfiles de backend y frontend están versionados. Para reproducir dependencias usar npm ci, sin regenerar los lockfiles como parte del montaje del entorno.

Los pasos siguientes son instrucciones para el responsable: **no fueron ejecutados durante esta tarea y requieren autorización antes de crear o modificar una base real.**

### Crear taller_palomo_dev

Con PostgreSQL iniciado, revisar servidor/puerto/rol. El ejemplo utiliza el rol local postgres; reemplazarlo por el rol existente elegido si corresponde:

~~~powershell
createdb -h localhost -p 5432 -U postgres -O postgres -E UTF8 -T template0 taller_palomo_dev
~~~

No se usa IF NOT EXISTS ni se reutiliza automáticamente una base del mismo nombre. Si ya existe, verificar identidad, propósito y contenido antes de continuar. El comando solicita la contraseña por el mecanismo habitual; no poner secretos en la línea de comandos. El usuario de aplicación debe ser dueño o tener permisos suficientes sobre esquema, tablas y secuencias.

### Configurar un perfil de desarrollo sin sobrescribir .env

Abrir una terminal PowerShell nueva para evitar variables DB_* heredadas de otra base. Desde la raíz:

~~~powershell
Set-Location backend
if (Test-Path -LiteralPath .env.dev) { throw 'Conservar y revisar el perfil .env.dev existente; no sobrescribirlo.' }
Copy-Item -LiteralPath .env.example -Destination .env.dev
~~~

Editar manualmente .env.dev con host, puerto, DB_USER y DB_PASSWORD locales. La plantilla no contiene credenciales reales y deja el password vacío; completar según la autenticación configurada en PostgreSQL. Conservar DB_NAME=taller_palomo_dev, DB_DIALECT=postgres y PORT=3000 para el cliente HTTP actual del frontend.

Seleccionar explícitamente el perfil y el destino:

~~~powershell
$env:DB_ENV_FILE='.env.dev'
$env:DB_NAME='taller_palomo_dev'
$env:NODE_ENV='development'
npm run db:plan -- --database taller_palomo_dev
~~~

DB_ENV_FILE se resuelve respecto de backend, independientemente del directorio desde el que se inicie Node. Si se indica un archivo que no existe o no se puede leer, se cancela la conexión. Sin DB_ENV_FILE se intenta backend/.env, pero las variables del proceso pueden configurar el proyecto sin archivo. Las variables ya exportadas tienen prioridad sobre el archivo. No hay base por defecto ni contraseña fija; DB_NAME y DB_USER son obligatorios. Todas las conexiones usan search_path=public.

### Preparar el esquema y comprobarlo

Tras revisar el plan y autorizar el destino:

~~~powershell
npm run db:prepare -- --database taller_palomo_dev --apply
npm run db:check -- --database taller_palomo_dev
~~~

Esperar código 0 en ambos. La configuración de recargo comienza en cero; las demás tablas quedan vacías. Si aparece cualquier incompatibilidad no forzar una sincronización ni modificar datos para ocultarla: revisar el diagnóstico y preparar una corrección específica con autorización.

### Iniciar ambos servicios

En la misma terminal configurada del backend:

~~~powershell
npm run dev
~~~

En otra terminal desde la raíz del repositorio:

~~~powershell
npm run dev --prefix frontend
~~~

Abrir la URL que imprime Vite. Verificar primero http://localhost:3000/api y recorrer Clientes, Proveedores, Vehículos, Servicios y Repuestos/Insumos. Si se cambia el puerto del backend, también se debe configurar de forma coherente el cliente HTTP existente del frontend; este montaje conserva 3000 y no modifica dicho cliente.

## Actualización segura de taller_mecanico_db

**Pendiente de autorización: no se conectó ni se aplicó SQL sobre taller_mecanico_db.** Se toma como situación informada por el usuario que tiene cuatro tablas base y carece de repuestos_insumos; no se afirma haber auditado su contenido real.

1. Detener escrituras de aplicación y programar una ventana de mantenimiento. No ejecutar en paralelo otros cambios de esquema. Mantener las credenciales y el respaldo fuera de Git.
2. Obtener un respaldo completo, incluidos esquema, datos, índices, FK y secuencias. Ejemplo para adaptar una ruta segura fuera del repositorio:

~~~powershell
pg_dump -h localhost -p 5432 -U postgres -d taller_mecanico_db -Fc -f 'D:\Respaldos\taller_mecanico_db_sprint3.dump'
~~~

3. Verificar que el respaldo puede restaurarse en otra base aislada autorizada, sin opciones de limpieza destructiva. Probar allí la preparación completa y las funciones de aplicación antes de tocar la habitual. Conservar también una referencia de las restricciones y de los saldos/flags existentes para comparar.
4. Seleccionar un perfil local revisado, por ejemplo DB_ENV_FILE=.env.habitual, con DB_NAME=taller_mecanico_db y las credenciales correctas. El archivo lo prepara el responsable, sin sobrescribir .env ni reutilizar accidentalmente .env.test. Exportar DB_NAME de forma explícita en una terminal nueva.
5. Ejecutar primero la comprobación de solo lectura y el plan. db:check debe informar faltantes y salir con código 1 mientras falten tablas:

~~~powershell
$env:DB_ENV_FILE='.env.habitual'
$env:DB_NAME='taller_mecanico_db'
npm run db:check -- --database taller_mecanico_db
npm run db:plan -- --database taller_mecanico_db
~~~

6. Revisar especialmente claves/índices únicos, FK de vehículos/proveedores, nombres de columnas, timestamps y estado de las bajas lógicas. El preparador agrega solo las dos columnas activo conocidas si faltan. No corrige columnas de tipos distintos, claves faltantes en tablas ya existentes, nulabilidad incompatible o defaults no esperados: la verificación final cancela la transacción y exige una migración específica revisada.
7. Únicamente después de autorizar, ejecutar:

~~~powershell
npm run db:prepare -- --database taller_mecanico_db --apply
npm run db:check -- --database taller_mecanico_db
~~~

8. Comparar datos y restricciones con el respaldo/auditoría, comprobar que las bajas existentes sigan inactivas y que los precios y stocks anteriores no hayan cambiado. Confirmar que no se inventó historial ni se borraron UUID de idempotencia existentes. Luego iniciar el backend y hacer pruebas manuales autorizadas.

Una repetición conserva la configuración actual del recargo y las filas de historial/idempotencia. No se elimina ni recrea ninguna tabla. La transacción no reemplaza el respaldo: problemas posteriores al despliegue requieren una estrategia de recuperación acordada, sin scripts automáticos destructivos.

## Pruebas ejecutadas y límites

| Verificación | Resultado |
| --- | --- |
| npm run test:entorno | 32 aprobadas, sin conexión ni escritura reales |
| npm run test:repuestos | 116 aprobadas, con modelos/conexión simulados |
| npm run test:run en frontend | 83 aprobadas, cliente HTTP simulado |
| db:plan para taller_palomo_dev | Aprobado; no abrió conexión |
| db:check sobre taller_palomo_test | Aprobado en transacción de solo lectura: 8 tablas y contrato de esquema compatible |
| npm run test:entorno:postgres:readonly | 1 integración real aprobada, sin fixtures; PostgreSQL confirmó transaction_read_only=on |
| Sintaxis Node y git diff --check | Aprobados |
| Reglas de exclusión de entornos | .env y variantes privadas ignorados; .env.example permitido; no se detectaron archivos de credenciales versionados |

Las pruebas nuevas cubren plan sin conexión, destino explícito, rechazo de bases de sistema/destino distinto, orden base → 49 → 50, única transacción, cancelación por SQL/verificación, contrato de todos los campos de los modelos, PK/FK compuestas, CHECK, índices, precisión, defaults, semilla de configuración, y arranque bloqueado ante faltantes o puerto ocupado. La auditoría real de solo lectura permitió corregir el tratamiento de arrays de nombres del catálogo PostgreSQL: las consultas convierten attname a text[] para que pg los entregue como arrays.

Para repetir la auditoría real segura desde backend está disponible npm run test:entorno:postgres:readonly. Exige taller_palomo_test, no crea fixtures y verifica con current_setting que PostgreSQL tenga transaction_read_only=on. Además bloquea en el cliente cualquier sentencia que no pertenezca a su lista de lectura/control transaccional.

No ejecutar npm test, test:watch ni test:coverage generales del backend sobre una base que deba conservar datos: siguen incluyendo las pruebas destructivas históricas de Servicios. Usar únicamente las selecciones seguras indicadas.

No se repitieron las 60 integraciones reales anteriores porque crean y limpian fixtures, lo cual incumpliría la restricción actual de no modificar datos en taller_palomo_test. Sus aprobaciones anteriores continúan documentadas en las historias, pero no se presentan como ejecutadas en esta tarea. Tampoco se ejecutó la suite destructiva de Servicios. No se modificó lógica funcional de SCRUM-49/50/51 ni de otros módulos.

**Pendiente de autorización/prueba real:** crear taller_palomo_dev, ejecutar por primera vez y repetir la preparación sobre una base nueva autorizada, probar una actualización sobre un clon autorizado de taller_mecanico_db, preparar eventualmente la base habitual y hacer el recorrido manual integral. La verificación con mocks y la lectura de testing no acreditan haber ejecutado DDL de instalación en PostgreSQL. No se declara esa prueba como aprobada.

## Corrección del CLI de preparación (27/10/2026)

El error `plan.map is not a function` ocurría porque el CLI enviaba todas sus opciones al ejecutor: `plan: false` (indicador de `--plan`) reemplazaba el arreglo predeterminado de migraciones. El fallo sucedía antes de abrir la transacción o enviar SQL, por lo que ese intento no creaba las tablas.

El CLI ahora entrega únicamente `database` y `apply` al preparador. Tanto la vista del plan como el ejecutor obtienen el arreglo desde `leerPlan()`. Además, el preparador rechaza explícitamente un plan que no sea un arreglo antes de iniciar la transacción. Se conservan las comprobaciones de destino, el orden de migraciones, la transacción única y la reversión ante errores.

La regresión reproduce la llamada completa del CLI con una conexión simulada y compara su orden y hashes con `--plan`; otros cuatro casos rechazan planes incompatibles sin transacción ni SQL. Durante esta corrección aprobaron **37 pruebas de entorno** y **116 pruebas aisladas de Repuestos**, además del plan sin conexión y las comprobaciones de sintaxis. No se ejecutaron integraciones reales, migraciones ni comprobaciones contra PostgreSQL en esta corrección; los resultados reales de la sección anterior corresponden a la preparación previa.

Para reintentar desde `backend`, con el perfil de desarrollo ya configurado, seleccionar explícitamente el destino y ejecutar:

~~~powershell
$env:DB_ENV_FILE='.env.dev'
$env:DB_NAME='taller_palomo_dev'
npm run db:plan -- --database taller_palomo_dev
npm run db:prepare -- --database taller_palomo_dev --apply
npm run db:check -- --database taller_palomo_dev
~~~

El segundo comando aplica cambios de esquema y queda a cargo del responsable. No requiere borrar tablas ni reiniciar la base. Esta corrección no modifica los archivos de entorno ni la lógica de SCRUM-49, SCRUM-50 o SCRUM-51.

## Protección de secretos

.gitignore ahora cubre .env y .env.* en todos los niveles, con excepción explícita de .env.example. Se agregó backend/.env.example sin password real. No se modificaron archivos .env existentes ni se imprimieron sus contraseñas. git check-ignore confirmó las variantes privadas y la excepción pública; git ls-files no encontró archivos privados de entorno indexados. Esta comprobación corresponde al estado actual del índice, no a una auditoría de todo el historial remoto.

## Archivos de esta preparación

Creados: backend/migrations/0001_esquema_base.sql; backend/src/config/databaseOptions.js; backend/src/database/schemaContract.js; backend/src/database/verificarEsquema.js; backend/src/database/prepararEsquema.js; backend/src/server.js; backend/scripts/prepararBase.js; backend/.env.example; backend/tests/database/entorno.test.js; backend/jest.entorno.integration.config.js; backend/tests/integration/entornoSoloLectura.postgres.integration.js; docs/PREPARACION-ENTORNO-SPRINT3.md.

Modificados: backend/src/config/database.js; backend/src/index.js; backend/scripts/inicializarTestDb.js; backend/package.json; .gitignore; README.md; docs/SCRUM-50.md (referencia al arranque integral vigente). No se editaron modelos, asociaciones, controladores de negocio, frontend ni migraciones de SCRUM-49/50. No hubo commits, pushes, fusiones, creación de bases ni cambios de esquema/datos reales.
