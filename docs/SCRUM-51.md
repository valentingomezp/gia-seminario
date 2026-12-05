# SCRUM-51 — Consultar stock disponible y punto de reposición

## Implementación

Se amplió Catálogo y Stock sobre la pantalla existente. Cada artículo muestra stock disponible, punto de reposición (stock mínimo), unidad de medida, estado visual y las acciones anteriores, incluida Actualizar precios. Se incorporaron búsqueda con botón Buscar/Enter, filtros por estado, orden para priorizar reposición y un resumen del catálogo. Las pestañas de registro y las operaciones CRUD conservan su funcionamiento.

El backend es la única fuente de clasificación, filtros, orden y contadores. El frontend traduce los identificadores de estado a etiquetas/colores y formatea cantidades, sin repetir comparaciones de stock. Se conservan los DECIMAL de PostgreSQL y se muestran hasta dos decimales con formato es-AR. No se agrupan códigos de diferentes proveedores ni se suman cantidades de unidades distintas.

No se agregaron tablas, columnas ni migraciones. No se incorporaron movimientos de inventario, ingresos por compra, pedidos, compras automáticas ni funciones de SCRUM-50. Consultar no escribe stock, precios, recargo, historial ni fechas.

## API modificada

Se reutiliza **GET /api/repuestos**. No se agregaron rutas. Continúa respondiendo success y data como array, conservando los atributos existentes de cada repuesto.

| Parámetro | Valores / comportamiento |
| --- | --- |
| buscar | Texto opcional, hasta 200 caracteres; código, descripción o CUIT; espacios exteriores ignorados y búsqueda sin distinguir mayúsculas |
| estado | todos (predeterminado), disponible, reponer, sin_stock |
| orden | descripcion (predeterminado), codigo, reposicion |

Los parámetros de estado u orden inválidos, o una búsqueda que no sea texto o supere el límite, devuelven HTTP 400 con mensaje comprensible. No se interpola entrada del usuario en SQL.

Ejemplo: GET /api/repuestos?buscar=filtro&estado=reponer&orden=reposicion

Campos calculados por artículo:

- estado_stock: disponible, reponer o sin_stock.
- necesita_reposicion: true para reponer y sin_stock; false para disponible.

Metadata adicional:

~~~json
{
  "success": true,
  "data": [],
  "resumen": {
    "total": 0,
    "disponibles": 0,
    "necesitan_reposicion": 0,
    "sin_stock": 0
  },
  "total_filtrados": 0
}
~~~

El resumen considera artículos activos que coinciden con buscar, **antes del filtro de estado**. Así el encargado puede comparar los grupos sin perder contexto al elegir un estado. total_filtrados corresponde a la longitud de data. La tarjeta Necesitan reposición incluye Agotados: ambos contadores se superponen y no deben sumarse entre sí. total = disponibles + necesitan_reposicion.

## Reglas y supuestos

- Disponible: stock_actual > stock_minimo.
- Reponer: stock_actual positivo y menor o igual al mínimo.
- Sin stock: cantidad cero, incluso con mínimo cero; participa también del filtro reponer y del contador necesitan_reposicion.
- Para eventuales cantidades negativas heredadas, se conserva el criterio defensivo anterior de mostrarlas como Sin stock; no se corrige ni reescribe el dato. El CRUD existente rechaza cantidades negativas nuevas.
- Los contadores cuentan artículos identificados por codigo + cuit_proveedor, no unidades físicas ni códigos distintos.
- Priorizar reposición coloca primero agotados, luego artículos positivos que deben reponerse y después disponibles. Dentro de cada grupo ordena por descripción, código y CUIT. No compara déficits absolutos entre unidades diferentes.
- El orden por código desempata por CUIT. No hay suma ni fusión entre proveedores.
- La búsqueda también conserva la opción de CUIT que ya ofrecía la pantalla. Es una búsqueda parcial, sin distinguir mayúsculas, pero distingue acentos.
- Buscar o Enter aplica el texto; filtros y orden consultan inmediatamente con la búsqueda aplicada. Los controles y el resumen se adaptan al ancho, y la tabla conserva desplazamiento horizontal en móvil.
- El selector de consulta rápida muestra los artículos de la consulta/filtro vigente. Al ocultarse un seleccionado deja de mostrarse su detalle; cada opción mantiene la clave compuesta.
- Actualizar precios conserva la metadata de stock del artículo al incorporar la respuesta de SCRUM-49. La modificación de stock general recarga la consulta y recalcula el resumen desde el servidor.
- Las respuestas viejas que llegan después de una consulta más reciente se descartan. Un error de lectura informa el problema y limpia resultados/contadores para no presentar datos antiguos bajo filtros nuevos.

La consulta realiza una sola lectura de activos y procesa el resultado en memoria. Esto garantiza que filas y contadores provengan del mismo conjunto y reutiliza el catálogo actual. No se incorporó paginación: si el volumen crece, se deberá llevar filtrado/orden/agregación al motor manteniendo este contrato.

## Archivos creados y modificados

Creados:

- backend/src/services/consultaStockService.js: reglas de consulta puras y validación de parámetros.
- backend/tests/services/consultaStock.test.js: reglas, límites, filtros, orden, resumen y lectura del controlador.
- backend/tests/integration/stockRepuesto.postgres.integration.js: consultas HTTP y PostgreSQL reales con fixtures propios.
- backend/jest.scrum51.integration.config.js: selección explícita de la integración segura.
- docs/SCRUM-51.md.

