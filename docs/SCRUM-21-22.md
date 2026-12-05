# SCRUM-21 y SCRUM-22: Orden de Trabajo

Guía para el equipo y para sus IAs. Explica qué se hizo en **Generar Orden de Trabajo** (SCRUM-21) y **Actualizar estado de la Orden de Trabajo** (SCRUM-22), por qué se hizo así y qué tener en cuenta para seguir. Ambas son de la épica SCRUM-9, Gestión de Órdenes.

Estado al 07/11/2026.

> **Para validar en equipo:** esto se desarrolló a partir de los títulos de las tareas de Jira, sin sus criterios de aceptación ni subtareas. Los estados y las reglas de la sección 4 son decisiones de implementación y hay que compararlas con el DTE y lo acordado.

## 1. Idea central

**La OT es el documento más importante del sistema: todo tiene que quedar asociado a ella.** Lo que se agregue de ahora en más sobre el trabajo en un vehículo (facturación, egreso, mecánico asignado, etc.) debería colgar de la OT, no del presupuesto.

Antes el circuito terminaba en el presupuesto aprobado. Ahora sigue:

```
Ingreso → Revisión técnica → Presupuesto → Aprobado → Generar OT → Estados de la OT
(SCRUM-17)   (SCRUM-18)      (SCRUM-19/20)            (SCRUM-21)    (SCRUM-22)
```

Un "ingreso" no tiene tabla propia: es un `Presupuesto` en estado Pendiente y sin líneas de detalle.

## 2. Modelo de datos

```
ordenes_trabajo
 ├─ presupuesto_id (único)  una OT por presupuesto
 ├─ cliente_id
 ├─ vehiculo_id
 ├─ estado_id               tabla estados, ámbito 'OrdenTrabajo'
 ├─ observaciones, fecha_generacion, fecha_inicio_trabajo, fecha_cierre, stock_devuelto
 │
 ├─ detalle_ot_servicios    trabajos a realizar
 ├─ detalle_ot_repuestos    repuestos consumidos
 └─ historial_estados_ot    cada cambio de estado, con fecha y observación
```

| Decisión | Por qué |
|---|---|
| Cliente y vehículo como FK directas, aunque se puedan obtener por el presupuesto | La OT es la raíz de todo. Permite consultar por patente o DNI sin pasar por el presupuesto, y `vehiculos.cliente_id` puede cambiar si el auto cambia de dueño: la OT conserva quién era el cliente. |
| Tablas de detalle propias, copiadas del presupuesto | El presupuesto aprobado es lo que aceptó el cliente y no debe modificarse. Con líneas propias, la OT puede evolucionar (por ejemplo, trabajos adicionales) sin alterarlo. También congela precio y descripción frente a cambios del catálogo. |
| `presupuesto_id` único | Garantiza en la base que un presupuesto no genere dos OT. |
| FK con `RESTRICT` | Una OT no puede perder su trazabilidad por un borrado físico de presupuesto, cliente, vehículo o servicio. |
| Sin FK compuesta hacia `repuestos_insumos` | Sigue el criterio de `DetalleRepuestoInsumo`: la línea guarda su copia de los datos. |
| Motivo, diagnóstico, kilometraje, combustible y estado visual no se copian | Ya están en el presupuesto, no cambian y se devuelven dentro del detalle de la OT. |
| Estados en la tabla `estados`, ámbito `OrdenTrabajo` | Reutiliza el catálogo existente; se crean la primera vez que se usan. **"Pendiente" existe en dos ámbitos: filtrar siempre también por `ambito`.** |

## 3. API

Base: `/api/ordenes-trabajo`

| Método y ruta | Uso |
|---|---|
| `GET /por-generar?patente=&documento=` | Presupuestos aprobados sin OT, con el stock vigente de cada repuesto (`alcanza`). |
| `GET /?estado=&abiertas=true&patente=&documento=` | Listado, más recientes primero. |
| `GET /:id` | Detalle completo: cliente, vehículo, presupuesto, líneas, totales, historial y `transiciones` permitidas. |
| `POST /` | SCRUM-21. Cuerpo: `{ presupuesto_id, observaciones? }`. Devuelve también `advertencias`. |
| `PUT /:id/estado` | SCRUM-22. Cuerpo: `{ estado, observacion? }`. |

