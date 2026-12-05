# GUÍA DE TRASPASO Y CIERRE DEL SPRINT 3
## Taller Mecánico «El Palomo» — Repuestos/Insumos

**Fecha del traspaso:** 27 de octubre de 2026  
**Rama de trabajo:** `SCRUM-49-50-51`  
**Repositorio:** `https://github.com/paula2211/Taller-Mecanico---SIN-2026`  
**Destinatario:** compañero que retoma las pruebas, correcciones y cierre del Sprint 3.  
**Ámbito:** SCRUM-49, SCRUM-50, SCRUM-51, CRUD de Repuestos/Insumos, base PostgreSQL, integración React/Express y compatibilidad con Presupuestos.

> **Importante:** esta guía refleja las pruebas y decisiones comunicadas hasta el traspaso. No es una certificación de que todos los casos manuales estén aprobados ni de que el módulo Presupuestos sea compatible. El código y los scripts definitivos están en el repositorio; la guía de preparación técnica está en `docs/PREPARACION-ENTORNO-SPRINT3.md`.

---

## 0. RESUMEN EJECUTIVO: LEER PRIMERO

**Lo que está hecho**

- SCRUM-49, SCRUM-50 y SCRUM-51 están implementadas en la rama `SCRUM-49-50-51`.
- La lógica de negocio pasó anteriormente **60 pruebas de integración reales con PostgreSQL**: 28 (SCRUM-49), 8 (SCRUM-51) y 24 (SCRUM-50). Fueron ejecutadas **antes** de la última refactorización de inicialización del backend; no se volvieron a ejecutar después.
- Tras la corrección del CLI de migraciones, Codex informó **37 pruebas de entorno** y **116 pruebas aisladas de Repuestos** aprobadas. La ejecución previa del frontend informó **83 pruebas** aprobadas. Verificar nuevamente tras futuros cambios.
- El compañero que entrega esta guía creó **`taller_palomo_dev`** en su PostgreSQL local y ejecutó correctamente `db:plan`, `db:prepare --apply` y `db:check`; quedaron **ocho tablas verificadas**.
- En su máquina se inició el backend (`PostgreSQL verificado: taller_palomo_dev. API en puerto 3000.`) y React con Vite (`http://localhost:5173/`). Se pudo crear un proveedor y un repuesto desde la interfaz.
- Se visualizó el repuesto **REP-001 — Filtro de aceite** (proveedor CUIT `30458786844`, stock real **15**, stock mínimo **10**, costo **$10.000**, venta **$12.000**) marcado correctamente como **Disponible**.

**Pendientes relevantes**

1. Publicar en GitHub **los cambios recientes de preparación de entorno y corrección del CLI**, ya que Codex indicó que no los había commiteado ni pusheado. El alumno que entrega debe hacer el push **antes** de que su compañero haga pull.
2. Completar las pruebas manuales en React del CRUD y de SCRUM-49/50/51 (incluidos validaciones, persistencia, casos límite y regresiones).
3. Revisar un defecto visual observado: **«Catálogo completo (0)» aunque se muestra REP-001 en una fila**. Confirmar causa y corregirlo si es un bug.
4. Auditar el efecto de los cambios compartidos (`index.js`, conexión, scripts, esquema, rutas y restricciones de modificaciones de precios/stock) sobre el módulo de **Presupuestos** en la rama de otros compañeros.
5. Revisar y documentar las correcciones, aprobar regresiones, abrir PR con descripción y solicitar revisión del equipo; **no fusionar directamente** antes de comprobar compatibilidad.

---

## 1. ANTES DE IRTE: SUBIR LOS CAMBIOS QUE FALTAN A GITHUB

**Hacerlo en la máquina donde Codex trabajó**, desde la raíz del repositorio (terminal PowerShell):

```powershell
git branch --show-current
git status
git diff --check
git diff --stat
git diff --name-only
```

La rama esperada es `SCRUM-49-50-51`. Se esperan archivos nuevos/modificados de la preparación del entorno (`backend/migrations/0001_esquema_base.sql`, `backend/src/database/`, `backend/scripts/prepararBase.js`, `backend/src/server.js`, `backend/src/index.js`, `backend/src/config/`, pruebas, `docs/PREPARACION-ENTORNO-SPRINT3.md`, `README.md`, `.gitignore`, `backend/.env.example`, etc.). Los archivos exactos se deben verificar con `git status`.

**Antes de stagear** confirmar que los archivos privados siguen excluidos:

```powershell
git check-ignore backend/.env backend/.env.dev backend/.env.test
```

`git check-ignore` debería indicar esos archivos; no deben figurar staged ni versionarse claves. Si un archivo de entorno ya estuviese siendo trackeado, detenerse y revisar con el equipo antes de continuar; `.gitignore` no quita archivos previamente versionados.

Después:

```powershell
git add -A
git diff --cached --check
git diff --cached --stat
git diff --cached --name-only
```

**Revisar el listado staged** (no incluir contraseñas, respaldos `.backup`/`.dump`, archivos de datos ni logs). Si hay algo incorrecto, usar `git restore --staged <ruta>` y revisarlo. Una vez revisado:

```powershell
git commit -m "Sprint 3: preparar entorno PostgreSQL y corregir inicializacion"
git push origin SCRUM-49-50-51
git status
git log -3 --oneline
```

Si no había cambios, `git commit` indicará que no hay nada que commitear; verificar que los commits ya existan. Un `git push` correcto publica **código y scripts**, no la base local `taller_palomo_dev` ni los registros que hay en ella.

**Mensaje sugerido al compañero:** «Subí a `SCRUM-49-50-51` todos los cambios de inicialización, migraciones y pruebas. Hacé `fetch`/`pull` de esa rama. La base `taller_palomo_dev` que probé existe solamente en mi computadora; tenés que crear la tuya y aplicar las migraciones. No hagas merge a `main/master` hasta revisar Presupuestos.»

---

## 2. RECIBIR EL TRABAJO SIN PISAR CAMBIOS DE OTROS

En la **máquina del compañero**:

1. Si tiene ediciones propias, guardarlas mediante commit en su rama o `git stash` **solo si sabe cómo recuperarlas**. `git status` primero. Nunca usar `git reset --hard` para resolver el traspaso.
2. Abrir el repositorio en VS Code.
3. Descargar las referencias remotas y entrar en la rama:

```powershell
git status
git fetch origin
git branch -a
```

Si **ya tiene** la rama local:

```powershell
git switch SCRUM-49-50-51
git pull --ff-only origin SCRUM-49-50-51
```

Si **no tiene** la rama local:

```powershell
git switch -c SCRUM-49-50-51 --track origin/SCRUM-49-50-51
```

Confirmar:

```powershell
git status
git log -5 --oneline --decorate
```

**No trabajar sobre la rama de Presupuestos ni integrar directamente en la rama principal.** Coordinar con el compañero responsable antes de cambios en archivos compartidos.

---

## 3. INSTALACIÓN LOCAL Y VARIABLES DE ENTORNO

Tecnologías: Node.js/Express/Sequelize, PostgreSQL, React/Vite. En las pruebas se utilizó Node **24.14.0**, npm **11.9.0** y PostgreSQL **17**. Comprobar las versiones realmente instaladas:

```powershell
node -v
npm -v
```

Desde la raíz del repositorio:

```powershell
npm ci --prefix backend
npm ci --prefix frontend
```

**Bases de datos: ninguna se descarga con `git pull`.** Existen tres nombres con responsabilidades diferentes:

| Nombre | Rol | Riesgo |
|---|---|---|
| `taller_palomo_dev` | Pruebas manuales en React/Postman, local por integrante | Se pueden cargar datos ficticios; NO correr suites destructivas |
| `taller_palomo_test` | Integración automatizada PostgreSQL | Los tests pueden crear/borrar fixtures |
| `taller_mecanico_db` | Base habitual que ya contiene datos del proyecto | No modificarla sin respaldo, clon y autorización grupal |

### Crear la base local de desarrollo en pgAdmin

- Abrir pgAdmin → Databases → Create → Database.
- Nombre exacto: `taller_palomo_dev`.
- Owner: usuario PostgreSQL local autorizado (por ejemplo `postgres`).
- Encoding UTF8. **Solo crear si el nombre no existe**; si existe, inspeccionar antes de reutilizarla.
- Requiere PostgreSQL local funcionando y credenciales válidas.

### Crear perfil privado `backend/.env.dev`

Desde raíz:

```powershell
cd backend
if (-not (Test-Path .env.dev)) { Copy-Item .env.example .env.dev }
```

Revisar que contenga **las claves usadas por el proyecto** y datos de la máquina local, sin publicar secretos:

```dotenv
NODE_ENV=development
DB_NAME=taller_palomo_dev
DB_USER=postgres
DB_PASSWORD=CONTRASENA_LOCAL_REAL
DB_HOST=localhost
DB_PORT=5432
DB_DIALECT=postgres
PORT=3000
```

No copiar automáticamente el `.env` de otro alumno. No reemplazar `.env`, `.env.test` ni subir `.env.dev` a Git. Mantener también otras variables obligatorias del proyecto si el `.env.example` las define.

En **la misma terminal PowerShell que ejecutará la preparación y luego el backend**:

```powershell
$env:DB_ENV_FILE='.env.dev'
$env:DB_NAME='taller_palomo_dev'
$env:NODE_ENV='development'
```

Las variables de entorno ya exportadas pueden tener prioridad sobre el archivo: verificar valores heredados en nuevas terminales. `DB_ENV_FILE` se interpreta relativo a `backend`.

---

## 4. INICIALIZAR Y VALIDAR POSTGRESQL

Con la base `taller_palomo_dev` creada **y comprobando que es tu base de desarrollo**:

```powershell
# Dentro de backend
npm run db:plan -- --database taller_palomo_dev
```

Este comando solo muestra las migraciones y sus hashes; **no conecta ni escribe**. Debe listar, en este orden:

1. `0001_esquema_base.sql`
2. `20261026_scrum49.sql`
3. `20261026_scrum50.sql`