Modificados:

- backend/src/controllers/repuestoController.js: GET del catálogo con stock calculado y metadata.
- backend/package.json: selección de tests aislados y nuevo test:stock:postgres.
- frontend/src/services/repuestoService.js: parámetros de consulta en el listado existente.
- frontend/src/pages/RepuestoInsumo.jsx: controles, resumen, mínimo visible, estados del servidor y carga segura ante respuestas fuera de orden.
- frontend/src/pages/RepuestoInsumo.test.jsx: metadata del contrato y pruebas de consulta/estado/orden/decimales/proveedores/errores/concurrencia de respuestas, preservando las pruebas existentes.
- frontend/src/services/repuestoService.test.js: prueba de transporte del listado con parámetros GET.

No se modificaron modelos, rutas, validaciones del CRUD, servicios monetarios, componentes de precios, la migración ni las pruebas de integración de SCRUM-49. Tampoco se modificaron otros módulos.

## Pruebas y resultados

| Verificación | Resultado |
| --- | --- |
| Backend aislado, 4 archivos | 86 aprobadas: 64 anteriores + 22 de stock |
| Frontend completo, 4 archivos | 64 aprobadas: 56 anteriores + 8 nuevas |
| Integración real SCRUM-51 | 8 aprobadas |
| Regresión real SCRUM-49 | 28 aprobadas |
| Build frontend | Aprobado |
| ESLint de archivos frontend modificados | Aprobado |
| Lint general | 1 error preexistente en VehiculoEditForm.jsx:20 (react-hooks/set-state-in-effect); ningún error en los archivos de esta historia |
| Sintaxis Node de archivos backend nuevos/controlador y git diff --check | Aprobados |

Los tests aislados y reales cubren activos/inactivos, disponible, positivo bajo mínimo, igualdad positiva, cero con mínimo positivo/cero, decimales, búsqueda, filtros, contadores, prioridad de reposición y separación entre proveedores. El frontend verifica controles, cantidades y mínimo visibles, ausencia de escrituras al consultar, errores y recuperación, respuestas fuera de orden y preservación de la actualización confirmada de precios.

### Integración y protección de datos

Las integraciones usaron exclusivamente taller_palomo_test con guardas para NODE_ENV, DB_NAME exacta, opt-in, dialecto y current_database() real. No se inició el servidor ni se llamó a sync o migraciones. La suite de stock valida el esquema existente antes de crear datos.

La ejecución de SCRUM-51 creó 8 artículos identificados con SCRUM51_IT_6ff353b4-698c-4133-8558-a57e3410ef6e y 2 proveedores exclusivos, dentro de una transacción de alta. Incluyó un artículo inactivo, uno fraccionable y un código compartido por dos proveedores. Cada consulta se verificó contra snapshots SQL de cantidades, mínimos, precios, fechas, historial y configuración. La limpieza eliminó solo esas claves exactas, tras comprobar que el proveedor perteneciera a la ejecución. No usó borrados generales. Se verificó que no quedaran fixtures y que las huellas completas de repuestos, proveedores, historial y configuración coincidieran con las anteriores al alta.

La regresión SCRUM-49 también terminó con 28 aprobadas y limpieza verificada de sus propios 27 repuestos, 15 historiales y 2 proveedores. Sus pruebas de rollback son reales y sus cambios temporales de recargo se revierten según su suite existente. Esto confirma la compatibilidad de SCRUM-49 tras ampliar el GET del catálogo. El bloqueo por activo documentado en la entrega histórica ya no apareció en esta ejecución; no se modificó el esquema durante SCRUM-51.

No se ejecutó la suite destructiva de Servicios del backend ni npm test general del backend. Las pruebas de Servicios del frontend son aisladas y forman parte del frontend completo. No se conectó a taller_mecanico, no se modificaron .env, no se ejecutaron cambios de esquema ni se realizaron commits/pushes/fusiones.

Comandos desde backend:

~~~powershell
npm run test:repuestos
npm run test:stock:postgres
npm run test:repuestos:postgres
~~~

Ejecutar las dos integraciones secuencialmente para que las comprobaciones de huellas globales y configuración no interfieran con otros tests o modificaciones simultáneas. Esas comprobaciones pueden detectar cambios legítimos de terceros; nunca los revierten ni los sobrescriben.

Desde frontend:

~~~powershell
npm run test:run
npm run build
node node_modules/eslint/bin/eslint.js src/pages/RepuestoInsumo.jsx src/pages/RepuestoInsumo.test.jsx src/services/repuestoService.js src/services/repuestoService.test.js
~~~

## Pendientes y pruebas manuales recomendadas

- Revisar visualmente en escritorio y móvil la tabla con desplazamiento, controles y las tres tarjetas, incluyendo artículos fraccionables y dos proveedores del mismo código. La adaptación se implementó y se verificó en DOM/build; no se declara una prueba visual ejecutada.
- Con backend real, buscar, combinar estados, priorizar reposición, recargar, editar datos generales y abrir Actualizar precios; comprobar el recorrido completo con teclado. Los tests de interfaz están automatizados, pero no se hizo una sesión manual de navegador.
- Resolver por separado el error de lint que permanezca en Vehículos; no forma parte de esta historia.

SCRUM-51 queda implementada y verificada técnicamente con pruebas aisladas y PostgreSQL real. Los controles son de consulta y no incorporan operaciones de SCRUM-50. Las verificaciones manuales de presentación quedan explícitamente pendientes.
