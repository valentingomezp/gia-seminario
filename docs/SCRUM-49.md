# SCRUM-49 — Actualizar precio de repuesto/insumo

> **Estado actual (26/10/2026): aún no lista para integración.** La migración está aplicada en taller_palomo_test, pero falta el requisito previo repuestos_insumos.activo. Ver [verificación final](SCRUM-49-verificacion-final.md) y [resultados por caso](SCRUM-49-verificacion-resultados.json). Los resultados y pendientes siguientes corresponden a la entrega inicial, salvo donde se aclara.

## Resultado

Se agregó Actualizar precios al catálogo actual, manteniendo las pestañas Catálogo y Stock y Registrar Repuesto/Insumo. El diálogo consulta los precios vigentes, la fecha específica y el historial, permite editar costo y venta independientemente, previsualizar un recargo y aceptar voluntariamente el sugerido. Revisar actualización muestra los valores anteriores y nuevos; solamente Confirmar y guardar envía la modificación. Cancelar, cerrar, volver o calcular no guardan precios.

El recargo es global del taller, se conserva en PostgreSQL y comienza en 0 %. Tiene su propia revisión y confirmación. Un recargo escrito en el formulario puede usarse para simular sin guardarlo; al confirmar precios se informa si difiere del recargo persistido. Guardar recargo nunca actualiza los precios del catálogo.

## Persistencia por entorno

Migración preparada: backend/migrations/20261026_scrum49.sql. **Aplicada por el usuario en taller_palomo_test antes de la verificación final. No se ejecutó durante el trabajo del agente ni sobre taller_mecanico.**

La migración aditiva y transaccional incorpora una fecha nullable a repuestos_insumos, la configuración singleton y el historial con FK compuesta (codigo, cuit_proveedor), índice por repuesto/fecha/id y restricciones para nuevos importes. No cambia precios existentes, no inserta historial retroactivo y no elimina datos. Repetirla sobre el esquema esperado conserva configuración e historial. No intenta reparar tablas preexistentes con esquemas incompatibles. El bloqueo asesor serializa dos aplicaciones de esta misma migración.

Desde la raíz del repositorio, una vez autorizada, adaptar host/usuario al entorno y ejecutar:

~~~powershell
psql -X -h localhost -U postgres -d taller_mecanico -v ON_ERROR_STOP=1 -f backend/migrations/20261026_scrum49.sql
~~~

La clave se solicita por el mecanismo habitual de PostgreSQL; no incluirla en el comando ni modificar los .env. Para un entorno de pruebas autorizado, usar la misma migración con -d taller_palomo_test. No hay reversión automática que borre tablas o historial.

Requisito: esquema base del proyecto ya existente, incluyendo la PK compuesta de repuestos_insumos. Aplicar antes de arrancar esta versión. El arranque ahora comprueba con SELECT que exista el esquema SCRUM-49 antes del sync preexistente para evitar crearlo implícitamente; si falta, el manejo de errores actual registra el fallo y termina el proceso. La API no estará funcional hasta aplicar la migración. No se inició el servidor durante esta tarea.

## API

Todas las rutas siguientes tienen prefijo /api/repuestos.

| Método y ruta | Función |
| --- | --- |
| GET /configuracion/precios | Leer recargo global persistido |
| PUT /configuracion/precios | Guardar porcentaje_recargo numérico con confirmado: true |
| POST /precios/sugerencia | Calcular desde precio_costo_unidad; porcentaje_recargo opcional para simulación, o persistido si se omite; sin escrituras |
| PATCH /:codigo/:cuit_proveedor/precios | Actualizar uno o ambos precios con confirmado: true |
| GET /:codigo/:cuit_proveedor/precios/historial | Consultar historial, incluso tras baja lógica |

PATCH admite precios_anteriores con ambos importes revisados. La interfaz siempre lo envía; si ya cambiaron responde 409 y pide reabrir. Otros consumidores pueden omitir esa precondición y reciben igualmente bloqueo de fila e historial consistente. Precios inválidos o falta de confirmación devuelven 400; un repuesto inexistente/inactivo devuelve 404 al modificar; configuración sin fila inicial devuelve 503.

El PUT general conserva descripción, unidad, fraccionabilidad y stock. **Rechaza cualquier campo de precio**, incluso sin variación, con un mensaje que remite a Actualizar precios. Los consumidores externos que enviaban precios en PUT deben migrar a PATCH. La pantalla fue actualizada para no enviarlos.

## Decisiones y supuestos

- Precios de API: números JSON finitos, positivos, hasta dos decimales, máximo 99999999.99 según DECIMAL(10,2). Se aplica también al alta. Venta igual a costo es válida; inferior no.
- Recargo: porcentaje no negativo con hasta dos decimales, máximo 999999.99 según DECIMAL(8,2), configurable desde cero. Es recargo sobre costo, no margen sobre venta.
- Sugerencia calculada en el servidor con enteros BigInt y redondeo decimal half-up al centavo: costo × (1 + recargo / 100). El precio sugerido nunca se guarda automáticamente. Si supera el límite monetario, se muestra y se pide ingresar otro precio válido.
- Las actualizaciones de precio usan una transacción Sequelize administrada y SELECT FOR UPDATE por ambas claves. Historial, precios y fecha usan la misma transacción. Un error se propaga para que Sequelize revierta todo. La edición general y la baja usan el mismo bloqueo para impedir modificaciones después de una baja concurrente.
- El historial guarda el par anterior y nuevo completo; si un precio no cambia, se repite ese valor en su columna correspondiente. Compara importes monetarios, sin depender del formato decimal. Si no hay cambios no escribe historial, fecha ni updatedAt.
- La fecha es generada por el servidor y compartida entre repuesto e historial; inicialmente es null. El alta inicial constituye el punto de partida y no genera una actualización ficticia.
- La FK compuesta se define en SQL: las asociaciones simples de Sequelize no representan esa relación correctamente. Los modelos se importan directamente siguiendo el patrón del controlador existente.
- No se agregó autenticación ni usuarios. Se conserva el esquema de acceso existente.
- Historial sin paginación, adecuado al catálogo actual; revisar paginación si aumenta el volumen. Repuestos inactivos no aparecen en catálogo, pero su historial sigue consultable por API.
- No se modificaron Presupuestos, Órdenes, Compras, SCRUM-50 ni SCRUM-51.

