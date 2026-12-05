# SCRUM-24 — Registro de cambios y notificación al equipo

Fecha: 09/11/2026. Rama: `SCRUM-24-adicionales-OT`. Base: `61ecc8f`.
La implementación inicial partió de un árbol limpio. Las correcciones de cantidades recibieron 22 archivos sin commit y los preservaron. La mejora de selector y agrupación visual conserva esos cambios y agrega cuatro archivos de frontend (sección 7). Todos los cambios de esta entrega siguen sin commit ni stage.

**Aviso para los demás integrantes:** hay seis archivos compartidos modificados (nivel B), dos columnas nuevas por tabla de detalle y una migración que debe aplicarse explícitamente antes de usar esta versión sobre tablas anteriores. No se modificaron las transiciones, el consumo/devolución original de stock, el presupuesto aprobado ni el reporte de costos.

Referencia funcional y de instalación: [SCRUM-24.md](SCRUM-24.md).

## 1. Archivos exclusivos de SCRUM-24 — cambios realizados

Rutas relativas a la raíz del repositorio.

| Archivo | Tipo | Nivel | Descripción | Motivo | Historia afectada | Prueba utilizada |
|---|---|---|---|---|---|---|
| `backend/src/services/adicionalOtService.js` | NUEVO | A | Altas transaccionales de servicios/repuestos, bloqueo, precio vigente, numeración, stock e idempotencia global por UUID. | Agregar líneas sin alterar SCRUM-21/22. | 24; integración 21/22/26 | `tests/services/adicionalOt.test.js` e integración PostgreSQL nueva. |
| `backend/src/middlewares/validarAdicionalOt.js` | NUEVO | A | Validación HTTP y reutilizable de cuerpo, ID, UUID, cantidades, identidad y unidad. | Rechazar entradas inválidas antes de escribir. | 24 | Pruebas de servicio y controlador nuevas. |
| `backend/src/controllers/adicionalOtController.js` | NUEVO | A | Respuestas 201/200, errores coherentes y devolución de precio actualizado. | Conectar servicio con HTTP sin ampliar el controlador previo. | 24 | `tests/controllers/adicionalOt.test.js` y Supertest con DB real. |
| `backend/migrations/20261109_scrum24.sql` | NUEVO | A | Cuatro columnas en total y dos índices únicos, aditivos y transaccionales. | Persistir flag/UUID en tablas existentes sin reinicializar datos. | 24; persistencia compartida con 21/22 | Migración repetida sobre esquema anterior y línea conservada en PostgreSQL descartable. |
| `backend/tests/services/adicionalOt.test.js` | NUEVO | A | Reglas, históricos, estados, precios, cantidades, stock, fracciones, replay/conflicto y fallos, con mocks. | Validar lógica sin tocar DB. | 24 | Incluida en la selección de 334 pruebas aprobadas. |
| `backend/tests/controllers/adicionalOt.test.js` | NUEVO | A | Supertest para validadores, nuevas rutas, códigos HTTP y errores. | Verificar contrato API. | 24 | Incluida en la selección de 334 aprobadas. |
| `backend/tests/integration/adicionalOt.postgres.integration.js` | NUEVO | A | Migración, concurrencia, rollback, consumo único, fallo tras COMMIT, presupuesto y reporte histórico reales. | Verificar garantías que los mocks no prueban. | 24, regresión 21/22/26/49 | Ejecución con el ejecutor PostgreSQL descartable; resultados en SCRUM-24.md. |
| `backend/jest.scrum24.integration.config.js` | NUEVO | A | Selección de integración nueva y suite anterior de OT. | Ejecutar regresión junto con adicionales. | 24 y regresión 21/22/26 | Ejecutor PostgreSQL descartable. |
| `backend/scripts/probarScrum24Postgres.js` | NUEVO | A | Crea una DB local aleatoria nueva, no reutilizada, y ejecuta ambas suites con destino explícito. | Evitar destruir datos de bases habituales o de taller_palomo_test. | 24 y regresión OT | Dos ejecuciones reales, creación de DB propia y verificación de `current_database()`. |
| `backend/scripts/servirScrum24Prueba.js` | NUEVO | A | API temporal para inspección manual; admite solo nombres descartables de SCRUM-24, sin sync ni DDL. | Preparar aceptación manual segura sobre fixtures. | 24 | Servidor inicial verificado; ronda manual del usuario y pendientes en la sección 6. |
| `frontend/src/components/AdicionalOt.jsx` | NUEVO | A | Formulario, catálogo activo, cantidad, estimación, revisión, precio cambiado y UUID persistido/recuperado. Incluye correcciones posteriores de pasos, mensajes, subtotal y búsqueda. | Implementar el flujo del encargado sin ampliar toda la página de OT. | 24 | `AdicionalOt.test.jsx` y `OrdenesTrabajoAdicionales.test.jsx`, build y ESLint selectivo; resultados posteriores en sección 6. |
| `frontend/src/components/AdicionalOt.test.jsx` | NUEVO | A | Selección, confirmar/cancelar, errores, UUID y precio; se agregan pasos nativos, mensajes por concepto, subtotal inválido, corrección y búsqueda. | Verificar formulario y regresiones manuales detectadas. | 24 | Suite inicial: 215 aprobadas; resultado actualizado en sección 6. |
| `frontend/src/pages/OrdenesTrabajoAdicionales.test.jsx` | NUEVO | A | Integración detalle/formulario, estados, marca visual, CUIT, total y listado actualizado. | Comprobar el punto de integración con pantalla anterior. | 24, 22, 26 | Suite frontend inicial: 215 aprobadas; repetida en la ronda posterior (sección 6). |
| `frontend/src/services/ordenTrabajoService.test.js` | NUEVO | A | Verifica URLs y cuerpo exacto de los dos POST nuevos. | Mantener UUID y contrato HTTP. | 24 | Suite frontend inicial: 215 aprobadas; repetida en la ronda posterior (sección 6). |
| `frontend/src/components/SelectorRepuestoOt.jsx` | NUEVO | A | Unifica búsqueda/selección en combobox editable con ARIA, teclado y opciones por código/CUIT. | Elegir variantes exactas desde un único control, sin nuevas librerías ni API. | 24 | `SelectorRepuestoOt.test.jsx`, formulario e integración por teclado; resultados sección 7. |
| `frontend/src/components/SelectorRepuestoOt.test.jsx` | NUEVO | A | Búsqueda por campos, variantes, relaciones ARIA, foco, teclado y no confirmación accidental. | Verificar el nuevo selector accesible. | 24 | Selección de pruebas frontend de la sección 7. |
| `frontend/src/components/RepuestosDetalleOt.jsx` | NUEVO | A | Agrupación exclusivamente visual por identidad, precio histórico y origen; suma de centésimas BigInt, etiquetas y expansión. | Reducir filas repetidas sin modificar consumos persistidos ni total. | 24; detalle leído desde 22/26 | `RepuestosDetalleOt.test.jsx` y prueba de total general en la pantalla. |
| `frontend/src/components/RepuestosDetalleOt.test.jsx` | NUEVO | A | Grupos compatibles/separados, suma exacta, inmutabilidad, originales/adicionales y expansión. | Proteger históricos y presentación de totales. | 24 | Selección de pruebas frontend de la sección 7. |
| `docs/SCRUM-24.md` | NUEVO | A | Traspaso de alcance, reglas, arquitectura, instalación, API, pruebas, límites y contexto para IAs. | Continuidad del equipo sin depender del chat. | 24 e integración OT | Contrastado con código, salidas reales y diff final. |
| `docs/SCRUM-24-REGISTRO-CAMBIOS.md` | NUEVO | A | Registro de archivos, niveles, justificación y cambios no ejecutados. | Hacer visibles los impactos compartidos. | 24 e integración OT | Comparación con `git status --short` y `git diff`. |