- **Errores:** las reglas de negocio responden `{ success: false, mensaje, errores? }`, con 400 para datos inválidos, 404 si no existe y 409 si la regla no lo permite.
- **Presupuestos:** `GET /api/presupuestos/historial` y `/pendientes` ahora incluyen `orden_trabajo_id` en cada fila.

## 4. Reglas de negocio

### SCRUM-21: generar la OT

| Regla | Por qué |
|---|---|
| El presupuesto debe estar **Aprobado** y no tener OT | Es lo que autoriza el trabajo. |
| Vehículo y cliente deben estar activos | No se abre trabajo sobre registros dados de baja. |
| **Una sola OT abierta por vehículo** | Un auto no se atiende en dos órdenes a la vez. Al cerrarse la primera, se puede generar otra. |
| **El stock se descuenta al generar la OT** | Ya estaba definido en `presupuestoController`: presupuestar solo avisa y el descuento ocurre al crear la OT. |
| **Sin stock suficiente no se genera nada** | Es todo o nada, dentro de una transacción. El stock negativo no se permite porque rompería el ingreso de stock (SCRUM-50), que lo rechaza como incompatible. |
| Un repuesto dado de baja se puede consumir si tiene stock | El presupuesto ya fue aprobado y aprobado es un estado final: bloquearlo dejaría al cliente sin OT, y un artículo inactivo ni siquiera admite ingreso de stock. |
| Si un repuesto queda en el mínimo o por debajo, se avisa | Llega en `advertencias` y no bloquea. |

### SCRUM-22: actualizar el estado

```
Pendiente → En proceso ⇄ En espera
               │
               └→ Finalizada (final)

Pendiente, En proceso o En espera → Cancelada (final)
```

| Regla | Por qué |
|---|---|
| Las transiciones viven en el backend (`TRANSICIONES_ORDEN_TRABAJO`) | Es la única fuente de verdad. El detalle devuelve `transiciones` y el frontend solo muestra esos botones. |
| Cada cambio queda en `historial_estados_ot` | Trazabilidad: quedan el estado anterior, el nuevo, la fecha y la observación. |
| Cancelar exige motivo | Una OT cancelada tiene que explicar por qué. |
| `fecha_inicio_trabajo` se guarda solo la primera vez | Retomar desde En espera no pisa el inicio real. |
| `fecha_cierre` se guarda al finalizar o cancelar | Marca el cierre en ambos casos. |
| **Cancelar desde Pendiente devuelve el stock** | El trabajo no empezó: los repuestos siguen en el estante. |
| **Cancelar con el trabajo iniciado no devuelve el stock** | Pudieron usarse. Además, equivocarse en esta dirección es recuperable: lo no usado se reingresa con SCRUM-50, mientras que no existe forma de descontar stock a mano. |

### Concurrencia

Todo ocurre en una transacción con bloqueos `FOR UPDATE`, siempre en el mismo orden: presupuesto, vehículo y repuestos (ordenados por código y CUIT), para evitar interbloqueos. Así, dos solicitudes simultáneas no generan dos OT, no sobregiran un stock compartido ni devuelven el stock dos veces. Hay pruebas específicas para esto.

Las cantidades se calculan con `utils/stock.js` (centésimas con `BigInt`) para evitar errores de redondeo con decimales.

## 5. Frontend

