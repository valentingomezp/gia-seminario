# SCRUM-26: Historial y reporte de costos de Órdenes de Trabajo

Guía para el equipo y para sus IAs. Explica qué se hizo en **Consultar y listar Órdenes de Trabajo activas e históricas** (SCRUM-26), por qué se hizo así y qué falta. Es de la épica SCRUM-9, Gestión de Órdenes.

Historia: *"Como propietario, quiero consultar el historial de Órdenes de Trabajo y generar reportes de costos, para analizar el margen de rentabilidad de los trabajos realizados."*

Estado al 08/11/2026. Rama: `feature/SCRUM-26-consultar-ot`, creada **a partir de `generarOT-cambiarEstadosOT`** (la de SCRUM-21/22). Hay que mergear primero la rama de SCRUM-21/22 y después esta.

## 1. Idea central

Órdenes de trabajo suma dos pestañas: **Historial**, para revisar lo que ya se cerró, y **Reporte de costos**, para ver cuánto se cobró, cuánto costaron los repuestos y cuánto se ganó.

```
Órdenes de trabajo
[ Órdenes ]   [ Generar OT ]   [ Historial ]   [ Reporte de costos ]
                                 ← nuevas →
```

- **Historial** muestra solo OT **cerradas**: Finalizada o Cancelada.
- **Reporte de costos** muestra solo OT **Finalizadas**: total cobrado, costo de repuestos, ganancia y margen, por OT y en total.
- **La OT no cambió.** Acordado en el equipo: la OT es el registro del trabajo que se le hace al auto, no un documento económico. No guarda costos y no los muestra. El costo se calcula solo en el reporte.
- La pestaña **Órdenes** de SCRUM-22 **no se modificó**.

## 2. API

Base: `/api/ordenes-trabajo`. Las dos rutas son nuevas y van **antes** de `/:id`.

### `GET /historial?estado=&patente=&documento=&desde=&hasta=`

OT Finalizadas o Canceladas, la última cerrada primero. Todos los filtros son opcionales.

| Parámetro | Valores | Detalle |
|---|---|---|
| `estado` | `Finalizada` o `Cancelada` | Sin estado trae ambas. Un estado abierto (Pendiente, etc.) da 400. |
| `patente` | texto | Igual que en el listado de OT: no distingue mayúsculas. |
| `documento` | DNI | Igual que en el listado de OT. |
| `desde`, `hasta` | `AAAA-MM-DD` | Filtran por **fecha de cierre**. Incluyen el día completo. Se puede usar uno solo. |

- Con resultados: `{ success: true, total, data: [...] }`. Cada fila tiene `id, estado, presupuesto_id, motivo, fecha_generacion, fecha_inicio_trabajo, fecha_cierre, total, cliente, vehiculo`, el mismo formato que `GET /`.
- Sin resultados: `200` con `mensaje: 'No hay órdenes de trabajo en el historial'`, `total: 0` y `data: []`.
- Filtros inválidos: `400` con `{ success: false, mensaje: 'Filtros inválidos para el historial', errores: [...] }`.

### `GET /reporte-costos?desde=&hasta=`

Costos y margen de las OT **Finalizadas**. `desde` y `hasta` funcionan igual que en el historial (sobre la fecha de cierre).

```json
{
  "success": true,
  "data": {
    "resumen": {
      "cantidad_ordenes": 1,
      "cobrado_servicios": 1100, "cobrado_repuestos": 300, "total_cobrado": 1400,
      "costo_repuestos": 200, "ganancia": 1200, "margen_porcentaje": 85.7,
      "repuestos_sin_costo": 0
    },
    "ordenes": [
      { "id": 7, "fecha_generacion": "...", "fecha_cierre": "...", "motivo": "...",
        "cliente": {}, "vehiculo": {},
        "cobrado_servicios": 1100, "cobrado_repuestos": 300, "total_cobrado": 1400,
        "costo_repuestos": 200, "ganancia": 1200, "margen_porcentaje": 85.7,
        "repuestos_sin_costo": 0 }
    ]
  }
}
```

- Sin OT finalizadas en el período: `200` con `mensaje: 'No hay órdenes de trabajo finalizadas en el período'` y `ordenes: []`.
- Período inválido: `400` con `mensaje: 'Filtros inválidos para el reporte de costos'`.

## 3. Cómo se calcula el reporte

| Concepto | Cálculo |
|---|---|
| Cobrado en servicios | Suma de los subtotales de los servicios de la OT (con recargo o descuento). |
| Cobrado en repuestos | Suma de los subtotales de los repuestos de la OT. |
| Total cobrado | Servicios + repuestos. Es el mismo total que muestra la OT. |
| Costo de repuestos | Para cada repuesto: cantidad × **costo unitario que tenía cuando se cargó en la OT**. |
| Ganancia | Total cobrado − costo de repuestos. |
| Margen % | Ganancia / total cobrado × 100, con un decimal. Sin nada cobrado no hay margen (`null`). |