## 2. Archivos compartidos — cambios de integración realizados

| Archivo | Tipo | Nivel | Descripción | Motivo | Historia afectada | Prueba utilizada |
|---|---|---|---|---|---|---|
| `backend/src/models/DetalleOtServicio.js` | MODIFICADO | B | Agrega `es_adicional` false por defecto, `solicitud_id` nullable e índice único. Conserva todos los campos, cantidad INTEGER, importes y restricción de ítem anteriores. | Identificar las líneas e idempotencia usando el detalle ya existente. | 24; estructura leída por 21/22/26 | Generación original, migración con fila conservada e integración de adicionales; regresión OT completa. |
| `backend/src/models/DetalleOtRepuesto.js` | MODIFICADO | B | Mismos campos/índice nuevos; conserva cantidad DECIMAL, venta histórica, timestamps, identidad y unicidad de ítem. | Hacer persistente el consumo único sin crear detalles paralelos. | 24; estructura leída por 21/22/26 | Concurrencia real, rollback, replay y reporte por fecha de cada línea. |
| `backend/src/routes/ordenTrabajoRoutes.js` | MODIFICADO | B | Importa controlador/validador nuevos y registra dos POST. Conserva métodos y rutas anteriores; `/historial` y `/reporte-costos` siguen antes de `/:id`. | Exponer las altas de adicionales. | 24; router compartido con 21/22/26 | Nuevos contratos Supertest, historial/reporte aislados e integración previa completa. |
| `backend/tests/integration/ordenTrabajo.postgres.integration.js` | MODIFICADO | B | Amplía únicamente guardas y mensaje para permitir DB nueva de formato estricto del ejecutor SCRUM-24, comprobando destino efectivo. Conserva todos los casos, aserciones y el uso previo de taller_palomo_test. | Ejecutar las regresiones existentes sin reutilizar ni borrar la base test habitual. | Pruebas 21/22/26 | Suite anterior ejecutada junto con SCRUM-24 contra una DB recién creada. |
| `frontend/src/pages/OrdenesTrabajo.jsx` | MODIFICADO | B | Añade acciones y recuperación en detalle, etiquetas, CUIT y conexión del formulario. En la mejora posterior delega exclusivamente la tabla de repuestos en `RepuestosDetalleOt`. Conserva generación, transiciones, pestañas, respuestas y total general de la API. | Integrar el alta y agrupar visualmente sin tocar el modelo ni la economía. | 24; detalle compartido con 22/26 | Tests previos de Órdenes/Reporte, integración del formulario y total inalterado al agrupar/expandir; build y lint selectivo. |
| `frontend/src/services/ordenTrabajoService.js` | MODIFICADO | B | Agrega `agregarServicio` y `agregarRepuesto`; no cambia firmas ni cuerpos previos. | Usar cliente HTTP central para nuevos endpoints. | 24; servicio compartido con 21/22/26 | Nuevo test de servicio y frontend completo. |

