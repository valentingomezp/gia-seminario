# SCRUM-50 — Registrar aumento de stock

## Estado

Implementación verificada técnicamente: las 24 integraciones reales de SCRUM-50 aprobaron después de aplicar la migración con autorización explícita del usuario, exclusivamente en taller_palomo_test. Las regresiones reales de SCRUM-49 (28) y SCRUM-51 (8) también aprobaron. Quedan la revisión manual indicada al final y la aplicación autorizada de la migración en el entorno habitual antes de desplegar allí. La tabla no se crea automáticamente desde el arranque ni desde los tests.

## Alcance

Desde Catálogo y Stock, cada artículo activo ofrece Registrar ingreso de stock. El diálogo consulta stock/unidad vigentes, valida cantidad, permite previsualizar y volver/cancelar sin escrituras, y exige Confirmar ingreso. Después de una respuesta confirmada se recarga el GET del catálogo para obtener stock, clasificación y contadores de SCRUM-51. Si esa recarga falla, se informa que el ingreso quedó registrado y se pide actualizar catálogo; no se vuelve a enviar otro aumento.

La operación es aditiva y usa codigo + cuit_proveedor. No incluye comprobantes, compras, remitos, facturas ni tablas de movimientos. No cambia precios, recargo, mínimo ni fecha específica de precios. No se integró con otros módulos ni se agregó historial retroactivo. El saldo inicial sigue admitido en el alta del artículo y no genera constancia de incremento.

## API y reglas

POST /api/repuestos/:codigo/:cuit_proveedor/stock/ingresos

~~~json
{
  "cantidad": 2,
  "confirmado": true,
  "solicitud_id": "b1b08ad2-45d7-4da2-bafd-87475d6c2177",
  "unidad_medida_esperada": "Unidad",
  "es_fraccionable_esperado": false
}
~~~

cantidad debe ser un número JSON finito y positivo. Hasta dos decimales para fraccionables y entero para no fraccionables. El resultado no puede superar 99999999.99 (DECIMAL(10,2)). El backend aplica esas reglas bajo bloqueo usando el artículo vigente; el alta inicial también valida cantidad/precisión/fraccionabilidad y admite cero. La interfaz añade validaciones para anticipar errores, sin duplicar la clasificación de SCRUM-51.

Los dos campos de contexto son opcionales para otros consumidores. La interfaz los envía siempre: si cambió unidad/fraccionabilidad desde la consulta, se rechaza el aumento y se pide revisar. No se valida que el saldo siga siendo el previsualizado, porque dos ingresos distintos deben poder sumar ambos sobre el saldo vigente.

HTTP 200 devuelve success, mensaje, repetido y data con solicitud_id, codigo, cuit_proveedor, cantidad y stock_resultante. Los decimales de data son texto exacto. stock_resultante es el resultado de esa solicitud; en un replay puede ser anterior al saldo actual. El frontend siempre vuelve a consultar el catálogo.

- 400: cantidad/confirmación/UUID inválidos o máximo superado.
- 404: artículo inexistente o inactivo para un ingreso nuevo.
- 409 SOLICITUD_CONFLICTO: UUID ya usado para otra cantidad o identidad.
- 409 UNIDAD_CAMBIADA o STOCK_INCOMPATIBLE: contexto o saldo heredado incompatible; no se escribe.
- 503 MIGRACION_PENDIENTE: estructura técnica todavía no aplicada.
- Un error inesperado revierte la transacción y se propaga al manejo existente de errores.

Repetir una solicitud ya confirmada devuelve la misma constancia sin modificar nada, incluso si el artículo fue dado de baja después. Esto recupera una respuesta perdida; no constituye un aumento nuevo sobre un inactivo.

## Concurrencia y deduplicación

Se agregó únicamente solicitudes_incremento_stock, una tabla técnica con UUID global como PK, identidad compuesta, cantidad y resultado. Esos datos permiten distinguir un reintento exacto de la reutilización del UUID para otra petición y devolver el resultado original. No tiene fechas documentales, comprobantes ni endpoint de historial/listado.

Cada ingreso usa una transacción Sequelize administrada:

1. Bloqueo asesor transaccional por hash del UUID. Las colisiones solo serializan peticiones distintas; la identidad real se compara contra el UUID completo.
2. Consulta de una constancia previa. Si existe, se devuelve sin escribir o se rechaza su reutilización incompatible.
3. SELECT FOR UPDATE del artículo activo por ambas claves, compatible con los bloqueos actuales de precios, edición y baja.
4. Suma exacta con BigInt en centésimas, control de rango y actualización exclusiva de stock_actual.
5. Inserción de la constancia con la misma transacción y COMMIT conjunto. Si falla cualquiera de las escrituras, se revierten ambas y el UUID puede reintentarse.

Dos UUID distintos representan dos aumentos explícitos y se suman ambos; no se deduplica por coincidencia de cantidad o proximidad temporal. El cliente debe reutilizar el UUID original al reintentar, y generar otro solo para un nuevo ingreso intencional.

No se eliminan ni vencen automáticamente las constancias: hacerlo permitiría volver a aplicar solicitudes viejas. Deben conservarse en backups junto con el stock. Cualquier futura política de retención debe preservar esa garantía. Las consultas se ejecutan por Sequelize con parámetros; no hay modelo sincronizable de esta tabla, evitando que sync la cree sin la migración manual.

## Reintentos en el navegador

El botón tiene un bloqueo síncrono contra doble clic. Antes de enviar, el navegador conserva UUID, cantidad y contexto en localStorage por artículo. Ante timeout/500/503, conserva exactamente la misma solicitud y permite Reintentar misma solicitud. Cerrar, recargar o reabrir en el mismo navegador recupera la petición pendiente y no habilita otra cantidad hasta resolverla. Antes de crear una petición comprueba nuevamente si existe una pendiente local.

Los rechazos definitivos 400/404 o de contexto permiten corregir sin reutilizar una operación que se haya aplicado. Un conflicto de UUID conserva la petición para revisión. Si no se puede conservar el identificador local, no se envía el aumento. Tras éxito se elimina la copia local; si esa limpieza local falla, conservar el UUID sigue evitando duplicar al reabrir.

Límite del contrato: borrar los datos del navegador, cambiar de dispositivo o enviar deliberadamente otra petición con otro UUID no equivale a reintentar la misma solicitud. No se debe presentar un nuevo ingreso para resolver una respuesta incierta. Las solicitudes independientes de dispositivos/pestañas diferentes con UUID distintos son ingresos distintos. No se intenta deduplicar operaciones por su contenido, lo que bloquearía aumentos legítimos iguales.

## Protección de edición general

stock_actual se quitó de los campos editables y del cuerpo enviado por el formulario. Se muestra solo como lectura. PUT general rechaza cualquier presencia del campo, aunque su valor coincida, evitando que formularios viejos o consumidores externos pisen un aumento. Descripción, unidad, mínimo y fraccionabilidad siguen editables; no se permite pasar a no fraccionable si el saldo vigente contiene fracciones. Las pruebas anteriores que cambiaban stock por PUT fueron adaptadas a este nuevo contrato, manteniendo sus comprobaciones de precios/historial.

## Migración y aplicación autorizada

backend/migrations/20261026_scrum50.sql fue aplicada el 26/10/2026 únicamente en taller_palomo_test, con autorización explícita del usuario. Se comprobó current_database() dentro de la misma transacción antes del DDL, las cinco columnas esperadas y la conservación de huellas de las cuatro tablas existentes antes de confirmar. Crea solo la tabla técnica y su FK compuesta con RESTRICT. Es aditiva, transaccional e idempotente sobre el esquema esperado. No altera saldos ni inserta ingresos. Las operaciones de SCRUM-49/51 no utilizan esa tabla, pero el arranque integral del Sprint 3 exige preparar todo el esquema, incluida SCRUM-50. Ver [la guía de entorno](PREPARACION-ENTORNO-SPRINT3.md).

Comando manual desde la raíz, para un responsable autorizado en pruebas:

~~~powershell
psql -X -h localhost -U postgres -d taller_palomo_test -v ON_ERROR_STOP=1 -f backend/migrations/20261026_scrum50.sql
~~~

Adaptar host/usuario sin incluir contraseñas en la línea ni sobrescribir .env. No se ejecuta contra taller_mecanico como parte de este trabajo. No hay scripts destructivos de reversión.

## Archivos