El siguiente comando **sí crea el esquema SQL**. Usarlo únicamente para la base local de desarrollo prevista, nunca reemplazar sin querer el nombre por `taller_mecanico_db` o `taller_palomo_test`:

```powershell
npm run db:prepare -- --database taller_palomo_dev --apply
```

Si finaliza con «Preparación confirmada sin reinicializar datos», ejecutar:

```powershell
npm run db:check -- --database taller_palomo_dev
```

La respuesta correcta informa estas ocho tablas y «Esquema base y SCRUM-49/50/51 compatibles»:

- `clientes`
- `proveedores`
- `servicios`
- `vehiculos`
- `repuestos_insumos`
- `configuracion_precios`
- `historial_precios_repuestos`
- `solicitudes_incremento_stock`

El nuevo arranque del backend **no sincroniza, crea ni corrige tablas**. Solo verifica el contrato de esquema y arranca si es compatible. Si el chequeo falla, **NO** usar `sequelize.sync({force:true})`, `sync({alter:true})`, `DROP` ni instrucciones manuales destructivas para esquivar el error.

**Nota de historia reciente:** Codex corrigió un bug del preparador, `plan.map is not a function`, causado por pasar `plan:false` desde el CLI al ejecutor. Se agregó un test de regresión. **En la máquina original** se repitió exitosamente la preparación real y verificación contra `taller_palomo_dev` después de esa corrección.

---

## 5. ARRANCAR BACKEND Y REACT

### Terminal 1: backend

Desde `backend`, usando la terminal cuyo entorno apunta a `.env.dev`:

```powershell
npm run dev
```

Salida exitosa observada en la máquina original:

```text
[nodemon] starting `node src/index.js`
PostgreSQL verificado: taller_palomo_dev. API en puerto 3000.
```

### Terminal 2: frontend

Desde la **raíz del repositorio**:

```powershell
npm run dev --prefix frontend
```

O desde `frontend`:

```powershell
npm run dev
```

En navegador abrir **`http://localhost:5173/`**. Se puede comprobar el endpoint **`http://localhost:3000/api/repuestos`**; si la base es nueva, puede devolver lista vacía.

Si React carga pero las acciones no funcionan: verificar **ambas terminales**, consola del navegador (**F12 → Console**), pestaña **Network** (solicitud, método, URL, status, respuesta), puerto 3000 y nombre de DB en el log del backend. No atribuir automáticamente un 404/500 al frontend.

---

## 6. PRUEBAS MANUALES COMPLETAS DEL SPRINT 3

**Normas:** trabajar únicamente sobre `taller_palomo_dev`, usar datos ficticios, realizar captura del antes/después, refrescar con F5 para confirmar persistencia; anotar errores con pasos concretos y respuestas de API. Si un caso falla, no marcarlo aprobado hasta repetirlo después de corregirlo.

### 6.1 Preparación y CRUD de soporte

1. Ingresar en React y navegar al módulo **Proveedores**.
2. Crear un proveedor con CUIT de prueba válido (respetar validación de la aplicación), nombre y campos obligatorios.
3. Refrescar F5; confirmar que sigue apareciendo.
4. Navegar a **Repuestos e Insumos** y crear un repuesto activo asociado a ese proveedor.
5. Registrar código único por proveedor, descripción, unidad de medida, indicador fraccionable, stock inicial, mínimo, costo y venta con valores válidos.
6. Refrescar F5; comprobar que se conservan cantidad, precios, proveedor y estado.
7. Intentar registro inválido (vacíos, códigos duplicados para mismo proveedor, valores monetarios inválidos) y comprobar que la API devuelve error claro sin guardar.
8. Modificar descripción y stock mínimo: deben persistir sin cambiar por accidente stock actual o precios.
9. Baja lógica: comprobar que el artículo deje de aparecer en vistas normales según diseño, sin eliminar físicamente el historial asociado. **Realizar la baja en un artículo distinto del que se usará para el resto de pruebas**, preferentemente al final.

**Dato ya probado en la máquina original:** se creó correctamente un proveedor y REP-001 — Filtro de aceite asociado a CUIT 30458786844. **Ese registro NO aparecerá automáticamente en la PC del otro alumno**; las bases locales no se sincronizan por Git.

### 6.2 SCRUM-51: consulta de stock y reposición

Regla implementada:

- `disponible`: `stock_actual > stock_minimo`.
- `reponer`: `0 < stock_actual <= stock_minimo`.
- `sin_stock`: `stock_actual = 0`, aun si `stock_minimo = 0`.
- El filtro/contador **necesita reposición** incluye también los artículos sin stock.
- Dos repuestos con igual código pero distinto proveedor son **registros diferentes** (PK compuesta `codigo` + `cuit_proveedor`).

**Datos sugeridos (pueden variar los códigos si existen):**

| Repuesto | Stock inicial | Stock mínimo | Esperado |
|---|---:|---:|---|
| A — Filtro de aceite | 15 | 10 | Disponible |
| B — Correa | 10 | 10 | Reponer |
| C — Bujía | 0 | 10 | Sin stock |
| D — artículo límite | 0 | 0 | Sin stock |