No se realizaron cambios de nivel C. No se agregaron dependencias ni se modificaron `.env`, credenciales o lockfiles.

## 3. Riesgos y cambios significativos detectados, NO ejecutados

Estas filas **no son archivos modificados ni trabajos realizados**.

| Tema / posibles archivos | Nivel | Problema y alcance | Alternativa de menor impacto adoptada | Estado |
|---|---|---|---|---|
| Inicialización global (`backend/src/index.js`, `src/database/*`, migraciones de presupuesto/estados/OT) | C | La guía Sprint 3 dice verificación sin sync, pero el arranque actual sincroniza. El preparador explícito no incluye OT. Resolverlo impactaría 21/22/26 y Presupuestos. | Conservar arranque/plan; entregar SQL aditivo separado con prerrequisito OT instalada. | Sin cambios globales; aplicación en bases existentes pendiente de autorización del responsable. |
| Cancelación iniciada y reporte (`ordenTrabajoService.js`, `ordenTrabajoConstants.js`, `reporteOtService.js`) | C | Caso manual OT #17: cancelada desde En proceso después de adicionales. SCRUM-22 conserva stock consumido y SCRUM-26 excluye canceladas. Hay consumo real fuera del costo/rentabilidad reportados. Cambiarlo afecta las reglas de 22/26. | Conservar reglas actuales mientras el equipo evalúa un reporte separado de pérdidas, una sección de canceladas con cobros reales, o un circuito explícito de cierre parcial. | Hallazgo confirmado por usuario y lectura de código. Decisión pendiente; no se modificó ningún servicio, transición, devolución, cálculo o filtro. |
| Devoluciones o momento de consumo original (`ordenTrabajoService.js`, constantes) | C | Cambiarlo afectaría SCRUM-21/22. | Registrar solo consumo propio de adicionales; conservar cancelación iniciada sin devolución automática. | No ejecutado; código original intacto. |