| Decisión | Por qué |
|---|---|
| Sección "Órdenes de trabajo" dentro de "Trabajo diario", con pestañas Órdenes y Generar OT | Es parte de la operación diaria. |
| Inicio suma las columnas "Para generar OT" y "Órdenes en curso" | El tablero ahora cubre el circuito hasta la OT. |
| Al aprobar un presupuesto se navega a Generar OT, filtrado por patente | Es el paso siguiente natural. Sigue el patrón de Ingresos, que al registrar la revisión lleva a Presupuestos. |
| El historial de presupuestos muestra el enlace a la OT o el botón "Generar OT" | Se puede pasar de un documento al otro. |
| "Generar OT" se deshabilita si falta stock y señala qué falta | Evita un intento que va a fallar. El backend lo valida igual, porque el stock pudo cambiar. |
| El botón de la lista dice "Ver" en estados finales y "Ver y actualizar" en los demás | Una OT cerrada ya no admite cambios. |
| Filtro de estado: Todas, Abiertas y cada estado, arrancando en "Abiertas" | Lo habitual es mirar lo que está en curso. |
| Los botones de estado están arriba del detalle | Es la acción principal y abajo quedaba oculta por el scroll. |
| `ConfirmDialog` tiene la prop `textoCancelar` | "Cancelar" al lado de "Sí, cancelar OT" era confuso; en esta pantalla dice "Volver". El valor por defecto no cambia, así que no afecta al resto. |

## 6. Archivos

**Backend (`backend/`)**

| Archivo | Contenido |
|---|---|
| `src/constants/ordenTrabajoConstants.js` | Estados y transiciones (DTE). |
| `src/services/ordenTrabajoService.js` | **Toda la lógica de negocio.** Empezar por acá. |
| `src/controllers/ordenTrabajoController.js` | Traduce a HTTP. |
| `src/middlewares/validarOrdenTrabajo.js` | Validación de entrada. |
| `src/routes/ordenTrabajoRoutes.js` | Rutas. |
| `src/models/OrdenTrabajo.js`, `DetalleOtServicio.js`, `DetalleOtRepuesto.js`, `HistorialEstadoOt.js` | Modelos nuevos. |
| `src/models/index.js`, `src/routes/index.js`, `src/controllers/presupuestoController.js` | Modificados: asociaciones, ruta y `orden_trabajo_id`. |
| `tests/integration/ordenTrabajo.postgres.integration.js`, `jest.ot.integration.config.js` | Pruebas contra PostgreSQL. |

**Frontend (`frontend/src/`)**

| Archivo | Contenido |
|---|---|
| `pages/OrdenesTrabajo.jsx`, `pages/OrdenesTrabajo.test.jsx` | Pantalla y pruebas. |
| `services/ordenTrabajoService.js` | Llamadas a la API. |
| `components/EstadoOt.jsx` | Etiqueta de color por estado. |
| `pages/Dashboard.jsx`, `pages/Inicio.jsx`, `pages/Presupuestos.jsx`, `components/ui.jsx` | Modificados: integración. |

## 7. Cómo probarlo

No hace falta ningún paso manual de base de datos: al iniciar, el backend crea las tablas nuevas con `sequelize.sync()`.

```powershell
# Desde backend
npm ci
npm run dev

# Desde frontend, en otra terminal
npm run dev
```

Para llegar a una OT desde la app: registrá cliente, vehículo, servicio y repuesto; generá un presupuesto en Presupuestos y aprobalo; la app te lleva a Generar OT.

**Pruebas automáticas**

```powershell
# Solo la primera vez: crear la base de pruebas. Usa el servidor y el usuario de backend/.env
createdb -h localhost -p 5432 -U postgres -E UTF8 -T template0 taller_palomo_test

# Desde backend
npm run test:ot:postgres

# Desde backend, no necesitan una base real
npm run test:repuestos
npm run test:entorno

# Desde frontend
npx vitest run
```

Resultados al escribir esta guía: 24 de integración de OT, 116 de repuestos, 45 de entorno y 169 de frontend, todas aprobadas. También se recorrió el circuito en el navegador, en escritorio y mobile, desde aprobar el presupuesto hasta los estados finales. Los presupuestos de esa prueba se crearon por API, sin pasar por las pantallas de ingreso y revisión. **Estas cifras son una foto: volvé a correr las pruebas después de tocar el código.**

> **Advertencia:** `test:ot:postgres` borra y recrea todas las tablas (`sync({ force: true })`). Tiene una protección que solo le permite correr sobre `taller_palomo_test`. No guardes nada en esa base ni corras esta prueba y la app sobre ella al mismo tiempo.