Comprobar:

- Etiquetas de estados, cantidades y unidades correctas en tarjetas y tabla.
- Filtro `Todos`, `Disponible`, `Reponer`, `Sin stock`; contar filas y comprobar que coinciden con el total mostrado.
- Buscador por código, descripción y, si lo admite la interfaz, CUIT.
- Ordenación por descripción, código y necesidad de reposición.
- Cuando se cambie el stock mínimo desde edición, recalcular estado al actualizar/refrescar.
- Contadores correctos con filtros activos y después de recargar.
- Proveedores diferentes nunca mezclan existencias.
- No se registra ni modifica stock al simplemente consultar el catálogo.

**BUG POSIBLE CON CAPTURA:** en la pantalla observada aparece **«Catálogo completo (0)»** mientras la tabla muestra una fila con `REP-001` y estado **Disponible**. Confirmar si se reproduce tras F5, filtros y nuevas altas. Registrar el desajuste con screenshots, Network y respuesta de `/api/repuestos`; corregirlo si es un problema del frontend/estado derivado o del API.

### 6.3 SCRUM-49: actualización de precios

Decisiones funcionales:

- Se pueden cambiar **costo** y **venta** de manera independiente.
- Ambos precios deben ser **positivos, finitos, máximo dos decimales**.
- **Venta >= costo**.
- El dueño puede configurar un **porcentaje de recargo** no negativo, persistido en DB; parte de 0 %.
- La venta **sugerida** se calcula a partir del costo y recargo, pero **NO debe aplicar automáticamente** un nuevo precio: el usuario tiene que aceptar la sugerencia.
- Antes de guardar debe haber **revisión/confirmación explícita**.
- Se registra **historial** de precio anterior/nuevo y fecha de última actualización.
- Cambiar precios **no modifica stock** ni presupuestos históricos. No se debe implementar aquí una actualización masiva del módulo Presupuestos.

**Casos principales:**

1. En un repuesto con costo $10.000 y venta $12.000, abrir **Actualizar precios**.
2. Probar costo nuevo $11.000 y venta nueva $13.500; verificar vista previa, revisión y confirmación.
3. Confirmar persistencia tras F5 y comprobar que el stock sigue intacto.
4. Abrir historial, comprobar costo y venta anteriores/nuevos y timestamp.
5. Cambiar solo costo; comprobar que la venta no se modifica sin consentimiento y que la validación impide dejar venta menor al costo.
6. Cambiar solo venta; costo intacto.
7. Cambiar el recargo a un valor de prueba (por ejemplo 20 %) si la interfaz lo permite y comprobar la venta sugerida: **costo × 1,20**, con redondeo conforme a la implementación.
8. Mostrar sugerencia pero cancelar: la venta no debe cambiar por sí sola.
9. Rechazar `0`, negativos, más de dos decimales, `NaN`/texto o venta menor al costo. Sin cambios parciales en DB.
10. Cancelar la confirmación: nada se guarda ni se incorpora al historial.
11. Modificar un artículo mediante la edición **general**: no debe permitir alterar precio sin pasar por el endpoint específico de actualización/historial.

**Advertencia para Presupuestos:** el costo y venta actuales de Repuestos pueden ser consumidos en nuevos presupuestos; las cotizaciones ya emitidas deberían conservar los importes capturados en su momento. Consultar al subgrupo de Presupuestos para verificar el contrato, no cambiar su módulo unilateralmente.

### 6.4 SCRUM-50: registrar ingreso de stock

**Alcance funcional acordado:** únicamente **incrementar stock** de un repuesto activo existente. **NO** se gestiona compra, remito, comprobante ni recepción documental; no ampliar el alcance del sprint.

Comprobar:

1. Abrir **Registrar ingreso de stock** de un repuesto activo.
2. Mostrar cantidad actual y unidad de medida correctas.
3. Ingresar cantidad positiva y ver **previsualización** del stock resultante.
4. Confirmar explícitamente; refrescar catálogo/F5 y verificar incremento persistente.
5. Asegurarse de que **precios e historial de precios no cambian**.
6. Para artículo **no fraccionable**, aceptar entero positivo y rechazar `0`, negativos y fracciones.
7. Para artículo **fraccionable**, aceptar máximo dos decimales; rechazar más precisión y no numéricos.
8. Probar ingresar `5` sobre stock `15`: resultado `20` y etiqueta de estado correspondiente.
9. Probar cambio de estado usando artículo inicialmente en **Reponer** o **Sin stock** que pasa a **Disponible** tras el incremento.
10. Probar cancelación antes de confirmar: no modifica cantidades.
11. Probar doble clic/reintento con misma solicitud: **no debe duplicar el incremento**. Para simular fallos de red, hacerlo de forma controlada en la base de desarrollo; registrar evidencia sin duplicar saldos.
12. Confirmar que el `PUT` general de edición **rechaza modificar `stock_actual`**, evitando sobrescribir ingresos concurrentes.
13. Verificar error legible si el artículo está inactivo, si cambió unidad/fraccionabilidad, si el ID del proveedor es incorrecto o si se supera el límite de `NUMERIC(10,2)`.
14. Comprobar que repuestos de otros proveedores no cambien.