La prueba PostgreSQL inicial demostró el costo por fecha de cada línea para OT finalizadas. La ronda manual posterior confirmó además la brecha de cobertura de **canceladas iniciadas**: el supuesto de cancelar siempre antes de comenzar no coincide con el DTE. Pasar las regresiones anteriores no resuelve esa decisión económica. Ver alternativas y consecuencias en `SCRUM-24.md`, sección 8. Ninguna alternativa se ejecutó.

## 4. Resultados, problemas y pendientes

- Backend aislado, implementación inicial: **334/334** pruebas, 15 suites. No repetido en correcciones de interfaz.
- PostgreSQL, implementación inicial: primera ejecución **48/48**; ejecución final **50/50**, 2 suites, sobre `scrum24_1794234267131_bc1560ea_test`. No se repitió ni se reinició esa DB en la ronda posterior. Los casos de la primera están incluidos en los 50, no se suman dos veces.
- Frontend inicial: **215/215**, 12 archivos. Las nuevas ejecuciones de las correcciones se detallan en la sección 6.
- Build y ESLint de archivos de SCRUM-24: aprobados.
- ESLint global: error previo en `frontend/src/components/VehiculoEditForm.jsx:20`, sin modificar ese archivo.
- Validación manual: primera ronda del usuario aprobó altas, total, etiquetas y bloqueo de finalizadas en #17/#16. Faltan stock exacto, presupuesto original y aceptación de las correcciones; no se afirma aceptación completa. La falta de acceso al navegador de Codex corresponde al intento inicial, no invalida la evidencia manual comunicada.
- Migración en bases de aplicación: **preparada, no aplicada**. Solo probada en DB nuevas descartables.
- SCRUM-25: no se encontró implementación/contrato en esta rama; pendiente comprobarla cuando esté disponible. No se modificó otra historia para inventar esa integración.
- El hallazgo nivel C de canceladas iniciadas queda pendiente de decisión entre SCRUM-22/26. La aceptación manual restante y la instalación autorizada siguen pendientes; la historia no se declara cerrada.

## 5. Estado de Git y protección del equipo

Se verificó que la rama y el commit iniciales coincidieran con la consigna y que no hubiera cambios anteriores. Se conservaron intactos `ordenTrabajoService.js`, `reporteOtService.js`, `ordenTrabajoConstants.js`, historial/precios SCRUM-49, modelos/asociaciones de presupuesto, `src/index.js` y `ReporteCostosOt.jsx`.

Estado acumulado después de la mejora de selector/agrupación: **20 archivos nuevos y 6 compartidos modificados**, sin stage (26 en total). Antes de esta última mejora eran 16 nuevos y los mismos 6 compartidos. No se hicieron commit, push, merge, rebase, reset ni cambio de rama. Verificar nuevamente `git status` al recibir el trabajo; no ejecutar comandos destructivos para integrarlo.

## 6. Correcciones posteriores a pruebas manuales — 09/11/2026

Esta sección describe la ronda anterior de cantidades/mensajes, que conservó los cambios previos y **solo editó cuatro archivos**, todos propios de SCRUM-24. `MODIFICADO` aquí significa editado respecto de su inicio: siguen siendo archivos nuevos (`??`) respecto de Git porque la implementación inicial aún no tiene commit. Esa ronda no agregó archivos ni cambios B. La mejora siguiente se registra por separado en la sección 7.