**Costo unitario del repuesto en una fecha.** Sale del historial de precios (`historial_precios_repuestos`, SCRUM-49), que guarda cada cambio de precio con su fecha, el costo anterior y el nuevo:
- Si hubo un cambio de precio hasta esa fecha, vale el **costo nuevo** del último cambio.
- Si todos los cambios son posteriores, vale el **costo anterior** del primero.
- Si el precio nunca cambió, vale el **costo actual** del repuesto.
- La fecha es la de la línea de la OT (`created_at`). Para los repuestos originales coincide con la generación de la OT, y para los que se agreguen después (SCRUM-24) es cuando se agregaron.

Es confiable porque en la app la **única** forma de cambiar precios es "Actualizar precios", que siempre registra el historial. La edición general del repuesto rechaza cambios de precio.

| Decisión | Por qué |
|---|---|
| La OT no guarda ni muestra costos | Acordado en el equipo: la OT es el registro del trabajo. El reporte calcula aparte. Tampoco hizo falta tocar SCRUM-21/24 ni migrar la base. |
| Solo OT Finalizadas | Las que se cobraron. Las **canceladas** quedan afuera por ahora (ver sección 7). |
| La mano de obra no tiene costo | Los servicios no tienen costo cargado. Cuentan completos como ganancia, y se informa aparte cuánto se cobró en servicios. |
| Sin detalle línea por línea | Acordado en el equipo: alcanza con los totales. El detalle está en el presupuesto y en la OT. |
| Cálculo en centavos enteros | Evita errores de redondeo con decimales y cantidades fraccionarias. |
| `repuestos_sin_costo` | Si un repuesto no tiene costo conocido (no debería pasar), no se resta y la pantalla avisa, en lugar de inventar un valor. |

## 4. Reglas del historial

| Decisión | Por qué |
|---|---|
| Solo estados finales (Finalizada, Cancelada) | Una OT cerrada ya no cambia: es la que se revisa en el historial. Las abiertas se siguen viendo en Órdenes. |
| Las fechas filtran por `fecha_cierre` | Es cuando la OT entra al historial. `fecha_cierre` ya la guarda SCRUM-22 al finalizar o cancelar. |
| Orden: última cerrada primero (desempate por id) | Lo habitual es mirar lo más reciente. |
| `hasta` incluye el día completo (hasta 23:59:59.999) | Si alguien filtra "hasta el 15", espera ver las cerradas el 15. |
| Las fechas se validan como fechas reales | Se rechazan `2026-02-30`, `01/11/2026`, parámetros repetidos, etc. También `desde` posterior a `hasta`. |
| Nueva constante `ESTADOS_FINALES_ORDEN_TRABAJO` | Está en `ordenTrabajoConstants.js`, junto a `ESTADOS_ABIERTOS_ORDEN_TRABAJO`. |
| El detalle se reutiliza | "Ver", en el historial y en el reporte, abre el mismo detalle de SCRUM-22. Como la OT está cerrada, no muestra botones de cambio de estado. |

## 5. Archivos

Todo es **agregado**: no se cambió el comportamiento de nada existente de SCRUM-21/22.

**Backend (`backend/`)**

| Archivo | Cambio |
|---|---|
| `src/services/reporteOtService.js` | **Nuevo.** Cálculo del reporte: `reporteCostos`, `costoUnitarioEn`, `calcularRentabilidad`, `margenPorcentaje`. |
| `src/constants/ordenTrabajoConstants.js` | Agrega `ESTADOS_FINALES_ORDEN_TRABAJO`. |
| `src/services/ordenTrabajoService.js` | Agrega `listarHistorial`. |
| `src/middlewares/validarOrdenTrabajo.js` | Agrega `fechaValida`, `validarHistorial` y `validarReporte` (comparten la validación del período). |
| `src/controllers/ordenTrabajoController.js` | Agrega `listarHistorial` y `reporteCostos`. |
| `src/routes/ordenTrabajoRoutes.js` | Agrega `GET /historial` y `GET /reporte-costos`, antes de `/:id`. |
| `tests/services/reporteOt.test.js` | **Nuevo.** Cálculo: costo según cambios de precio, cobrado, ganancia, margen y fracciones. |
| `tests/controllers/ordenTrabajoReporte.test.js` | **Nuevo.** Ruta del reporte y validación del período. |
| `tests/controllers/ordenTrabajoHistorial.test.js` | **Nuevo.** Ruta del historial y validación de filtros. |
| `tests/integration/ordenTrabajo.postgres.integration.js` | Agrega los bloques "Historial de OT (SCRUM-26)" y "Reporte de costos (SCRUM-26)". |