**Contrato de API registrado para el ingreso:**

`POST /api/repuestos/:codigo/:cuit_proveedor/stock/ingresos`

Ejemplo de cuerpo: 

```json
{
  "cantidad": 5,
  "confirmado": true,
  "solicitud_id": "UUID_UNICO_VALIDO",
  "unidad_medida_esperada": "Unidad",
  "es_fraccionable_esperado": false
}
```

El frontend maneja el UUID de idempotencia para reintentos. La tabla `solicitudes_incremento_stock` es **técnica**, no un historial de remitos o compras.

### 6.5 Regresiones cruzadas, UX y otros módulos

- Editar descripción o mínimo **no** reescribe precios ni stock.
- Actualizar precios **no** incrementa stock.
- Incrementar stock **no** modifica precio, recargo ni historial de precios.
- Estado de reposición se recalcula tras incrementos o cambios de mínimo.
- Historial sigue íntegro tras F5 y cambios sucesivos.
- Probar navegación atrás/adelante, errores visibles, cancelar acciones, mensajes de éxito y repetición de clic.
- Revisar Chrome DevTools → Console sin errores significativos; Network sin respuestas inesperadas 4xx/5xx.
- Probar tamaño móvil, scroll horizontal/vertical, botones y modal con teclado (Tab, Enter, Escape según comportamiento esperado).
- Verificar que **Clientes, Proveedores, Vehículos y Servicios** siguen funcionando tras la refactorización del arranque. Como el otro subgrupo desarrolla Presupuestos, coordinar pruebas conjuntas de creación/edición/consulta antes de merge.

---

## 7. CÓMO REGISTRAR CADA ERROR Y PEDIR UNA CORRECCIÓN A CODEX

No delegar fixes a ciegas: **primero reproducir y reunir evidencia**. Para cada defecto registrar:

| Campo | Qué anotar |
|---|---|
| Historia | SCRUM-49, 50, 51, CRUD o integración |
| Pasos | Secuencia exacta desde apertura hasta falla |
| Datos | Repuesto, proveedor, precios/stock inicial y entrada usada (datos ficticios) |
| Esperado | Regla de negocio exacta |
| Observado | Texto, pantalla o estado erróneo |
| Evidencia | Captura, Console, Network (método, URL, status, respuesta), error backend |
| Reproducción | Siempre/intermitente, después de F5, con filtros o sin ellos |
| Severidad | Bloqueante / importante / visual |
| Estado | Abierto / corregido / retesteado / cerrado |

Crear issues/subtareas en Jira del sprint, o registrar en un archivo de seguimiento de pruebas. No poner credenciales ni información privada en prompts o capturas.

### Prompt listo para Codex (corrección puntual)

> Estoy cerrando SCRUM-[NÚMERO] del proyecto «Taller Mecánico El Palomo», rama `SCRUM-49-50-51`. Detecté este defecto reproducible: [PASOS], entrada [DATOS], resultado esperado [ESPERADO], resultado real [REAL], evidencia [ERROR/CAPTURA/NETWORK]. Analizá **la causa raíz** antes de editar. Implementá **solo el cambio mínimo** para solucionarlo sin alterar otras historias ni Presupuestos. Agregá una prueba de regresión que falle antes y pase después; ejecutá `npm run test:entorno`, `npm run test:repuestos` y `npm run test:run --prefix frontend` según corresponda, más las pruebas de integración específicas **exclusivamente sobre `taller_palomo_test`**, nunca sobre `taller_palomo_dev` ni `taller_mecanico_db`. No toques `.env*`, no uses `force/alter`, no ejecutes SQL sobre bases reales de otros, no hagas commit, push o merge. Informá archivos tocados, justificación, resultados y pruebas manuales pendientes.

**Ejemplo concreto (contador):**

> En React, al seleccionar `REP-001`, el catálogo muestra una fila para ese repuesto pero el encabezado dice `Catálogo completo (0)`. Comprobá si el contador usa un estado antiguo, el atributo equivocado de la respuesta API o un filtro diferente; revisá respuesta real y tests. Corregí el contador sin cambiar las reglas de clasificación de stock, y agregá una prueba de regresión. No edites Presupuestos ni migres bases.

### Después de una corrección

1. Revisar `git diff` y `git status`; inspeccionar **qué** archivos tocó Codex.
2. Ejecutar pruebas aisladas y/o de frontend pertinentes.
3. En la base `taller_palomo_dev`, reproducir **de nuevo** el caso fallido y casos vecinos.
4. Actualizar registro/evidencia; si pasa, recién entonces marcar resuelto.
5. Hacer commit pequeño con título de la corrección; push a **la misma rama** coordinando con el dueño del repositorio. No fusionar sin revisión.

---

## 8. PRUEBAS AUTOMÁTICAS: QUÉ EJECUTAR Y QUÉ EVITAR

### Suites informadas como seguras (sin escribir sobre la base manual)

Desde `backend`:

```powershell
npm run test:entorno
npm run test:repuestos
```