| Archivo | Tipo en esta ronda | Nivel | Corrección | Motivo | Historia afectada | Prueba utilizada |
|---|---|---|---|---|---|---|
| `frontend/src/components/AdicionalOt.jsx` | MODIFICADO | A | `min/step` 1/1 para enteros y 0.01/0.01 para fracciones; límites, mensajes por concepto/motivo, subtotal — para cantidad inválida, limpieza de error al corregir; opciones enriquecidas y búsqueda local por identidad/unidad. | El mínimo 0.01 desplazaba los pasos enteros; se cotizaban valores negativos y faltaba contexto para distinguir repuestos. | 24 | Pruebas React de pasos nativos, validaciones, correcciones, selector, identidad y precio; regresiones de UUID y pantalla previa. |
| `frontend/src/components/AdicionalOt.test.jsx` | MODIFICADO | A | Regresiones de cantidades enteras/fraccionarias, cero/negativos/decimales, máximo, mensajes, subtotales, corrección, búsqueda y etiquetas de revisión. | Reproducir problemas manuales y comprobar que no se alteren confirmación ni UUID. | 24 | `npm run test:run` y selección previa de 5 archivos. |
| `docs/SCRUM-24.md` | MODIFICADO | A | Registra causa/corrección, evidencia manual del usuario, origen de fixtures, pruebas y pendientes; desarrolla hallazgo C y alternativas económicas. | Mantener traspaso fiel al estado posterior a las pruebas manuales. | 24; documentación de riesgo 22/26 | Contraste con código, pruebas y consigna manual; no atribuye al agente comprobaciones del usuario. |
| `docs/SCRUM-24-REGISTRO-CAMBIOS.md` | MODIFICADO | A | Distingue cambios de esta ronda, resultados anteriores/actuales y riesgo C no ejecutado. | Preservar trazabilidad y advertir a otros integrantes. | 24; riesgo 22/26 | Inventario y hashes antes/después, estado Git y resultados reales. |

La confirmación y recuperación de UUID conservan su código. El selector sigue usando **código + CUIT**; la búsqueda no agrupa ni borra artículos. Cambiar el filtro limpia la selección para no confirmar un artículo oculto. Los índices de opciones corresponden al catálogo completo, sin cambiar al filtrar. La revisión del precio usa una etiqueta corta de identidad, sin arrastrar venta/stock anteriores del selector.

**Investigación del catálogo:** el fixture `crearArticulo` en `backend/tests/integration/adicionalOt.postgres.integration.js` genera códigos `A${++contador}`, descripción «Aceite» y CUIT `30000000001`. El patrón explica los códigos diferentes observados. Se inspeccionó también la consulta plana: no fusiona por descripción. No se consultó ni modificó la DB manual, no se eliminaron fixtures y no se ejecutó PostgreSQL ni su ejecutor destructivo en esta ronda.

**Evidencia manual aportada por el usuario:** servicio $1.000 y A11 $150; OT #17 de $1.340 a $2.490 y etiquetas «Adicional»; OT #16 finalizada visible en reporte; bloqueo de nuevas altas en finalizadas; rechazo de cantidades inválidas. OT #17 cancelada En proceso después de adicionales: hallazgo C descrito arriba. Estos datos se conservaron sin restablecer la base.

**Pendientes manuales:** descuento exacto de stock, presupuesto original sin cambios, flechas/mensajes/subtotal y selector corregidos en navegador, teclado y viewport móvil. Las pruebas de pasos usan `stepUp()`/`stepDown()` y `input` sobre el elemento real en jsdom, y comprueban revisión/envío; no simulan una inspección visual de Chrome.

Pruebas de esta ronda:

- Selección de OT/adicionales/reporte/cliente HTTP: **5 archivos, 88 aprobadas** antes de agregar el último caso de precio en revisión.
- Suite completa `npm run test:run`: **12 archivos, 240 pruebas aprobadas**, incluidas **25 regresiones nuevas** respecto de las 215 iniciales. Incluye las suites anteriores de Órdenes, Reporte de costos, cliente HTTP y UUID; no sumar el resultado intermedio de 88 otra vez.
- `npm run build`: aprobado.
- ESLint selectivo de los seis archivos React/HTTP de SCRUM-24: aprobado, sin errores. No se repitió el lint global; el error previo de `VehiculoEditForm.jsx:20` queda fuera de alcance y ese archivo no cambió.
- `git diff --check`: aprobado.
- Las **334/50 de backend/PostgreSQL son resultados previos**, no nuevas ejecuciones. No se repitieron porque no cambió el backend.
- Comparación SHA-256 de los 22 archivos recibidos: solo cambian los cuatro de la tabla de esta ronda. Los otros 18 conservan su contenido; no cambió ningún archivo compartido adicional ni se borraron cambios previos.

## 7. Selector único y agrupación visual — 09/11/2026

Se reciben y preservan los 22 archivos de la entrega anterior. Se crean cuatro archivos y se editan seis existentes. No cambian backend, datos, modelos, migraciones, endpoints, UUID, timestamps ni reglas de stock/reporte. No se ejecutó ningún comando PostgreSQL ni migración, y no se modificó la OT #15 de la prueba manual.

| Archivo | Tipo en esta ronda | Nivel | Descripción | Motivo | Historia afectada | Validación |
|---|---|---|---|---|---|---|
| `frontend/src/components/SelectorRepuestoOt.jsx` | NUEVO | A | Campo Repuesto con combobox/listbox, búsqueda por código/descripción/CUIT/unidad, opciones informativas, flechas, Home/End, Enter, Escape y Tab. | Unificar dos controles sin dependencias. | 24 | Pruebas dedicadas de búsqueda/teclado/ARIA y selección exacta integrada. |
| `frontend/src/components/SelectorRepuestoOt.test.jsx` | NUEVO | A | Casos de foco, navegación, ARIA, ausencia de coincidencias y selección de variante. | Prevenir confusión por proveedor y confirmaciones accidentales. | 24 | Selección frontend de esta ronda. |
| `frontend/src/components/RepuestosDetalleOt.jsx` | NUEVO | A | Grupos de código/CUIT/precio histórico/origen; suma de cantidades/subtotales persistidos en BigInt y expansión nativa. | Mostrar el caso 2 + 4 como 6 / $900 sin fusionar persistencia. | 24; presentación de detalle 22/26 | Pruebas dedicadas y prueba de total API inalterado. |
| `frontend/src/components/RepuestosDetalleOt.test.jsx` | NUEVO | A | Grupos, separación por clave/precio/origen, suma decimal, objetos congelados y expansión. | Verificar exactitud y conservación de datos individuales. | 24 | Selección frontend de esta ronda. |
| `frontend/src/components/AdicionalOt.jsx` | MODIFICADO | A | Reemplaza búsqueda y select de repuestos por el nuevo componente; conserva selector nativo de servicios y toda validación/confirmación/UUID. | Integrar el control único con el formulario existente. | 24 | Regresiones previas adaptadas al combobox e integración con timeout/UUID idéntico. |
| `frontend/src/components/AdicionalOt.test.jsx` | MODIFICADO | A | Adapta interacción de repuestos al combobox, manteniendo aserciones de cantidad, precio, stock, errores y UUID. | Preservar las regresiones del formulario con el nuevo control. | 24 | Suite de formulario incluida en esta ronda. |
| `frontend/src/pages/OrdenesTrabajo.jsx` | MODIFICADO | **B** | Importa `RepuestosDetalleOt` y reemplaza solo el render de la tabla de repuestos. | El detalle compartido es el punto requerido para agrupar visualmente. Se conservan total API, estados, generación, botones, pestañas y obtención de datos. | 24; presentación compartida 21/22/26 | Pruebas previas de Órdenes/Reporte más total general inalterado y expansión. |
| `frontend/src/pages/OrdenesTrabajoAdicionales.test.jsx` | MODIFICADO | A | Agrega integración de grupo/total/inmutabilidad y elección de proveedor por teclado con UUID estable ante timeout. | Cubrir la conexión de ambas mejoras con la página real. | 24; regresión de detalle 22/26 | Suite de integración React de esta ronda. |
| `docs/SCRUM-24.md` | MODIFICADO | A | Flujo y arquitectura actuales, clave del grupo, exactitud, teclado, expansión, límites y pruebas. | Traspaso del comportamiento real sin depender del chat. | 24; impacto visual 22/26 | Contraste con implementación, pruebas y revisión del diff. |
| `docs/SCRUM-24-REGISTRO-CAMBIOS.md` | MODIFICADO | A | Distingue cambios propios y compartidos de esta mejora y conserva rondas anteriores. | Notificar el cambio B y las invariantes preservadas. | 24; integración 21/22/26 | Inventario/hash y resultados reales. |