**Frontend (`frontend/src/`)**

| Archivo | Cambio |
|---|---|
| `components/ReporteCostosOt.jsx` | **Nuevo.** Pantalla del reporte: período, resumen (cobrado, costo, ganancia, margen) y tabla por OT. |
| `components/ReporteCostosOt.test.jsx` | **Nuevo.** Pruebas de la pantalla del reporte. |
| `services/ordenTrabajoService.js` | Agrega `listarHistorial` y `reporteCostos`. |
| `pages/OrdenesTrabajo.jsx` | Agrega las pestañas Historial y Reporte de costos. Admite `inicial={{ tab: 'historial' }}` y `inicial={{ tab: 'reporte' }}`. |
| `pages/OrdenesTrabajo.test.jsx` | Agrega los mocks nuevos y las pruebas de las dos pestañas. |

## 6. Cómo probarlo

```powershell
# Desde backend (no necesitan base de datos)
npx cross-env NODE_ENV=test DB_NAME=taller_palomo_test jest tests/controllers/ordenTrabajoHistorial.test.js tests/controllers/ordenTrabajoReporte.test.js tests/services/reporteOt.test.js

# Desde backend, contra PostgreSQL (base taller_palomo_test, ver docs/SCRUM-21-22.md)
npm run test:ot:postgres

# Desde frontend
npx vitest run src/pages/OrdenesTrabajo.test.jsx src/components/ReporteCostosOt.test.jsx
```

**En la app:** generá una OT con algún repuesto, iniciala y finalizala. Después entrá a Órdenes de trabajo → Historial y → Reporte de costos. Para ver el costo histórico: cambiá el costo del repuesto con "Actualizar precios" y comprobá que el reporte sigue usando el costo anterior para esa OT.

## 7. Pendiente

**Decisiones para validar con el equipo**
- **OT canceladas en el reporte.** Las que se cancelaron con el trabajo iniciado usaron repuestos (hay costo) y no se cobraron. Hoy no entran. Se está consultando con alguien que tiene un taller. Si entran, es un cambio chico en `reporteCostos`.
- ¿La pestaña Órdenes debería mostrar solo las OT abiertas, ahora que existe Historial? Hoy sigue mostrando todas (decisión de SCRUM-22).
- ¿Hace falta paginación en el historial o en el reporte? Hoy traen todo, igual que el historial de presupuestos.
- ¿Hace falta exportar o imprimir el reporte? Hoy se ve solo en pantalla.

## 8. Texto para pasarle a tu IA

```text
Trabajo en "Taller Mecánico El Palomo" (PERN: React + Vite, Express, Sequelize, PostgreSQL).
Leé primero docs/SCRUM-21-22.md y docs/SCRUM-26.md.

SCRUM-26 agregó:
- Historial de OT cerradas: GET /api/ordenes-trabajo/historial (listarHistorial en
  ordenTrabajoService.js, validarHistorial en validarOrdenTrabajo.js) y la pestaña "Historial"
  en pages/OrdenesTrabajo.jsx.
- Reporte de costos de OT finalizadas: GET /api/ordenes-trabajo/reporte-costos
  (services/reporteOtService.js) y components/ReporteCostosOt.jsx, en la pestaña
  "Reporte de costos".

Reglas:
- La OT no guarda ni muestra costos (decisión del equipo). El costo de los repuestos lo calcula
  solo el reporte, con el historial de precios (historial_precios_repuestos). No agregues
  columnas de costo a la OT ni a sus detalles.
- Si cambiás cómo se modifican los precios de un repuesto, tiene que seguir registrándose cada
  cambio en historial_precios_repuestos, o el reporte va a calcular mal.
- Los repuestos que se agreguen a una OT tienen que quedar en detalle_ot_repuestos con su
  subtotal cobrado: el reporte los toma de ahí y los valúa al costo de la fecha en que se cargaron.
- Las rutas /historial y /reporte-costos tienen que quedar antes de /:id en ordenTrabajoRoutes.js.
- Si agregás o renombrás un estado final, actualizá ESTADOS_FINALES_ORDEN_TRABAJO y
  ESTADOS_FINALES en OrdenesTrabajo.jsx.
- No uses sync({ force: true }), sync({ alter: true }), DROP ni TRUNCATE sobre bases con datos.
- No hagas commit, push ni merge sin pedírmelo.
- Agregá pruebas y corré las de la sección 6. Informá los resultados reales.

Mi tarea es: [DESCRIBIR LA TAREA]
```
