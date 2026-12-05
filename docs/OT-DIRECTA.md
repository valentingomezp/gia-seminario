# OT directa (mantenimiento rápido)

Cubre el punto 2.1 del Informe Inicial: "Generar Orden de Trabajo (desde presupuesto aprobado **o de forma directa para mantenimiento rápido**)". Estado al 23/11/2026.

## Qué hace

Para trabajos simples (cambio de aceite, filtros, etc.) el taller no revisa ni presupuesta: el cliente pide el trabajo y se hace. Desde **Órdenes de trabajo → OT directa** se elige cliente y vehículo, se cargan los servicios y repuestos, y la OT se genera en estado Pendiente. A partir de ahí sigue el ciclo de siempre: estados, adicionales, cierre y entrega con descuento de stock.

## Cómo está hecho

`POST /api/ordenes-trabajo/directa`

```json
{ "documento": "35123456", "patente": "AB123CD", "motivo": "Cambio de aceite",
  "kilometraje": 85000, "nivel_combustible": "1/2", "observaciones": "opcional",
  "servicios": [{ "servicio_id": 4, "cantidad": 1 }],
  "repuestos": [{ "codigo": "FIL-01", "cuit_proveedor": "30111111118", "cantidad": 1 }] }
```

| Decisión | Por qué |
|---|---|
| Por dentro se registra un presupuesto ya **Aprobado** con las mismas líneas, y la OT se genera en la **misma transacción** | Toda OT sigue colgando de un presupuesto (`presupuesto_id` obligatorio y único). No hubo que tocar la base de datos, y la ficha del vehículo, el reporte de costos y los historiales funcionan sin cambios. Si algo falla, no queda ni el presupuesto ni la OT. |
| El presupuesto interno lleva un diagnóstico fijo (`DIAGNOSTICO_OT_DIRECTA`) | Es la marca que usa el backend para devolver `es_directa: true` en el listado, el historial y el detalle de la OT. El frontend la muestra con la etiqueta "Directa". |
| Precios del catálogo vigente, congelados en las líneas | Igual que un presupuesto normal. |
| Mismas reglas que generar una OT desde presupuesto | Cliente y vehículo activos y relacionados, sin otra OT abierta para el vehículo, stock suficiente (se verifica, no se descuenta hasta el cierre). |
| Si el vehículo tiene un ingreso pendiente de revisión/presupuesto, se rechaza | Para no dejar ese ingreso colgado: el trabajo sigue por el circuito normal. |

Validación: `validarOrdenDirecta` (kilometraje, combustible, textos) reutiliza `validarPresupuesto` para cliente, vehículo, motivo y líneas.

## Pruebas

- `backend/tests/services/ordenTrabajoDirecta.test.js`
- `backend/tests/controllers/ordenTrabajoDirecta.test.js`
- `frontend/src/components/OtDirecta.test.jsx`

Pendiente: probarla contra PostgreSQL real (no se pudo correr la integración en este entorno).
