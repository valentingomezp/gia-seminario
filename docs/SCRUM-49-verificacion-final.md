# SCRUM-49 — Verificación final

Fecha: 26/10/2026. Alcance: Repuestos/Insumos, sin funcionalidades nuevas.

## Dictamen

**SCRUM-49 todavía NO está lista para integración.** Los tests aislados y de frontend pasan, pero la base taller_palomo_test tiene un requisito previo incompleto: falta public.repuestos_insumos.activo. La API real devuelve HTTP 500 al registrar un repuesto porque Sequelize incluye ese campo en SELECT. Por ello siguen pendientes las verificaciones reales de actualización de costo/venta, historial, fecha, edición general y rollback. No se marcan como aprobadas.

La migración 20261026_scrum49.sql fue aplicada por el usuario. Se comprobó mediante consultas de lectura que existen la fecha específica, las dos tablas nuevas y sus restricciones, incluida la FK compuesta del historial. La falta de activo corresponde al esquema previo de baja lógica; aplicar la migración de precios no agrega esa columna. El arranque existente contiene un ALTER aditivo para activo, pero estos tests evitan arrancar el servidor, ejecutar sync o aplicar cambios de esquema.

## Resultados de esta verificación

| Verificación | Resultado |
| --- | --- |
| Backend aislado de Repuestos, rutas y servicio | **64 aprobadas**, 0 fallidas, 3 archivos |
| Frontend completo | **56 aprobadas**, 0 fallidas, 4 archivos |
| PostgreSQL real: configuración/recargo | **2 aprobadas** |
| PostgreSQL real: Repuestos | **26 bloqueadas por precondición de esquema**, no aprobadas |
| Build frontend | Aprobado |
| Lint focalizado de componentes, servicios y tests de SCRUM-49 | Aprobado |
| Lint general del frontend | Falló: 2 errores preexistentes de react-hooks/set-state-in-effect |
| Sintaxis de los nuevos archivos backend y git diff --check | Aprobados |

La ejecución completa de integración termina con código 1: Jest informa 26 failed, 2 passed, 28 total. Los 26 fallos son del beforeAll que comprueba el esquema, antes de crear fixtures; sus cuerpos funcionales no llegaron a ejecutarse. Esta distinción evita presentar pruebas pendientes como éxitos. El resumen por caso está en SCRUM-49-verificacion-resultados.json.

Los dos errores de lint general siguen en frontend/src/components/VehiculoEditForm.jsx:20 y frontend/src/pages/RepuestoInsumo.jsx:106. Son los mismos que ya existían en la entrega anterior; no se modificaron sus efectos para esta verificación.

### Integración de recargo aprobada: alcance exacto

Se ejecutaron PUT/GET reales de configuración y POST real de sugerencia usando Express, el router, los modelos y PostgreSQL. Se verificó la escritura y relectura SQL de 0 %, 12.5 % y 37.25 %, la utilización del porcentaje leído, el redondeo 10.05 + 10 % = 11.06, y el rechazo de porcentajes inválidos o sin confirmación.

Como la configuración es un singleton compartido, sus consultas se dirigieron mediante hooks de prueba a una transacción PostgreSQL real, con bloqueo de la fila 1. No se sustituyeron consultas, resultados ni modelos por mocks. Una conexión externa conservó la visión del valor original. Al finalizar se hizo ROLLBACK y se comprobó que la configuración original seguía intacta. Las huellas de precios e historial antes y después coincidieron: configurar o sugerir no modificó importes vigentes ni historial.

**Límite:** esto verifica escritura/relectura transaccional real; no acredita un cambio de recargo confirmado con COMMIT y posterior reinicio de la aplicación. Ese escenario queda pendiente para un entorno donde se pueda modificar temporalmente la configuración global con exclusividad. No se declara aprobado.

### Integración de Repuestos implementada y pendiente

La suite incluye, pero no pudo completar por el requisito activo:

- Alta sin historial retroactivo ni fecha inventada.
- Costo y venta independientes, persistencia del par anterior/nuevo y fecha generada por el servidor.
- Igualdad venta/costo y rechazo de venta inferior al costo.
- Importes cero, negativos, texto, null, booleanos, más de dos decimales, desbordes y valores no finitos.
- Falta de confirmación y actualización sin cambios, conservando historial, fecha y updated_at.
- PUT general de descripción, unidad y stock sin alterar precios/historial; rechazo de precios por esa vía, sin cambios parciales.
- Baja lógica, consulta posterior del historial y rechazo de modificaciones del registro inactivo.
- Precondición obsoleta (409), dos actualizaciones concurrentes con bloqueo real y separación de igual código con diferentes proveedores.
- Rollback real tras INSERT del historial y tras UPDATE de precio/fecha. Los hooks provocan SELECT 1 / 0 dentro de la transacción: un error SQL local, sin DDL. Se compara todo el registro e historial contra el estado anterior y se comprueba una actualización posterior válida.

No se reemplazaron estos casos por mocks para obtener un resultado favorable.

## Edición general y endpoint del frontend

La revisión de código y las pruebas aisladas confirman que el formulario general no envía precio_costo_unidad ni precio_venta_unidad. El backend excluye esos campos del conjunto editable y rechaza un PUT que los contenga. El servicio de edición general no inserta historial ni escribe fecha_actualizacion_precios. La verificación de este comportamiento contra PostgreSQL sigue pendiente por el esquema indicado.