## 8. Antes de seguir: lo que puede romperse

1. **Dependencia con el rediseño del frontend.** `OrdenesTrabajo.jsx` e `Inicio.jsx` usan `components/ui.jsx` y clases de `index.css` del rediseño visual, desarrollado en paralelo. Los cambios de OT tienen que integrarse junto con ese rediseño o no van a compilar.
2. **`sync()` no modifica tablas que ya existen.** Si cambiás una columna de un modelo de la OT, en las bases donde la tabla ya se creó no se va a aplicar sola. Hay que coordinar el cambio con el equipo.
3. **La documentación del Sprint 3 no coincide con el código.** `GUIA-TRASPASO-SPRINT3-EL-PALOMO.md` y `PREPARACION-ENTORNO-SPRINT3.md` dicen que el servidor no crea tablas, pero `src/index.js` usa `sequelize.sync()`. Las migraciones y `schemaContract.js` no incluyen presupuestos, estados ni OT, y por eso la OT tampoco tiene migración: fallaría en una base nueva al referenciar `presupuestos`. Resolverlo implica migrar también el módulo de Presupuestos.
4. **Los nombres de estado están repetidos en el frontend.** Para agregar o renombrar un estado hay que tocar:
   - `ordenTrabajoConstants.js`
   - `OrdenesTrabajo.jsx` (`ESTADOS`, `ESTADOS_FINALES`, `accionDe`)
   - `EstadoOt.jsx`
   - las pruebas
   - las filas ya guardadas en la tabla `estados`, si se renombra uno existente

## 9. Pendiente

**Decisiones para validar con el equipo**
- Nombres de los estados y transiciones, contra el DTE.
- ¿"Entregada" tiene que ser un estado de la OT? Hoy la OT termina en Finalizada, sin registrar la entrega del vehículo.
- Devolución de stock al cancelar (sección 4).

**Limitaciones conocidas**
- Un vehículo con una OT abierta todavía puede registrar un ingreso nuevo y recibir otro presupuesto. Recién se bloquea al generar la segunda OT.
- No se impide dar de baja un vehículo o un cliente con una OT abierta.
- Las líneas de la OT no se pueden editar: no hay trabajos ni repuestos adicionales.
- La OT no tiene mecánico asignado, versión imprimible ni facturación.
- Los cambios de estado no registran quién los hizo, porque el sistema todavía no tiene usuarios reales.
- `backend/.env.example` tiene un valor en `DB_PASSWORD`, aunque se presenta como plantilla sin credenciales. Si es una contraseña real, hay que cambiarla.

## 10. Texto para pasarle a tu IA

```text
Trabajo en "Taller Mecánico El Palomo" (PERN: React + Vite, Express, Sequelize, PostgreSQL).
Leé primero docs/SCRUM-21-22.md, backend/src/services/ordenTrabajoService.js y
backend/src/constants/ordenTrabajoConstants.js.

La Orden de Trabajo es el documento central del sistema: lo nuevo sobre el trabajo en un
vehículo tiene que quedar asociado a la OT, no al presupuesto.

Reglas:
- Respetá las reglas de negocio de la sección 4. Si algo que te pido las contradice, avisame
  antes de cambiarlas. Los estados de la sección 9 todavía están sin validar.
- Las transiciones se definen solo en el backend; el frontend usa las que informa la API.
- Toda operación que toque stock va en una transacción con bloqueo FOR UPDATE, respetando el
  orden de bloqueo de la guía, y calcula con utils/stock.js.
- No uses sync({ force: true }) ni sync({ alter: true }), DROP ni TRUNCATE sobre bases con datos.
  Las pruebas destructivas corren solo sobre taller_palomo_test.
- Revisá la sección 8 antes de cambiar modelos o estados.
- No hagas commit, push ni merge sin pedírmelo.
- Agregá pruebas y corré las suites de la sección 7. Informá los resultados reales.

Mi tarea es: [DESCRIBIR LA TAREA]
```