Desde raíz:

```powershell
npm run test:run --prefix frontend
```

Estos comandos se ejecutaron en etapas previas; comprobar que los scripts existen en `package.json` después del pull.

### Integración PostgreSQL

Se informaron estos scripts específicos (verificar nombres en `backend/package.json`):

```powershell
npm run test:repuestos:postgres
npm run test:stock:postgres
npm run test:ingreso-stock:postgres
```

**Advertencia:** pueden crear/modificar/limpiar fixtures en PostgreSQL. Solo correrlos en `taller_palomo_test` con `.env.test` y los mecanismos de protección de destino revisados. No confundir `DB_NAME` exportado en la terminal: cambiar a un **perfil exclusivo de testing** en una terminal nueva y confirmar destino. No ejecutarlos en `taller_palomo_dev` ni `taller_mecanico_db`. Si hay dudas, pedir a Codex que audite el script y el control de DB primero; no ejecutarlo por intuición.

La comprobación real **solo de lectura** de entorno está disponible según la documentación:

```powershell
npm run test:entorno:postgres:readonly
```

Está diseñada para `taller_palomo_test`. Revisar que las variables de conexión apunten a esa base y que la prueba conserva `transaction_read_only=on`.

**PROHIBIDO en bases con datos importantes:** lanzar `npm test`, `test:watch` o `test:coverage` general del backend sin revisar, porque la suite histórica de **Servicios** incluye sincronizaciones destructivas (`sync({force:true})` o equivalente). No ejecutarlas contra las bases manuales o habituales.

---

## 9. PRESUPUESTOS Y COMPATIBILIDAD CON LOS DEMÁS SUBGRUPOS

**Punto crítico antes del PR:** las bases locales distintas **no** generan un conflicto de Git. Los conflictos probables están en archivos compartidos y contratos de dominio:

- `backend/src/index.js`: ya no crea tablas ni usa `sequelize.sync()` para preparar el esquema; exige que ocho tablas concretas sean compatibles antes de escuchar.
- `backend/src/config/database.js` y `databaseOptions.js`: ahora demandan perfil y DB_NAME explícitos; compañeros con el `.env` viejo pueden no iniciar.
- `backend/migrations/0001_esquema_base.sql`: reproduce tablas base; puede necesitar adaptarse a cambios de modelos compartidos, pero **no modificar por reflejo sin revisar**.
- `backend/src/models/index.js`, asociaciones y FK: cotejar con modelos que agrega Presupuestos.
- Repuestos: el `PUT` general rechaza cambios de precios y stock; esos cambios van por APIs específicas. Presupuestos podría usar operaciones anteriores o asumir otras reglas.
- Nuevos presupuestos pueden consultar precio actual; presupuestos ya emitidos **no deberían cambiar retroactivamente** por actualizar precios de repuesto. Confirmar con el subgrupo y sus criterios.
- El verificador de esquema exige contrato de nuestras ocho tablas; investigar si el trabajo de Presupuestos requiere nuevas tablas/migraciones y un mecanismo compatible de preparación, evitando que un grupo imponga su flujo sin coordinación.

### Procedimiento recomendado

1. Preguntar al subgrupo de Presupuestos qué ramas usan y si modificaron modelos, asociaciones, rutas, `index.js`, DB, migraciones o presupuestos que consuman repuestos.
2. Obtener la última rama **sin modificar su contenido**: `git fetch origin` y comparar diffs con `git diff --name-status main...SCRUM-49-50-51` (ajustar `main` a la rama principal real) y con la rama remota de Presupuestos. Cuidado: `...` significa comparar desde la base común, útil para PR.
3. Crear **rama temporal de integración** desde la rama principal y mezclar allí, coordinadamente, ambos aportes; no hacer merge directamente en `main/master`, ni en la rama de Presupuestos.
4. Resolver conflictos con revisión de los responsables; **sin conflictos de Git no equivale a compatibilidad de ejecución**.
5. Preparar una base **separada de integración** que contenga el esquema de ambos módulos, jamás la habitual sin backup.
6. Probar arranque, CRUDs de soporte, Repuestos, Presupuestos y relaciones entre ambos. Agregar integración cruzada si faltan tests.
7. Recién después abrir/actualizar PR, pedir revisión de ambos subgrupos, incorporar observaciones, pasar pruebas y fusionar mediante aprobación.

### Prompt listo para Codex (auditoría sin modificaciones)

> Analizá la compatibilidad de `SCRUM-49-50-51` con el módulo Presupuestos que trabaja otro subgrupo. No modifiques archivos, no ejecutes SQL, no hagas merge, commit ni push. Compará contra la rama principal y, si está disponible, la rama de Presupuestos. Listá cambios en rutas, modelos, asociaciones, `index.js`, configuración DB, migraciones y contratos de precios/stock; identificá incompatibilidades probables y reales con evidencia de código; distinguí conflictos de Git de rupturas funcionales. Indicá las verificaciones, decisiones de equipo y posibles cambios mínimos necesarios antes del PR. Si no tenés el código de Presupuestos, informá claramente la limitación, no inventes compatibilidad.

