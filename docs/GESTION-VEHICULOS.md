# Gestión de Vehículos: listado, pantalla única y selección de cliente

Guía para el equipo y para sus IAs. Documenta las mejoras de consulta, la reorganización del módulo y el combobox de clientes al registrar vehículos.

Estado documentado al **11/11/2026**. Los cambios no incorporan entidades, atributos, relaciones ni migraciones del módulo Vehículos.

Referencia complementaria: [Gestión de Clientes](GESTION-CLIENTES.md). Ambos módulos siguen siendo secciones independientes de la navegación.

## 1. Problema y resultado

Antes, consultar un vehículo exigía conocer su patente. Alta, modificación y baja estaban en pestañas separadas; modificar requería otra búsqueda por patente y dar de baja requería buscar vehículos por DNI del propietario.

Ahora el módulo presenta una única pantalla con listado automático y acciones por fila. Los formularios actuales se muestran en modales. Para registrar se elige un cliente mediante un único campo buscable, sin tener que escribir previamente su DNI exacto.

No se fusionaron Clientes y Vehículos ni se modificó `Dashboard.jsx`.

## 2. Listado y búsqueda

Al montar `frontend/src/pages/Vehiculos.jsx`, se consulta `vehiculoService.obtenerVehiculos`.

| Característica | Implementación |
|---|---|
| Registros | Solo vehículos con `activo = true`. |
| Orden | Patente ascendente, proporcionado por el backend. |
| Columnas | Patente, marca, modelo, año y acciones. |
| Búsqueda exacta | Se conserva la consulta por patente. |
| Filtros locales | Marca y modelo, combinados mediante AND; ignoran mayúsculas y espacios exteriores. |
| Datos opcionales | El año ausente se presenta como «Sin datos». |
| Recarga | Al ingresar al módulo y después de alta, modificación o baja exitosa. |

Se distinguen carga, error de listado, ausencia de activos, falta de coincidencias y carga/error del detalle. Cambiar filtros no realiza otra consulta al backend ni modifica datos.

El bloque de detalle conserva marca, modelo, año, color y los datos del propietario mediante `Dato` y `Patente`.

## 3. Operaciones desde la pantalla principal

| Acción | Flujo |
|---|---|
| Nuevo vehículo | Botón superior derecho; abre el formulario de alta existente en un modal. |
| Ver detalle | Consulta por patente y reutiliza el bloque de información existente. |
| Modificar | Consulta datos completos por patente y abre el formulario actual precargado. No utiliza únicamente la fila resumida. |
| Dar de baja | Toma el ID real de la fila y utiliza `ConfirmDialog` antes del DELETE existente. |

Alta y edición mantienen patente, marca, modelo, año, color y documento del propietario. El combobox descrito a continuación corresponde **solo al alta**; el campo de propietario del formulario de edición conserva su comportamiento anterior.

Cerrar o cancelar un formulario no guarda cambios. Los botones y campos de escritura se deshabilitan mientras se procesa el envío. Después de una escritura exitosa se cierra el modal y se recarga la tabla. No se agregaron operaciones de negocio.

## 4. Un único campo Cliente con búsqueda integrada

El formulario Nuevo vehículo utiliza **Cliente \***, un input con rol `combobox`. No hay un segundo selector nativo ni otro campo de búsqueda de cliente.

1. Al abrir el alta se limpia la búsqueda y el documento previamente elegido.
2. Se cargan clientes activos mediante el `api` compartido y `GET /api/clientes`.
3. La búsqueda local encuentra nombre, apellido o documento, sin consultas por cada pulsación.
4. Las opciones muestran nombre completo y DNI.
5. Elegir una opción copia su documento real a `nuevoVehiculo.documento`, completa el texto visible y cierra la lista.
6. Se muestra una confirmación del cliente seleccionado.
7. Editar el texto invalida inmediatamente la selección anterior.

Escribir un nombre o DNI, incluso completo y coincidente, **no constituye una selección válida**. El botón de registro y `handleRegistrar` impiden enviar si no hay un cliente válido seleccionado. Las opciones sin documento no permiten asociar un vehículo.

El control admite flechas, Enter y Escape. Perder el foco cierra la lista. Los resultados tienen altura limitada y desplazamiento propio; se ubican en el flujo del modal para evitar superposición con los campos siguientes. Esta decisión fue revisada en código; la aceptación visual en navegador permanece pendiente.

Se conservan estados de carga, error y lista vacía de clientes, más el mensaje de búsqueda sin coincidencias. Al cerrar y volver a abrir Nuevo vehículo no quedan búsquedas ni selecciones anteriores. Las respuestas de una carga que ya no corresponde al modal se ignoran.

No se permite crear o modificar clientes desde Vehículos.

## 5. Contratos HTTP e identificadores

| Método y ruta | Uso |
|---|---|
| `GET /api/vehiculos` | Nuevo listado de activos ordenados por patente. |
| `GET /api/vehiculos/patente/:patente` | Consulta existente de datos completos y propietario. |
| `POST /api/vehiculos` | Alta existente. |
| `PUT /api/vehiculos/:id` | Modificación existente mediante ID del vehículo. |
| `DELETE /api/vehiculos/:id` | Baja lógica existente mediante ID del vehículo. |
| `GET /api/vehiculos/cliente/:documento` | Endpoint anterior conservado; ya no se exige pasar por él para dar de baja desde una fila. |
| `GET /api/clientes` | Endpoint existente para las opciones activas del combobox. |

