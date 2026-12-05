# Catalogo de ejemplo (solo pruebas)

Base auditada: `catalogo_migracion_1e3aca3c50ac417380db38c63a051afb_test`.
Fue creada desde template0 para verificar migraciones en esta sesion. La auditoria previa confirmo unicamente los fixtures conocidos, sin clientes, vehiculos ni servicios.

Se cargaron seis grupos, dieciseis variantes y dos proveedores identificados como DEMO. Los cinco grupos solicitados conservan exactamente sus cantidades y minimos. Se agrego Liquido refrigerante, autorizado por el usuario, para mostrar un grupo Disponible.

| Grupo | Variantes | Estado general inicial |
| --- | ---: | --- |
| Aceite de motor | 3 | Sin stock |
| Filtro de aire | 3 | Reponer |
| Filtro de aceite | 3 | Sin stock |
| Pastillas de freno | 3 | Reponer |
| Bujias | 2 | Reponer |
| Liquido refrigerante | 2 | Disponible |

Las variantes incluyen 10 disponibles, 4 para reponer y 2 sin stock. Los precios son ficticios en ARS por unidad de medida. El codigo comienza con DEMO-, y la descripcion y el proveedor tambien identifican los ejemplos. Los CUIT tienen once digitos y digito verificador; identifican datos ficticios, no proveedores registrados verificados.

## Verlos en la aplicacion

Si el backend ya esta iniciado, detenelo desde su terminal antes de iniciar la instancia de pruebas en el puerto 3000, que utiliza el frontend. No es necesario editar ningun archivo .env.

Desde backend, en una terminal PowerShell dedicada:

```powershell
$env:DB_ENV_FILE = '.env.test'
$env:DB_NAME = 'catalogo_migracion_1e3aca3c50ac417380db38c63a051afb_test'
$env:NODE_ENV = 'development'
$env:PORT = '3000'
npm start
```

El archivo .env.test debe contener las credenciales locales de pruebas ya utilizadas. Las variables explicitas de esa terminal tienen prioridad. Cerrarla al terminar evita reutilizarlas en otra tarea.

Desde frontend, en otra terminal:

```powershell
npm run dev
```

Abrir la URL que muestre Vite, entrar a Repuestos e Insumos y elegir Por repuesto general. Buscar DEMO para ver solo los ejemplos y desplegar cada grupo. Los fixtures anteriores se conservaron y pueden aparecer al limpiar la busqueda.

La API tambien permite verificar los resultados en GET http://localhost:3000/api/repuestos-generales/catalogo.

## Repetir la carga

Desde backend:

```powershell
node scripts/cargarCatalogoEjemplo.js --plan
node scripts/cargarCatalogoEjemplo.js --database catalogo_migracion_1e3aca3c50ac417380db38c63a051afb_test --apply
```

El plan no conecta a PostgreSQL. La aplicacion solo acepta esta base local y audita sus registros antes de insertar. Si encuentra datos ajenos a los ejemplos y fixtures conocidos, aborta sin insertar. Si la base no existe o el esquema no es compatible, no crea ni migra nada.

La carga usa una transaccion, validacion de alta y de grupos activos, un bloqueo para serializar ejecuciones, y claves compuestas estables. Reutiliza grupos activos por nombre; rechaza nombres ambiguos y grupos inactivos. Los articulos existentes con la misma clave se omiten incluso si estan inactivos: no se corrigen, reclasifican ni reactivan. No se sobrescriben precios, cantidades o historiales. Una comparacion transaccional comprueba que todas las filas preexistentes permanezcan intactas.

## Verificacion realizada

- Primera carga: 6 grupos, 16 variantes y 2 proveedores nuevos.
- Segunda carga: 0 inserciones; las 16 variantes fueron omitidas.
- El endpoint real devolvio HTTP 200, con las cantidades, marcas, proveedores y precios de las 16 variantes.
- La suite unitaria del backend paso; los controles del script tambien tienen pruebas de rechazo de bases no autorizadas.
- No se ejecutaron migraciones ni cambios de Git ni se modificaron bases reales.