Se agregaron cinco pruebas del transporte HTTP real del servicio frontend, con el cliente de red reemplazado únicamente en esas pruebas: actualizarPreciosRepuesto utiliza PATCH /repuestos/:codigo/:cuit_proveedor/precios, conserva confirmado y precios_anteriores y codifica ambas claves. La edición general utiliza PUT del recurso. Historial, configuración y sugerencia usan sus rutas específicas. Las pruebas existentes de interfaz también comprueban revisar, confirmar, cancelar y actualizar la fila del catálogo.

## Seguridad y limpieza de datos

- Se verificó además que una DB_NAME distinta se rechaza antes de cargar siquiera la conexión, sin abrir sockets.
- Todas las conexiones reales se limitaron a taller_palomo_test. La suite exige NODE_ENV=test, DB_NAME exacto, SCRUM49_PG_INTEGRATION=1, dialecto postgres y current_database() correcto antes de escribir.
- No se importó backend/src/index.js ni se inició el servidor. No se ejecutaron migraciones, sync, operaciones destructivas de esquema ni pruebas de Servicios del backend. Los tests de Servicios incluidos en el frontend son aislados y no acceden a PostgreSQL.
- Los proveedores usan razón social SCRUM49_IT_<UUID> y CUIT exclusivo. Los repuestos tienen un código con esa misma marca y se registran por la API. Nunca se reutiliza un proveedor existente.
- La limpieza elimina únicamente historial y repuesto por codigo + cuit_proveedor generados en esta ejecución, verificando antes que el proveedor corresponda a la marca propia. Luego elimina ese proveedor por CUIT y razón social exactos. No hay borrados generales ni coincidencias amplias para eliminar datos.
- En el primer intento se creó un proveedor de prueba, pero el alta de repuestos falló por activo. Se limpió solamente ese proveedor. Una consulta posterior confirmó **0 proveedores, 0 repuestos y 0 historiales propios restantes** para SCRUM49_IT_224a6cbe-8efe-4d03-a6aa-c13ad4c6ad52.
- Después se agregó la comprobación completa del modelo antes de crear fixtures. La última ejecución bloqueó los 26 casos sin insertar proveedores/repuestos; ejecutó los dos casos independientes de configuración y comprobó su reversión.
- La suite no restablece secuencias ni modifica registros ajenos para ocultar el uso de fixtures. En futuras ejecuciones exitosas puede haber huecos normales en IDs de historial.
- No se modificaron .env, datos de taller_mecanico, commits, pushes ni archivos fuera del repositorio.

## Cambios de esta verificación

Creados:

- backend/jest.scrum49.integration.config.js: configuración separada de integración real, excluida del patrón normal de tests.
- backend/tests/integration/preciosRepuesto.postgres.integration.js: 28 casos, guardas, preflight y limpieza exacta.
- frontend/src/services/repuestoService.test.js: 5 pruebas de métodos, rutas y cuerpos HTTP.
- docs/SCRUM-49-verificacion-final.md y docs/SCRUM-49-verificacion-resultados.json.

Modificados:

- backend/package.json: comandos dedicados y seguros para Repuestos, sin seleccionar Servicios.
- docs/SCRUM-49.md: referencia al dictamen actual y aclaración de la entrega inicial.

No se modificó lógica funcional del módulo durante esta verificación ni se sobrescribieron cambios previos del usuario, incluido el manejo de fallos de arranque en backend/src/index.js.

## Cambio necesario y pendientes para cerrar

1. **Regularizar el requisito previo activo en taller_palomo_test.** No se ejecutó DDL durante esta verificación. El SQL aditivo ya presente en el arranque del proyecto es el siguiente; queda documentado, no aplicado por estas pruebas:

~~~sql
ALTER TABLE public.repuestos_insumos
  ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
~~~

Antes de aplicar, el responsable debe verificar que esa inicialización coincide con el estado esperado de los datos del entorno. No modificar ni reaplicar silenciosamente la migración de precios ya ejecutada para encubrir este requisito.

2. Reejecutar los 28 casos y exigir éxito completo, con limpieza y configuración original verificadas. Hasta entonces, actualización, historial, fecha, edición general, concurrencia y rollback reales continúan pendientes.
3. En un entorno exclusivo, verificar COMMIT del cambio de recargo y lectura tras reinicio, restaurando luego el valor original de forma controlada.
4. Mantener como pendientes la revisión visual en escritorio/móvil y navegación por teclado con backend real. No se abrieron aplicaciones ni se hicieron pruebas visuales en este turno.
5. Resolver o aceptar explícitamente los dos errores preexistentes de lint general según la política de integración del equipo.

## Comandos reproducibles

Desde backend:

~~~powershell
npm run test:repuestos
npm run test:repuestos:postgres
~~~

El segundo comando impone taller_palomo_test y opt-in; usa .env.test para las demás opciones existentes sin modificar el archivo. Si faltan conexión, permisos o esquema, debe fallar. No incorpora reparaciones automáticas ni reinicializaciones. **No utilizar npm test de backend para este cierre**, porque selecciona también las pruebas destructivas de Servicios.

Desde frontend:

~~~powershell
npm run test:run
npm run build
npm run lint
node node_modules/eslint/bin/eslint.js src/components/CampoRepuesto.jsx src/components/PreciosRepuesto.jsx src/components/PreciosRepuesto.test.jsx src/pages/RepuestoInsumo.test.jsx src/services/repuestoService.js src/services/repuestoService.test.js
~~~

La integración funcional queda condicionada al éxito de las pruebas reales pendientes; los 64 + 56 éxitos aislados/de frontend no sustituyen esa evidencia.
