# SCRUM-25: Registrar cierre y entrega de la Orden de Trabajo

Guía para el equipo y para sus IAs. Describe el cambio del momento de descuento de stock, la entrega y la compatibilidad con órdenes anteriores.

Estado documentado al **11/11/2026**. Implementación incorporada al árbol de trabajo, sin commits realizados durante esta tarea.

**Historia:** «Como encargado administrativo, quiero registrar el cierre y la entrega de la Orden de Trabajo, para que se ejecute el descuento automático del stock físico de los repuestos utilizados».

> Esta guía actualiza las reglas de consumo de stock descritas en [SCRUM-21-22](SCRUM-21-22.md) y [SCRUM-24](SCRUM-24.md). Las referencias anteriores al descuento al generar o agregar repuestos corresponden al comportamiento previo. No se cambiaron los estados ni sus transiciones.

## 1. Idea central

Antes, los originales se descontaban al generar la OT y los adicionales al registrarlos. Ahora ambas operaciones incorporan líneas pendientes, y el descuento ocurre al confirmar **Cerrar y entregar**.

| Operación | Comportamiento actual |
|---|---|
| Generar OT | Copia servicios y repuestos; no modifica stock. |
| Agregar repuesto adicional | Registra una línea pendiente; no modifica stock. |
| Cerrar y entregar | Descuenta solo líneas pendientes y registra `Finalizada`, cierre, entrega e historial en una misma transacción. |
| Cancelar una OT nueva | No descuenta ni devuelve sus líneas pendientes. |
| Cerrar una OT histórica o mixta | Omite líneas ya descontadas y consume exclusivamente las pendientes. |

No se incorporaron reservas ni registros de instalación o utilización física de repuestos. El escenario de utilización física seguida de cancelación quedó expresamente fuera del alcance.

## 2. Modelo y compatibilidad histórica

Solo se incorporaron dos atributos:

| Modelo / tabla | Atributo | Definición y significado |
|---|---|---|
| `DetalleOtRepuesto` / `detalle_ot_repuestos` | `stock_descontado` | BOOLEAN NOT NULL. Default `false` para nuevas líneas. `true` significa que el descuento de esa línea ya fue aplicado. |
| `OrdenTrabajo` / `ordenes_trabajo` | `fecha_entrega` | Fecha/hora nullable. Se informa al registrar cierre y entrega conjuntamente. |

El marcador no representa utilización física ni devolución. Una línea histórica devuelta puede conservar `stock_descontado = true`: su descuento original existió y la devolución se explica por la cancelación y `stock_devuelto`.

No se agregaron estados, entidades, relaciones, costos ni columnas de cantidades utilizadas. Se conserva la identificación de cada artículo por **código y CUIT del proveedor**.

Las órdenes anteriores ya finalizadas conservan `fecha_entrega = null` cuando no existe constancia. No se deduce una entrega de `fecha_cierre`.

## 3. Cambios en generación y adicionales

### SCRUM-21

En `backend/src/services/ordenTrabajoService.js`:

- `copiarLineaRepuesto` asigna explícitamente `stock_descontado: false`.
- `generarOrden` conserva transacción, bloqueos, copia de líneas, históricos e historial inicial, pero deja de actualizar `stock_actual`.
- Se mantienen presupuesto aprobado, cliente y vehículo activos, presupuesto sin OT y una sola OT abierta por vehículo.
- Se conserva la comprobación puntual de stock suficiente. No representa una reserva y se vuelve a validar al cerrar.
- La respuesta mantiene `advertencias`; al generar no se anuncian descuentos ni saldos resultantes. Las advertencias de reposición se producen al cierre.

### SCRUM-24

En `backend/src/services/adicionalOtService.js`, `registrar` conserva cantidades, unidad, fraccionabilidad, artículo activo, precio revisado, numeración, transacción y bloqueos. Mantiene la comprobación puntual de stock, sin consumirlo.

Los repuestos nuevos se insertan con `stock_descontado: false`. Los servicios adicionales mantienen su comportamiento.

Se preservan el advisory lock por UUID y la búsqueda en ambas tablas de detalle. Una repetición confirmada se reconoce antes de validar el estado actual: recupera la línea aunque la OT se haya cerrado, sin duplicarla ni alterar su marcador.

## 4. API y flujo de cierre

Se reutiliza el endpoint y cuerpo existentes; no se agregó una ruta ni una bandera de entrega:

```http
PUT /api/ordenes-trabajo/:id/estado
Content-Type: application/json
```

```json
{ "estado": "Finalizada", "observacion": "Entrega confirmada" }
```

La observación sigue siendo opcional. Desde esta versión, una transición válida a `Finalizada` registra conjuntamente cierre y entrega.

`actualizarEstado` realiza lo siguiente:

1. Abre una transacción y bloquea la OT con `FOR UPDATE`.
2. Valida la transición existente.
3. `descontarStockPendiente` obtiene sus líneas y selecciona las que tienen marcador `false`.
4. Bloquea los artículos con `bloquearRepuestos`, ordenados por código y CUIT.
5. Valida cantidades y saldos, y agrupa los consumos pendientes por artículo.
6. Comprueba todos los totales agrupados antes de escribir.
7. Actualiza cada saldo una vez y marca exclusivamente las líneas pendientes como descontadas.
8. Guarda estado, `fecha_cierre`, `fecha_entrega` e historial, utilizando el mismo instante para ambas fechas.
9. Confirma la transacción y obtiene el detalle para la respuesta.

Los cálculos reutilizan `validarCantidad`, `centesimas` y `decimal` de `backend/src/utils/stock.js`. Las sumas se realizan con centésimas y `BigInt`.

| Caso | Resultado |
|---|---|
| Sin repuestos | Cierre y entrega sin modificar inventario. |
| Solo líneas históricas descontadas | No se vuelve a consumir stock. |
| Originales y adicionales pendientes del mismo artículo | Se suman antes de comprobar y descontar. |
| Mismo código con otro proveedor | Saldos y consumos independientes. |
| Stock insuficiente o datos incompatibles | Rechazo sin confirmar cambios parciales. |
| Cierre repetido | Error 409 por estado final; no se repite el descuento ni se alteran las fechas. |

No se exige que un artículo histórico ya descontado tenga stock actual para poder cerrar la OT. Tampoco se agrega una prohibición nueva de consumir un artículo inactivo ya incorporado: se valida su existencia y saldo pendiente.

## 5. Estados y cancelación

Se conserva el DTE de `backend/src/constants/ordenTrabajoConstants.js`:

| Origen | Destinos |
|---|---|
| Pendiente | En proceso, Cancelada |
| En proceso | En espera, Finalizada, Cancelada |
| En espera | En proceso, Cancelada |
| Finalizada / Cancelada | Ninguno |

Una OT en espera debe retomarse antes de cerrar y entregar.

`devolverStock` ahora selecciona únicamente líneas con `stock_descontado = true`:

| Cancelación | Líneas pendientes | Líneas previamente descontadas |
|---|---|---|
| Desde Pendiente | Sin movimientos. | Se devuelven, según la regla histórica. |
| Desde En proceso o En espera | Sin movimientos. | No se devuelven automáticamente. |

`stock_devuelto` solo se establece cuando hubo una devolución efectiva. El bloqueo de OT y su paso a estado final evitan devoluciones repetidas.

## 6. Integridad y respuestas inciertas

Stock, marcadores, estado, entrega e historial comparten transacción. Un fallo dentro de ella revierte sus escrituras.

- La fila de OT serializa cierre, cancelación y adicionales.
- Los artículos se bloquean en el orden existente por código y CUIT.
- Los ingresos de stock conservan sus propios bloqueos sobre los mismos artículos.
- Dos OT pueden superar las comprobaciones iniciales sin reservar existencias; el cierre verifica nuevamente el saldo vigente y rechaza el que no alcance.

La lectura del detalle ocurre después del COMMIT. Puede fallar aunque el cierre ya esté confirmado. El frontend consulta `obtener` antes de informar el resultado: si obtiene `Finalizada` y `fecha_entrega`, recupera la confirmación sin reenviar el PUT. Si no puede verificarlo, informa resultado incierto y pide volver a consultar.

## 7. Interfaz

`frontend/src/pages/OrdenesTrabajo.jsx` conserva pestañas, detalle y `ConfirmDialog`:

- La acción de finalizar se presenta como **Cerrar y entregar**.
- La confirmación explica el descuento de pendientes y el rechazo por falta de stock.
- El detalle muestra **Entrega** únicamente cuando existe fecha.
- Se recargan listado e historial después de cambios a estados finales.
- Generación, adicionales y cancelaciones muestran mensajes coherentes con el consumo diferido.

`frontend/src/components/AdicionalOt.jsx` informa que los repuestos adicionales se descontarán al cerrar y entregar.

El reporte de costos no fue modificado: conserva cantidades, importes y valuación según la fecha de incorporación de cada línea. Registrar entrega no agrega un comprobante de pago.

## 8. Migración y aplicación registrada

