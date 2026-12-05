# SCRUM-24: Tareas y repuestos adicionales en una Orden de Trabajo

Guía de traspaso para el equipo y sus IAs. Estado al **09/11/2026**.

Rama verificada: `SCRUM-24-adicionales-OT`, siguiendo `origin/feature/SCRUM-26-consultar-ot`.
Commit inicial y final de referencia: `61ecc8f` — SCRUM-26: reporte de costos y margen de OT finalizadas.
El árbol de trabajo estaba limpio al comenzar la implementación inicial. En la ronda de correcciones posteriores se recibieron los 22 archivos de SCRUM-24 sin commit y se preservaron. No se hicieron commits, push, merge, rebase, reset ni cambios de rama.

**Estado de entrega:** implementación y pruebas automatizadas realizadas, con correcciones posteriores a una primera ronda manual informada por el usuario sobre las OT #17 y #16 en una DB descartable. Se confirmaron altas, total, etiquetas y bloqueo de una OT finalizada; se corrigieron cantidades y mensajes. La mejora posterior incorpora un combobox de repuestos y agrupación exclusivamente visual de consumos repetidos, a partir del caso informado de OT #15. Quedan pendientes la comprobación manual del descuento exacto de stock, la conservación del presupuesto y la aceptación en navegador de las mejoras de interfaz. La migración NO se aplicó por Codex en bases de aplicación. No se declara aceptación completa. Hay además un hallazgo **nivel C** entre cancelación iniciada (SCRUM-22) y exclusión de canceladas del reporte (SCRUM-26), documentado en las secciones 8 y 11, sin cambios en esas reglas.

## 1. Contexto y objetivo

Historia: «Como encargado de taller, quiero registrar en una Orden de Trabajo las tareas adicionales y los repuestos utilizados que no estaban contemplados inicialmente, para reflejar el trabajo efectivamente realizado y actualizar el costo de la reparación».

SCRUM-21 genera una OT con copias históricas de las líneas del presupuesto aprobado. SCRUM-22 gestiona sus estados y stock original. SCRUM-24 agrega líneas a esas mismas tablas, después de iniciado el trabajo. SCRUM-26 continúa calculando el reporte con todas las líneas de la OT.

El importe mostrado en la OT es el **precio de venta**. Los costos de repuestos se calculan exclusivamente en el reporte de SCRUM-26. No se agregaron columnas de costos ni se cambiaron sus reglas.

Se leyeron `SCRUM-21-22.md`, `SCRUM-26.md`, `GUIA-TRASPASO-SPRINT3-EL-PALOMO.md` y `PREPARACION-ENTORNO-SPRINT3.md`, y se contrastaron con el código. Las instrucciones antiguas de Git y preparación presentes en esos documentos no se ejecutaron.

## 2. Funcionalidad implementada

### Servicios

1. Abrir el detalle de una OT En proceso o En espera.
2. Elegir **Agregar servicio adicional** y seleccionar un servicio activo del catálogo.
3. Ingresar una cantidad entera positiva; se muestran precio unitario y subtotal estimados.
4. Revisar y confirmar el importe.
5. El backend bloquea la OT y el servicio, comprueba el precio vigente y crea una línea histórica independiente.
6. La respuesta incluye el detalle completo con el nuevo total. La pantalla lo actualiza y recarga el listado.

No se admiten trabajos libres. Un servicio adicional no hereda recargos ni descuentos del presupuesto: `recargo_descuento = 0` para esa nueva línea. Las líneas originales conservan sus importes y recargos.

### Repuestos

El flujo es equivalente, identificando la variante por **código + CUIT del proveedor**, mostrando unidad, fraccionabilidad y stock consultado. Un único combobox permite buscar por código, descripción, CUIT o unidad y elegir entre opciones con stock y precio de venta consultados. No agrupa variantes del catálogo ni hace nuevas consultas HTTP al escribir. Se guarda una nueva línea y se descuenta su cantidad **una vez** en la misma transacción. No se fusiona en persistencia con una línea original o con otro adicional del mismo artículo. El detalle puede agrupar visualmente líneas compatibles; cada consumo conserva su propia fila en la API y la base.

Si se necesitan más unidades se confirma otra solicitud con otro UUID. Esto mantiene separados los momentos de consumo y permite que SCRUM-26 reconstruya el costo correspondiente a cada fecha.

### Cambio de precio y respuestas desconocidas

- Se envía `precio_unitario_esperado`, el precio revisado por el usuario.
- Si difiere del vigente, el servidor responde `409 PRECIO_CAMBIADO` con `precio_unitario_actual`, sin agregar líneas ni consumir stock. React muestra el nuevo importe y exige una segunda confirmación con otro UUID.
- Antes de enviar se conserva el cuerpo completo y su UUID v4 en `localStorage`.
- Un timeout, fallo de red o respuesta 500 conserva la misma solicitud. El botón pasa a **Reintentar misma solicitud**.
- Cerrar el formulario conserva la solicitud pendiente; reabrirla la recupera incluso sin acceso al catálogo.
- Si otra persona cerró la OT, el detalle ofrece **Recuperar solicitud de … pendiente**. Se consulta o completa el mismo UUID: una operación ya confirmada responde 200; un alta nueva en estado cerrado se rechaza.
- Un error definitivo 400/404/409 permite corregir, salvo `SOLICITUD_CONFLICTO`, que conserva el identificador para no ocultar un conflicto.

## 3. Reglas de negocio

| Regla | Implementación |
|---|---|
| Estados de alta | Solo En proceso y En espera; estado y ámbito `OrdenTrabajo` comprobados bajo bloqueo de OT. |
| Estados bloqueados | Pendiente, Finalizada y Cancelada. No se cambiaron transiciones. |
| Catálogo | El concepto debe existir y estar activo al confirmar. |
| Cantidad | Número JSON positivo, máximo 99999999.99 y hasta dos decimales. Servicios: enteros. Repuestos: enteros salvo `es_fraccionable = true`. |
| Identidad del artículo | Código exacto y CUIT de 11 dígitos; nunca se consume por código solamente. |
| Unidad | El cliente envía unidad y fraccionabilidad revisadas; un cambio devuelve `UNIDAD_CAMBIADA`. |
| Stock | Se valida bajo `FOR UPDATE`, usando `validarCantidad`, `centesimas` y `decimal` de `utils/stock.js`. Se rechaza saldo insuficiente o incompatible. |
| Precios | El servidor toma `precio_base` o `precio_venta_unidad`; compara en centavos con lo revisado. Se permite precio cero en servicios, coherente con su catálogo. |
| Subtotal | Utilidades existentes `calcularSubtotalServicio` / `calcularSubtotalRepuesto`, sin recargo adicional; se rechaza desborde de DECIMAL(12,2). |
| Históricos | Se congelan nombre/descripción, venta unitaria, cantidad y subtotal de la nueva línea. No se actualizan líneas anteriores. |
| Total | Se obtiene mediante el detalle y `calcularTotales` existentes; no se guarda otra columna de total. |
| Presupuesto | No se escribe presupuesto ni sus detalles. |
| Numeración | Máximo `numero_item` + 1 por OT y por tabla, dentro del bloqueo de OT; índices únicos existentes de SCRUM-21. |
| Atomicidad | UUID, inserción y descuento comparten transacción administrada por Sequelize. Un fallo revierte todo. |