## Archivos

Creados:

- backend/migrations/20261026_scrum49.sql
- backend/src/models/ConfiguracionPrecios.js
- backend/src/models/HistorialPrecioRepuesto.js
- backend/src/utils/precios.js
- backend/src/services/preciosRepuestoService.js
- backend/src/controllers/preciosRepuestoController.js
- backend/tests/services/preciosRepuesto.test.js
- backend/tests/controllers/preciosRepuestoRoutes.test.js
- frontend/src/components/CampoRepuesto.jsx (campo compartido extraído del formulario existente)
- frontend/src/components/PreciosRepuesto.jsx
- frontend/src/components/PreciosRepuesto.test.jsx
- docs/SCRUM-49.md

Modificados:

- backend/src/models/Repuesto_Insumo.js
- backend/src/middlewares/validarRepuesto.js
- backend/src/controllers/repuestoController.js
- backend/src/routes/repuestoRoutes.js
- backend/src/index.js
- backend/tests/controllers/repuestoController.test.js
- frontend/src/services/repuestoService.js
- frontend/src/pages/RepuestoInsumo.jsx
- frontend/src/pages/RepuestoInsumo.test.jsx

## Verificación segura de la entrega inicial

Todas las pruebas de backend ejecutadas reemplazan modelos y conexión mediante mocks; no conectan a PostgreSQL. DB_NAME se establece solamente en el proceso como taller_palomo_test para cumplir la guarda del setup existente. No se ejecutó la suite general de backend: los tests de Servicios incluyen sync con force y limpieza destructiva, excluidos por la instrucción del usuario.

Comando aislado desde backend:

~~~powershell
$env:DB_NAME='taller_palomo_test'
$env:NODE_ENV='test'
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/controllers/repuestoController.test.js tests/services/preciosRepuesto.test.js tests/controllers/preciosRepuestoRoutes.test.js
~~~

Desde frontend:

~~~powershell
npm run test:run
npm run build
npm run lint
~~~

Resultados: Backend: 64 pruebas aprobadas en 3 archivos (incluye las pruebas HTTP nuevas). Frontend: 51 pruebas distintas aprobadas en 3 archivos (suite completa de 50 y luego las 5 de la página, incluyendo una prueba nueva de integración del catálogo). Build: aprobado. Comprobación de sintaxis Node de backend: aprobada.

El lint completo informa dos errores preexistentes de react-hooks/set-state-in-effect: frontend/src/components/VehiculoEditForm.jsx y el efecto de carga inicial de frontend/src/pages/RepuestoInsumo.jsx. Se verificaron también contra HEAD para distinguirlos de este cambio. No se alteró Vehículos. Lint focalizado de componentes nuevos, servicio y tests modificados: aprobado.

Las pruebas cubren costo y venta independientes, importes inválidos, igualdad/inferioridad, recargo y redondeo, ausencia de escrituras al sugerir/cancelar, confirmación, no-op, fecha compartida, fallos de historial y actualización propagados a la transacción, bajas, precondición de precios y bloqueo de la vía PUT. También cubren rutas HTTP y consulta por clave compuesta, recargo persistido y simulado, compatibilidad del CRUD general y actualización de la fila del catálogo tras confirmar.

## Pendientes de la entrega inicial (ver estado actualizado en el informe final)

1. Aplicar y repetir la migración en una base aislada autorizada. Verificar que no cambien precios, que la fecha inicial sea null, que no aparezca historial ficticio y que la segunda aplicación conserve datos/recargo.
2. Arrancar backend y frontend después de migrar. Registrar un repuesto válido; consultar, editar descripción/unidad/stock y dar de baja. Verificar que editar datos generales no altere importes ni historial.
3. Actualizar solo costo, solo venta y ambos; aceptar sugerido y también precio manual. Cancelar antes de revisar y volver/cerrar desde la revisión. Guardar recargo y recargar la pantalla para comprobar persistencia. Confirmar valores iguales y verificar ausencia de nueva fila/fecha.
4. Probar dos sesiones sobre la misma clave compuesta y también el mismo código con proveedores distintos. Confirmar en paralelo y comprobar que no se mezclen historiales; la revisión obsoleta debe responder 409. Probar baja concurrente.
5. Provocar un fallo controlado de inserción de historial y otro de actualización en un entorno aislado autorizado; verificar en PostgreSQL que precio, fecha e historial reviertan juntos. Las pruebas actuales verifican el contrato transaccional y propagación con mocks; no prueban el motor real ni su aislamiento.
6. Revisar presentación en escritorio y móvil, mensajes, navegación por teclado y fechas locales. Las fechas se almacenan con zona y se muestran según el navegador.

No se ejecutaron migraciones, borrados, reinicializaciones, commits ni pushes. No se modificaron .env ni archivos fuera del repositorio. No hubo operaciones bloqueadas por revisión automática; las operaciones sobre datos quedaron pendientes por la restricción explícita del usuario.