---

## 10. CRITERIOS DE CIERRE DEL SPRINT 3

No marcar las historias **Done** solo por haber levantado React. Revisar como mínimo:

- [ ] Código más reciente publicado en `SCRUM-49-50-51`; compañero puede hacer pull sin pérdidas.
- [ ] Un nuevo integrante inicializa su propia `taller_palomo_dev` siguiendo instrucciones, `db:prepare` y `db:check` pasan.
- [ ] Backend y frontend arrancan y apuntan a la DB esperada.
- [ ] CRUD de proveedor/repuesto, persistencia después de F5, edición general y baja lógica probados.
- [ ] SCRUM-51: 3 estados, filtros, búsqueda, ordenamiento, contadores y PK compuesta probados.
- [ ] **Resolver o justificar** «Catálogo completo (0)» con fila visible.
- [ ] SCRUM-49: precio individual, validación, recargo aceptado explícitamente, confirmación, historial y preservación del stock probados.
- [ ] SCRUM-50: ingreso entero/fraccionable, confirmación, duplicados/idempotencia, validaciones, recálculo de estados y preservación de precios probados.
- [ ] No regresiones visibles en Clientes, Proveedores, Vehículos y Servicios.
- [ ] Pruebas automatizadas pertinentes repetidas después de las correcciones; todas pasan (con destino protegido).
- [ ] Riesgos de integración con Presupuestos auditados con su subgrupo; conflictos y cambios compartidos acordados.
- [ ] Jira actualizado: historias, defectos, evidencias, commits/PR y pendientes anotados.
- [ ] Documentación actualizada (`docs/SCRUM-49.md` si existe, `docs/SCRUM-50.md`, `docs/SCRUM-51.md`, `docs/PREPARACION-ENTORNO-SPRINT3.md`, README).
- [ ] Pull Request creado y revisado, sin secretos, cambios destructivos ni archivos de entorno privados.

**Evidencia que conviene adjuntar en Jira/PR:** capturas antes/después de precios y stock; historial de precios; pantallas de estados; salida de `db:check`; resúmenes de tests; número de commit; listado de defectos resueltos; advertencias sobre cambios compartidos y dependencia de Presupuestos.

### Descripción sugerida del PR

**Título:** `Sprint 3 — SCRUM-49, SCRUM-50 y SCRUM-51: Repuestos, precios y stock`

**Resumen:** Actualización de precios con recargo e historial; consulta de stock/umbral; ingreso de stock con idempotencia; migraciones y preparación explícita de PostgreSQL.  
**Pruebas:** indicar resultados **efectivamente reejecutados** y pruebas manuales aprobadas con evidencia; diferenciar las integraciones históricas de las más recientes.  
**Migraciones:** `0001_esquema_base.sql`, `20261026_scrum49.sql`, `20261026_scrum50.sql`. Las bases y credenciales son locales y no se incluyen en Git.  
**Compatibilidad:** señalar si se verificó con Presupuestos; listar ajustes requeridos por otros desarrolladores (`.env.example`, comando `db:prepare`, arranque sin `sequelize.sync`).  
**Riesgos:** diferencias existentes de esquema y contratos API; no afirmar que la base habitual fue migrada hasta que se compruebe.

---

## 11. RUTA DE DOCUMENTACIÓN Y COMANDOS RÁPIDOS

Archivos clave para entender la implementación:

- `docs/PREPARACION-ENTORNO-SPRINT3.md` — pasos de instalación, protecciones del preparador, diferencias de DB, backup/actualización segura.
- `docs/SCRUM-50.md` — reglas y pruebas de ingreso de stock; puede haber `docs/SCRUM-51.md` y documentación de SCRUM-49 según el repositorio.
- `backend/src/index.js`, `backend/src/server.js` — inicio de API.
- `backend/src/config/database.js`, `backend/src/config/databaseOptions.js` — conexión y variables de entorno.
- `backend/src/database/prepararEsquema.js`, `backend/src/database/verificarEsquema.js`, `backend/src/database/schemaContract.js` — preparación/validación del esquema.
- `backend/scripts/prepararBase.js` — CLI.
- `backend/migrations/` — esquema base y migraciones SCRUM-49/50.
- `frontend/src/pages/RepuestoInsumo.jsx` — catálogo.
- `frontend/src/components/IngresoStock.jsx` — flujo de ingreso.
- `backend/src/services/consultaStockService.js`, `preciosRepuestoService.js`, `ingresoStockService.js` — dominio.
- `backend/tests/database/entorno.test.js` — pruebas del flujo de preparación.

Comandos seguros frecuentes:

```powershell
# Desde raíz
git status
git log -3 --oneline
npm run test:run --prefix frontend

# Desde backend (perfil .env.dev activo para trabajo manual)
npm run db:plan -- --database taller_palomo_dev
npm run db:check -- --database taller_palomo_dev
npm run test:entorno
npm run test:repuestos
npm run dev

# Desde raíz, en otra terminal
npm run dev --prefix frontend
```