### Idempotencia y concurrencia

Orden de bloqueo del alta: **advisory lock por UUID → fila de OT → fila de catálogo**. El bloqueo de OT es el mismo tipo de bloqueo que usa el cambio de estado. Dos adicionales de la misma OT no asignan el mismo número, y un cierre concurrente se serializa con el alta.

El advisory lock utiliza `pg_advisory_xact_lock(hashtext(:solicitud_id))`, con parámetros enlazados y UUID normalizado a minúsculas. Una colisión de hash solo hace esperar; las solicitudes se comparan por su UUID real.

Se consulta el UUID en **ambas tablas**. La identidad semántica es: tipo de detalle, OT, concepto (clave compuesta para repuesto), cantidad y precio unitario revisado. Cambiar esa identidad devuelve 409 `SOLICITUD_CONFLICTO`. Unidad y fraccionabilidad son precondiciones para un alta nueva, no se vuelven a validar sobre un UUID ya confirmado.

La repetición se reconoce **antes** de comprobar estado o disponibilidad actual: una baja o cierre posterior no causa otro consumo ni impide recuperar el resultado. La respuesta devuelve el detalle **actual** de la OT, con `repetido: true`; no conserva una copia de la antigua respuesta HTTP.

Los índices únicos son por tabla. La exclusión de UUID entre tipos se garantiza en el servicio con el advisory lock y la consulta de ambas tablas, no mediante una restricción SQL entre tablas. Futuras escrituras deben usar este servicio; SQL manual que lo omita no tiene esa garantía global.

### Cancelaciones

- Cancelar o volver antes de confirmar el formulario no envía un POST.
- Cerrar con respuesta desconocida conserva el UUID; no cancela una transacción que pudo haber confirmado.
- Una OT Pendiente no admite adicionales. Su devolución de stock al cancelar sigue siendo la de SCRUM-22.
- Cancelar En proceso o En espera **no devuelve automáticamente** originales ni adicionales. Se mantiene SCRUM-22; lo no utilizado se reingresa por SCRUM-50.
- No se implementaron edición, eliminación o reversión de adicionales ya confirmados.

## 4. Modelos y persistencia

Se reutilizan `DetalleOtServicio` → `detalle_ot_servicios` y `DetalleOtRepuesto` → `detalle_ot_repuestos`.

| Campo nuevo en ambas tablas | Definición |
|---|---|
| `es_adicional` | BOOLEAN NOT NULL DEFAULT FALSE. Las filas anteriores y las copiadas por SCRUM-21 quedan en false. |
| `solicitud_id` | UUID nullable. Cada nuevo adicional tiene un UUID v4; los originales quedan NULL. |

Índices nuevos: `unique_ot_servicio_solicitud` y `unique_ot_repuesto_solicitud`, únicos sobre `solicitud_id`. PostgreSQL permite múltiples NULL para las líneas originales. Se conservaron los índices únicos de `(orden_trabajo_id, numero_item)`, columnas, asociaciones y FK anteriores.

No se agregó otra tabla de detalles ni se cambió `models/index.js`. `createdAt` sigue mapeado a `created_at` y lo genera Sequelize en el momento de insertar la línea, sin copiar la fecha de generación de la OT.

### Migración preparada y orden de instalación

Archivo: `backend/migrations/20261109_scrum24.sql`.

Es aditiva, transaccional y repetible: agrega cuatro columnas mediante `IF NOT EXISTS` y dos índices únicos. No modifica importes, stock, timestamps ni presupuesto de registros anteriores. Tiene `lock_timeout` local de 5 segundos.

**No se aplicó en `taller_palomo_dev`, `taller_palomo_test` ni ninguna base habitual.** Se probó dos veces en una base recién creada y descartable, reconstruyendo primero las tablas sin los nuevos campos y comprobando que una línea anterior quedara intacta.

Para instalar en una base existente, el responsable debe autorizar esa base, respaldarla y revisar el destino. Con la aplicación detenida, ejecutar explícitamente el archivo con `psql`, `ON_ERROR_STOP=1`, y el host, puerto, rol y nombre previamente verificados. Por ejemplo, desde la raíz, reemplazando los marcadores:

```powershell
psql -h HOST_REVISADO -p 5432 -U ROL_REVISADO -d BASE_AUTORIZADA --set ON_ERROR_STOP=1 --file backend/migrations/20261109_scrum24.sql
```

No poner contraseñas en ese comando. Luego iniciar el backend con el mismo destino autorizado. **Aplicar la migración antes de arrancar esta versión sobre tablas antiguas**: `sequelize.sync()` sin alter no agrega columnas, y la creación del nuevo índice tampoco reemplaza esta migración.

La base debe tener previamente las tablas de SCRUM-21/22. El archivo no se incorporó al plan de Sprint 3 porque ese plan todavía no crea presupuestos, estados ni OT. No se cambió el mecanismo general de inicialización. En una instalación nueva, el `sync()` actual crea las tablas con los nuevos atributos; esa conducta ya existía.

## 5. Endpoints

Base: `/api/ordenes-trabajo`. Se conservan íntegramente los endpoints anteriores, con `/historial` y `/reporte-costos` antes de `/:id`.

### POST `/:id/servicios-adicionales`

`id`: entero positivo hasta 2147483647.

```json
{
  "solicitud_id": "b1b08ad2-45d7-4da2-bafd-87475d6c2177",
  "servicio_id": 2,
  "cantidad": 2,
  "precio_unitario_esperado": 1000
}
```

### POST `/:id/repuestos-adicionales`

```json
{
  "solicitud_id": "e23543fb-90e5-4aae-9b94-746d057fe88f",
  "codigo_repuesto": "ACEITE-01",
  "cuit_proveedor": "30000000001",
  "cantidad": 0.25,
  "precio_unitario_esperado": 150,
  "unidad_medida_esperada": "Litro",
  "es_fraccionable_esperado": true
}
```

Ambos reciben los campos indicados como obligatorios. Cantidad y precio son números JSON. No se toma del cliente nombre, descripción, subtotal, stock resultante, `es_adicional` ni fecha. Un POST representa la confirmación; no se exige un campo `confirmado` adicional.

### Respuestas

Alta: **201**. Repetición confirmada: **200**. Ambas:

```json
{
  "success": true,
  "mensaje": "Adicional registrado",
  "repetido": false,
  "data": {
    "id": 7,
    "estado": "En proceso",
    "servicios": [],
    "repuestos": [],
    "totales": { "totalServicios": 0, "totalRepuestosEInsumos": 0, "total": 0 }
  }
}
```

El objeto `data` del ejemplo es abreviado e ilustrativo. La respuesta real es el detalle completo de SCRUM-21/22, con cliente, vehículo, presupuesto, transiciones, historial y todas las líneas. Cada línea incluye además `es_adicional` y `solicitud_id`. En una repetición el mensaje es «El adicional ya estaba registrado».

Error de precio:

```json
{
  "success": false,
  "mensaje": "El precio cambió. Revise el nuevo importe y vuelva a confirmar.",
  "codigo": "PRECIO_CAMBIADO",
  "precio_unitario_actual": 1200
}
```

| HTTP | Código / caso |
|---|---|
| 400 | `DATOS_INVALIDOS`: ID, UUID, cantidad, identidad, unidad o precio revisado inválidos; subtotal fuera del máximo. |
| 404 | `OT_NO_ENCONTRADA`, `CONCEPTO_NO_DISPONIBLE` (inexistente o inactivo). |
| 409 | `ESTADO_NO_PERMITIDO`, `SOLICITUD_CONFLICTO`, `PRECIO_CAMBIADO`, `PRECIO_INVALIDO`, `UNIDAD_CAMBIADA`, `STOCK_INCOMPATIBLE`, `STOCK_INSUFICIENTE`, `ITEMS_EXCEDIDOS`. |
| 500 | Fallo inesperado: middleware general existente. El cliente conserva el UUID porque el resultado podría haberse confirmado antes de fallar la lectura del detalle. |

Las reglas de cantidades reutilizadas pueden devolver `DATOS_INVALIDOS` desde `utils/stock.js`. No se modificó el manejador global de errores.

## 6. Arquitectura y archivos

### Backend

| Archivo | Responsabilidad |
|---|---|
| `src/middlewares/validarAdicionalOt.js` | UUID, parámetros y cuerpos; validación reutilizada por el servicio; construcción de errores con código. |
| `src/services/adicionalOtService.js` | `agregarServicio`, `agregarRepuesto`; bloqueos, idempotencia, precio, stock, numeración e inserción atómica. |
| `src/controllers/adicionalOtController.js` | Traduce resultados a 201/200 y errores a HTTP. |
| `src/routes/ordenTrabajoRoutes.js` | Registra únicamente los dos nuevos POST. |
| `src/models/DetalleOtServicio.js`, `DetalleOtRepuesto.js` | Campos aditivos e índices de solicitud. |
| `migrations/20261109_scrum24.sql` | Instalación explícita sobre tablas anteriores. |
| `tests/services/adicionalOt.test.js` | Reglas aisladas, sin DB. |
| `tests/controllers/adicionalOt.test.js` | Contratos HTTP y validadores con Supertest. |
| `tests/integration/adicionalOt.postgres.integration.js` | Transacciones y concurrencia reales, migración y reporte. |
| `jest.scrum24.integration.config.js` | Selecciona la nueva integración y toda la integración previa de OT. |
| `scripts/probarScrum24Postgres.js` | Crea una DB local nueva, aleatoria y descartable para correr ambas suites; no reutiliza bases. |
| `scripts/servirScrum24Prueba.js` | API manual sobre una DB descartable explícita; verifica `current_database()`, no ejecuta sync ni DDL. |

`ordenTrabajoService.js` y `reporteOtService.js` **no se modificaron**. La serialización existente ya incluye los atributos nuevos y calcula el total de todas las líneas. No se tocaron `ordenTrabajoConstants.js`, las asociaciones, precios de SCRUM-49 ni arranque de PostgreSQL.

### Frontend

| Archivo | Responsabilidad |
|---|---|
| `components/AdicionalOt.jsx` | Un formulario parametrizado para servicio/repuesto; catálogo, cantidad, revisión, UUID persistido y recuperación. |
| `components/SelectorRepuestoOt.jsx` | Combobox editable sin dependencias nuevas; búsqueda local, opciones con identidad/stock/venta, navegación y relaciones ARIA. No realiza HTTP. |
| `components/RepuestosDetalleOt.jsx` | Proyección visual agrupada por identidad, precio histórico y origen; sumas en centésimas BigInt y expansión nativa de consumos. No muta las líneas. |
| `pages/OrdenesTrabajo.jsx` | Acciones en detalle, identificación de líneas adicionales, integración de la tabla visual y refresco después del alta. Total de la API y pestañas de SCRUM-26 conservados. |
| `services/ordenTrabajoService.js` | `agregarServicio` / `agregarRepuesto` usando el cliente HTTP central existente. |
| `components/AdicionalOt.test.jsx` | Formularios, errores, precio cambiado, cancelación, doble clic y persistencia del UUID. |
| `components/SelectorRepuestoOt.test.jsx` | Búsqueda, ARIA, foco, teclado, selección por CUIT y ausencia de confirmación accidental. |
| `components/RepuestosDetalleOt.test.jsx` | Grupos compatibles/separados, suma exacta de líneas, datos inmutables, originales/adicionales y expansión. |
| `pages/OrdenesTrabajoAdicionales.test.jsx` | Integración formulario-detalle, etiquetas, estados y total/listado actualizados. |
| `services/ordenTrabajoService.test.js` | URLs y cuerpo enviado sin reemplazar el UUID. |

Se reutilizan `getServicios`, `listarRepuestos`, `api.js` y estilos de modal/tabla existentes. No se agregaron dependencias ni se cambiaron lockfiles.

## 7. Interfaz de usuario

Ruta: **Trabajo diario → Órdenes de trabajo → Ver y actualizar**. Iniciar la OT si todavía está Pendiente. En En proceso o En espera aparecen los dos botones de adicionales.

El diálogo reemplaza temporalmente la vista de detalle; al cancelar se vuelve a ella. El usuario selecciona, revisa el subtotal y confirma. Después se ve la etiqueta **Adicional** en la nueva línea, el CUIT en repuestos adicionales y el total recalculado. El texto de stock distingue originales descontados al generar y adicionales descontados al registrarlos.

`localStorage` utiliza `scrum24:pendiente:<OT>:<servicio|repuesto>`. No borrar esa clave para solucionar un timeout: recuperar la solicitud. Ante un conflicto de UUID se requiere revisar el contenido y el resultado en el servidor; no generar otro identificador automáticamente. Si el almacenamiento está corrupto o no permite guardar el UUID, se bloquea el envío.

Los errores de stock/unidad permiten corregir la selección; cerrar y reabrir vuelve a consultar el catálogo. El stock y precio visibles son estimaciones y el backend siempre revalida bajo bloqueo.