Creados: backend/src/utils/stock.js; backend/src/services/ingresoStockService.js; backend/src/controllers/ingresoStockController.js; backend/migrations/20261026_scrum50.sql; backend/jest.scrum50.integration.config.js; backend/tests/services/ingresoStock.test.js; backend/tests/integration/ingresoStock.postgres.integration.js; frontend/src/components/IngresoStock.jsx; frontend/src/components/IngresoStock.test.jsx; docs/SCRUM-50.md.

Modificados: backend/src/routes/repuestoRoutes.js; backend/src/middlewares/validarRepuesto.js; backend/src/services/preciosRepuestoService.js (validación de edición bajo bloqueo); backend/package.json; backend/tests/services/preciosRepuesto.test.js; backend/tests/integration/preciosRepuesto.postgres.integration.js; frontend/src/services/repuestoService.js y su test; frontend/src/pages/RepuestoInsumo.jsx y su test.

## Verificación

| Verificación | Resultado |
| --- | --- |
| Backend aislado, 5 archivos | 116 aprobadas (86 anteriores + 30 nuevas) |
| Frontend, 5 archivos | 83 aprobadas (64 anteriores + 19 nuevas) |
| Integración real SCRUM-50 | 24 aprobadas, 0 fallidas; concurrencia, reintentos y ambos rollback SQL verificados |
| Regresión PostgreSQL SCRUM-49 | 28 aprobadas; limpieza de 27 repuestos, 15 historiales y 2 proveedores propios verificada |
| Regresión PostgreSQL SCRUM-51 | 8 aprobadas; limpieza de 8 artículos y 2 proveedores propios y huellas originales verificadas |
| Build frontend y lint focalizado | Aprobados |
| Lint general | Un error preexistente en VehiculoEditForm.jsx:20 (react-hooks/set-state-in-effect); no se modificó ese módulo |
| Sintaxis de nuevos archivos backend y git diff --check | Aprobados |

La primera ejecución quedó bloqueada antes de crear fixtures por falta de la tabla. Tras la autorización explícita del usuario se aplicó la migración solo en taller_palomo_test y se ejecutaron nuevamente los 24 casos: todos aprobaron. La suite verificó diez confirmaciones concurrentes de un UUID con un solo aumento, dos UUID distintos sin pérdida de actualizaciones, rollback tras ambas escrituras y ausencia de sobrescritura desde PUT general. Los datos de prueba SCRUM50_IT_af39e7ac-3971-42ce-9540-82d28d681015 se limpiaron por claves exactas y las huellas de las cinco tablas volvieron a su estado inicial.

No se ejecutó la suite destructiva de Servicios ni se modificaron .env, taller_mecanico, archivos fuera del repositorio, commits, pushes o ramas.

La suite nueva de PostgreSQL exige base exacta taller_palomo_test, opt-in, dialecto y current_database() antes de escribir. Si falta la tabla técnica en otro entorno, falla antes de crear fixtures: esos casos deben informarse como pendientes, no aprobados. No ejecuta migraciones. Usa CUIT/códigos/UUID propios, elimina solo las constancias y artículos exactos creados por la ejecución y verifica huellas de cinco tablas después de limpiar. No ejecuta Servicios del backend ni importa el arranque con sync.

Los casos incluyen cantidades inválidas, enteros/fracciones, máximo, inactivos/inexistentes, dos ingresos concurrentes, diez peticiones simultáneas del mismo UUID, respuesta perdida y retry posterior, conflictos, replay tras baja, formularios viejos y errores SQL reales tras actualizar stock y tras insertar constancia, verificando rollback y reintento.

Desde backend, secuencialmente:

~~~powershell
npm run test:repuestos
npm run test:ingreso-stock:postgres
npm run test:repuestos:postgres
npm run test:stock:postgres
~~~

Desde frontend:

~~~powershell
npm run test:run
npm run build
~~~

## Verificación manual antes de cerrar Sprint 3

Revisar en escritorio/móvil y con teclado: cancelar antes de confirmar, aumentar un entero y una fracción, cambio de indicador, artículo que deja de aparecer al salir del filtro de reposición, máximo, doble clic, timeout y reintento con UUID conservado, cierre/reapertura y recarga con una petición incierta, e ingreso mientras otro operador confirma uno distinto. Verificar que la edición general nunca envíe stock_actual y que los precios, recargo e historial de SCRUM-49 permanezcan intactos. Las pruebas de interfaz automatizadas no sustituyen esta revisión visual.