**No volver a ejecutar `db:prepare --apply` por costumbre**; solo si la base destino requiere preparación y tras verificar su identidad. `db:check` es el control normal de solo lectura.

---

## 12. ESTADO FINAL DEL TRASPASO

- **Implementación funcional:** completada en código según Codex, con pruebas automatizadas reportadas.
- **Preparación real de DB de desarrollo en la máquina original:** completada y comprobada (8 tablas).
- **Arranque real:** backend y React iniciaron y se creó proveedor/repuesto desde la aplicación.
- **Pruebas manuales SCRUM-49, 50, 51 y CRUD:** **pendientes de completar**.
- **Incidencia detectada:** contador de catálogo muestra 0 pese a una fila visible, pendiente de análisis.
- **Compatibilidad con Presupuestos:** **no acreditada todavía**.
- **Cambios recientes del preparador:** **pendientes de verificar publicados por Git** antes del traspaso.
- **PR/merge:** pendientes; no fusionar sin validación cruzada.

**Orden inmediato recomendado para el compañero:** confirmar pull correcto → preparar su base dev → iniciar backend y React → reproducir contador → completar matriz manual → corregir defectos con tests → validar otros módulos → coordinar Presupuestos → documentar → PR/revisión.

---

## 13. MENSAJE COMPLETO PARA ENTREGAR A LA IA DEL COMPAÑERO

Copiar el siguiente bloque en Codex o en la IA que utilice el compañero, **después de actualizar el repositorio**. Adjuntar esta guía y los documentos `docs/PREPARACION-ENTORNO-SPRINT3.md`, `docs/SCRUM-50.md` y demás documentación pertinente del sprint.

> Estoy retomando el cierre del Sprint 3 del proyecto Taller Mecánico «El Palomo» (Node.js, Express, Sequelize, PostgreSQL, React/Vite). El trabajo está en la rama `SCRUM-49-50-51`. Otro subgrupo desarrolla el módulo **Presupuestos**, por lo que NO se debe asumir compatibilidad global ni modificar ese módulo sin coordinación.
>
> Las historias implementadas son:
> - **SCRUM-49:** actualizar precios de costo/venta, recargo configurable, venta sugerida que requiere aceptación, validaciones, confirmación e historial, sin tocar stock ni presupuestos históricos.
> - **SCRUM-51:** consultar stock y mínimo, filtro/búsqueda/orden, estados disponible/reponer/sin_stock, distinguir proveedor y código de repuesto.
> - **SCRUM-50:** incrementar stock de repuestos activos con confirmación e idempotencia; no compras/remitos/comprobantes; no modificar precios.
>
> En el equipo anterior pasaron históricamente 60 integraciones reales PostgreSQL (28+8+24); tras la refactorización del entorno aprobaron 37 tests de entorno y 116 aislados de Repuestos; también se habían informado 83 pruebas de frontend aprobadas. **No consideres esas cifras como comprobación actual después de nuevas ediciones**; reejecutá los tests pertinentes. En la PC original se creó `taller_palomo_dev`, se aplicaron las migraciones base → 49 → 50, pasó `db:check` (ocho tablas), inició backend en puerto 3000 y Vite en 5173, y se registró un proveedor y un repuesto. Esos datos locales no llegan por Git a esta PC.
>
> **Objetivo:** terminar de verificar manualmente desde React CRUD, SCRUM-49/50/51, detectar/corregir defectos reales con evidencia y tests de regresión; preparar el código para un Pull Request revisado sin romper Presupuestos. Hay una posible incidencia observada: `Catálogo completo (0)` aunque la tabla muestra una fila, a investigar.
>
> **Primer paso:** leé los archivos reales del repositorio y esta guía; comprobá la rama y el estado de Git, `README.md`, documentación del Sprint, scripts npm, configuración del backend, migraciones y tests. Confirmá que la base local apunta a `taller_palomo_dev` antes de levantar el backend. Acompañame **caso por caso** en la matriz de pruebas manuales de esta guía y registrá qué pasa y qué falla.
>
> **Reglas:** no ejecutar nunca pruebas destructivas en `taller_palomo_dev` o `taller_mecanico_db`; no realizar SQL sobre la base habitual; no editar ni versionar `.env`, credenciales, copias de respaldo; no usar `sequelize.sync({force:true})`, `sync({alter:true})`, `DROP` o `TRUNCATE` para reparar; no hacer commits, pushes, PR o merges sin solicitármelo; no cambiar contratos de API o modelos compartidos sin revisar el impacto sobre Presupuestos. Usá `taller_palomo_test` **solo** para integraciones automatizadas cuyos scripts y guardas de destino hayas verificado. Si descubrís un fallo, explicá su causa, arreglalo con el cambio mínimo, agregá test de regresión, y pedime repetir el caso desde React.
>
> **Resultado final esperado:** tabla de pruebas con aprobado/fallido y evidencia, lista de defectos y correcciones, suites realmente ejecutadas y sus resultados, estado del esquema y comando de instalación reproducible para otra PC, riesgos explícitos de integración con Presupuestos, actualización de documentación/Jira y checklist de PR revisado. No declares el Sprint cerrado antes de esas comprobaciones.