### Correcciones posteriores a las pruebas manuales

La causa de la secuencia `1 → 1,01 → 2,01` era la combinación de `type="number"`, `min="0.01"` y `step="1"`. El mínimo es la base de los pasos del input: la serie válida quedaba anclada en 0,01. No era un problema del descuento de stock ni del backend.

| Concepto | `min` / `step` | Validación y mensaje |
|---|---|---|
| Servicio | `1` / `1` | «Ingresá una cantidad entera mayor que 0.» |
| Repuesto no fraccionable | `1` / `1` | «Este repuesto solo permite unidades enteras mayores que 0.» |
| Repuesto fraccionable | `0.01` / `0.01` | «Ingresá una cantidad mayor que 0, con hasta dos decimales.» |
| Cantidad mayor al máximo | Máximo 99999999 para enteros; 99999999.99 para fracciones | «La cantidad máxima permitida es …», con el límite correspondiente. El backend conserva su límite común de 99999999.99: el mayor entero admisible sigue siendo 99999999. |
| Stock insuficiente conocido | Stock consultado, siempre revalidado por servidor | «Stock insuficiente. Disponible: 10 Unidad.» o la cantidad/unidad correspondientes. |

Las flechas de un entero incrementan/decrementan de una unidad y se detienen en **1**, el mínimo positivo permitido. El usuario puede escribir 0 o negativos, pero no avanzar a revisión. Las fracciones se escalonan en centésimas y se detienen en 0,01. No se redondea ni se trunca silenciosamente una cantidad escrita: al pasar de un artículo fraccionable a otro entero, la fracción permanece visible y debe corregirse.

La estimación y la revisión usan la misma validación. Si falta cantidad, es cero, negativa, tiene precisión/fracciones inválidas, supera el máximo o el stock consultado, se muestra **`Subtotal estimado: —`**. No se presenta una cotización negativa ni un cero ficticio. Corregir la cantidad limpia el mensaje anterior y mantiene la selección; volver desde la revisión conserva los datos. La cantidad válida revisada es la misma que se envía como número al servidor. La lógica de confirmación, UUID y reintentos no cambió.

La búsqueda del selector ignora mayúsculas y permite varios términos. Mantiene los índices del catálogo completo, por lo que filtrar no reasigna códigos/CUIT. Escribir una nueva búsqueda limpia la selección confirmada; la cantidad ingresada se conserva. La pantalla informa cuando no hay coincidencias. La etiqueta de revisión conserva solo la identidad del repuesto: no arrastra el precio/stock estimados del selector cuando el servidor exige revisar un nuevo precio. Los dos controles usados en la primera corrección fueron reemplazados por el combobox descrito a continuación.

**Origen de los artículos «Aceite»**: se inspeccionó `backend/tests/integration/adicionalOt.postgres.integration.js`. `crearArticulo` genera `codigo: A${++contador}`, CUIT `30000000001` y descripción «Aceite», reutilizando un contador entre fixtures. Los códigos distintos A11, A13, A18, A22 y A31 observados coinciden con ese patrón de pruebas; compartir descripción no los convierte en el mismo artículo. La consulta plana conserva los artículos activos y sus claves compuestas, sin agrupar por descripción. Esta investigación fue de código; no se consultó ni modificó la DB manual. No se borraron, deduplicaron ni renombraron datos de prueba.

### Selector único y accesibilidad por teclado

Se implementó sin nuevas dependencias: `SelectorRepuestoOt.jsx` reemplaza **Buscar repuesto + Repuesto** por un único campo editable **Repuesto** con `role="combobox"`. Al enfocar/clicar se abre una lista de opciones. Escribir filtra localmente por todos los términos; cada opción muestra código, descripción, CUIT, unidad, stock y venta consultados.

- **Flecha abajo/arriba:** abre y recorre opciones, manteniendo el foco en el campo. El elemento activo se vincula con `aria-activedescendant` y se desplaza a la vista.
- **Home/End con lista abierta:** primera/última opción.
- **Enter con lista abierta:** elige la opción activa, cierra la lista y no envía el formulario. Sin opción activa o coincidencias no confirma nada.
- **Escape:** cierra sin confirmar. **Tab:** cierra y continúa al siguiente control, sin elegir automáticamente.
- **Clic/tacto sobre una opción:** confirma ese código/CUIT. Editar el texto después de elegir invalida la selección anterior, por lo que una búsqueda escrita no equivale a un artículo elegido.

Se usan etiqueta asociada, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `listbox`, `option`, `aria-selected`, ayuda de teclado y estado anunciado con `aria-live`. El texto seleccionado muestra identidad; el formulario conserva sus validaciones y previsualización de stock/unidad/venta. Los servicios continúan usando su selector nativo. No cambió la API ni la lógica de solicitud/UUID. El precio visible es el último consultado: el backend sigue comprobando el vigente al confirmar y exige revisión si cambió.

### Agrupación exclusivamente visual en el detalle

`RepuestosDetalleOt.jsx` recibe `orden.repuestos` y crea una proyección temporal. Clave del grupo: **código exacto + CUIT exacto + precio unitario histórico en centavos + origen (original/adicional)**. Se mantienen separados proveedores, códigos, precios y orígenes distintos; `150`, `150.0` y `150.00` representan el mismo precio. Si falta clave, precio o importes/cantidades válidos, se conserva cada fila separada.

El caso comunicado de OT #15 (A7, Aceite, CUIT 30000000001, precio histórico $150; cantidades 2 y 4, subtotales $300 y $600) se presenta como **cantidad 6, subtotal $900**, dentro del grupo Adicional. No se consultó ni modificó esa OT en la base.

Las cantidades y **subtotales ya persistidos** se suman como centésimas enteras con `BigInt`; no se recalcula cantidad × precio ni se modifica ningún importe. También se formatean las sumas sin convertirlas a flotantes. El total general sigue siendo `orden.totales.total` recibido de la API; expandir grupos no recalcula ni duplica ese total.

Cada fila identifica **Original** o **Adicional**, CUIT y precio histórico. Los grupos con varias líneas incluyen **Ver N consumos de …**, un `details/summary` nativo expandible por ratón y teclado. Muestra ítem, origen, descripción histórica, cantidad, subtotal y fecha de cada consumo cuando existe. La descripción principal es la primera del grupo; las descripciones individuales permanecen en la expansión.

No se modifican los objetos recibidos, IDs, UUID, `created_at`, orden de los consumos, persistencia ni endpoints. El reporte SCRUM-26 sigue recibiendo y valuando todas las líneas originales de la base, con sus fechas individuales. La agrupación solo afecta la tabla de repuestos del detalle compartido; no agrupa servicios ni cambia las pestañas/listados de Órdenes, Historial o Reporte.

