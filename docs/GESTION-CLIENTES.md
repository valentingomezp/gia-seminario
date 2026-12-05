# Gestión de Clientes: pantalla única y operaciones por registro

Guía para el equipo y para sus IAs. Describe la reorganización interna de Clientes, conservando sus operaciones y reglas de negocio.

Estado documentado al **11/11/2026**. No se modificaron el backend de Clientes, su modelo ni la base de datos para realizar esta mejora.

Referencia complementaria: [Gestión de Vehículos](GESTION-VEHICULOS.md). Los módulos permanecen separados en la navegación principal.

## 1. Problema y resultado

Antes, Clientes presentaba pestañas Consultar, Crear, Modificar y Baja. Consultar requería escribir un documento; el endpoint de listado ya existía, pero la página no lo utilizaba.

Ahora se accede directamente a una tabla de clientes activos con búsqueda, filtro y acciones por fila. Los formularios que usaba la página se muestran en modales. La referencia visual fue el catálogo de Repuestos, sin importar su lógica específica ni modificarlo.

## 2. Pantalla principal

| Elemento | Comportamiento |
|---|---|
| Nuevo cliente | Botón superior derecho que abre el formulario de alta. |
| Listado | Se carga automáticamente con `GET /api/clientes`. |
| Columnas | Documento, apellido, nombre, teléfono, email y acciones. |
| Orden | Apellido y nombre ascendentes, proporcionados por el backend. |
| Búsqueda exacta | Conserva la consulta por documento. |
| Filtro local | Coincidencia parcial de nombre **o** apellido, sin distinguir mayúsculas ni espacios exteriores. |
| Acciones | Ver detalle, Modificar y Dar de baja. |

El filtro no envía consultas al backend ni altera datos. La pantalla distingue carga, error, ausencia de clientes activos y falta de coincidencias. El detalle utiliza la presentación existente con `Dato`.

Los registros sin documento se muestran con «Sin datos» y sus acciones por documento quedan deshabilitadas: las operaciones existentes requieren ese identificador.

## 3. Alta, modificación y detalle

### Nuevo cliente

El botón abre un modal con documento, nombre, apellido, teléfono y email. Se reutilizan los campos y el manejador `handleCrear` de la página.

Al guardar correctamente se muestra el mensaje del backend, se limpia el formulario, se cierra el modal y se recarga el listado. Un error conserva el formulario y presenta el mensaje en el modal. Cerrar o cancelar no registra información.

### Modificar

La acción de la fila invoca `consultarCliente(documento, true)` para obtener datos actuales y abrir el formulario precargado.

- El documento se muestra fijo, en modo solo lectura.
- Se conservan nombre, apellido, teléfono y email como campos editables.
- `handleModificar` conserva el armado del payload con los campos no vacíos y exige al menos uno.
- El documento identifica el recurso en la URL, no se envía como campo editable del cuerpo.
- Guardar correctamente cierra el modal y actualiza la tabla.

No se agregó una operación para cambiar el documento. El envío de campos vacíos para borrar valores tampoco fue incorporado: se conserva el comportamiento anterior del manejador.

### Ver detalle y búsqueda exacta

`consultarCliente` se reutiliza tanto desde la fila como desde el formulario de consulta por documento. El detalle presenta nombre y apellido, documento, teléfono y correo mediante el bloque existente.

La pantalla indica búsqueda en curso y conserva los mensajes de cliente no encontrado o dado de baja. Las operaciones se deshabilitan mientras se procesa una escritura o una búsqueda correspondiente.

## 4. API existente, sin cambios

| Método y ruta | Uso |
|---|---|
| `GET /api/clientes` | Clientes activos, ordenados por apellido y nombre. |
| `GET /api/clientes/:documento` | Consulta puntual de un cliente activo. |
| `POST /api/clientes` | Registro y comportamiento de reactivación existente. |
| `PUT /api/clientes/:documento` | Actualiza nombre, apellido, teléfono y email enviados. |
| `PATCH /api/clientes/:documento/baja` | Baja lógica. |

El listado devuelve un **arreglo directo**, no `{ success, data }`. El detalle también devuelve el objeto cliente directamente. La página conserva esos contratos.

Ejemplo ilustrativo del alta:

```json
{
  "documento": "12345678",
  "nombre": "Ana",
  "apellido": "Pérez",
  "telefono": "3511234567",
  "email": "ana@example.com"
}
```

El backend utiliza el documento para localizar al cliente en estas operaciones. Su clave primaria interna sigue siendo `id`; no se modificó el modelo.

## 5. Baja lógica y relaciones conservadas

La fila selecciona el documento y abre el `ConfirmDialog` existente. Solo confirmar ejecuta el PATCH. Cancelar o cerrar la confirmación mediante Escape no modifica datos.