Respuesta del listado nuevo:

```json
{
  "success": true,
  "data": [
    { "id": 1, "patente": "AB123CD", "marca": "Ford", "modelo": "Fiesta", "anio": 2018 }
  ]
}
```

El alta conserva su cuerpo:

```json
{
  "patente": "AB123CD",
  "marca": "Ford",
  "modelo": "Fiesta",
  "anio": "2018",
  "color": "Rojo",
  "documento": "12345678"
}
```

Los valores son ilustrativos. El frontend envía **`documento`**, no el ID interno del cliente. `registrarVehiculo` busca al cliente activo por documento y asigna internamente `cliente_id`.

`vehiculoService.obtenerPorPatente` limpia espacios exteriores y codifica la patente para la URL. El backend mantiene su normalización a mayúsculas. No se modificaron las validaciones de patente.

## 6. Bajas y dominio conservados

El DELETE no elimina físicamente: `eliminarVehiculo` actualiza `activo = false`. Se conservan datos históricos y asociaciones. Cancelar `ConfirmDialog` no envía el DELETE.

La mejora no agregó restricciones sobre presupuestos u órdenes de trabajo ni cascadas. El listado depende del estado activo del vehículo, no añade una condición de cliente activo. Por ello, un vehículo activo puede seguir visible después de la baja de su cliente, tal como permite el comportamiento existente.

El registro sigue validando que el cliente esté activo y mantiene la reactivación existente cuando corresponde a una patente inactiva. No se cambiaron los modelos Sequelize ni el esquema de PostgreSQL.

## 7. Archivos modificados por estas mejoras

| Archivo | Cambio |
|---|---|
| `backend/src/controllers/vehiculoController.js` | Agrega `obtenerVehiculos`, con `findAll`, filtro de activos, atributos resumidos y orden por patente. |
| `backend/src/routes/vehiculoRoutes.js` | Registra `GET /` del recurso; conserva las demás rutas. |
| `frontend/src/services/vehiculoService.js` | Incorpora `obtenerVehiculos` y `obtenerPorPatente`, utilizando `api`; mantiene `modificarVehiculo`. |
| `frontend/src/pages/Vehiculos.jsx` | Listado, filtros, operaciones por fila, modales y combobox de clientes. |

Referencias reutilizadas sin modificación: `frontend/src/services/api.js`, `frontend/src/components/ui.jsx`, `frontend/src/index.css` y el patrón visual de `frontend/src/pages/RepuestoInsumo.jsx`.

Se reutilizaron `PageHeader`, `Aviso`, `Dato`, `Patente` y `ConfirmDialog`, y clases `panel`, `field`, `btn`, `tabla tabla-cards`, `modal-fondo`, `modal` y `vacio`. No se importó `AccionesRepuesto` ni se generalizaron sus operaciones.

`clienteService.js` no dispone de un método de listado; el combobox utiliza directamente el cliente HTTP compartido desde la página. No se agregó un servicio, componente o dependencia para el selector.

## 8. Verificaciones realizadas

Resultados registrados durante las implementaciones, sin reejecutarlos para esta documentación:

- Pruebas HTTP con modelo simulado del listado: activos, orden solicitado, resultado vacío y propagación de errores; consulta por patente normalizada con propietario.
- Pruebas de componentes mediante scripts en memoria con jsdom, Testing Library y servicios simulados: listado, filtros individuales/combinados, detalle, alta/edición modal, confirmación/cancelación de baja y recarga.
- Pruebas específicas del combobox final: un solo control, búsqueda por nombre/apellido/DNI, selección por clic y teclado, cierre de lista, invalidación al editar, registro bloqueado sin selección, limpieza al reabrir y payload con documento real.
- Consultas de lectura al backend local: listado y detalle por patente, orden y propietario. También se comprobó que `GET /api/clientes` devuelve activos con los campos esperados.
- ESLint de los archivos frontend modificados, compilación en memoria y revisión de diferencias aprobados.
- Regresión general del frontend durante la reorganización: 261 pruebas aprobadas. La última ejecución general de la sesión, durante SCRUM-25, aprobó 268 pruebas. Estos totales corresponden al conjunto de pruebas, no a una suite específica de Vehículos.

No se crearon archivos permanentes de pruebas para estas mejoras. Los scripts específicos de la página y el selector se ejecutaron en memoria, por lo que no se debe afirmar que esos casos están incorporados a la suite del repositorio.

## 9. Pendientes y aceptación manual

No se ejecutaron altas, modificaciones ni bajas reales de vehículos como parte de estas verificaciones. Falta aceptación visual y funcional en navegador:

1. Abrir Vehículos y comprobar orden, tabla adaptable y estados de carga.
2. Combinar marca/modelo y utilizar búsqueda exacta por patente.
3. Abrir detalle y comprobar propietario.
4. Abrir Nuevo vehículo, buscar por los tres atributos y elegir explícitamente un cliente.
5. Cambiar el texto y confirmar que se deshabilita el registro hasta volver a seleccionar.
6. Cancelar y reabrir para verificar la limpieza del combobox.
7. En un entorno autorizado, registrar, modificar y dar de baja; comprobar recarga y preservación de asociaciones.
8. Revisar teclado, desplazamiento del modal y presentación en escritorio y móvil.

La migración de SCRUM-25 pertenece a Órdenes de Trabajo y no es una migración de este módulo. Su aplicación se documenta en [SCRUM-25](SCRUM-25.md).