## 8. Integración con otras historias y cambios compartidos

| Historia | Compatibilidad |
|---|---|
| SCRUM-21 | Se conservan generación, copia de presupuesto, precios originales y momento de descuento original. Las columnas nuevas tienen defaults compatibles. |
| SCRUM-22 | Se conservan DTE, fechas, historial y devoluciones. El adicional usa el bloqueo de la misma fila para coordinar con el cierre. |
| SCRUM-25 | No se encontró implementación ni contrato identificado como SCRUM-25 en esta rama. La OT conserva su ID, asociaciones y forma de detalle. Su responsable debe consumir las líneas y totales de OT, sin reconstruirlos solo desde el presupuesto. No se afirma una integración funcional con código ausente. |
| SCRUM-26 | Todas las líneas siguen en las tablas que ya consulta. Ventas por subtotal y costo por `created_at`/historial de precios se mantienen. Historial, rutas y pestañas preservados. |
| SCRUM-49 | Se leen precios con bloqueo; no se escribe su historial ni se cambian sus reglas. |
| SCRUM-50/51 | Stock por clave compuesta, misma precisión y utilidades. No se usan ingresos positivos para representar consumos ni se cambia su contrato. |

**Cambios de nivel B realizados:**

| Archivo compartido | Qué se conservó / por qué se extendió | Validación |
|---|---|---|
| `backend/src/models/DetalleOtServicio.js` | Campos anteriores, INTEGER de cantidad y todos los importes/índices anteriores; se agregaron flag/UUID para identificar e impedir duplicados. | Migración con línea anterior y generación original, integración de OT y de adicionales. |
| `backend/src/models/DetalleOtRepuesto.js` | Cantidad DECIMAL, venta, timestamps y clave histórica originales; flag/UUID para consumo único. | Stock concurrente, replay, rollback y reporte temporal reales. |
| `backend/src/routes/ordenTrabajoRoutes.js` | Se conservaron todos los métodos/rutas previos y su orden; se conectan los nuevos POST. | Supertest nuevo, historial/reporte aislados y toda integración previa. |
| `backend/tests/integration/ordenTrabajo.postgres.integration.js` | Todos los casos y aserciones anteriores; se amplía solo la guarda para aceptar una DB nueva con formato estricto y destino efectivo coincidente. Permite correr regresión sin borrar `taller_palomo_test`. | Suite previa ejecutada dentro del ejecutor descartable. |
| `frontend/src/pages/OrdenesTrabajo.jsx` | Generación, estados, pestañas y total de la API anteriores; agrega acciones, recovery, flag visual y refresco. La mejora visual delega solo la tabla de repuestos en `RepuestosDetalleOt`. | Pruebas previas de OT/reporte, nuevas de integración React y total inalterado al agrupar/expandir. |
| `frontend/src/services/ordenTrabajoService.js` | Métodos y contratos previos; agrega las dos llamadas necesarias. | Pruebas de cliente HTTP y suite React completa. |

El registro exhaustivo de archivos y clasificación está en `SCRUM-24-REGISTRO-CAMBIOS.md`.

**Nivel C detectado y no ejecutado:** unificar migraciones y `sequelize.sync()` requeriría cubrir también presupuestos/estados/OT e inicialización compartida. Se mantuvo fuera del alcance y se entrega una migración separada.

### Hallazgo manual: cancelación después de consumir — NIVEL C, SCRUM-22/SCRUM-26

El usuario informó que la **OT #17 se canceló desde En proceso después de agregar servicios y repuestos**. El código confirma que SCRUM-22 permite esa transición y no devuelve stock de trabajos iniciados, mientras que SCRUM-26 filtra exclusivamente estado Finalizada. Por tanto, una OT cancelada iniciada puede conservar consumo de repuestos real y quedar fuera del costo y la rentabilidad mostrados. El reporte sigue calculando correctamente su universo de finalizadas, pero no representa todas las pérdidas/consumos del taller. No es un error de inserción ni una razón para devolver stock automáticamente.

La hipótesis de que toda cancelación ocurre antes de empezar no coincide con el DTE implementado. La guía SCRUM-26 ya mencionaba como pendiente considerar canceladas iniciadas; la prueba manual ahora aporta un caso concreto. El alcance económico es una **decisión conjunta de SCRUM-22 y SCRUM-26**. Se conservaron sin modificaciones `ordenTrabajoService.js`, `ordenTrabajoConstants.js`, `reporteOtService.js`, historial de precios, transiciones, cancelación, devolución y filtros/cálculos del reporte.

Alternativas para evaluar en equipo (ninguna implementada):

1. Mantener el reporte de rentabilidad de finalizadas y agregar un reporte separado de consumos/pérdidas de canceladas iniciadas. Es la alternativa con menor impacto en el reporte actual.
2. Ampliar el reporte con una sección o filtro de canceladas iniciadas, distinguiendo consumo, ingreso efectivamente cobrado y pérdida. Debe definirse si hubo cobro parcial; los subtotales de la OT son precios registrados y no acreditan por sí solos un cobro.
3. Revisar el circuito de cierre/cancelación para registrar trabajos parciales, destino de repuestos y cobros/devoluciones explícitos. Requiere revisar SCRUM-22 y su integración contable antes de cambiar el DTE o el stock.

No se elige unilateralmente ninguna alternativa. La primera conserva mejor el contrato actual de SCRUM-26, pero también necesita definición funcional y autorización antes de implementarse.

## 9. Pruebas: comandos, resultados reales y límites

Ejecutadas el 09/11/2026 con Node 24.14.0 y dependencias ya instaladas, sin modificar `.env` ni credenciales. Los resultados de backend y PostgreSQL que siguen corresponden a la implementación inicial: **no se repitieron en la ronda posterior**, porque solo se modificaron interfaz, pruebas React y documentación.

### Backend aislado

Desde `backend`, selección explícita que **no conecta ni destruye datos**:

```powershell
$env:NODE_ENV='test'
$env:DB_NAME='taller_palomo_test'
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/controllers/adicionalOt.test.js tests/services/adicionalOt.test.js tests/services/reporteOt.test.js tests/controllers/ordenTrabajoHistorial.test.js tests/controllers/ordenTrabajoReporte.test.js tests/controllers/repuestoController.test.js tests/services/preciosRepuesto.test.js tests/controllers/preciosRepuestoRoutes.test.js tests/services/consultaStock.test.js tests/services/ingresoStock.test.js tests/database/entorno.test.js tests/services/repuestoGeneral.test.js tests/controllers/repuestoGeneralRoutes.test.js tests/controllers/registroRepuestoRoutes.test.js tests/database/catalogoEjemplo.test.js
```

Resultado: **15 suites, 334 pruebas aprobadas**. Una selección inicial de 5 suites tuvo 83 aprobadas; está incluida en las 334 y no debe sumarse otra vez.