`deleteCliente`, en `backend/src/controllers/clienteController.js`, actualiza únicamente `activo = false`. La mejora no elimina físicamente clientes, no agrega bloqueos por tener vehículos y no incorpora bajas en cascada.

Los vehículos del cliente mantienen su propio estado activo. Dar de baja a un cliente no los da de baja automáticamente. La asociación Cliente–Vehículo y las relaciones con presupuestos y órdenes de trabajo no se modificaron.

Después de una baja exitosa se limpia el detalle seleccionado y se recarga la lista de activos. El backend conserva la reactivación existente mediante el POST de alta cuando encuentra un documento inactivo.

## 6. Reutilización y archivos involucrados

**Único archivo funcional modificado:** `frontend/src/pages/Clientes.jsx`.

Dentro de esa página se reemplazaron pestañas por listado y modales, se incorporó la carga automática y se adaptaron los puntos de entrada de los manejadores existentes.

| Referencia existente | Uso |
|---|---|
| `frontend/src/components/ui.jsx` | `PageHeader`, `Aviso`, `Dato` y `ConfirmDialog`, sin cambios. |
| `frontend/src/index.css` | Clases `panel`, `field`, `btn`, `tabla tabla-cards`, `modal-fondo`, `modal` y `vacio`, sin cambios. |
| `frontend/src/pages/RepuestoInsumo.jsx` | Referencia de organización visual, sin modificaciones. |
| `backend/src/routes/clienteRoutes.js` | Endpoints existentes reutilizados. |
| `backend/src/controllers/clienteController.js` | Listado, búsqueda, alta, edición y baja existentes. |

No se integraron los formularios alternativos `ClienteCrearForm.jsx`, `ClienteEditForm.jsx` ni `ClienteAcciones.jsx`: se reutilizaron los que realmente utilizaba `Clientes.jsx`, evitando modificar otros archivos o duplicar lógica.

Se mantienen las llamadas Axios de la página. No se creó otra capa, componente, endpoint, dependencia o migración. `Dashboard.jsx` conserva las secciones Clientes y Vehículos independientes.

## 7. Validaciones y observaciones existentes

La reorganización no modifica las validaciones de negocio. Se conserva una diferencia anterior entre interfaz y backend: el formulario no marca teléfono y email como obligatorios, pero `createCliente` exige ambos, además de documento, nombre y apellido.

Ese comportamiento no se corrigió dentro del alcance; un rechazo del backend se muestra en el modal. La modificación sigue enviando solo campos no vacíos, como antes.

El combobox de clientes de Nuevo vehículo es una mejora separada del módulo Vehículos: consulta clientes activos y envía el documento seleccionado. No agrega edición o alta de clientes desde esa pantalla.

## 8. Verificaciones realizadas

Resultados registrados en la implementación; esta redacción no volvió a ejecutar pruebas:

- Scripts en memoria con jsdom, Testing Library y Axios simulado verificaron carga automática, conservación del orden recibido, búsqueda por documento, filtro por nombre/apellido y falta de coincidencias.
- Se verificaron detalle, alta y modificación modal, documento fijo, payloads, campos requeridos existentes, errores, cancelación y recarga.
- La baja se probó con confirmación y cancelación: solo confirmar envía el PATCH. Se comprobó también Escape y conservación del registro ante error.
- Se comprobaron carga, lista vacía y error de listado.
- Se consultó el backend local en modo lectura: listado de activos, orden y detalle por documento.
- Compilación en memoria, ESLint de la página y revisión de diferencias aprobados.
- La regresión general del frontend aprobó 261 pruebas durante la reorganización. La ejecución posterior de SCRUM-25 aprobó 268; esos totales no representan una suite dedicada a Clientes.

No se crearon archivos permanentes de pruebas para esta reorganización. Los casos específicos de la página se ejecutaron mediante scripts en memoria, no quedaron incorporados a la suite del repositorio.

## 9. Pendientes y aceptación manual

No se ejecutaron escrituras reales de clientes como parte de estas verificaciones y no se realizó una revisión visual en navegador.

En un entorno autorizado, comprobar:

1. Listado inicial, orden y presentación adaptable de la tabla.
2. Consulta exacta, búsqueda inexistente y filtro por nombre/apellido.
3. Alta desde el botón superior, cancelación y errores del servidor dentro del modal.
4. Edición precargada con documento fijo y actualización de la fila.
5. Cancelación de baja sin PATCH y confirmación con desaparición del listado activo.
6. Que la baja de un cliente no cambie el estado de sus vehículos.
7. Teclado, desplazamiento de modales y presentación en escritorio/móvil.

Estos cambios no alteran SCRUM-25 ni requieren su migración. La documentación de esa historia está en [SCRUM-25](SCRUM-25.md).