**Cambio B de esta ronda:** `OrdenesTrabajo.jsx`, únicamente la tabla de repuestos del detalle reutilizado por Órdenes/Historial/Reporte. SCRUM-26 conserva sus filas de DB, costo por `created_at`, filtros y cálculos. El total general continúa tomado de `orden.totales.total`, sin sumarle otra vez las filas expandidas. No se tocó el componente de Reporte de costos.

La clave visual añade el origen a código/CUIT/precio para no mezclar originales con adicionales. Cada grupo lleva una etiqueta explícita y la expansión conserva todos los consumos, con ítem, descripción, fecha, cantidad y subtotal. Los datos incompletos se muestran independientes. En el selector, una búsqueda escrita no equivale a selección; modificarla invalida el artículo previo. Ambos mecanismos son locales y no escriben datos ni hacen HTTP adicional.

**Limitaciones:** sin validación manual nueva de navegador/lector de pantalla o viewport móvil. El catálogo sigue siendo el consultado al abrir (el servidor revalida precio/stock al confirmar), y no se agregó paginación/virtualización. Continúan pendientes stock exacto y presupuesto original de la ronda manual previa, e igualmente el hallazgo C de canceladas iniciadas. No se ejecutó ningún cambio C.

**Resultados reales de esta ronda:**

- Comando de selección de siete archivos documentado en `SCRUM-24.md`, sección 9: **110/110 pruebas aprobadas**. Incluye las regresiones existentes de SCRUM-21/22/26 en React, formulario/UUID y las nuevas de combobox/grupos. No equivale a repetir las 240 de la suite completa de la ronda anterior.
- Primera ejecución: 109 aprobadas y una aserción fallida que suponía que `details` cerrado eliminaba su contenido del DOM. Se corrigió la prueba para verificar `open`/visibilidad y se repitió toda la selección: 110 aprobadas. Sin cambios de producto por ese fallo de prueba.
- `npm run build`: aprobado.
- ESLint selectivo de `SelectorRepuestoOt.jsx`/test, `RepuestosDetalleOt.jsx`/test, `AdicionalOt.jsx`/test, `OrdenesTrabajo.jsx` y `OrdenesTrabajoAdicionales.test.jsx`: aprobado, sin errores. El lint global previo de Vehículos no se repitió ni se modificó su archivo.
- `git diff --check`: aprobado.
- Comparación SHA-256: **115 archivos de backend idénticos al inicio de esta ronda**. Se confirmaron exactamente seis archivos existentes editados y cuatro nuevos, sin archivos eliminados. La pantalla `ReporteCostosOt.jsx`, dependencias y lockfiles siguen intactos. La única modificación nueva en código compartido es la delegación visual de la tabla en `OrdenesTrabajo.jsx`.
- Ninguna conexión/operación PostgreSQL, migración, sync ni cambio de datos. Persistencia, IDs/UUID/fechas de consumo, stock e idempotencia conservados. La evidencia de PostgreSQL de rondas anteriores no se presenta como repetida.
- Git: misma rama `SCRUM-24-adicionales-OT`, mismo HEAD `61ecc8f`, sin stage, commit, push, merge ni cambios de rama.