No se ejecutó `npm test` general del backend ni la suite histórica destructiva de Servicios.

### PostgreSQL real en base nueva y descartable

Desde `backend`, en una terminal nueva:

```powershell
$env:DB_ENV_FILE='.env.test'
node scripts/probarScrum24Postgres.js
```

El ejecutor usa el perfil solo para obtener host/puerto/rol/password; crea un nombre **nuevo** `scrum24_<timestamp>_<aleatorio>_test`. Solo permite host local, no reutiliza un nombre existente, establece explícitamente el destino de Jest y cada suite compara `current_database()` antes de `sync({ force: true })`.

Se conserva la DB descartable para inspección posterior. No se borra ninguna DB al terminar. En esta tarea se crearon:

- `scrum24_1794232225355_505129a9_test`: primera ejecución, **48 aprobadas**.
- `scrum24_1794234267131_bc1560ea_test`: ejecución final, **2 suites y 50 pruebas aprobadas** (incluye toda la integración previa de OT).

Las suites ejercitan:

- Servicios/repuestos, históricos, total actualizado y presupuesto intacto.
- Todos los estados, fraccionabilidad, stock y catálogo no disponible.
- Múltiples solicitudes con el mismo UUID y consumo único, incluso después de cerrar y dar de baja.
- UUID conflictivo entre OT o tipos; numeración de altas simultáneas.
- Consumo concurrente desde distintas OT, sin stock negativo; cierre concurrente.
- Rollback real si falla el consumo tras insertar; reintento posterior exitoso.
- Fallo de respuesta posterior al COMMIT y recuperación sin otro consumo.
- Mismo código en dos proveedores, sin mezclar stock.
- Precio cambiado que exige revisión y conservación del precio de venta aceptado.
- `created_at` distinto para original y adicional, cambio de costo por SCRUM-49 entre ambas líneas y reporte/historial finales con ambos importes.
- Aplicación repetida de migración sobre tablas anteriores, sin cambiar la línea ya guardada.
- Toda la regresión PostgreSQL previa de SCRUM-21/22/26.

Los mensajes 500 de los fallos inducidos de rollback/respuesta son deliberados: se comprueba que la DB conserve exactamente el resultado esperado.

### Frontend y verificaciones estáticas

Desde `frontend`:

```powershell
npm run test:run
npm run build
npm run lint
node node_modules/eslint/bin/eslint.js src/components/AdicionalOt.jsx src/components/AdicionalOt.test.jsx src/pages/OrdenesTrabajo.jsx src/pages/OrdenesTrabajoAdicionales.test.jsx src/services/ordenTrabajoService.js src/services/ordenTrabajoService.test.js
```

| Verificación | Resultado real |
|---|---|
| Frontend completo, implementación inicial | **12 archivos, 215 pruebas aprobadas**, cliente HTTP simulado. Resultados de la corrección posterior, debajo. |
| Build Vite | Aprobado. |
| ESLint de archivos nuevos/modificados de SCRUM-24 | Aprobado, sin errores. |
| ESLint global | Falla por error previo `react-hooks/set-state-in-effect` en `VehiculoEditForm.jsx:20`. Ese archivo no se modificó. |
| `git diff --check` | Aprobado en las revisiones realizadas. |

Las pruebas React cubren selección, validaciones, confirmación, cancelación, doble clic, errores, nuevo precio, recuperación sin catálogo, fallo de almacenamiento, UUID conservado y fallback de generación segura, etiquetas y actualización del total/listado. Se ejecutaron también las pruebas existentes de Órdenes y Reporte de costos.

### Regresión de las correcciones posteriores

Se extendió únicamente `frontend/src/components/AdicionalOt.test.jsx`. Las nuevas pruebas verifican pasos enteros/fraccionarios y sus mínimos, rechazo de cero/negativos/fracciones/precisión/máximo, mensajes específicos, subtotal ausente con cantidad inválida o stock insuficiente, corrección de cantidad, cambio entre tipos de artículo, selección enriquecida, búsqueda y conservación de identidad. Se mantienen las pruebas previas de UUID, reintentos e idempotencia del formulario. También se cubre que el precio anterior del selector no aparezca como vigente al revisar un precio nuevo.

**Alcance de las pruebas de flechas:** jsdom no ejecuta el comportamiento nativo de ArrowUp/ArrowDown al simular teclas. Se ejercitan `HTMLInputElement.stepUp()` / `stepDown()` y el evento `input` en el control real renderizado, y se comprueba además la cantidad revisada/enviada por React. Esto verifica la base/paso nativos y su sincronización con el estado; no sustituye la aceptación manual de flechas y teclado en Chrome.

Desde `frontend` se ejecutó primero:

```powershell
npm run test:run -- src/components/AdicionalOt.test.jsx src/pages/OrdenesTrabajoAdicionales.test.jsx src/pages/OrdenesTrabajo.test.jsx src/components/ReporteCostosOt.test.jsx src/services/ordenTrabajoService.test.js
```

Resultado intermedio: **5 archivos, 88 pruebas aprobadas**. Luego se agregó la regresión del precio en la etiqueta de revisión y se ejecutó la suite completa. **Resultado final: 12 archivos, 240 pruebas aprobadas**, incluidas **25 regresiones nuevas** sobre las 215 anteriores. No sumar las ejecuciones intermedias como casos distintos.

```powershell
npm run test:run
npm run build
node node_modules/eslint/bin/eslint.js src/components/AdicionalOt.jsx src/components/AdicionalOt.test.jsx src/pages/OrdenesTrabajo.jsx src/pages/OrdenesTrabajoAdicionales.test.jsx src/services/ordenTrabajoService.js src/services/ordenTrabajoService.test.js
```

Los tres comandos finalizaron correctamente. `git diff --check` también pasó. No se repitió el lint global; su error previo en `VehiculoEditForm.jsx:20` continúa fuera de esta corrección, y el archivo se conserva intacto. La comparación SHA-256 de los 22 archivos recibidos confirma cambios únicamente en `AdicionalOt.jsx`, su test y estos dos documentos; los otros 18 archivos conservan su contenido inicial.

No se ejecutaron pruebas PostgreSQL, el ejecutor descartable, migraciones ni operaciones SQL en esta ronda. Se conservaron las OT manuales #16/#17 y todos los fixtures existentes.

### Verificación de selector único y grupos visuales

Se agregaron `SelectorRepuestoOt.test.jsx` y `RepuestosDetalleOt.test.jsx`, se adaptó la suite del formulario al control único y se amplió `OrdenesTrabajoAdicionales.test.jsx`. La selección de regresión incluye también las suites previas de Órdenes, Reporte de costos y cliente HTTP:

```powershell
# Desde frontend
npm run test:run -- src/components/SelectorRepuestoOt.test.jsx src/components/RepuestosDetalleOt.test.jsx src/components/AdicionalOt.test.jsx src/pages/OrdenesTrabajoAdicionales.test.jsx src/pages/OrdenesTrabajo.test.jsx src/components/ReporteCostosOt.test.jsx src/services/ordenTrabajoService.test.js
npm run build
node node_modules/eslint/bin/eslint.js src/components/SelectorRepuestoOt.jsx src/components/SelectorRepuestoOt.test.jsx src/components/RepuestosDetalleOt.jsx src/components/RepuestosDetalleOt.test.jsx src/components/AdicionalOt.jsx src/components/AdicionalOt.test.jsx src/pages/OrdenesTrabajo.jsx src/pages/OrdenesTrabajoAdicionales.test.jsx
```

Los casos verifican: búsqueda por todos los campos, separación de proveedores, selección exacta por teclado, relaciones ARIA/foco, Escape/Tab sin confirmar, ausencia de coincidencias y UUID estable ante timeout; agrupación 2 + 4 = 6 / $900, centésimas exactas, subtotales persistidos, claves/precios/orígenes distintos, objetos congelados, expansión/contracción y total general de la API sin cambios. No se ejecutó PostgreSQL: todo es React con API simulada.

**Resultado final de esta ronda:** **7 archivos, 110 pruebas aprobadas**. Build y ESLint selectivo de los ocho archivos de implementación/pruebas tocados: aprobados. `git diff --check`: aprobado. Las 240 anteriores corresponden a la ronda de cantidades; no se presenta esta selección como ejecución nueva de toda la suite frontend.

La primera ejecución tuvo 109 aprobadas y una aserción fallida de expansión: jsdom conserva los nodos dentro de `details` cerrado. Se corrigió el test para comprobar visibilidad y atributo `open`, en vez de exigir ausencia del nodo; la ejecución final completa de la selección dio 110/110. No hizo falta cambiar el componente para resolverlo.

Se compararon hashes de todos los archivos recibidos y backend versionado: **115 archivos de backend sin cambios**, seis archivos existentes modificados (los dos documentos, formulario/test y página/test) y cuatro nuevos de frontend. `ReporteCostosOt.jsx`, dependencias y lockfiles también conservan su contenido. En el archivo compartido `OrdenesTrabajo.jsx` esta ronda solo agrega un import y reemplaza la tabla de repuestos por el componente de presentación; generación, estados, total API y pestañas siguen iguales. Ver registro de nivel B en `SCRUM-24-REGISTRO-CAMBIOS.md`, sección 7.

### Validación manual: historial y resultados comunicados por el usuario

Se levantaron temporalmente Vite y una API con `servirScrum24Prueba.js` conectada a la primera DB descartable, sin sincronizar ni alterar su esquema. El navegador integrado informó `The browser access host is unavailable`; el acceso nativo a Chrome terminó con `Computer Use app approval timed out`. **No se llegó a interactuar con la página ni se aprobó revisión visual de escritorio/móvil.** Los procesos temporales se detuvieron al finalizar.

Ese párrafo describe la limitación de la implementación inicial de Codex. Posteriormente el **usuario realizó e informó una primera ronda manual en React**, usando las OT #17 y #16 en una DB descartable de SCRUM-24:

| Comprobación informada | Resultado |
|---|---|
| Servicio adicional de $1.000 y repuesto A11 de $150 en OT #17 | Altas correctas. |
| Total OT #17 | Pasó de $1.340 a $2.490. |
| Identificación | Las líneas muestran «Adicional». |
| Finalizar OT #16 y consultar reporte | La OT aparece en el reporte. |
| Alta en OT finalizada | Bloqueada. |
| Cantidades inválidas | Rechazadas, con mensajes mejorables; se corrigieron en esta ronda. |
| Cancelar OT #17 desde En proceso | Permitido; revela el hallazgo nivel C de la sección 8. |

Se registra como evidencia comunicada por el usuario, no como recorrido repetido por Codex. En esta ronda no se restableció ni modificó la DB utilizada. **Siguen pendientes manualmente el descuento exacto de stock y la conservación del presupuesto original**, además de repetir cantidades/selector después de estas correcciones.

Para continuar esa aceptación, seleccionar explícitamente una de las DB descartables anteriores en una terminal nueva:

```powershell
# Desde backend. No usar este script sobre una base de aplicación.
$env:DB_ENV_FILE='.env.test'
$env:DB_NAME='NOMBRE_EXACTO_DE_LA_DB_DESCARTABLE_CREADA'
node scripts/servirScrum24Prueba.js
# Desde frontend, otra terminal:
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Para completar la aceptación, volver a verificar flechas enteras/fraccionarias, mensajes, subtotal inválido y búsqueda después de estas correcciones. Comprobar de forma explícita stock antes/después y presupuesto/detalles sin cambios; repetir con artículo fraccionable, precio cambiado y respuesta perdida. Revisar navegación con teclado y formulario en escritorio/móvil. **Estos puntos no se presentan como aprobados por el resultado parcial comunicado.** No reiniciar la DB que contiene las OT manuales: el ejecutor de integración crea siempre una base nueva.

## 10. Problemas conocidos y tareas futuras

1. **Migraciones vs sync preexistentes:** preparar toda la base desde cero por el CLI de Sprint 3 no instala OT. No se resolvió esa deuda. Esta migración exige OT previa y aplicación explícita en bases existentes.
2. **Aceptación manual parcial:** se registró la ronda del usuario; faltan stock exacto, presupuesto intacto, aceptación de cantidades/combobox/grupos expandibles, lector de pantalla, teclado y viewport móvil. Las pruebas React con jsdom no certifican esas comprobaciones manuales.
3. **Lint general previo:** `VehiculoEditForm.jsx:20`; corregirlo corresponde a su responsable, fuera de esta historia.
4. **Idempotencia por navegador:** la solicitud pendiente vive en `localStorage` del origen. Otro dispositivo o borrar el almacenamiento pierde ese registro local; revisar el detalle y el UUID persistido antes de intentar una nueva alta por una respuesta desconocida.
5. **Un UUID por operación:** dos solicitudes intencionalmente distintas con diferentes UUID pueden crear dos líneas del mismo concepto. El bloqueo local evita doble clic, no interpreta intenciones entre dispositivos.
6. **Escrituras externas:** la garantía de UUID global entre tablas requiere pasar por el servicio de adicionales. Los índices SQL por sí solos protegen cada tabla.
7. **Importes:** se reutilizan los cálculos monetarios del proyecto. No se reescribió el redondeo global ni SCRUM-26.
8. No se incluyeron edición/eliminación, tareas libres, usuarios responsables, facturación, impresión o aprobación adicional del cliente: están fuera del alcance acordado.
9. **NIVEL C — canceladas iniciadas fuera del reporte:** una cancelación posterior al consumo conserva stock descontado y queda excluida del reporte de finalizadas. Decisión funcional pendiente entre SCRUM-22 y SCRUM-26; ver sección 8. No corregir devolviendo stock o modificando el reporte sin autorización.

Las regresiones de los contratos existentes pasaron. La ronda manual confirmó la brecha de cobertura económica de canceladas iniciadas descrita como nivel C; no se cambió unilateralmente ninguna regla. SCRUM-25 requiere validación cuando exista su implementación. La instalación autorizada en bases del equipo y la aceptación manual restante siguen pendientes.

## 11. Decisiones para validar con el equipo

Las reglas de SCRUM-24 de la consigna quedaron implementadas. No hay una nueva regla de cantidad, precio o stock por decidir para estas correcciones de interfaz.

El equipo debe decidir **cómo representar el consumo y resultado económico de OT canceladas con trabajo iniciado**, incluyendo la posibilidad de cobros parciales. Evaluar las tres alternativas de la sección 8 con los responsables de SCRUM-22/26. La OT #17 aporta un caso manual concreto. No se modifican transiciones, cancelación, devoluciones ni reporte hasta obtener autorización explícita sobre la regla elegida.

También queda coordinar **el destino y la ventana autorizada para aplicar la migración** en cada base existente y completar la aceptación manual restante. La integración con SCRUM-25 se revisará con su responsable cuando se disponga de su código/contrato. La deuda de inicialización general continúa fuera de SCRUM-24.

## 12. Contexto listo para futuras IAs

```text
Proyecto Taller Mecánico El Palomo, PERN. Leer docs/SCRUM-21-22.md, docs/SCRUM-26.md,
docs/SCRUM-24.md y docs/SCRUM-24-REGISTRO-CAMBIOS.md antes de modificar OT.
Rama de entrega SCRUM-24-adicionales-OT, referencia 61ecc8f; cambios sin commit.