Archivo: [backend/migrations/20261111_scrum25.sql](../backend/migrations/20261111_scrum25.sql).

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.detalle_ot_repuestos
  ADD COLUMN IF NOT EXISTS stock_descontado BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.detalle_ot_repuestos
  ALTER COLUMN stock_descontado SET DEFAULT FALSE;
ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS fecha_entrega TIMESTAMP WITH TIME ZONE;
COMMIT;
```

La primera incorporación clasifica las líneas anteriores como descontadas. Luego cambia el default para nuevas líneas. Si la columna ya existe, una repetición no reclasifica las pendientes. No modifica saldos, importes, cantidades ni historial.

**Aplicación efectivamente realizada en esta sesión, tras autorización del usuario:**

| Dato | Resultado |
|---|---|
| Fecha | 11/11/2026 |
| Base | `taller_mecanico`, PostgreSQL local, puerto 5432 |
| Órdenes y líneas de OT antes de aplicar | Cero en ambas tablas. No había históricos que clasificar. |
| Ejecución | Transacción explícita con bloqueo exclusivo de las dos tablas y verificación antes del COMMIT. |
| Esquema final | Marcador booleano, NOT NULL y default false; entrega TIMESTAMP WITH TIME ZONE nullable. |
| Inventario | Huellas de código, proveedor y saldo antes/después iguales. |

Esto acredita la aplicación **en esa base**, no en otras bases del equipo ni en producción. No se ejecutaron el resto de las migraciones durante esa aplicación; las columnas de SCRUM-24 revisadas ya estaban presentes.

Para otra instalación hay que revisar el destino, respaldar la base, verificar que las líneas existentes proceden del circuito anterior y detener escritores antes de aplicar. No deben funcionar versiones antiguas y nuevas simultáneamente. Si hay datos importados o estructuras incompatibles, revisar antes de clasificar. No usar `sync({ force: true })` ni `sync({ alter: true })` como reemplazo de esta migración.

## 9. Archivos de la implementación

Rutas relativas a la raíz del repositorio.

| Archivo | Cambio |
|---|---|
| `backend/src/models/DetalleOtRepuesto.js` | Marcador por línea. |
| `backend/src/models/OrdenTrabajo.js` | Fecha de entrega. |
| `backend/src/services/ordenTrabajoService.js` | Generación sin consumo, descuento agrupado al cierre y devolución histórica filtrada. |
| `backend/src/services/adicionalOtService.js` | Adicionales pendientes sin descuento inmediato. |
| `backend/src/controllers/ordenTrabajoController.js` | Mensajes y advertencias al cerrar. |
| `frontend/src/pages/OrdenesTrabajo.jsx` | Cierre y entrega, fecha, mensajes y recuperación de respuesta incierta. |
| `frontend/src/components/AdicionalOt.jsx` | Mensaje de consumo diferido. |
| `backend/tests/services/adicionalOt.test.js` | Adicionales y operaciones reales del servicio de OT sobre modelos simulados. |
| `backend/tests/integration/ordenTrabajo.postgres.integration.js` | Migración, generación, cierre, históricos, rollback y concurrencia. |
| `backend/tests/integration/adicionalOt.postgres.integration.js` | Consumo diferido, UUID y concurrencia con cierre. |
| `frontend/src/pages/OrdenesTrabajo.test.jsx` | Confirmación, cancelación, entrega, errores y recuperación. |
| `frontend/src/pages/OrdenesTrabajoAdicionales.test.jsx` | Mensajes y detalle de adicionales. |
| `frontend/src/components/AdicionalOt.test.jsx` | Mensaje de descuento al cierre. |
| `backend/migrations/20261111_scrum25.sql` | Único archivo nuevo de la implementación funcional. |

No se modificaron rutas, contratos de petición, constantes de estado, asociaciones, utilidades globales ni módulos de clientes/vehículos para esta historia.

## 10. Verificaciones ejecutadas y pendientes

Resultados registrados durante la implementación; no se repitieron al redactar esta guía:

| Verificación | Resultado |
|---|---|
| Backend seguro: adicionales, historial, reporte y cálculos; 5 suites | **103 pruebas aprobadas**. |
| Frontend completo; 14 suites | **268 pruebas aprobadas**. |
| Compilación frontend con Vite, en memoria | Aprobada. |
| ESLint de archivos frontend modificados | Aprobado. |
| Sintaxis backend y revisión de espacios | Aprobadas. |
| Preservación de archivos fuera del alcance | Verificada por huella de contenido. |
| Aplicación local y contrato de columnas | Verificados posteriormente, según sección 8. |

Comandos de las verificaciones principales, ejecutados en su carpeta correspondiente:

```text
# backend: modelos/servicios simulados y funciones puras; no usa PostgreSQL real.
node_modules/.bin/jest.cmd --runInBand --runTestsByPath tests/services/adicionalOt.test.js tests/controllers/adicionalOt.test.js tests/controllers/ordenTrabajoHistorial.test.js tests/controllers/ordenTrabajoReporte.test.js tests/services/reporteOt.test.js --cacheDirectory node_modules/.cache/scrum25-jest --silent

# frontend
npm run test:run -- --reporter=dot
```

La ejecución backend se realizó con `NODE_ENV=test`. El directorio de caché específico evitó un problema de permisos de la caché temporal predeterminada de Jest.

**Pendientes:** suites PostgreSQL de rollback, concurrencia, migración con históricos reales de prueba y repetición de la migración; aceptación manual del cierre y revisión visual en navegador. Las pruebas con modelos simulados no sustituyen estas garantías sobre PostgreSQL.

Las suites de integración adaptadas requieren una base descartable identificada mediante `SCRUM24_ISOLATED_DB`, nombre de prueba admitido y opt-in. Su preparación rechaza tablas existentes y utiliza `sync()` sin force. Cada suite debe disponer de una base nueva vacía; no ejecutar el conjunto sobre una base compartida ni suponer que el ejecutor antiguo que reutilizaba una base entre suites sigue siendo apropiado.

La aplicación de la migración sobre una base sin OT no valida por sí sola el descuento, la concurrencia ni la clasificación de líneas históricas con datos.