SCRUM-24 usa adicionalOtService.js, adicionalOtController.js y validarAdicionalOt.js.
POST /api/ordenes-trabajo/:id/servicios-adicionales y /repuestos-adicionales.
Solo altas En proceso / En espera. No cambiar el DTE ni la devolución/descuento originales.
Reutilizar DetalleOtServicio/DetalleOtRepuesto: es_adicional false por defecto y solicitud_id UUID
único nullable. Nuevas líneas true, UUID v4, históricos de venta y fecha real de inserción.
No crear columnas de costo ni modificar reporteOtService.js/historial SCRUM-49.
Reporte SCRUM-26 ya incluye adicionales y valúa costo por created_at de cada detalle.

Alta: advisory lock UUID -> OT FOR UPDATE -> catálogo FOR UPDATE -> INSERT -> consumo de stock,
todo en una transacción. Stock con utils/stock.js; nunca negativo. Numerar bajo bloqueo de OT.
Consultar UUID en ambas tablas. Un replay confirmado se reconoce antes de validar estado/activo.
Mismo UUID con otra OT/tipo/concepto/cantidad/precio => 409, nunca otra alta.
Precio revisado diferente del vigente => 409 PRECIO_CAMBIADO, devolver precio_unitario_actual,
pedir nueva confirmación. Unidad/fraccionabilidad también se validan al confirmar repuestos.

React: AdicionalOt.jsx, integrado de forma pequeña en OrdenesTrabajo.jsx. Conserva UUID/cuerpo
en localStorage antes del POST y tras red/500. No reemplazar UUID de resultado desconocido.
No borrar una solicitud pendiente para esconder un error. Se puede recuperar aun con OT cerrada.
Conservar las pestañas de Historial/Reporte y sus rutas antes de /:id.
Cantidades: min/step 1/1 para enteros y 0.01/0.01 para fraccionables. No combinar min 0.01
con step 1: causa saltos a 1.01. Validar la misma cantidad que se muestra/envía; no redondearla.
Cantidad inválida => subtotal —, mensajes por tipo/motivo y sin pasar a revisión.
SelectorRepuestoOt.jsx: único combobox de repuestos con código/descripción/CUIT/unidad, stock y venta.
Escribir invalida selección; solo elegir confirma código/CUIT. Flechas/Home/End, Enter, Escape y Tab.
No mezclar variantes del catálogo. Servicios conservan select nativo. Sin APIs/librerías nuevas.
RepuestosDetalleOt.jsx: agrupación SOLO visual por código + CUIT + precio histórico + origen.
Sumar cantidades y subtotales persistidos con BigInt en centésimas. No recalcular cantidad × precio.
Originales y adicionales, proveedores/códigos/precios distintos quedan separados. Expandir conserva
cada ítem/fecha/importe. No mutar orden.repuestos ni IDs/UUID/created_at. Total general = API.
OrdenesTrabajo.jsx solo delega su tabla de repuestos: cambio B de presentación, sin tocar estados,
generación, pestañas ni reportes. Preservar SCRUM-26 calculando sobre filas individuales de la DB.
Los A<n> «Aceite» provienen del patrón de fixtures; no borrarlos ni fusionarlos por descripción.

Migración 20261109_scrum24.sql preparada, no aplicada en bases de aplicación. Requiere tablas OT
previas; no está en el CLI Sprint 3 porque falta allí el esquema OT. No arreglar globalmente esa
deuda ni ejecutar force/alter/DROP/TRUNCATE sobre bases habituales.

Pruebas: seleccionar las suites seguras documentadas. Integración real exclusivamente con
scripts/probarScrum24Postgres.js, que crea una DB local nueva scrum24_<timestamp>_<random>_test
y verifica el destino efectivo antes de toda sincronización destructiva. No correr npm test global
del backend ni reutilizar taller_palomo_test sin comprobar su carácter descartable.

El usuario probó OT #17/#16 en DB descartable: altas, total, etiquetas y bloqueo de finalizada
correctos. No modificar ni restablecer esa DB. Pendiente manual: stock exacto, presupuesto intacto,
aceptación de cantidades/selector corregidos, teclado/móvil. Migración en base equipo y SCRUM-25
también pendientes. No repetir PostgreSQL destructivo si solo se modifica interfaz.
NIVEL C confirmado: #17 se canceló En proceso tras consumir; SCRUM-22 no devuelve stock y
SCRUM-26 excluye canceladas. Hay consumos fuera del reporte; debe decidirlo el equipo.
No modificar estados, cancelación, devoluciones, cálculo/filtros del reporte ni historial de precios
sin autorización explícita. Alternativas en sección 8; no asumir que subtotal de OT es cobro real.
No declarar cerrada la historia antes de la aceptación pendiente.
No commit/push/merge/rebase/reset/cambio de rama salvo nueva instrucción explícita.
```
